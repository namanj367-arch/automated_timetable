"""Scheduling infrastructure services: TimeSlot generation and SubjectRequirement initialization."""

from datetime import date, datetime, time, timedelta

from django.db import transaction

from master.models import (
    AcademicSession,
    FacultyMapping,
    Programme,
    SubjectRequirement,
    TimeSlot,
    Timetable,
    TimetableConfiguration,
    TimetableGenerationRun,
)


def _add_minutes(t: time, minutes: int) -> time:
    dt = datetime.combine(date(2000, 1, 1), t) + timedelta(minutes=minutes)
    return dt.time()


def _parse_time_str(value: str | time) -> time:
    if isinstance(value, time):
        return value
    parts = [int(p) for p in str(value).strip().split(":")]
    return time(parts[0], parts[1], parts[2] if len(parts) > 2 else 0)


@transaction.atomic
def generate_time_slots_for_configuration(
    config: TimetableConfiguration,
    day_start: str | time = time(9, 20),
    day_end: str | time = time(17, 0),
    overwrite: bool = False,
) -> list[TimeSlot]:
    """Generate teaching and lunch-break TimeSlots for every working day in a configuration."""
    start_t = _parse_time_str(day_start)
    end_t = _parse_time_str(day_end)
    if start_t >= end_t:
        raise ValueError("day_start must be earlier than day_end.")

    if overwrite:
        TimeSlot.objects.filter(configuration=config).delete()

    working_days = config.working_days or [0, 1, 2, 3, 4]
    period_mins = config.period_duration_minutes
    lunch_start = config.lunch_start_time
    lunch_end = config.lunch_end_time

    created_or_existing: list[TimeSlot] = []

    for day in working_days:
        day_int = int(day)
        cursor = start_t
        slot_num = 1
        lunch_inserted = False

        while cursor < end_t:

            # Insert lunch break when cursor reaches lunch window
            if not lunch_inserted and cursor >= lunch_start and cursor < lunch_end:
                slot, _ = TimeSlot.objects.update_or_create(
                    configuration=config,
                    day_of_week=day_int,
                    slot_number=slot_num,
                    defaults={
                        "start_time": lunch_start,
                        "end_time": lunch_end,
                        "is_lunch_break": True,
                        "is_active": True,
                    },
                )
                created_or_existing.append(slot)
                cursor = lunch_end
                slot_num += 1
                lunch_inserted = True
                continue

            next_cursor = _add_minutes(cursor, period_mins)
            # If this period would overlap lunch, jump to lunch_start
            if not lunch_inserted and cursor < lunch_start < next_cursor:
                slot, _ = TimeSlot.objects.update_or_create(
                    configuration=config,
                    day_of_week=day_int,
                    slot_number=slot_num,
                    defaults={
                        "start_time": lunch_start,
                        "end_time": lunch_end,
                        "is_lunch_break": True,
                        "is_active": True,
                    },
                )
                created_or_existing.append(slot)
                cursor = lunch_end
                slot_num += 1
                lunch_inserted = True
                continue

            if next_cursor > end_t:
                break

            slot, _ = TimeSlot.objects.update_or_create(
                configuration=config,
                day_of_week=day_int,
                slot_number=slot_num,
                defaults={
                    "start_time": cursor,
                    "end_time": next_cursor,
                    "is_lunch_break": False,
                    "is_active": True,
                },
            )
            created_or_existing.append(slot)
            cursor = next_cursor
            slot_num += 1

    return created_or_existing


@transaction.atomic
def initialize_subject_requirements(
    academic_session_id: int,
    programme_id: int,
    semester: str,
    branch_id: int | None = None,
    reset_existing: bool = False,
) -> list[SubjectRequirement]:
    """Create missing SubjectRequirement records (or reset existing ones) from FacultyMapping subjects."""
    session = AcademicSession.objects.get(pk=academic_session_id)
    mappings = (
        FacultyMapping.objects.select_related("subject")
        .filter(
            academic_session__name__iexact=session.name,
            section__programme_id=programme_id,
            section__semester=semester,
        )
    )
    if branch_id is not None:
        mappings = mappings.filter(section__branch_id=branch_id)

    seen_subjects = {}
    for m in mappings:
        if m.subject_id not in seen_subjects:
            seen_subjects[m.subject_id] = m.subject

    results: list[SubjectRequirement] = []
    for subj_id, subj in seen_subjects.items():
        theory_p = int(subj.lecture_credits or 0)
        tut_p = int(subj.tutorial_credits or 0)
        prac_credits = float(subj.practical_credits or 0)
        is_prac_type = "practical" in (subj.subject_type or "").lower()
        prac_sessions = 1 if (prac_credits > 0 or is_prac_type) else 0

        defaults = {
            "theory_periods_per_week": theory_p,
            "tutorial_periods_per_week": tut_p,
            "practical_sessions_per_week": prac_sessions,
            "practical_consecutive_periods": 2,
            "requires_lab": prac_sessions > 0,
            "is_admin_override": False,
        }
        if reset_existing:
            req, _ = SubjectRequirement.objects.update_or_create(
                subject_id=subj_id,
                academic_session_id=academic_session_id,
                programme_id=programme_id,
                semester=semester,
                defaults=defaults,
            )
        else:
            req, _ = SubjectRequirement.objects.get_or_create(
                subject_id=subj_id,
                academic_session_id=academic_session_id,
                programme_id=programme_id,
                semester=semester,
                defaults=defaults,
            )
        results.append(req)

    return results


def generate_timetable_for_scope(
    academic_session_id: int,
    programme_id: int,
    semester: str,
    configuration_id: int | None = None,
    triggered_by=None,
) -> tuple[Timetable, TimetableGenerationRun, dict]:
    """Coordinate automated timetable generation for Programme + Semester + All Sections."""
    from scheduler.generator import TimetableGenerator

    session = AcademicSession.objects.get(pk=academic_session_id)
    programme = Programme.objects.select_related("school").get(pk=programme_id)
    if configuration_id is not None:
        config = TimetableConfiguration.objects.select_related("school").get(pk=configuration_id)
        if programme.school_id and config.school_id != programme.school_id:
            raise ValueError(
                f"Configuration '{config.name}' belongs to {config.school.name}, "
                f"not {programme.school.name}."
            )
    else:
        config = None
        if programme.school_id:
            config = TimetableConfiguration.objects.filter(school_id=programme.school_id).first()
        if config is None:
            config = (
                TimetableConfiguration.objects.filter(is_default=True).first()
                or TimetableConfiguration.objects.first()
            )
        if config is None:
            raise ValueError("No TimetableConfiguration exists in the database.")

    generator = TimetableGenerator(
        academic_session=session,
        programme=programme,
        semester=semester,
        configuration=config,
        triggered_by=triggered_by,
    )
    return generator.generate()


