"""DRF views for timetable generation, clash detection, review, versioning, and publication."""

from django.db import transaction
from django.db.models import Max, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from master.models import (
    Classroom,
    Faculty,
    FacultyAvailability,
    FacultyMapping,
    RoomAvailability,
    Section,
    Subject,
    TimeSlot,
    Timetable,
    TimetableChangeLog,
    TimetableEntry,
    TimetableGenerationRun,
)
from master.permissions import (
    IsManagerOrReadOnly,
    IsReviewerOrAdmin,
    IsTimetableManagerOrAdmin,
)
from master.views import LargeResultsSetPagination
from scheduler.constraints import get_active_cross_timetable_ids
from scheduler.services import generate_timetable_for_scope
from scheduler.validators import validate_timetable
from timetable.serializers import (
    TimetableChangeLogSerializer,
    TimetableEntrySerializer,
    TimetableGenerationRunSerializer,
    TimetableSerializer,
)


class TimetableViewSet(viewsets.ModelViewSet):
    """Manage timetable versions, generation, validation, review, and publication."""

    queryset = Timetable.objects.select_related(
        "academic_session",
        "programme",
        "configuration",
    ).all()
    serializer_class = TimetableSerializer
    filterset_fields = ["academic_session", "programme", "programme__school", "semester", "status", "is_valid"]
    search_fields = ["programme__name", "semester"]

    def get_permissions(self):
        if self.action in ("review", "publish"):
            return [IsReviewerOrAdmin()]
        if self.action in (
            "generate",
            "revise",
            "validate_action",
            "create",
            "update",
            "partial_update",
            "destroy",
        ):
            return [IsTimetableManagerOrAdmin()]
        return [IsAuthenticatedOrReadOnly()]

    @action(detail=False, methods=["post"], url_path="generate")
    def generate(self, request):
        session_id = request.data.get("academic_session")
        programme_id = request.data.get("programme")
        semester = request.data.get("semester")
        configuration_id = request.data.get("configuration")

        if not session_id or not programme_id or not semester:
            return Response(
                {"detail": "academic_session, programme, and semester are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user if request.user and request.user.is_authenticated else None
        try:
            timetable, run, validation = generate_timetable_for_scope(
                academic_session_id=int(session_id),
                programme_id=int(programme_id),
                semester=str(semester),
                configuration_id=int(configuration_id) if configuration_id else None,
                triggered_by=user,
            )
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "timetable": TimetableSerializer(timetable).data,
                "generation_run": TimetableGenerationRunSerializer(run).data,
                "validation": validation,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["get", "post"], url_path="validate")
    def validate_action(self, _request, pk=None):
        timetable = self.get_object()
        report = validate_timetable(timetable)
        return Response(
            {
                "timetable": TimetableSerializer(timetable).data,
                "validation": report,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="review")
    def review(self, request, pk=None):
        timetable = self.get_object()
        if timetable.status == Timetable.STATUS_PUBLISHED:
            return Response(
                {"detail": "Published timetable cannot be moved back to reviewed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = request.user if request.user and request.user.is_authenticated else None
        prev_status = timetable.status
        timetable.status = Timetable.STATUS_REVIEWED
        timetable.reviewed_by = user
        timetable.save(update_fields=["status", "reviewed_by", "updated_at"])

        TimetableChangeLog.objects.create(
            timetable=timetable,
            action="reviewed",
            actor=user,
            description=f"Status changed from {prev_status} to reviewed.",
            previous_data={"status": prev_status},
            new_data={"status": Timetable.STATUS_REVIEWED},
        )
        return Response(TimetableSerializer(timetable).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="publish")
    @transaction.atomic
    def publish(self, request, pk=None):
        timetable = self.get_object()
        report = validate_timetable(timetable)
        if not report["is_valid"]:
            return Response(
                {
                    "detail": "Cannot publish an invalid timetable with clashes or no entries.",
                    "validation": report,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user if request.user and request.user.is_authenticated else None
        # Archive prior published versions for the same scope without overwriting
        Timetable.objects.filter(
            academic_session=timetable.academic_session,
            programme=timetable.programme,
            semester=timetable.semester,
            status=Timetable.STATUS_PUBLISHED,
        ).exclude(pk=timetable.pk).update(status=Timetable.STATUS_ARCHIVED)

        prev_status = timetable.status
        timetable.status = Timetable.STATUS_PUBLISHED
        timetable.published_by = user
        timetable.published_at = timezone.now()
        timetable.save(update_fields=["status", "published_by", "published_at", "updated_at"])

        TimetableChangeLog.objects.create(
            timetable=timetable,
            action="published",
            actor=user,
            description=f"Published timetable v{timetable.version}.",
            previous_data={"status": prev_status},
            new_data={"status": Timetable.STATUS_PUBLISHED},
        )
        return Response(TimetableSerializer(timetable).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="revise")
    @transaction.atomic
    def revise(self, request, pk=None):
        source_tt = self.get_object()
        user = request.user if request.user and request.user.is_authenticated else None
        max_ver = (
            Timetable.objects.filter(
                academic_session=source_tt.academic_session,
                programme=source_tt.programme,
                semester=source_tt.semester,
            ).aggregate(m=Max("version"))["m"]
            or source_tt.version
        )
        new_tt = Timetable.objects.create(
            academic_session=source_tt.academic_session,
            programme=source_tt.programme,
            semester=source_tt.semester,
            configuration=source_tt.configuration,
            version=max_ver + 1,
            status=Timetable.STATUS_REVISED,
            parent_version=source_tt,
            is_valid=source_tt.is_valid,
            validation_summary=source_tt.validation_summary,
            created_by=user,
        )
        copied_entries = [
            TimetableEntry(
                timetable=new_tt,
                section=e.section,
                subject=e.subject,
                faculty=e.faculty,
                faculty_mapping=e.faculty_mapping,
                classroom=e.classroom,
                time_slot=e.time_slot,
                session_type=e.session_type,
                is_practical_block=e.is_practical_block,
                block_group_id=e.block_group_id,
                sub_section_name=e.sub_section_name,
            )
            for e in source_tt.entries.all()
        ]
        TimetableEntry.objects.bulk_create(copied_entries)

        TimetableChangeLog.objects.create(
            timetable=new_tt,
            action="revised",
            actor=user,
            description=f"Created revision v{new_tt.version} from v{source_tt.version}.",
            new_data={"parent_version": source_tt.version},
        )
        return Response(TimetableSerializer(new_tt).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"], url_path="history")
    def history(self, _request, pk=None):
        timetable = self.get_object()
        logs = TimetableChangeLogSerializer(timetable.change_logs.all(), many=True).data
        runs = TimetableGenerationRunSerializer(timetable.generation_runs.all(), many=True).data
        return Response({"change_logs": logs, "generation_runs": runs})

    @action(detail=True, methods=["get"], url_path="slot-options")
    def slot_options(self, request, pk=None):
        """Return subjects, free faculty, and free classrooms for a given TimeSlot + Section."""
        timetable = self.get_object()
        slot_id = request.query_params.get("time_slot")
        section_id = request.query_params.get("section")
        if not slot_id or not section_id:
            return Response(
                {"detail": "time_slot and section query params are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        slot = TimeSlot.objects.get(pk=int(slot_id))
        section = Section.objects.get(pk=int(section_id))

        other_tt_ids = get_active_cross_timetable_ids(
            timetable.academic_session,
            exclude_programme_id=timetable.programme_id,
            exclude_semester=timetable.semester,
        )
        active_tt_ids = [timetable.id, *other_tt_ids]

        busy_entries = TimetableEntry.objects.filter(
            timetable_id__in=active_tt_ids,
            time_slot__day_of_week=slot.day_of_week,
            time_slot__start_time__lt=slot.end_time,
            time_slot__end_time__gt=slot.start_time,
        )
        busy_faculty_ids = set(busy_entries.values_list("faculty_id", flat=True))
        busy_room_ids = set(busy_entries.values_list("classroom_id", flat=True))

        unavail_fac_ids = set(
            FacultyAvailability.objects.filter(
                academic_session=timetable.academic_session,
                day_of_week=slot.day_of_week,
                is_available=False,
            )
            .filter(Q(time_slot__isnull=True) | Q(time_slot_id=slot.id))
            .values_list("faculty_id", flat=True)
        )
        unavail_room_ids = set(
            RoomAvailability.objects.filter(
                academic_session=timetable.academic_session,
                day_of_week=slot.day_of_week,
                is_available=False,
            )
            .filter(Q(time_slot__isnull=True) | Q(time_slot_id=slot.id))
            .values_list("classroom_id", flat=True)
        )

        excluded_fac = busy_faculty_ids | unavail_fac_ids
        excluded_rooms = busy_room_ids | unavail_room_ids

        # Mapped subjects for this section (case-insensitive session match)
        mappings = (
            FacultyMapping.objects.select_related("subject", "faculty")
            .filter(
                section=section,
                academic_session__name__iexact=timetable.academic_session.name,
            )
            .order_by("subject__subject_code")
        )
        subjects = []
        seen_subj_ids = set()
        for m in mappings:
            if m.subject_id not in seen_subj_ids:
                seen_subj_ids.add(m.subject_id)
                subjects.append(
                    {
                        "id": m.subject_id,
                        "subject_code": m.subject.subject_code,
                        "subject_name": m.subject.subject_name,
                        "subject_type": m.subject.subject_type,
                        "mapped_faculty_id": m.faculty_id,
                        "mapped_faculty_name": m.faculty.name,
                        "mapped_faculty_is_free": m.faculty_id not in excluded_fac,
                    }
                )

        free_faculty = list(
            Faculty.objects.exclude(id__in=excluded_fac)
            .order_by("name")
            .values("id", "name", "kind")
        )
        free_classrooms = list(
            Classroom.objects.filter(is_active=True, capacity__gte=section.student_count)
            .exclude(id__in=excluded_rooms)
            .order_by("capacity", "name")
            .values("id", "name", "room_type", "capacity")
        )

        return Response(
            {
                "subjects": subjects,
                "free_faculty": free_faculty,
                "free_classrooms": free_classrooms,
            },
            status=status.HTTP_200_OK,
        )


class TimetableEntryViewSet(viewsets.ModelViewSet):
    """Query and manage individual scheduled TimetableEntry records."""

    permission_classes = [IsManagerOrReadOnly]
    pagination_class = LargeResultsSetPagination

    queryset = TimetableEntry.objects.select_related(
        "timetable",
        "section",
        "subject",
        "faculty",
        "classroom",
        "time_slot",
    ).all()
    serializer_class = TimetableEntrySerializer
    filterset_fields = [
        "timetable",
        "timetable__academic_session",
        "timetable__programme",
        "section",
        "faculty",
        "classroom",
        "time_slot__day_of_week",
        "session_type",
    ]
    ordering_fields = ["time_slot__day_of_week", "time_slot__slot_number"]

    def _resolve_custom_subject(self, custom_subject: str) -> Subject:
        subj = Subject.objects.filter(source="manual", subject_name__iexact=custom_subject).first()
        if subj is None:
            next_ext_id = (
                Subject.objects.filter(source="manual").aggregate(m=Max("external_id"))["m"] or 0
            ) + 1
            code = custom_subject.upper()[:30]
            subj = Subject.objects.create(
                source="manual",
                external_id=next_ext_id,
                subject_code=code,
                subject_name=custom_subject,
                subject_type="Manual",
            )
        return subj

    def create(self, request, *args, **kwargs):
        data = request.data.copy()
        custom_subject = str(data.pop("custom_subject", "") or "").strip()
        if custom_subject and not data.get("subject"):
            data["subject"] = self._resolve_custom_subject(custom_subject).id

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        data = request.data.copy()
        custom_subject = str(data.pop("custom_subject", "") or "").strip()
        if custom_subject and not data.get("subject"):
            data["subject"] = self._resolve_custom_subject(custom_subject).id

        serializer = self.get_serializer(instance, data=data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    def perform_create(self, serializer):
        entry = serializer.save()
        validate_timetable(entry.timetable)
        user = self.request.user if self.request.user and self.request.user.is_authenticated else None
        TimetableChangeLog.objects.create(
            timetable=entry.timetable,
            action="manual_edit",
            actor=user,
            description=(
                f"Assigned {entry.subject.subject_code} ({entry.faculty.name}) to "
                f"Section {entry.section.section_name} at {entry.time_slot} in {entry.classroom.name}."
            ),
        )

    def perform_update(self, serializer):
        entry = serializer.save()
        validate_timetable(entry.timetable)
        user = self.request.user if self.request.user and self.request.user.is_authenticated else None
        TimetableChangeLog.objects.create(
            timetable=entry.timetable,
            action="manual_edit",
            actor=user,
            description=(
                f"Updated slot to {entry.subject.subject_code} ({entry.faculty.name}) for "
                f"Section {entry.section.section_name} at {entry.time_slot} in {entry.classroom.name}."
            ),
        )

    def perform_destroy(self, instance):
        tt = instance.timetable
        remove_block = str(self.request.query_params.get("remove_block", "")).lower() == "true"
        if remove_block and instance.block_group_id:
            count = TimetableEntry.objects.filter(
                timetable=tt, block_group_id=instance.block_group_id
            ).delete()[0]
            desc = (
                f"Removed practical block ({count} periods) of {instance.subject.subject_code} "
                f"({instance.faculty.name}) from Section {instance.section.section_name}."
            )
        else:
            desc = (
                f"Removed {instance.subject.subject_code} ({instance.faculty.name}) from "
                f"Section {instance.section.section_name} at {instance.time_slot}."
            )
            instance.delete()
        validate_timetable(tt)
        user = self.request.user if self.request.user and self.request.user.is_authenticated else None
        TimetableChangeLog.objects.create(
            timetable=tt,
            action="manual_edit",
            actor=user,
            description=desc,
        )


class TimetableGenerationRunViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only view of timetable generation run logs."""

    queryset = TimetableGenerationRun.objects.select_related(
        "academic_session",
        "programme",
        "timetable",
    ).all()
    serializer_class = TimetableGenerationRunSerializer
    filterset_fields = ["academic_session", "programme", "semester", "status"]
