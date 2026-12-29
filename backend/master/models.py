"""Centralized database models for the University Timetable Management System."""

from datetime import time

from django.conf import settings
from django.db import models
from django.db.models import Q


class TimestampedModel(models.Model):
    """Abstract base model providing created_at and updated_at timestamps."""

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


# =============================================================================
# A. UNIVERSITY MASTER DATA
# =============================================================================


class School(TimestampedModel):
    """University school imported dynamically from external APIs."""

    source = models.CharField(max_length=50, default="auth")
    external_id = models.BigIntegerField(null=True, blank=True)
    name = models.CharField(max_length=255)
    short_form = models.CharField(max_length=100, blank=True, default="")
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "external_id"],
                condition=Q(external_id__isnull=False),
                name="uniq_school_source_external_id",
            )
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.short_form})" if self.short_form else self.name


class Programme(TimestampedModel):
    """Internal canonical university programme."""

    name = models.CharField(max_length=255)
    short_form = models.CharField(max_length=100, blank=True, default="")
    school = models.ForeignKey(
        School,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="programmes",
    )
    programme_type = models.CharField(max_length=100, blank=True, default="")
    is_legacy = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.short_form})" if self.short_form else self.name


class ExternalProgrammeMapping(TimestampedModel):
    """Source-aware external programme identity mapping across external APIs."""

    SOURCE_AUTH_PROGRAMME = "auth_programme"
    SOURCE_AUTH_LEGACY = "auth_legacy_programme"
    SOURCE_PRABANDH_PROGRAMME = "prabandh_programme"

    SOURCE_CHOICES = [
        (SOURCE_AUTH_PROGRAMME, "Auth Programme"),
        (SOURCE_AUTH_LEGACY, "Auth Legacy Programme"),
        (SOURCE_PRABANDH_PROGRAMME, "Prabandh Programme"),
    ]

    programme = models.ForeignKey(
        Programme,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="external_mappings",
    )
    source = models.CharField(max_length=50, choices=SOURCE_CHOICES)
    external_id = models.BigIntegerField()
    external_name = models.CharField(max_length=255)
    school_external_id = models.BigIntegerField(null=True, blank=True)
    school_name = models.CharField(max_length=255, blank=True, default="")
    branch_name = models.CharField(max_length=255, blank=True, default="")
    is_verified = models.BooleanField(default=False)
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["source", "external_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "external_id"],
                name="uniq_ext_prog_source_external_id",
            )
        ]

    def __str__(self) -> str:
        return f"[{self.source}] {self.external_name} (#{self.external_id})"


class Branch(TimestampedModel):
    """Academic branch associated with a programme."""

    source = models.CharField(max_length=50, default="auth")
    external_id = models.BigIntegerField(null=True, blank=True)
    programme = models.ForeignKey(
        Programme,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="branches",
    )
    name = models.CharField(max_length=255)
    short_form = models.CharField(max_length=100, blank=True, default="")
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        verbose_name_plural = "Branches"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "external_id"],
                condition=Q(external_id__isnull=False),
                name="uniq_branch_source_external_id",
            )
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.short_form})" if self.short_form else self.name


class AcademicSession(TimestampedModel):
    """Academic session received verbatim from external APIs."""

    name = models.CharField(max_length=100, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-name"]

    def __str__(self) -> str:
        return self.name


class Faculty(TimestampedModel):
    """Unique university faculty member identified by nested faculty external ID."""

    external_id = models.BigIntegerField(unique=True)
    name = models.CharField(max_length=255)
    registration_no = models.CharField(max_length=100, blank=True, default="")
    kind = models.CharField(max_length=100, blank=True, default="")
    school = models.ForeignKey(
        School,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="faculty_members",
    )
    external_school_id = models.BigIntegerField(null=True, blank=True)
    external_school_name = models.CharField(max_length=255, blank=True, default="")
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        verbose_name_plural = "Faculty"
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.registration_no})" if self.registration_no else self.name


