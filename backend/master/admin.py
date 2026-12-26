"""Django Admin configuration for centralized master and timetable models."""

from django.contrib import admin

from .models import (
    AcademicSession,
    ApiSyncLog,
    Branch,
    Classroom,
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
    Timetable,
    TimetableChangeLog,
    TimetableConfiguration,
    TimetableEntry,
    TimetableGenerationRun,
)


class ImportedMasterAdmin(admin.ModelAdmin):
    """Base admin protecting external API source fields from accidental edits."""

    readonly_fields = ("external_id", "raw_data", "created_at", "updated_at")


@admin.register(School)
class SchoolAdmin(ImportedMasterAdmin):
    list_display = ("name", "short_form", "source", "external_id")
    search_fields = ("name", "short_form")
    list_filter = ("source",)
    readonly_fields = ("source", "external_id", "raw_data", "created_at", "updated_at")


@admin.register(Programme)
class ProgrammeAdmin(admin.ModelAdmin):
    list_display = ("name", "short_form", "school", "programme_type", "is_legacy", "is_active")
    search_fields = ("name", "short_form")
    list_filter = ("is_legacy", "is_active", "school")


@admin.register(ExternalProgrammeMapping)
class ExternalProgrammeMappingAdmin(admin.ModelAdmin):
    list_display = ("external_name", "source", "external_id", "programme", "is_verified")
    search_fields = ("external_name", "school_name", "branch_name")
    list_filter = ("source", "is_verified")
    readonly_fields = ("source", "external_id", "raw_data", "created_at", "updated_at")


@admin.register(Branch)
class BranchAdmin(ImportedMasterAdmin):
    list_display = ("name", "short_form", "programme", "source", "external_id")
    search_fields = ("name", "short_form")
    list_filter = ("source",)
    readonly_fields = ("source", "external_id", "raw_data", "created_at", "updated_at")


@admin.register(AcademicSession)
class AcademicSessionAdmin(admin.ModelAdmin):
    list_display = ("name", "is_active", "created_at")
    search_fields = ("name",)
    list_filter = ("is_active",)


@admin.register(Faculty)
class FacultyAdmin(ImportedMasterAdmin):
    list_display = ("name", "registration_no", "kind", "school", "external_id")
    search_fields = ("name", "registration_no")
    list_filter = ("kind", "school")


@admin.register(Section)
class SectionAdmin(ImportedMasterAdmin):
    list_display = (
        "section_name",
        "semester",
        "academic_session",
        "programme",
        "student_count",
        "external_id",
    )
    search_fields = ("section_name", "batch")
    list_filter = ("academic_session", "semester", "school")


@admin.register(Subject)
class SubjectAdmin(ImportedMasterAdmin):
    list_display = ("subject_code", "subject_name", "subject_type", "source", "external_id")
    search_fields = ("subject_code", "subject_name")
    list_filter = ("source", "subject_type")
    readonly_fields = ("source", "external_id", "raw_data", "created_at", "updated_at")


@admin.register(CurriculumScheme)
class CurriculumSchemeAdmin(ImportedMasterAdmin):
    list_display = (
        "subject",
        "semester",
        "academic_year",
        "total_credits",
        "contact_hours",
        "external_id",
    )
    search_fields = ("subject__subject_code", "subject__subject_name", "branch_name")
    list_filter = ("semester", "curriculum_type")


@admin.register(FacultyMapping)
class FacultyMappingAdmin(ImportedMasterAdmin):
    list_display = (
        "faculty",
        "subject",
        "school",
        "section",
        "academic_session",
        "sub_section_name",
        "relationship_status",
    )
    search_fields = ("faculty__name", "subject__subject_code", "section__section_name", "school__name")
    list_filter = ("academic_session", "school", "relationship_status")


@admin.register(Classroom)
class ClassroomAdmin(admin.ModelAdmin):
    list_display = ("name", "building", "room_type", "capacity", "is_active")
    search_fields = ("name", "building")
    list_filter = ("room_type", "is_active")


@admin.register(TimetableConfiguration)
class TimetableConfigurationAdmin(admin.ModelAdmin):
    list_display = (
        "school",
        "name",
        "day_start_time",
        "day_end_time",
        "period_duration_minutes",
        "lunch_start_time",
        "lunch_end_time",
        "is_default",
    )
    list_filter = ("school", "is_default")


@admin.register(TimeSlot)
class TimeSlotAdmin(admin.ModelAdmin):
    list_display = ("configuration", "day_of_week", "slot_number", "start_time", "end_time", "is_lunch_break")
    list_filter = ("configuration", "day_of_week", "is_lunch_break", "is_active")


@admin.register(FacultyAvailability)
class FacultyAvailabilityAdmin(admin.ModelAdmin):
    list_display = ("faculty", "academic_session", "day_of_week", "time_slot", "is_available")
    list_filter = ("academic_session", "day_of_week", "is_available")
    search_fields = ("faculty__name",)


@admin.register(RoomAvailability)
class RoomAvailabilityAdmin(admin.ModelAdmin):
    list_display = ("classroom", "academic_session", "day_of_week", "time_slot", "is_available")
    list_filter = ("academic_session", "day_of_week", "is_available")
    search_fields = ("classroom__name",)


@admin.register(SubjectRequirement)
class SubjectRequirementAdmin(admin.ModelAdmin):
    list_display = (
        "subject",
        "programme",
        "semester",
        "theory_periods_per_week",
        "tutorial_periods_per_week",
        "practical_sessions_per_week",
        "requires_lab",
    )
    search_fields = ("subject__subject_code", "subject__subject_name")
    list_filter = ("requires_lab", "is_admin_override", "academic_session")


@admin.register(Timetable)
class TimetableAdmin(admin.ModelAdmin):
    list_display = ("programme", "semester", "academic_session", "version", "status", "is_valid")
    list_filter = ("academic_session", "status", "is_valid")
    search_fields = ("programme__name",)


@admin.register(TimetableEntry)
class TimetableEntryAdmin(admin.ModelAdmin):
    list_display = ("timetable", "section", "subject", "faculty", "classroom", "time_slot", "session_type")
    list_filter = ("timetable", "session_type", "is_practical_block")
    search_fields = ("section__section_name", "subject__subject_code", "faculty__name")


@admin.register(TimetableGenerationRun)
class TimetableGenerationRunAdmin(admin.ModelAdmin):
    list_display = ("id", "programme", "semester", "academic_session", "status", "clash_count", "started_at")
    list_filter = ("status", "academic_session")
    readonly_fields = ("started_at", "completed_at")


@admin.register(TimetableChangeLog)
class TimetableChangeLogAdmin(admin.ModelAdmin):
    list_display = ("timetable", "action", "actor", "created_at")
    list_filter = ("action",)
    readonly_fields = ("created_at",)


@admin.register(ApiSyncLog)
class ApiSyncLogAdmin(admin.ModelAdmin):
    list_display = (
        "api_source",
        "status",
        "total_fetched",
        "created_count",
        "updated_count",
        "failed_count",
        "unresolved_count",
        "started_at",
    )
    list_filter = ("api_source", "status")
    readonly_fields = ("started_at", "completed_at")
