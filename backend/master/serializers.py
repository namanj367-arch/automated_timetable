"""DRF serializers for master data, internal infrastructure, and sync logs."""

from rest_framework import serializers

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
    Subject,
    SubjectRequirement,
    TimeSlot,
    TimetableConfiguration,
)


class SchoolSerializer(serializers.ModelSerializer):
    class Meta:
        model = School
        fields = ["id", "source", "external_id", "name", "short_form", "created_at", "updated_at"]


class SchoolDetailSerializer(SchoolSerializer):
    class Meta(SchoolSerializer.Meta):
        fields = SchoolSerializer.Meta.fields + ["raw_data"]


class ProgrammeSerializer(serializers.ModelSerializer):
    school_name = serializers.CharField(source="school.name", read_only=True, default=None)

    class Meta:
        model = Programme
        fields = [
            "id",
            "name",
            "short_form",
            "school",
            "school_name",
            "programme_type",
            "is_legacy",
            "is_active",
            "created_at",
            "updated_at",
        ]


class ExternalProgrammeMappingSerializer(serializers.ModelSerializer):
    programme_name = serializers.CharField(source="programme.name", read_only=True, default=None)

    class Meta:
        model = ExternalProgrammeMapping
        fields = [
            "id",
            "programme",
            "programme_name",
            "source",
            "external_id",
            "external_name",
            "school_external_id",
            "school_name",
            "branch_name",
            "is_verified",
        ]


class BranchSerializer(serializers.ModelSerializer):
    programme_name = serializers.CharField(source="programme.name", read_only=True, default=None)

    class Meta:
        model = Branch
        fields = [
            "id",
            "source",
            "external_id",
            "programme",
            "programme_name",
            "name",
            "short_form",
        ]


class AcademicSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicSession
        fields = ["id", "name", "is_active", "created_at", "updated_at"]


class FacultySerializer(serializers.ModelSerializer):
    school_name = serializers.CharField(source="school.name", read_only=True, default=None)
    teaching_schools = serializers.SerializerMethodField()

    class Meta:
        model = Faculty
        fields = [
            "id",
            "external_id",
            "name",
            "registration_no",
            "kind",
            "school",
            "school_name",
            "external_school_id",
            "external_school_name",
            "teaching_schools",
        ]

    def get_teaching_schools(self, obj: Faculty) -> list[dict]:
        seen: dict[int, dict] = {}
        for mapping in obj.faculty_mappings.all():
            if mapping.school_id and mapping.school_id not in seen:
                seen[mapping.school_id] = {
                    "id": mapping.school_id,
                    "name": mapping.school.name,
                    "short_form": mapping.school.short_form,
                }
        return sorted(seen.values(), key=lambda s: s["name"])


class FacultyDetailSerializer(FacultySerializer):
    class Meta(FacultySerializer.Meta):
        fields = FacultySerializer.Meta.fields + ["raw_data", "created_at", "updated_at"]


class SectionSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    school_name = serializers.CharField(source="school.name", read_only=True, default=None)
    programme_name = serializers.CharField(source="programme.name", read_only=True, default=None)
    branch_name = serializers.CharField(source="branch.name", read_only=True, default=None)

    class Meta:
        model = Section
        fields = [
            "id",
            "external_id",
            "section_name",
            "semester",
            "academic_session",
            "session_name",
            "batch",
            "academic_year",
            "school",
            "school_name",
            "programme",
            "programme_name",
            "branch",
            "branch_name",
            "enrolled_students",
            "student_count",
        ]


class SectionDetailSerializer(SectionSerializer):
    class Meta(SectionSerializer.Meta):
        fields = SectionSerializer.Meta.fields + ["raw_data", "created_at", "updated_at"]


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = [
            "id",
            "source",
            "external_id",
            "subject_code",
            "subject_name",
            "subject_type",
            "lecture_credits",
            "tutorial_credits",
            "practical_credits",
            "contact_hours",
        ]


class SubjectDetailSerializer(SubjectSerializer):
    class Meta(SubjectSerializer.Meta):
        fields = SubjectSerializer.Meta.fields + ["raw_data", "created_at", "updated_at"]