class Section(TimestampedModel):
    """University section imported primarily from the Sections API."""

    external_id = models.BigIntegerField(unique=True)
    section_name = models.CharField(max_length=100)
    semester = models.CharField(max_length=50)
    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.PROTECT,
        related_name="sections",
    )
    batch = models.CharField(max_length=100, null=True, blank=True)
    academic_year = models.CharField(max_length=100, null=True, blank=True)
    school = models.ForeignKey(
        School,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sections",
    )
    programme = models.ForeignKey(
        Programme,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sections",
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sections",
    )
    external_programme_mapping = models.ForeignKey(
        ExternalProgrammeMapping,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sections",
    )
    enrolled_students = models.IntegerField(default=0)
    student_count = models.IntegerField(default=0)
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["academic_session", "semester", "section_name"]
        indexes = [
            models.Index(fields=["academic_session", "programme", "semester"]),
        ]

    def __str__(self) -> str:
        return f"{self.section_name} | Sem {self.semester} | {self.academic_session}"


class Subject(TimestampedModel):
    """Subject record preserving source-aware identity and exact variants."""

    source = models.CharField(max_length=50)
    external_id = models.BigIntegerField()
    subject_code = models.CharField(max_length=100)
    subject_name = models.CharField(max_length=255)
    subject_type = models.CharField(max_length=100)
    lecture_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    tutorial_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    practical_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    contact_hours = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["subject_code", "subject_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "external_id"],
                name="uniq_subject_source_external_id",
            )
        ]

    def __str__(self) -> str:
        return f"{self.subject_code} - {self.subject_name} [{self.subject_type}]"


class CurriculumScheme(TimestampedModel):
    """Marks, credits, and curriculum metadata from the Curricular Scheme API."""

    external_id = models.BigIntegerField(null=True, blank=True)
    subject = models.ForeignKey(
        Subject,
        on_delete=models.CASCADE,
        related_name="curriculum_schemes",
    )
    external_programme_mapping = models.ForeignKey(
        ExternalProgrammeMapping,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="curriculum_schemes",
    )
    academic_year = models.CharField(max_length=100, blank=True, default="")
    branch_name = models.CharField(max_length=255, blank=True, default="")
    semester = models.CharField(max_length=50, blank=True, default="")
    curriculum_type = models.CharField(max_length=100, blank=True, default="")

    midterm1 = models.IntegerField(null=True, blank=True)
    midterm2 = models.IntegerField(null=True, blank=True)
    class_participation = models.IntegerField(null=True, blank=True)
    endterm_theory = models.IntegerField(null=True, blank=True)
    endterm_practical = models.IntegerField(null=True, blank=True)
    internal_viva = models.IntegerField(null=True, blank=True)
    prograssive = models.IntegerField(null=True, blank=True)

    lecture_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    tutorial_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    practical_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    total_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    total_tutorial_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    total_practical_credits = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    contact_hours = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)

    is_new = models.CharField(max_length=50, null=True, blank=True)
    introduction_year = models.CharField(max_length=50, null=True, blank=True)
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["subject__subject_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["subject", "external_programme_mapping"],
                name="uniq_scheme_subject_ext_prog",
            )
        ]

    def __str__(self) -> str:
        return f"Scheme for {self.subject.subject_code} (Sem {self.semester})"


# =============================================================================
# B. FACULTY AND CURRICULUM RELATIONSHIPS
# =============================================================================


