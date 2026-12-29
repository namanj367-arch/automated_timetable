"""DRF views for master data queries, dependent filter options, and internal configuration."""

from django.db import transaction
from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from scheduler.services import (
    generate_time_slots_for_configuration,
    initialize_subject_requirements,
)
from .permissions import IsManagerOrReadOnly

from .models import (
    AcademicSession,
    ApiSyncLog,
    Branch,
    Classroom,
    CombinedClassGroup,
    CurriculumScheme,
    ExternalProgrammeMapping,
    Faculty,
    FacultyAvailability,
    FacultyMapping,
    Programme,
    RoomAvailability,
    School,
    Section,
    SectionRoomAssignment,
    Subject,
    SubjectRequirement,
    TimeSlot,
    Timetable,
    TimetableConfiguration,
)
from .serializers import (
    AcademicSessionSerializer,
    ApiSyncLogSerializer,
    BranchSerializer,
    ClassroomSerializer,
    CombinedClassGroupSerializer,
    CurriculumSchemeDetailSerializer,
    CurriculumSchemeSerializer,
    ExternalProgrammeMappingSerializer,
    FacultyAvailabilitySerializer,
    FacultyDetailSerializer,
    FacultyMappingDetailSerializer,
    FacultyMappingSerializer,
    FacultySerializer,
    ProgrammeSerializer,
    RoomAvailabilitySerializer,
    SchoolDetailSerializer,
    SchoolSerializer,
    SectionDetailSerializer,
    SectionRoomAssignmentSerializer,
    SectionSerializer,
    SubjectDetailSerializer,
    SubjectRequirementSerializer,
    SubjectSerializer,
    TimeSlotSerializer,
    TimetableConfigurationSerializer,
)


class DetailSerializerMixin:
    """Use a lightweight serializer for list and a full serializer for retrieve."""

    detail_serializer_class = None

    def get_serializer_class(self):
        if self.action == "retrieve" and self.detail_serializer_class is not None:
            return self.detail_serializer_class
        return super().get_serializer_class()


class SchoolViewSet(DetailSerializerMixin, viewsets.ReadOnlyModelViewSet):
    queryset = School.objects.all()
    serializer_class = SchoolSerializer
    detail_serializer_class = SchoolDetailSerializer
    filterset_fields = ["source"]
    search_fields = ["name", "short_form"]
    ordering_fields = ["name", "external_id"]


class ProgrammeViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Programme.objects.select_related("school").all()
    serializer_class = ProgrammeSerializer
    filterset_fields = ["school", "is_legacy", "is_active"]
    search_fields = ["name", "short_form", "school__name"]
    ordering_fields = ["name", "created_at"]


class ExternalProgrammeMappingViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ExternalProgrammeMapping.objects.select_related("programme").all()
    serializer_class = ExternalProgrammeMappingSerializer
    filterset_fields = ["source", "is_verified", "programme"]
    search_fields = ["external_name", "school_name", "branch_name"]


class BranchViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Branch.objects.select_related("programme").all()
    serializer_class = BranchSerializer
    filterset_fields = ["source", "programme"]
    search_fields = ["name", "short_form"]


class AcademicSessionViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AcademicSession.objects.all()
    serializer_class = AcademicSessionSerializer
    filterset_fields = ["is_active"]
    search_fields = ["name"]
    ordering_fields = ["name"]


class FacultyPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 1000


