"""DRF serializers for Timetable versions, entries, generation runs, and change logs."""

from rest_framework import serializers

from master.models import (
    Timetable,
    TimetableChangeLog,
    TimetableEntry,
    TimetableGenerationRun,
)


class TimetableSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    programme_name = serializers.CharField(source="programme.name", read_only=True)
    school_id = serializers.IntegerField(source="programme.school_id", read_only=True, default=None)
    configuration_name = serializers.CharField(source="configuration.name", read_only=True)
    entry_count = serializers.IntegerField(source="entries.count", read_only=True)

    class Meta:
        model = Timetable
        fields = [
            "id",
            "academic_session",
            "session_name",
            "programme",
            "programme_name",
            "school_id",
            "semester",
            "configuration",
            "configuration_name",
            "version",
            "status",
            "is_valid",
            "validation_summary",
            "parent_version",
            "entry_count",
            "published_at",
            "created_at",
            "updated_at",
        ]


class TimetableEntrySerializer(serializers.ModelSerializer):
    section_name = serializers.CharField(source="section.section_name", read_only=True)
    branch_name = serializers.SerializerMethodField()
    subject_code = serializers.CharField(source="subject.subject_code", read_only=True)
    subject_name = serializers.CharField(source="subject.subject_name", read_only=True)
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)
    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    classroom_type = serializers.CharField(source="classroom.room_type", read_only=True)
    day_of_week = serializers.IntegerField(source="time_slot.day_of_week", read_only=True)
    day_name = serializers.CharField(source="time_slot.get_day_of_week_display", read_only=True)
    slot_number = serializers.IntegerField(source="time_slot.slot_number", read_only=True)
    start_time = serializers.TimeField(source="time_slot.start_time", read_only=True)
    end_time = serializers.TimeField(source="time_slot.end_time", read_only=True)

    class Meta:
        model = TimetableEntry
        fields = [
            "id",
            "timetable",
            "section",
            "section_name",
            "branch_name",
            "subject",
            "subject_code",
            "subject_name",
            "faculty",
            "faculty_name",
            "classroom",
            "classroom_name",
            "classroom_type",
            "time_slot",
            "day_of_week",
            "day_name",
            "slot_number",
            "start_time",
            "end_time",
            "session_type",
            "is_practical_block",
            "block_group_id",
            "sub_section_name",
        ]

    def get_branch_name(self, obj) -> str:
        return obj.section.branch.name if obj.section and obj.section.branch else ""


class TimetableGenerationRunSerializer(serializers.ModelSerializer):
    session_name = serializers.CharField(source="academic_session.name", read_only=True)
    programme_name = serializers.CharField(source="programme.name", read_only=True)

    class Meta:
        model = TimetableGenerationRun
        fields = [
            "id",
            "timetable",
            "academic_session",
            "session_name",
            "programme",
            "programme_name",
            "semester",
            "status",
            "total_required_sessions",
            "scheduled_sessions",
            "clash_count",
            "report",
            "started_at",
            "completed_at",
        ]


class TimetableChangeLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True, default=None)

    class Meta:
        model = TimetableChangeLog
        fields = [
            "id",
            "timetable",
            "action",
            "actor",
            "actor_username",
            "description",
            "previous_data",
            "new_data",
            "created_at",
        ]