class FacultyMapping(TimestampedModel):
    """Faculty-to-subject-to-section allocation imported from Faculty Mapping API."""

    STATUS_RESOLVED = "resolved"
    STATUS_UNRESOLVED_SECTION = "unresolved_section"
    STATUS_UNRESOLVED_SUBJECT = "unresolved_subject"
    STATUS_UNRESOLVED_OTHER = "unresolved_other"

    RELATIONSHIP_STATUS_CHOICES = [
        (STATUS_RESOLVED, "Resolved"),
        (STATUS_UNRESOLVED_SECTION, "Unresolved Section"),
        (STATUS_UNRESOLVED_SUBJECT, "Unresolved Subject"),
        (STATUS_UNRESOLVED_OTHER, "Unresolved Other"),
    ]

    external_id = models.BigIntegerField(unique=True)
    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.PROTECT,
        related_name="faculty_mappings",
    )
    faculty = models.ForeignKey(
        Faculty,
        on_delete=models.PROTECT,
        related_name="faculty_mappings",
    )
    subject = models.ForeignKey(
        Subject,
        on_delete=models.PROTECT,
        related_name="faculty_mappings",
    )
    school = models.ForeignKey(
        School,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="faculty_mappings",
    )
    external_school_id = models.BigIntegerField(null=True, blank=True)
    external_school_name = models.CharField(max_length=255, blank=True, default="")
    section = models.ForeignKey(
        Section,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="faculty_mappings",
    )
    external_section_id = models.BigIntegerField(null=True, blank=True)
    sub_section_external_id = models.BigIntegerField(null=True, blank=True)
    sub_section_name = models.CharField(max_length=100, null=True, blank=True)
    sub_section_student_count = models.IntegerField(null=True, blank=True)
    student_count = models.IntegerField(default=0)
    relationship_status = models.CharField(
        max_length=30,
        choices=RELATIONSHIP_STATUS_CHOICES,
        default=STATUS_RESOLVED,
    )
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["academic_session", "faculty__name"]
        indexes = [
            models.Index(fields=["academic_session", "faculty"]),
            models.Index(fields=["academic_session", "section"]),
            models.Index(fields=["academic_session", "school"]),
        ]

    def __str__(self) -> str:
        sec_label = self.section.section_name if self.section else f"ExtSec#{self.external_section_id}"
        return f"{self.faculty.name} -> {self.subject.subject_code} ({sec_label})"


# =============================================================================
# C. TIMETABLE INFRASTRUCTURE
# =============================================================================


class Classroom(TimestampedModel):
    """Internal university classroom or laboratory record."""

    ROOM_CLASSROOM = "classroom"
    ROOM_LABORATORY = "laboratory"
    ROOM_SEMINAR_HALL = "seminar_hall"
    ROOM_AUDITORIUM = "auditorium"

    ROOM_TYPE_CHOICES = [
        (ROOM_CLASSROOM, "Classroom"),
        (ROOM_LABORATORY, "Laboratory"),
        (ROOM_SEMINAR_HALL, "Seminar Hall"),
        (ROOM_AUDITORIUM, "Auditorium"),
    ]

    name = models.CharField(max_length=100, unique=True)
    building = models.CharField(max_length=100, blank=True, default="")
    room_type = models.CharField(max_length=30, choices=ROOM_TYPE_CHOICES, default=ROOM_CLASSROOM)
    capacity = models.PositiveIntegerField()
    computer_count = models.PositiveIntegerField(null=True, blank=True)
    equipment = models.JSONField(default=list, blank=True)
    has_ac = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.get_room_type_display()}, cap {self.capacity})"


def default_working_days() -> list[int]:
    """Default Monday-Friday working days (0=Monday .. 4=Friday)."""
    return [0, 1, 2, 3, 4]


class TimetableConfiguration(TimestampedModel):
    """Configurable university scheduling rules stored in the database."""

    school = models.OneToOneField(
        School,
        on_delete=models.CASCADE,
        related_name="configuration",
    )
    name = models.CharField(max_length=100, unique=True)
    working_days = models.JSONField(default=default_working_days)
    day_start_time = models.TimeField(default=time(9, 20))
    day_end_time = models.TimeField(default=time(17, 0))
    period_duration_minutes = models.PositiveIntegerField(default=50)
    lunch_start_time = models.TimeField(default=time(12, 40))
    lunch_end_time = models.TimeField(default=time(13, 40))
    practical_consecutive_periods = models.PositiveSmallIntegerField(default=2)
    max_daily_periods_per_section = models.PositiveSmallIntegerField(default=7)
    max_daily_periods_per_faculty = models.PositiveSmallIntegerField(default=5)
    is_default = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class TimeSlot(models.Model):
    """Teaching or lunch-break time slot belonging to a TimetableConfiguration."""

    DAY_CHOICES = [
        (0, "Monday"),
        (1, "Tuesday"),
        (2, "Wednesday"),
        (3, "Thursday"),
        (4, "Friday"),
        (5, "Saturday"),
        (6, "Sunday"),
    ]

    configuration = models.ForeignKey(
        TimetableConfiguration,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="time_slots",
    )
    day_of_week = models.PositiveSmallIntegerField(choices=DAY_CHOICES)
    slot_number = models.PositiveSmallIntegerField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_lunch_break = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["day_of_week", "slot_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["configuration", "day_of_week", "slot_number"],
                name="uniq_timeslot_config_day_slot",
            )
        ]

    def __str__(self) -> str:
        return f"{self.get_day_of_week_display()} P{self.slot_number} ({self.start_time}-{self.end_time})"


