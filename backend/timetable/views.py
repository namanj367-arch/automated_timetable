"""DRF views for timetable generation, clash detection, review, versioning, and publication."""

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from master.models import (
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


class TimetableGenerationRunViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only view of timetable generation run logs."""

    queryset = TimetableGenerationRun.objects.select_related(
        "academic_session",
        "programme",
        "timetable",
    ).all()
    serializer_class = TimetableGenerationRunSerializer
    filterset_fields = ["academic_session", "programme", "semester", "status"]