class FacultyViewSet(DetailSerializerMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Faculty.objects.select_related("school").prefetch_related("faculty_mappings__school").all()
    serializer_class = FacultySerializer
    detail_serializer_class = FacultyDetailSerializer
    pagination_class = FacultyPagination
    filterset_fields = ["school", "kind"]
    search_fields = ["name", "registration_no", "external_school_name"]
    filterset_fields = ["kind"]
    search_fields = ["name", "registration_no", "external_school_name", "faculty_mappings__school__name"]
    ordering_fields = ["name", "external_id"]

    def get_queryset(self):
        qs = super().get_queryset()
        school_id = self.request.query_params.get("school")
        if school_id:
            qs = qs.filter(faculty_mappings__school_id=school_id).distinct()
        return qs


class SectionViewSet(DetailSerializerMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Section.objects.select_related(
        "academic_session",
        "school",
        "programme",
        "branch",
    ).all()
    serializer_class = SectionSerializer
    detail_serializer_class = SectionDetailSerializer
    filterset_fields = [
        "academic_session",
        "school",
        "programme",
        "branch",
        "semester",
        "batch",
    ]
    search_fields = ["section_name", "semester", "batch", "programme__name"]
    ordering_fields = ["section_name", "semester", "student_count"]


class SubjectViewSet(DetailSerializerMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer
    detail_serializer_class = SubjectDetailSerializer
    filterset_fields = ["source", "subject_type"]
    search_fields = ["subject_code", "subject_name", "subject_type"]
    ordering_fields = ["subject_code", "subject_name"]


class CurriculumSchemeViewSet(DetailSerializerMixin, viewsets.ReadOnlyModelViewSet):
    queryset = CurriculumScheme.objects.select_related(
        "subject",
        "external_programme_mapping",
    ).all()
    serializer_class = CurriculumSchemeSerializer
    detail_serializer_class = CurriculumSchemeDetailSerializer
    filterset_fields = ["semester", "academic_year", "curriculum_type", "subject"]
    search_fields = ["subject__subject_code", "subject__subject_name", "branch_name"]


class FacultyMappingViewSet(DetailSerializerMixin, viewsets.ReadOnlyModelViewSet):
    queryset = FacultyMapping.objects.select_related(
        "academic_session",
        "faculty",
        "subject",
        "school",
        "section",
    ).all()
    serializer_class = FacultyMappingSerializer
    detail_serializer_class = FacultyMappingDetailSerializer
    filterset_fields = [
        "academic_session",
        "faculty",
        "subject",
        "school",
        "section",
        "section__programme",
        "section__semester",
        "relationship_status",
    ]
    search_fields = [
        "faculty__name",
        "subject__subject_code",
        "subject__subject_name",
        "school__name",
        "school__short_form",
        "external_school_name",
        "section__section_name",
    ]


class ClassroomPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 1000


class ClassroomViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerOrReadOnly]
    queryset = Classroom.objects.all()
    serializer_class = ClassroomSerializer
    pagination_class = ClassroomPagination
    filterset_fields = ["room_type", "is_active", "building"]
    search_fields = ["name", "building"]
    ordering_fields = ["name", "capacity"]

    @action(detail=False, methods=["get"], url_path="export-excel")
    def export_excel(self, request):
        """Export all matching classrooms and laboratories as an .xlsx Excel workbook."""
        import io
        import openpyxl
        from django.http import HttpResponse

        qs = self.filter_queryset(self.get_queryset()).order_by("room_type", "building", "name")
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Classrooms & Labs"

        headers = [
            "name",
            "building",
            "room_type",
            "capacity",
            "computer_count",
            "has_ac",
            "is_active",
        ]
        ws.append(headers)

        for room in qs:
            ws.append(
                [
                    room.name,
                    room.building or "",
                    room.room_type,
                    room.capacity,
                    room.computer_count if room.computer_count is not None else "",
                    "Yes" if room.has_ac else "No",
                    "Yes" if room.is_active else "No",
                ]
            )

        # Auto-size columns reasonably for readability
        for col_idx, col_cells in enumerate(ws.columns, start=1):
            max_len = max((len(str(c.value or "")) for c in col_cells), default=10)
            ws.column_dimensions[openpyxl.utils.get_column_letter(col_idx)].width = min(
                max(max_len + 3, 12), 40
            )

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        room_type_param = request.query_params.get("room_type")
        filename = (
            f"classrooms_{room_type_param}.xlsx"
            if room_type_param
            else "classrooms_and_labs.xlsx"
        )
        response = HttpResponse(
            buf.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response

    @action(
        detail=False,
        methods=["post"],
        url_path="import-excel",
        parser_classes=[MultiPartParser, FormParser],
    )
    def import_excel(self, request):
        """Bulk-create or update classrooms/labs from an uploaded .xlsx or .csv file."""
        import csv
        import io
        import openpyxl

        upload = request.FILES.get("file")
        if upload is None:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)

        filename = (upload.name or "").lower()
        rows: list[list] = []
        try:
            if filename.endswith(".csv"):
                text = upload.read().decode("utf-8-sig")
                rows = list(csv.reader(io.StringIO(text)))
            elif filename.endswith((".xlsx", ".xlsm")):
                wb = openpyxl.load_workbook(upload, read_only=True, data_only=True)
                ws = wb.active
                rows = [list(r) for r in ws.iter_rows(values_only=True)]
            else:
                return Response(
                    {"detail": "Unsupported file type. Please upload an .xlsx or .csv file."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except Exception as exc:
            return Response(
                {"detail": f"Could not read file: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(rows) < 2:
            return Response(
                {"detail": "File must contain a header row and at least one data row."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        def norm_header(val) -> str:
            return str(val or "").strip().lower().replace(" ", "_").replace("-", "_")

        headers = [norm_header(h) for h in rows[0]]

        def find_col(*aliases: str) -> int | None:
            for a in aliases:
                if a in headers:
                    return headers.index(a)
            return None

        col_name = find_col("name", "room_name", "room", "code", "room_code")
        if col_name is None:
            return Response(
                {"detail": "Missing required 'name' (or 'room_name') column in header."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        col_building = find_col("building", "block")
        col_type = find_col("room_type", "type")
        col_cap = find_col("capacity", "seats")
        col_pc = find_col("computer_count", "computers", "no_of_computers", "pcs")
        col_ac = find_col("has_ac", "ac", "ac_status")
        col_active = find_col("is_active", "active", "status")

        def parse_bool(val, default: bool) -> bool:
            if val is None or str(val).strip() == "":
                return default
            s = str(val).strip().lower()
            if s in ("true", "1", "yes", "y", "ac", "active"):
                return True
            if s in ("false", "0", "no", "n", "non-ac", "non_ac", "inactive"):
                return False
            return default

        def parse_room_type(val) -> str:
            s = str(val or "").strip().lower()
            if "lab" in s:
                return Classroom.ROOM_LABORATORY
            if "seminar" in s:
                return Classroom.ROOM_SEMINAR_HALL
            if "auditorium" in s:
                return Classroom.ROOM_AUDITORIUM
            return Classroom.ROOM_CLASSROOM

        created = 0
        updated = 0
        errors: list[str] = []

        for idx, row in enumerate(rows[1:], start=2):
            if not any(v is not None and str(v).strip() != "" for v in row):
                continue
            raw_name = row[col_name] if col_name < len(row) else None
            name = str(raw_name or "").strip()
            if not name:
                errors.append(f"Row {idx}: missing room name.")
                continue

            building = (
                str(row[col_building] or "").strip()
                if col_building is not None and col_building < len(row)
                else ""
            )
            room_type = (
                parse_room_type(row[col_type])
                if col_type is not None and col_type < len(row)
                else Classroom.ROOM_CLASSROOM
            )
            try:
                raw_cap = row[col_cap] if col_cap is not None and col_cap < len(row) else 60
                capacity = int(float(raw_cap)) if raw_cap is not None and str(raw_cap).strip() != "" else 60
                if capacity < 1:
                    raise ValueError("capacity must be >= 1")
            except Exception:
                errors.append(f"Row {idx} ({name}): invalid capacity.")
                continue

            computer_count = None
            if room_type == Classroom.ROOM_LABORATORY and col_pc is not None and col_pc < len(row):
                raw_pc = row[col_pc]
                if raw_pc is not None and str(raw_pc).strip() != "":
                    try:
                        computer_count = max(0, int(float(raw_pc)))
                    except Exception:
                        errors.append(f"Row {idx} ({name}): invalid computer_count.")
                        continue

            has_ac = (
                parse_bool(row[col_ac], False)
                if col_ac is not None and col_ac < len(row)
                else False
            )
            is_active = (
                parse_bool(row[col_active], True)
                if col_active is not None and col_active < len(row)
                else True
            )

            _, was_created = Classroom.objects.update_or_create(
                name=name,
                defaults={
                    "building": building,
                    "room_type": room_type,
                    "capacity": capacity,
                    "computer_count": computer_count,
                    "has_ac": has_ac,
                    "is_active": is_active,
                },
            )
            if was_created:
                created += 1
            else:
                updated += 1

        return Response(
            {"created": created, "updated": updated, "errors": errors},
            status=status.HTTP_200_OK,
        )


class TimetableConfigurationViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerOrReadOnly]
    queryset = TimetableConfiguration.objects.select_related("school").all()
    serializer_class = TimetableConfigurationSerializer
    filterset_fields = ["is_default", "school"]
    search_fields = ["name", "school__name", "school__short_form"]

    @action(detail=True, methods=["post"], url_path="generate-slots")
    def generate_slots(self, request, pk=None):
        config = self.get_object()
        day_start = request.data.get("day_start") or config.day_start_time.strftime("%H:%M")
        day_end = request.data.get("day_end") or config.day_end_time.strftime("%H:%M")
        overwrite = bool(request.data.get("overwrite", False))
        try:
            slots = generate_time_slots_for_configuration(
                config=config,
                day_start=day_start,
                day_end=day_end,
                overwrite=overwrite,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "configuration_id": config.id,
                "count": len(slots),
                "slots": TimeSlotSerializer(slots, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class LargeResultsSetPagination(PageNumberPagination):
    page_size = 500
    max_page_size = 2000


class TimeSlotViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerOrReadOnly]
    pagination_class = LargeResultsSetPagination
    queryset = TimeSlot.objects.select_related("configuration").all()
    serializer_class = TimeSlotSerializer
    filterset_fields = ["configuration", "day_of_week", "is_lunch_break", "is_active"]
    ordering_fields = ["day_of_week", "slot_number"]


class FacultyAvailabilityViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerOrReadOnly]
    pagination_class = LargeResultsSetPagination
    queryset = FacultyAvailability.objects.select_related(
        "faculty",
        "academic_session",
        "time_slot",
    ).all()
    serializer_class = FacultyAvailabilitySerializer
    filterset_fields = ["faculty", "academic_session", "day_of_week", "is_available"]

    @action(detail=False, methods=["post"], url_path="apply-window")
    def apply_window(self, request):
        """Convert a faculty time window into FacultyAvailability(is_available=False) overrides."""
        from datetime import time as dt_time

        faculty_id = request.data.get("faculty")
        session_id = request.data.get("academic_session")
        configuration_id = request.data.get("configuration")
        days = request.data.get("days")
        mode = request.data.get("mode", "only_between")
        start_str = str(request.data.get("start_time") or "").strip()
        end_str = str(request.data.get("end_time") or "").strip()
        reason = str(request.data.get("reason") or "").strip()

        if not faculty_id or not session_id or not configuration_id or not start_str or not end_str:
            return Response(
                {"detail": "faculty, academic_session, configuration, start_time, and end_time are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        def parse_hhmm(val: str) -> dt_time:
            parts = val.split(":")
            return dt_time(int(parts[0]), int(parts[1]))

        try:
            start_t = parse_hhmm(start_str)
            end_t = parse_hhmm(end_str)
        except Exception:
            return Response(
                {"detail": "start_time and end_time must be in HH:MM format."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if start_t >= end_t:
            return Response(
                {"detail": "start_time must be earlier than end_time."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(days, list) or len(days) == 0:
            days = [0, 1, 2, 3, 4]
        day_ints = [int(d) for d in days]

        if not reason:
            if mode == "only_between":
                reason = f"Only available {start_t.strftime('%H:%M')}–{end_t.strftime('%H:%M')}"
            else:
                reason = f"Unavailable {start_t.strftime('%H:%M')}–{end_t.strftime('%H:%M')}"

        slots = list(
            TimeSlot.objects.filter(
                configuration_id=configuration_id,
                day_of_week__in=day_ints,
                is_active=True,
                is_lunch_break=False,
            ).order_by("day_of_week", "slot_number")
        )

        if not slots:
            return Response(
                {"detail": "No active teaching time slots found for the selected configuration and days."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        created_or_updated = 0
        with transaction.atomic():
            for slot in slots:
                if mode == "only_between":
                    should_block = slot.start_time < start_t or slot.end_time > end_t
                else:
                    should_block = slot.start_time < end_t and slot.end_time > start_t

                if should_block:
                    FacultyAvailability.objects.update_or_create(
                        faculty_id=faculty_id,
                        academic_session_id=session_id,
                        day_of_week=slot.day_of_week,
                        time_slot_id=slot.id,
                        defaults={
                            "is_available": False,
                            "reason": reason,
                        },
                    )
                    created_or_updated += 1

        return Response(
            {
                "blocked_slots": created_or_updated,
                "total_checked": len(slots),
                "reason": reason,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="clear-faculty")
    def clear_faculty(self, request):
        """Delete all availability overrides for a faculty member (optionally scoped to a session)."""
        faculty_id = request.data.get("faculty")
        session_id = request.data.get("academic_session")
        if not faculty_id:
            return Response({"detail": "faculty is required."}, status=status.HTTP_400_BAD_REQUEST)
        qs = FacultyAvailability.objects.filter(faculty_id=faculty_id)
        if session_id:
            qs = qs.filter(academic_session_id=session_id)
        deleted, _ = qs.delete()
        return Response({"deleted": deleted}, status=status.HTTP_200_OK)


class RoomAvailabilityViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerOrReadOnly]
    queryset = RoomAvailability.objects.select_related(
        "classroom",
        "academic_session",
        "time_slot",
    ).all()
    serializer_class = RoomAvailabilitySerializer
    filterset_fields = ["classroom", "academic_session", "day_of_week", "is_available"]


class SubjectRequirementViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerOrReadOnly]
    queryset = SubjectRequirement.objects.select_related(
        "subject",
        "academic_session",
        "programme",
    ).all()
    serializer_class = SubjectRequirementSerializer
    filterset_fields = ["subject", "academic_session", "programme", "semester", "requires_lab"]
    search_fields = ["subject__subject_code", "subject__subject_name"]

    def get_queryset(self):
        qs = super().get_queryset()
        branch_id = self.request.query_params.get("branch")
        if branch_id:
            mapping_qs = FacultyMapping.objects.filter(section__branch_id=branch_id)
            session_id = self.request.query_params.get("academic_session")
            programme_id = self.request.query_params.get("programme")
            semester = self.request.query_params.get("semester")
            if session_id:
                session_name = (
                    AcademicSession.objects.filter(pk=session_id).values_list("name", flat=True).first()
                )
                if session_name:
                    mapping_qs = mapping_qs.filter(academic_session__name__iexact=session_name)
                else:
                    mapping_qs = mapping_qs.filter(academic_session_id=session_id)
            if programme_id:
                mapping_qs = mapping_qs.filter(section__programme_id=programme_id)
            if semester:
                mapping_qs = mapping_qs.filter(section__semester=semester)
            subject_ids = mapping_qs.values_list("subject_id", flat=True).distinct()
            qs = qs.filter(subject_id__in=subject_ids)
        return qs

    @action(detail=False, methods=["post"], url_path="initialize")
    def initialize(self, request):
        session_id = request.data.get("academic_session")
        programme_id = request.data.get("programme")
        semester = request.data.get("semester")
        branch_id = request.data.get("branch")
        if not session_id or not programme_id or not semester:
            return Response(
                {"detail": "academic_session, programme, and semester are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reqs = initialize_subject_requirements(
            academic_session_id=int(session_id),
            programme_id=int(programme_id),
            semester=str(semester),
            branch_id=int(branch_id) if branch_id else None,
        )
        return Response(
            {
                "count": len(reqs),
                "requirements": SubjectRequirementSerializer(reqs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="reset")
    def reset_to_api(self, request):
        session_id = request.data.get("academic_session")
        programme_id = request.data.get("programme")
        semester = request.data.get("semester")
        branch_id = request.data.get("branch")
        if not session_id or not programme_id or not semester:
            return Response(
                {"detail": "academic_session, programme, and semester are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reqs = initialize_subject_requirements(
            academic_session_id=int(session_id),
            programme_id=int(programme_id),
            semester=str(semester),
            branch_id=int(branch_id) if branch_id else None,
            reset_existing=True,
        )
        return Response(
            {
                "count": len(reqs),
                "requirements": SubjectRequirementSerializer(reqs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class CombinedClassGroupViewSet(viewsets.ModelViewSet):
    """Manage combined/merged classes where one teacher teaches the same subject to multiple sections together."""

    permission_classes = [IsManagerOrReadOnly]
    queryset = (
        CombinedClassGroup.objects.select_related(
            "academic_session",
            "programme",
            "faculty",
            "subject",
        )
        .prefetch_related("mappings__section")
        .all()
    )
    serializer_class = CombinedClassGroupSerializer
    filterset_fields = ["academic_session", "programme", "semester", "faculty", "subject", "is_active"]

    @action(detail=False, methods=["get"], url_path="faculty-in-session")
    def faculty_in_session(self, request):
        """Return all campus faculty members who have mapped classes in the given session (and optional school)."""
        session_id = request.query_params.get("academic_session")
        school_id = request.query_params.get("school")
        qs = FacultyMapping.objects.select_related("faculty", "section", "subject").filter(
            section__isnull=False,
            section__programme__isnull=False,
        )
        if session_id:
            session_name = (
                AcademicSession.objects.filter(pk=session_id).values_list("name", flat=True).first()
            )
            if session_name:
                qs = qs.filter(academic_session__name__iexact=session_name)
            else:
                qs = qs.filter(academic_session_id=session_id)
        if school_id:
            qs = qs.filter(section__school_id=school_id)

        # Exclude online / TEST accounts
        qs = qs.exclude(faculty__kind__iexact="online").exclude(
            faculty__registration_no__istartswith="TEST"
        )

        by_fac: dict[int, dict] = {}
        subj_counts: dict[tuple[int, str], int] = {}
        for m in qs:
            fid = m.faculty_id
            if fid not in by_fac:
                by_fac[fid] = {
                    "id": fid,
                    "name": m.faculty.name,
                    "registration_no": m.faculty.registration_no,
                    "mapping_count": 0,
                    "combinable_count": 0,
                }
            by_fac[fid]["mapping_count"] += 1
            key = (fid, m.subject.subject_code)
            subj_counts[key] = subj_counts.get(key, 0) + 1

        for (fid, _scode), cnt in subj_counts.items():
            if cnt >= 2 and fid in by_fac:
                by_fac[fid]["combinable_count"] += 1

        results = sorted(by_fac.values(), key=lambda x: x["name"].lower())
        return Response({"count": len(results), "results": results})

    @action(detail=False, methods=["get"], url_path="faculty-mappings")
    def faculty_mappings(self, request):
        """Return ALL mapped classes/courses for a faculty in a session so the user can freely combine any 2+."""
        session_id = request.query_params.get("academic_session")
        faculty_id = request.query_params.get("faculty")
        school_id = request.query_params.get("school")
        if not session_id or not faculty_id:
            return Response({"count": 0, "results": []})

        qs = FacultyMapping.objects.select_related(
            "academic_session",
            "faculty",
            "subject",
            "section",
            "section__school",
            "section__programme",
            "section__branch",
        ).filter(
            faculty_id=faculty_id,
            section__isnull=False,
            section__programme__isnull=False,
        )
        session_name = (
            AcademicSession.objects.filter(pk=session_id).values_list("name", flat=True).first()
        )
        if session_name:
            qs = qs.filter(academic_session__name__iexact=session_name)
        else:
            qs = qs.filter(academic_session_id=session_id)
        if school_id:
            qs = qs.filter(section__school_id=school_id)

        existing_mapping_ids = set(
            CombinedClassGroup.objects.filter(is_active=True).values_list("mappings__id", flat=True)
        )

        results = []
        for m in qs.order_by(
            "section__programme__name",
            "section__semester",
            "subject__subject_code",
            "section__section_name",
        ):
            results.append(
                {
                    "id": m.id,
                    "academic_session": m.academic_session_id,
                    "session_name": m.academic_session.name,
                    "programme": m.section.programme_id,
                    "programme_name": m.section.programme.name if m.section.programme else "",
                    "branch_name": m.section.branch.name if m.section.branch else "",
                    "semester": m.section.semester,
                    "section_id": m.section_id,
                    "section_name": m.section.section_name,
                    "sub_section_name": m.sub_section_name or "",
                    "student_count": m.section.student_count,
                    "subject": m.subject_id,
                    "subject_code": m.subject.subject_code,
                    "subject_name": m.subject.subject_name,
                    "subject_type": m.subject.subject_type,
                    "faculty": m.faculty_id,
                    "faculty_name": m.faculty.name,
                    "already_combined": m.id in existing_mapping_ids,
                }
            )
        return Response({"count": len(results), "results": results})

    @action(detail=False, methods=["get"], url_path="candidates")
    def candidates(self, request):
        """Return all (session, programme, semester, subject, faculty) groups with 2+ mapped sections."""
        qs = FacultyMapping.objects.select_related(
            "academic_session",
            "faculty",
            "subject",
            "section",
            "section__programme",
            "section__branch",
        ).filter(section__isnull=False, section__programme__isnull=False)

        session_id = request.query_params.get("academic_session")
        programme_id = request.query_params.get("programme")
        semester = request.query_params.get("semester")
        faculty_id = request.query_params.get("faculty")
        if session_id:
            session_name = (
                AcademicSession.objects.filter(pk=session_id).values_list("name", flat=True).first()
            )
            if session_name:
                qs = qs.filter(academic_session__name__iexact=session_name)
            else:
                qs = qs.filter(academic_session_id=session_id)
        if programme_id:
            qs = qs.filter(section__programme_id=programme_id)
        if semester:
            qs = qs.filter(section__semester=semester)
        if faculty_id:
            qs = qs.filter(faculty_id=faculty_id)

        groups: dict[tuple, list[FacultyMapping]] = {}
        for m in qs.order_by("section__section_name"):
            key = (
                m.academic_session_id,
                m.section.programme_id,
                m.section.semester,
                m.subject.subject_code,
                m.faculty_id,
            )
            groups.setdefault(key, []).append(m)

        # Preload existing active combined mapping IDs so UI can show already-combined status
        existing_mapping_ids = set(
            CombinedClassGroup.objects.filter(is_active=True).values_list("mappings__id", flat=True)
        )

        results = []
        for (_sid, _pid, sem, _sub_id, _fac_id), items in groups.items():
            if len(items) < 2:
                continue
            first = items[0]
            branches = sorted(
                {
                    m.section.branch.name
                    for m in items
                    if m.section and m.section.branch
                }
            )
            results.append(
                {
                    "key": f"{first.academic_session_id}-{first.section.programme_id}-{sem}-{first.subject_id}-{first.faculty_id}",
                    "academic_session": first.academic_session_id,
                    "session_name": first.academic_session.name,
                    "programme": first.section.programme_id,
                    "programme_name": first.section.programme.name,
                    "semester": sem,
                    "branches": branches,
                    "subject": first.subject_id,
                    "subject_code": first.subject.subject_code,
                    "subject_name": first.subject.subject_name,
                    "faculty": first.faculty_id,
                    "faculty_name": first.faculty.name,
                    "mappings": [
                        {
                            "id": m.id,
                            "section_id": m.section_id,
                            "section_name": m.section.section_name,
                            "branch_name": m.section.branch.name if m.section.branch else "",
                            "sub_section_name": m.sub_section_name or "",
                            "already_combined": m.id in existing_mapping_ids,
                        }
                        for m in items
                    ],
                }
            )

        results.sort(
            key=lambda r: (
                r["session_name"],
                r["programme_name"],
                r["semester"],
                r["subject_code"],
                r["faculty_name"],
            )
        )
        return Response({"count": len(results), "results": results})


class SectionRoomAssignmentViewSet(viewsets.ModelViewSet):
    """Manage preferred Home Classroom (theory) and Home Lab (practical) per section."""

    permission_classes = [IsManagerOrReadOnly]
    queryset = SectionRoomAssignment.objects.select_related(
        "academic_session",
        "section",
        "section__programme",
        "section__branch",
        "preferred_classroom",
        "preferred_lab",
    ).all()
    serializer_class = SectionRoomAssignmentSerializer
    filterset_fields = ["academic_session", "section"]

    @action(detail=False, methods=["get"], url_path="scope")
    def scope(self, request):
        """Return all active sections in scope merged with their saved room assignments."""
        session_id = request.query_params.get("academic_session")
        programme_id = request.query_params.get("programme")
        branch_id = request.query_params.get("branch")
        semester = request.query_params.get("semester")

        if not session_id or not programme_id or not semester:
            return Response({"count": 0, "results": []})

        section_qs = Section.objects.select_related("academic_session", "programme", "branch").filter(
            programme_id=programme_id,
            semester=semester,
        ).filter(Q(student_count__gt=0) | Q(faculty_mappings__isnull=False)).distinct()

        session_name = (
            AcademicSession.objects.filter(pk=session_id).values_list("name", flat=True).first()
        )
        if session_name:
            section_qs = section_qs.filter(academic_session__name__iexact=session_name)
        else:
            section_qs = section_qs.filter(academic_session_id=session_id)

        if branch_id:
            section_qs = section_qs.filter(branch_id=branch_id)

        sections = list(section_qs.order_by("branch__name", "section_name"))
        section_ids = [s.id for s in sections]

        assign_qs = SectionRoomAssignment.objects.select_related(
            "preferred_classroom",
            "preferred_lab",
        ).filter(section_id__in=section_ids)
        if session_name:
            assign_qs = assign_qs.filter(academic_session__name__iexact=session_name)
        else:
            assign_qs = assign_qs.filter(academic_session_id=session_id)

        assign_by_section = {a.section_id: a for a in assign_qs}

        results = []
        for sec in sections:
            assign = assign_by_section.get(sec.id)
            results.append(
                {
                    "assignment_id": assign.id if assign else None,
                    "academic_session": sec.academic_session_id,
                    "section": sec.id,
                    "section_name": sec.section_name,
                    "programme_name": sec.programme.name if sec.programme else "",
                    "branch_name": sec.branch.name if sec.branch else "",
                    "semester": sec.semester,
                    "student_count": sec.student_count,
                    "preferred_classroom": assign.preferred_classroom_id if assign else None,
                    "preferred_classroom_name": assign.preferred_classroom.name if assign and assign.preferred_classroom else None,
                    "preferred_lab": assign.preferred_lab_id if assign else None,
                    "preferred_lab_name": assign.preferred_lab.name if assign and assign.preferred_lab else None,
                }
            )

        return Response({"count": len(results), "results": results})

    @action(detail=False, methods=["post"], url_path="bulk-save")
    def bulk_save(self, request):
        """Upsert or clear SectionRoomAssignment records for a list of sections."""
        items = request.data.get("assignments", [])
        if not isinstance(items, list):
            return Response(
                {"detail": "assignments must be a list."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        saved_count = 0
        cleared_count = 0
        with transaction.atomic():
            for item in items:
                sec_id = item.get("section")
                if not sec_id:
                    continue
                sec = Section.objects.filter(pk=sec_id).first()
                if not sec:
                    continue
                session_id = item.get("academic_session") or sec.academic_session_id
                classroom_id = item.get("preferred_classroom") or None
                lab_id = item.get("preferred_lab") or None

                if not classroom_id and not lab_id:
                    deleted, _ = SectionRoomAssignment.objects.filter(
                        academic_session_id=session_id,
                        section_id=sec_id,
                    ).delete()
                    cleared_count += deleted
                else:
                    SectionRoomAssignment.objects.update_or_create(
                        academic_session_id=session_id,
                        section_id=sec_id,
                        defaults={
                            "preferred_classroom_id": classroom_id,
                            "preferred_lab_id": lab_id,
                        },
                    )
                    saved_count += 1

        return Response({"saved": saved_count, "cleared": cleared_count})


class DashboardStatsAPIView(APIView):
    """Return live database counts and recent sync activity for the dashboard."""

    def get(self, _request):
        recent_syncs = ApiSyncLogSerializer(ApiSyncLog.objects.all()[:5], many=True).data
        return Response(
            {
                "counts": {
                    "schools": School.objects.count(),
                    "programmes": Programme.objects.count(),
                    "branches": Branch.objects.count(),
                    "academic_sessions": AcademicSession.objects.count(),
                    "faculty": Faculty.objects.count(),
                    "sections": Section.objects.count(),
                    "subjects": Subject.objects.count(),
                    "curriculum_schemes": CurriculumScheme.objects.count(),
                    "faculty_mappings": FacultyMapping.objects.count(),
                    "classrooms": Classroom.objects.filter(is_active=True).count(),
                    "timetables": Timetable.objects.count(),
                    "published_timetables": Timetable.objects.filter(
                        status=Timetable.STATUS_PUBLISHED
                    ).count(),
                },
                "recent_syncs": recent_syncs,
            }
        )


class DynamicFilterOptionsAPIView(APIView):
    """Return dependent dropdown options derived exclusively from database Section records."""

    def get(self, request):
        session_id = request.query_params.get("academic_session")
        school_id = request.query_params.get("school")
        programme_id = request.query_params.get("programme")
        branch_id = request.query_params.get("branch")
        batch = (request.query_params.get("batch") or "").strip()
        semester = (request.query_params.get("semester") or "").strip()

        all_sections = Section.objects.all()
        school_ids = (
            all_sections.exclude(school_id__isnull=True)
            .values_list("school_id", flat=True)
            .distinct()
        )
        schools = SchoolSerializer(School.objects.filter(id__in=school_ids), many=True).data

        qs = all_sections.filter(school_id=school_id) if school_id else all_sections
        programme_ids = (
            qs.exclude(programme_id__isnull=True).values_list("programme_id", flat=True).distinct()
        )
        programmes = ProgrammeSerializer(
            Programme.objects.select_related("school").filter(id__in=programme_ids),
            many=True,
        ).data

        branch_qs = qs.filter(programme_id=programme_id) if programme_id else qs
        branch_ids = (
            branch_qs.exclude(branch_id__isnull=True).values_list("branch_id", flat=True).distinct()
        )
        branches = BranchSerializer(
            Branch.objects.select_related("programme").filter(id__in=branch_ids),
            many=True,
        ).data

        batch_qs = branch_qs.filter(branch_id=branch_id) if branch_id else branch_qs
        batches = sorted(
            set(
                batch_qs.exclude(batch__isnull=True)
                .exclude(batch="")
                .values_list("batch", flat=True)
                .distinct()
            )
        )

        import re

        def _ordinal(n: int) -> str:
            if 10 <= (n % 100) <= 20:
                suffix = "th"
            else:
                suffix = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
            return f"{n}{suffix}"

        def _sem_sort_key(label: str) -> tuple[int, str]:
            m = re.search(r"(\d+)", label)
            return (int(m.group(1)) if m else 999, label)

        # When a batch with a year span is selected, strictly derive that batch's
        # own semesters (e.g. 2024-2027 -> 1st..6th, 2024-2028 -> 1st..8th) so
        # semesters from other cohort durations never leak in.
        all_scope_semesters = set(
            batch_qs.exclude(semester="").values_list("semester", flat=True).distinct()
        )
        semester_set: set[str]
        if batch:
            batch_own_semesters = set(
                batch_qs.filter(batch=batch)
                .exclude(semester="")
                .values_list("semester", flat=True)
                .distinct()
            )
            m_span = re.search(r"(\d{4})\s*-\s*(\d{4})", batch)
            duration_years = int(m_span.group(2)) - int(m_span.group(1)) if m_span else 0
            if 1 <= duration_years <= 6:
                uses_year_only = any("year" in s.lower() for s in all_scope_semesters) and not any(
                    "semester" in s.lower() for s in all_scope_semesters
                )
                semester_set = set(batch_own_semesters)
                if uses_year_only:
                    for yr_i in range(1, duration_years + 1):
                        semester_set.add(f"{_ordinal(yr_i)} Year")
                else:
                    for sem_i in range(1, duration_years * 2 + 1):
                        semester_set.add(f"{_ordinal(sem_i)} Semester")
            else:
                semester_set = batch_own_semesters or all_scope_semesters
        else:
            semester_set = all_scope_semesters
        semesters = sorted(semester_set, key=_sem_sort_key)

        # Narrow mapped sessions by selected Batch and Semester;
        # if that exact Batch + Semester has no sections yet, derive the exact
        # cohort session (e.g. batch 2026-2030 + 3rd Sem -> july-december-2027)
        # from AcademicSession before falling back to semester-only mapping.
        session_qs = batch_qs.filter(batch=batch) if batch else batch_qs
        projected_session_objs = []
        if semester:
            sem_session_qs = session_qs.filter(semester=semester)
            if sem_session_qs.exists():
                session_qs = sem_session_qs
            elif batch:
                import re

                m_year = re.search(r"(\d{4})", batch)
                m_sem = re.search(r"(\d+)", semester)
                if m_year and m_sem:
                    start_year = int(m_year.group(1))
                    sem_num = int(m_sem.group(1))
                    if sem_num % 2 == 1:
                        expected_name = f"july-december-{start_year + (sem_num - 1) // 2}"
                    else:
                        expected_name = f"january-june-{start_year + sem_num // 2}"
                    projected_session_objs = list(
                        AcademicSession.objects.filter(name__iexact=expected_name).order_by("name", "id")
                    )
                if not projected_session_objs:
                    session_qs = batch_qs.filter(semester=semester)
            else:
                session_qs = batch_qs.filter(semester=semester)

        if projected_session_objs:
            unique_session_objs = projected_session_objs[:1]
        else:
            session_ids = (
                session_qs.exclude(academic_session_id__isnull=True)
                .values_list("academic_session_id", flat=True)
                .distinct()
            )
            # Deduplicate sessions case-insensitively (e.g. july-december-2026 vs JULY-DECEMBER-2026)
            seen_session_names: set[str] = set()
            unique_session_objs = []
            for sess in AcademicSession.objects.filter(id__in=session_ids).order_by("name", "id"):
                key = sess.name.strip().lower()
                if key not in seen_session_names:
                    seen_session_names.add(key)
                    unique_session_objs.append(sess)
        sessions = AcademicSessionSerializer(unique_session_objs, many=True).data

        return Response(
            {
                "schools": schools,
                "programmes": programmes,
                "branches": branches,
                "batches": batches,
                "sessions": sessions,
                "semesters": semesters,
            }
        )