class FacultyAvailability(models.Model):
    """Availability overrides for a faculty member in a given academic session."""

    faculty = models.ForeignKey(
        Faculty,
        on_delete=models.CASCADE,
        related_name="availabilities",
    )
    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.CASCADE,
        related_name="faculty_availabilities",
    )
    day_of_week = models.PositiveSmallIntegerField(choices=TimeSlot.DAY_CHOICES)
    time_slot = models.ForeignKey(
        TimeSlot,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="faculty_availabilities",
    )
    is_available = models.BooleanField(default=True)
    reason = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        verbose_name_plural = "Faculty Availabilities"
        constraints = [
            models.UniqueConstraint(
                fields=["faculty", "academic_session", "day_of_week", "time_slot"],
                name="uniq_faculty_avail_session_day_slot",
            )
        ]

    def __str__(self) -> str:
        state = "Available" if self.is_available else "Unavailable"
        return f"{self.faculty.name} ({state})"


class RoomAvailability(models.Model):
    """Availability overrides for a classroom or laboratory in a given session."""

    classroom = models.ForeignKey(
        Classroom,
        on_delete=models.CASCADE,
        related_name="availabilities",
    )
    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.CASCADE,
        related_name="room_availabilities",
    )
    day_of_week = models.PositiveSmallIntegerField(choices=TimeSlot.DAY_CHOICES)
    time_slot = models.ForeignKey(
        TimeSlot,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="room_availabilities",
    )
    is_available = models.BooleanField(default=True)
    reason = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        verbose_name_plural = "Room Availabilities"
        constraints = [
            models.UniqueConstraint(
                fields=["classroom", "academic_session", "day_of_week", "time_slot"],
                name="uniq_room_avail_session_day_slot",
            )
        ]

    def __str__(self) -> str:
        state = "Available" if self.is_available else "Unavailable"
        return f"{self.classroom.name} ({state})"


# =============================================================================
# D. TIMETABLE MANAGEMENT
# =============================================================================


class SubjectRequirement(TimestampedModel):
    """Weekly theory, tutorial, and practical period requirements for a subject."""

    subject = models.ForeignKey(
        Subject,
        on_delete=models.CASCADE,
        related_name="requirements",
    )
    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="subject_requirements",
    )
    programme = models.ForeignKey(
        Programme,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="subject_requirements",
    )
    semester = models.CharField(max_length=50, blank=True, default="")
    theory_periods_per_week = models.PositiveSmallIntegerField(default=0)
    tutorial_periods_per_week = models.PositiveSmallIntegerField(default=0)
    practical_sessions_per_week = models.PositiveSmallIntegerField(default=0)
    practical_consecutive_periods = models.PositiveSmallIntegerField(default=2)
    requires_lab = models.BooleanField(default=False)
    is_admin_override = models.BooleanField(default=False)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_subject_requirements",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["subject", "academic_session", "programme", "semester"],
                name="uniq_subj_req_session_prog_sem",
            )
        ]

    def __str__(self) -> str:
        return f"{self.subject.subject_code} (T:{self.theory_periods_per_week}, P:{self.practical_sessions_per_week})"