class CurriculumSchemeSerializer(serializers.ModelSerializer):
    subject_code = serializers.CharField(source="subject.subject_code", read_only=True)
    subject_name = serializers.CharField(source="subject.subject_name", read_only=True)
    subject_type = serializers.CharField(source="subject.subject_type", read_only=True)
    programme_name = serializers.CharField(
        source="external_programme_mapping.external_name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = CurriculumScheme
        fields = [
            "id",
            "external_id",
            "subject",
            "subject_code",
            "subject_name",
            "subject_type",
            "external_programme_mapping",
            "programme_name",
            "academic_year",
            "branch_name",
            "semester",
            "curriculum_type",
            "midterm1",
            "midterm2",
            "class_participation",
            "endterm_theory",
            "endterm_practical",
            "internal_viva",
            "prograssive",
            "lecture_credits",
            "tutorial_credits",
            "practical_credits",
            "total_credits",
            "total_tutorial_credits",
            "total_practical_credits",
            "contact_hours",
            "is_new",
            "introduction_year",
        ]


class CurriculumSchemeDetailSerializer(CurriculumSchemeSerializer):
    class Meta(CurriculumSchemeSerializer.Meta):
        fields = CurriculumSchemeSerializer.Meta.fields + ["raw_data", "created_at", "updated_at"]


class FacultyMappingSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)
    faculty_registration_no = serializers.CharField(source="faculty.registration_no", read_only=True)
    subject_code = serializers.CharField(source="subject.subject_code", read_only=True)
    subject_name = serializers.CharField(source="subject.subject_name", read_only=True)
    subject_type = serializers.CharField(source="subject.subject_type", read_only=True)
    school_name = serializers.CharField(source="school.name", read_only=True, default=None)
    school_short_form = serializers.CharField(source="school.short_form", read_only=True, default="")
    section_name = serializers.CharField(source="section.section_name", read_only=True, default=None)
    semester = serializers.CharField(source="section.semester", read_only=True, default=None)

    class Meta:
        model = FacultyMapping
        fields = [
            "id",
            "external_id",
            "academic_session",
            "session_name",
            "faculty",
            "faculty_name",
            "faculty_registration_no",
            "subject",
            "subject_code",
            "subject_name",
            "subject_type",
            "school",
            "school_name",
            "school_short_form",
            "external_school_id",
            "external_school_name",
            "section",
            "section_name",
            "semester",
            "external_section_id",
            "sub_section_external_id",
            "sub_section_name",
            "sub_section_student_count",
            "student_count",
            "relationship_status",
        ]


class FacultyMappingDetailSerializer(FacultyMappingSerializer):
    class Meta(FacultyMappingSerializer.Meta):
        fields = FacultyMappingSerializer.Meta.fields + ["raw_data", "created_at", "updated_at"]


class ClassroomSerializer(serializers.ModelSerializer):
    room_type_display = serializers.CharField(source="get_room_type_display", read_only=True)

    class Meta:
        model = Classroom
        fields = [
            "id",
            "name",
            "building",
            "room_type",
            "room_type_display",
            "capacity",
            "computer_count",
            "equipment",
            "has_ac",
            "is_active",
            "created_at",
            "updated_at",
        ]