class CombinedClassGroup(TimestampedModel):
    """Links two or more FacultyMappings (same teacher & subject across different sections) to be scheduled together."""

    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.CASCADE,
        related_name="combined_class_groups",
    )
    programme = models.ForeignKey(
        Programme,
        on_delete=models.CASCADE,
        related_name="combined_class_groups",
    )
    semester = models.CharField(max_length=50)
    faculty = models.ForeignKey(
        Faculty,
        on_delete=models.CASCADE,
        related_name="combined_class_groups",
    )
    subject = models.ForeignKey(
        Subject,
        on_delete=models.CASCADE,
        related_name="combined_class_groups",
    )
    mappings = models.ManyToManyField(
        FacultyMapping,
        related_name="combined_groups",
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Combined: {self.subject.subject_code} - {self.faculty.name} ({self.semester})"


class SectionRoomAssignment(TimestampedModel):
    """Optional preferred home classroom (theory) and home lab (practical) per section and session."""

    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.CASCADE,
        related_name="section_room_assignments",
    )
    section = models.ForeignKey(
        Section,
        on_delete=models.CASCADE,
        related_name="room_assignments",
    )
    preferred_classroom = models.ForeignKey(
        Classroom,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="preferred_for_theory_sections",
    )
    preferred_lab = models.ForeignKey(
        Classroom,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="preferred_for_lab_sections",
    )

    class Meta:
        ordering = ["section__section_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["academic_session", "section"],
                name="uniq_section_room_session_section",
            )
        ]

    def __str__(self) -> str:
        return f"{self.section.section_name} -> Theory: {self.preferred_classroom}, Lab: {self.preferred_lab}"


class Timetable(TimestampedModel):
    """Versioned timetable for a Programme + Semester + AcademicSession."""

    STATUS_DRAFT = "draft"
    STATUS_GENERATED = "generated"
    STATUS_REVIEWED = "reviewed"
    STATUS_PUBLISHED = "published"
    STATUS_REVISED = "revised"
    STATUS_ARCHIVED = "archived"

    STATUS_CHOICES = [
        (STATUS_DRAFT, "Draft"),
        (STATUS_GENERATED, "Generated"),
        (STATUS_REVIEWED, "Reviewed"),
        (STATUS_PUBLISHED, "Published"),
        (STATUS_REVISED, "Revised"),
        (STATUS_ARCHIVED, "Archived"),
    ]

    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.PROTECT,
        related_name="timetables",
    )
    programme = models.ForeignKey(
        Programme,
        on_delete=models.PROTECT,
        related_name="timetables",
    )
    semester = models.CharField(max_length=50)
    configuration = models.ForeignKey(
        TimetableConfiguration,
        on_delete=models.PROTECT,
        related_name="timetables",
    )
    version = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    is_valid = models.BooleanField(default=False)
    validation_summary = models.JSONField(default=dict, blank=True)
    parent_version = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="child_versions",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_timetables",
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_timetables",
    )
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="published_timetables",
    )
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["academic_session", "programme", "semester", "version"],
                name="uniq_timetable_session_prog_sem_ver",
            )
        ]

    def __str__(self) -> str:
        return f"{self.programme} Sem {self.semester} ({self.academic_session}) v{self.version} [{self.status}]"


class TimetableEntry(TimestampedModel):
    """Individual scheduled class period within a Timetable."""

    SESSION_THEORY = "theory"
    SESSION_PRACTICAL = "practical"
    SESSION_TUTORIAL = "tutorial"

    SESSION_TYPE_CHOICES = [
        (SESSION_THEORY, "Theory"),
        (SESSION_PRACTICAL, "Practical"),
        (SESSION_TUTORIAL, "Tutorial"),
    ]

    timetable = models.ForeignKey(
        Timetable,
        on_delete=models.CASCADE,
        related_name="entries",
    )
    section = models.ForeignKey(
        Section,
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    subject = models.ForeignKey(
        Subject,
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    faculty = models.ForeignKey(
        Faculty,
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    faculty_mapping = models.ForeignKey(
        FacultyMapping,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timetable_entries",
    )
    classroom = models.ForeignKey(
        Classroom,
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    time_slot = models.ForeignKey(
        TimeSlot,
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    session_type = models.CharField(
        max_length=20,
        choices=SESSION_TYPE_CHOICES,
        default=SESSION_THEORY,
    )
    is_practical_block = models.BooleanField(default=False)
    block_group_id = models.UUIDField(null=True, blank=True)
    combined_group = models.ForeignKey(
        CombinedClassGroup,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timetable_entries",
    )
    sub_section_name = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        verbose_name_plural = "Timetable Entries"
        ordering = ["time_slot__day_of_week", "time_slot__slot_number", "section__section_name"]
        indexes = [
            models.Index(fields=["timetable", "section", "time_slot"]),
            models.Index(fields=["faculty", "time_slot"]),
            models.Index(fields=["classroom", "time_slot"]),
        ]

    def __str__(self) -> str:
        return f"{self.section.section_name} | {self.subject.subject_code} | {self.time_slot}"


class TimetableGenerationRun(models.Model):
    """Execution record for an automated timetable generation attempt."""

    STATUS_STARTED = "started"
    STATUS_COMPLETED = "completed"
    STATUS_FAILED = "failed"
    STATUS_PARTIAL = "partial"

    STATUS_CHOICES = [
        (STATUS_STARTED, "Started"),
        (STATUS_COMPLETED, "Completed"),
        (STATUS_FAILED, "Failed"),
        (STATUS_PARTIAL, "Partial"),
    ]

    timetable = models.ForeignKey(
        Timetable,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="generation_runs",
    )
    academic_session = models.ForeignKey(
        AcademicSession,
        on_delete=models.PROTECT,
        related_name="generation_runs",
    )
    programme = models.ForeignKey(
        Programme,
        on_delete=models.PROTECT,
        related_name="generation_runs",
    )
    semester = models.CharField(max_length=50)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_STARTED)
    total_required_sessions = models.IntegerField(default=0)
    scheduled_sessions = models.IntegerField(default=0)
    clash_count = models.IntegerField(default=0)
    report = models.JSONField(default=dict, blank=True)
    triggered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timetable_generation_runs",
    )
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self) -> str:
        return f"GenRun #{self.id} ({self.programme} Sem {self.semester}) [{self.status}]"


class TimetableChangeLog(models.Model):
    """Audit log recording timetable modifications and workflow transitions."""

    timetable = models.ForeignKey(
        Timetable,
        on_delete=models.CASCADE,
        related_name="change_logs",
    )
    action = models.CharField(max_length=50)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="timetable_change_logs",
    )
    description = models.TextField()
    previous_data = models.JSONField(default=dict, blank=True)
    new_data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Timetable #{self.timetable_id} - {self.action}"


# =============================================================================
# E. API SYNCHRONIZATION
# =============================================================================


class ApiSyncLog(models.Model):
    """Synchronization execution log for external university APIs."""

    SOURCE_SECTIONS = "sections"
    SOURCE_CURRICULUM_SCHEME = "curriculum_scheme"
    SOURCE_FACULTY_MAPPINGS = "faculty_mappings"
    SOURCE_ALL = "all"

    API_SOURCE_CHOICES = [
        (SOURCE_SECTIONS, "Sections API"),
        (SOURCE_CURRICULUM_SCHEME, "Curricular Scheme API"),
        (SOURCE_FACULTY_MAPPINGS, "Faculty Mappings API"),
        (SOURCE_ALL, "All APIs"),
    ]

    STATUS_RUNNING = "running"
    STATUS_SUCCESS = "success"
    STATUS_PARTIAL = "partial"
    STATUS_FAILED = "failed"

    STATUS_CHOICES = [
        (STATUS_RUNNING, "Running"),
        (STATUS_SUCCESS, "Success"),
        (STATUS_PARTIAL, "Partial"),
        (STATUS_FAILED, "Failed"),
    ]

    api_source = models.CharField(max_length=50, choices=API_SOURCE_CHOICES)
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_RUNNING)
    total_fetched = models.IntegerField(default=0)
    created_count = models.IntegerField(default=0)
    updated_count = models.IntegerField(default=0)
    skipped_count = models.IntegerField(default=0)
    failed_count = models.IntegerField(default=0)
    unresolved_count = models.IntegerField(default=0)
    error_details = models.JSONField(default=list, blank=True)
    triggered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="api_sync_logs",
    )

    class Meta:
        ordering = ["-started_at"]

    def __str__(self) -> str:
        return f"[{self.api_source}] {self.status} ({self.started_at:%Y-%m-%d %H:%M})"