class TimetableConfigurationSerializer(serializers.ModelSerializer):
    school_name = serializers.CharField(source="school.name", read_only=True)
    school_short_form = serializers.CharField(source="school.short_form", read_only=True)

    class Meta:
        model = TimetableConfiguration
        fields = [
            "id",
            "school",
            "school_name",
            "school_short_form",
            "name",
            "working_days",
            "day_start_time",
            "day_end_time",
            "period_duration_minutes",
            "lunch_start_time",
            "lunch_end_time",
            "practical_consecutive_periods",
            "max_daily_periods_per_section",
            "max_daily_periods_per_faculty",
            "is_default",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        day_start = attrs.get("day_start_time") or getattr(self.instance, "day_start_time", None)
        day_end = attrs.get("day_end_time") or getattr(self.instance, "day_end_time", None)
        lunch_start = attrs.get("lunch_start_time") or getattr(self.instance, "lunch_start_time", None)
        lunch_end = attrs.get("lunch_end_time") or getattr(self.instance, "lunch_end_time", None)
        if day_start and day_end and day_start >= day_end:
            raise serializers.ValidationError("day_start_time must be earlier than day_end_time.")
        if lunch_start and lunch_end and lunch_start >= lunch_end:
            raise serializers.ValidationError("lunch_start_time must be earlier than lunch_end_time.")
        if day_start and lunch_start and lunch_start < day_start:
            raise serializers.ValidationError("lunch_start_time must not be earlier than day_start_time.")
        if day_end and lunch_end and lunch_end > day_end:
            raise serializers.ValidationError("lunch_end_time must not be later than day_end_time.")
        return attrs


class TimeSlotSerializer(serializers.ModelSerializer):
    day_name = serializers.CharField(source="get_day_of_week_display", read_only=True)

    class Meta:
        model = TimeSlot
        fields = [
            "id",
            "configuration",
            "day_of_week",
            "day_name",
            "slot_number",
            "start_time",
            "end_time",
            "is_lunch_break",
            "is_active",
        ]

    def validate(self, attrs):
        start = attrs.get("start_time") or getattr(self.instance, "start_time", None)
        end = attrs.get("end_time") or getattr(self.instance, "end_time", None)
        if start and end and start >= end:
            raise serializers.ValidationError("start_time must be earlier than end_time.")
        return attrs


class FacultyAvailabilitySerializer(serializers.ModelSerializer):
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    day_name = serializers.CharField(source="get_day_of_week_display", read_only=True)
    slot_label = serializers.SerializerMethodField()

    class Meta:
        model = FacultyAvailability
        fields = [
            "id",
            "faculty",
            "faculty_name",
            "academic_session",
            "session_name",
            "day_of_week",
            "day_name",
            "time_slot",
            "slot_label",
            "is_available",
            "reason",
        ]

    def get_slot_label(self, obj: FacultyAvailability) -> str:
        if obj.time_slot is None:
            return "Whole Day"
        s = obj.time_slot
        return f"P{s.slot_number} ({s.start_time.strftime('%H:%M')}–{s.end_time.strftime('%H:%M')})"


class RoomAvailabilitySerializer(serializers.ModelSerializer):
    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    day_name = serializers.CharField(source="get_day_of_week_display", read_only=True)

    class Meta:
        model = RoomAvailability
        fields = [
            "id",
            "classroom",
            "classroom_name",
            "academic_session",
            "session_name",
            "day_of_week",
            "day_name",
            "time_slot",
            "is_available",
            "reason",
        ]


class SubjectRequirementSerializer(serializers.ModelSerializer):
    subject_code = serializers.CharField(source="subject.subject_code", read_only=True)
    subject_name = serializers.CharField(source="subject.subject_name", read_only=True)
    subject_type = serializers.CharField(source="subject.subject_type", read_only=True)

    class Meta:
        model = SubjectRequirement
        fields = [
            "id",
            "subject",
            "subject_code",
            "subject_name",
            "subject_type",
            "academic_session",
            "programme",
            "semester",
            "theory_periods_per_week",
            "tutorial_periods_per_week",
            "practical_sessions_per_week",
            "practical_consecutive_periods",
            "requires_lab",
            "is_admin_override",
            "updated_at",
        ]


class CombinedClassGroupSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    programme_name = serializers.CharField(source="programme.name", read_only=True)
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)
    subject_code = serializers.CharField(source="subject.subject_code", read_only=True)
    subject_name = serializers.CharField(source="subject.subject_name", read_only=True)
    section_names = serializers.SerializerMethodField()
    mapping_ids = serializers.PrimaryKeyRelatedField(
        source="mappings",
        many=True,
        queryset=FacultyMapping.objects.select_related("section", "faculty", "subject").all(),
    )

    class Meta:
        model = CombinedClassGroup
        fields = [
            "id",
            "academic_session",
            "session_name",
            "programme",
            "programme_name",
            "semester",
            "faculty",
            "faculty_name",
            "subject",
            "subject_code",
            "subject_name",
            "mapping_ids",
            "section_names",
            "is_active",
            "created_at",
        ]

    def get_section_names(self, obj: CombinedClassGroup) -> list[str]:
        return [
            m.section.section_name
            for m in obj.mappings.select_related("section").all()
            if m.section
        ]

    def validate(self, attrs):
        mappings = attrs.get("mappings", [])
        faculty = attrs.get("faculty")
        if len(mappings) < 2:
            raise serializers.ValidationError("Select at least 2 classes/sections to combine.")
        semesters = set()
        for m in mappings:
            if faculty and m.faculty_id != faculty.id:
                raise serializers.ValidationError("All selected mappings must belong to the same faculty.")
            if m.section and m.section.semester:
                semesters.add(m.section.semester.strip().lower())
        if len(semesters) > 1:
            raise serializers.ValidationError(
                "All selected classes must belong to the same semester. Different programmes are allowed, but different semesters cannot be combined."
            )
        return attrs


class SectionRoomAssignmentSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    section_name = serializers.CharField(source="section.section_name", read_only=True)
    preferred_classroom_name = serializers.CharField(
        source="preferred_classroom.name", read_only=True, default=None
    )
    preferred_lab_name = serializers.CharField(
        source="preferred_lab.name", read_only=True, default=None
    )

    class Meta:
        from .models import SectionRoomAssignment

        model = SectionRoomAssignment
        fields = [
            "id",
            "academic_session",
            "session_name",
            "section",
            "section_name",
            "preferred_classroom",
            "preferred_classroom_name",
            "preferred_lab",
            "preferred_lab_name",
            "updated_at",
        ]


class ApiSyncLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApiSyncLog
        fields = [
            "id",
            "api_source",
            "started_at",
            "completed_at",
            "status",
            "total_fetched",
            "created_count",
            "updated_count",
            "skipped_count",
            "failed_count",
            "unresolved_count",
            "error_details",
        ]

