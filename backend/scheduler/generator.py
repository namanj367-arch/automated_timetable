"""Automated timetable generation engine for Programme + Semester + All Sections."""

from collections import defaultdict
from dataclasses import dataclass
import uuid

from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from master.models import (
    AcademicSession,
    Classroom,
    FacultyAvailability,
    FacultyMapping,
    Programme,
    RoomAvailability,
    Section,
    SubjectRequirement,
    TimeSlot,
    Timetable,
    TimetableChangeLog,
    TimetableConfiguration,
    TimetableEntry,
    TimetableGenerationRun,
)
from scheduler.constraints import (
    find_consecutive_slot_pairs,
    is_faculty_available,
    is_room_available,
    is_room_suitable,
    slot_overlaps_lunch,
)
from scheduler.validators import validate_timetable


@dataclass
class SchedulingTask:
    """Single unit of work (1 theory/tutorial period or 1 consecutive practical block)."""

    mapping: FacultyMapping
    session_type: str
    consecutive_periods: int
    requires_lab: bool
    required_capacity: int


class TimetableGenerator:
    """Constraint-based timetable generator scheduling all sections of a programme+semester."""

    def __init__(
        self,
        academic_session: AcademicSession,
        programme: Programme,
        semester: str,
        configuration: TimetableConfiguration,
        triggered_by=None,
    ) -> None:
        self.academic_session = academic_session
        self.programme = programme
        self.semester = semester
        self.configuration = configuration
        self.triggered_by = triggered_by

    @transaction.atomic
    def generate(self) -> tuple[Timetable, TimetableGenerationRun, dict]:
        run = TimetableGenerationRun.objects.create(
            academic_session=self.academic_session,
            programme=self.programme,
            semester=self.semester,
            status=TimetableGenerationRun.STATUS_STARTED,
            triggered_by=self.triggered_by,
        )

        sections = list(
            Section.objects.filter(
                academic_session=self.academic_session,
                programme=self.programme,
                semester=self.semester,
            ).order_by("section_name")
        )
        if not sections:
            run.status = TimetableGenerationRun.STATUS_FAILED
            run.report = {"error": "No sections found for the selected session, programme, and semester."}
            run.completed_at = timezone.now()
            run.save()
            raise ValueError(run.report["error"])

        mappings = list(
            FacultyMapping.objects.select_related("faculty", "subject", "section")
            .filter(
                academic_session=self.academic_session,
                section__in=sections,
            )
            .order_by("section__section_name", "subject__subject_code")
        )
        if not mappings:
            run.status = TimetableGenerationRun.STATUS_FAILED
            run.report = {"error": "No faculty mappings found for the sections in scope."}
            run.completed_at = timezone.now()
            run.save()
            raise ValueError(run.report["error"])

        slots = list(
            TimeSlot.objects.filter(
                configuration=self.configuration,
                is_active=True,
            ).order_by("day_of_week", "slot_number")
        )
        teaching_slots = [s for s in slots if not slot_overlaps_lunch(s, self.configuration)]
        if not teaching_slots:
            run.status = TimetableGenerationRun.STATUS_FAILED
            run.report = {"error": "No active teaching time slots exist for the selected configuration."}
            run.completed_at = timezone.now()
            run.save()
            raise ValueError(run.report["error"])

        classrooms = list(Classroom.objects.filter(is_active=True).order_by("capacity", "name"))
        if not classrooms:
            run.status = TimetableGenerationRun.STATUS_FAILED
            run.report = {"error": "No active classrooms or laboratories are configured."}
            run.completed_at = timezone.now()
            run.save()
            raise ValueError(run.report["error"])

        # Load SubjectRequirements indexed by subject_id
        req_map: dict[int, SubjectRequirement] = {
            r.subject_id: r
            for r in SubjectRequirement.objects.filter(
                academic_session=self.academic_session,
                programme=self.programme,
                semester=self.semester,
            )
        }

        # Build scheduling tasks (practicals first, then theory/tutorials)
        practical_tasks: list[SchedulingTask] = []
        single_tasks: list[SchedulingTask] = []

        for m in mappings:
            req = req_map.get(m.subject_id)
            cap = m.sub_section_student_count or m.student_count or m.section.student_count or 1

            if req:
                prac_sessions = req.practical_sessions_per_week
                theory_periods = req.theory_periods_per_week
                tut_periods = req.tutorial_periods_per_week
                consec = req.practical_consecutive_periods
                req_lab = req.requires_lab
            else:
                is_prac = "practical" in (m.subject.subject_type or "").lower()
                prac_sessions = 1 if is_prac else 0
                theory_periods = int(m.subject.lecture_credits or 0) or (0 if is_prac else 2)
                tut_periods = int(m.subject.tutorial_credits or 0)
                consec = self.configuration.practical_consecutive_periods
                req_lab = is_prac

            for _ in range(prac_sessions):
                practical_tasks.append(
                    SchedulingTask(
                        mapping=m,
                        session_type=TimetableEntry.SESSION_PRACTICAL,
                        consecutive_periods=consec,
                        requires_lab=req_lab or True,
                        required_capacity=cap,
                    )
                )
            for _ in range(theory_periods):
                single_tasks.append(
                    SchedulingTask(
                        mapping=m,
                        session_type=TimetableEntry.SESSION_THEORY,
                        consecutive_periods=1,
                        requires_lab=False,
                        required_capacity=cap,
                    )
                )
            for _ in range(tut_periods):
                single_tasks.append(
                    SchedulingTask(
                        mapping=m,
                        session_type=TimetableEntry.SESSION_TUTORIAL,
                        consecutive_periods=1,
                        requires_lab=False,
                        required_capacity=cap,
                    )
                )

        # Preload availability overrides and university-wide occupancy
        unavail_faculty = set(
            FacultyAvailability.objects.filter(
                academic_session=self.academic_session,
                is_available=False,
            ).values_list("faculty_id", "day_of_week", "time_slot_id")
        )
        unavail_rooms = set(
            RoomAvailability.objects.filter(
                academic_session=self.academic_session,
                is_available=False,
            ).values_list("classroom_id", "day_of_week", "time_slot_id")
        )

        # Existing university-wide bookings for the same academic_session
        existing_entries = TimetableEntry.objects.select_related("time_slot").filter(
            timetable__academic_session=self.academic_session,
            timetable__status__in=[
                Timetable.STATUS_PUBLISHED,
                Timetable.STATUS_REVIEWED,
                Timetable.STATUS_GENERATED,
            ],
        )
        busy_faculty: set[tuple] = set()
        busy_rooms: set[tuple] = set()
        for oe in existing_entries:
            sk = (oe.time_slot.day_of_week, oe.time_slot.start_time, oe.time_slot.end_time)
            busy_faculty.add((oe.faculty_id, *sk))
            busy_rooms.add((oe.classroom_id, *sk))

        busy_section: set[tuple] = set()
        section_daily_count: dict[tuple[int, int], int] = defaultdict(int)
        faculty_daily_count: dict[tuple[int, int], int] = defaultdict(int)
        section_subject_days: dict[tuple[int, int], set[int]] = defaultdict(set)

        max_sec_daily = self.configuration.max_daily_periods_per_section
        max_fac_daily = self.configuration.max_daily_periods_per_faculty

        # Determine next version
        max_ver = (
            Timetable.objects.filter(
                academic_session=self.academic_session,
                programme=self.programme,
                semester=self.semester,
            ).aggregate(m=Max("version"))["m"]
            or 0
        )
        timetable = Timetable.objects.create(
            academic_session=self.academic_session,
            programme=self.programme,
            semester=self.semester,
            configuration=self.configuration,
            version=max_ver + 1,
            status=Timetable.STATUS_GENERATED,
            created_by=self.triggered_by,
        )

        entries_to_create: list[TimetableEntry] = []
        unscheduled: list[dict] = []

        # 1. Schedule practical blocks first
        consec_blocks = find_consecutive_slot_pairs(
            teaching_slots,
            self.configuration,
            consecutive_count=self.configuration.practical_consecutive_periods,
        )
        for task in practical_tasks:
            placed = False
            m = task.mapping
            sec_key_base = (m.section_id, m.sub_section_name or "")
            suitable_rooms = [
                r for r in classrooms if is_room_suitable(r, task.required_capacity, task.requires_lab)
            ]

            for block in consec_blocks:
                day = block[0].day_of_week
                if (
                    section_daily_count[(m.section_id, day)] + len(block) > max_sec_daily
                    or faculty_daily_count[(m.faculty_id, day)] + len(block) > max_fac_daily
                ):
                    continue

                if not all(
                    is_faculty_available(m.faculty_id, s, unavail_faculty)
                    and (m.faculty_id, s.day_of_week, s.start_time, s.end_time) not in busy_faculty
                    and (*sec_key_base, s.day_of_week, s.start_time, s.end_time) not in busy_section
                    for s in block
                ):
                    continue

                chosen_room = None
                for room in suitable_rooms:
                    if all(
                        is_room_available(room.id, s, unavail_rooms)
                        and (room.id, s.day_of_week, s.start_time, s.end_time) not in busy_rooms
                        for s in block
                    ):
                        chosen_room = room
                        break

                if chosen_room:
                    group_uuid = uuid.uuid4()
                    for s in block:
                        entries_to_create.append(
                            TimetableEntry(
                                timetable=timetable,
                                section=m.section,
                                subject=m.subject,
                                faculty=m.faculty,
                                faculty_mapping=m,
                                classroom=chosen_room,
                                time_slot=s,
                                session_type=task.session_type,
                                is_practical_block=True,
                                block_group_id=group_uuid,
                                sub_section_name=m.sub_section_name,
                            )
                        )
                        busy_faculty.add((m.faculty_id, s.day_of_week, s.start_time, s.end_time))
                        busy_rooms.add((chosen_room.id, s.day_of_week, s.start_time, s.end_time))
                        busy_section.add((*sec_key_base, s.day_of_week, s.start_time, s.end_time))
                    section_daily_count[(m.section_id, day)] += len(block)
                    faculty_daily_count[(m.faculty_id, day)] += len(block)
                    placed = True
                    break

            if not placed:
                unscheduled.append(
                    {
                        "section": m.section.section_name,
                        "subject": m.subject.subject_code,
                        "faculty": m.faculty.name,
                        "type": task.session_type,
                        "reason": "No conflict-free consecutive lab block available.",
                    }
                )

        # 2. Schedule theory & tutorial periods (prefer days where subject isn't already scheduled)
        for task in single_tasks:
            placed = False
            m = task.mapping
            sec_key_base = (m.section_id, m.sub_section_name or "")
            suitable_rooms = [
                r for r in classrooms if is_room_suitable(r, task.required_capacity, False)
            ]
            used_days = section_subject_days[(m.section_id, m.subject_id)]
            ordered_slots = sorted(
                teaching_slots,
                key=lambda s: (1 if s.day_of_week in used_days else 0, s.day_of_week, s.slot_number),
            )

            for s in ordered_slots:
                day = s.day_of_week
                if (
                    section_daily_count[(m.section_id, day)] + 1 > max_sec_daily
                    or faculty_daily_count[(m.faculty_id, day)] + 1 > max_fac_daily
                ):
                    continue
                if not is_faculty_available(m.faculty_id, s, unavail_faculty):
                    continue
                if (m.faculty_id, day, s.start_time, s.end_time) in busy_faculty:
                    continue
                if (*sec_key_base, day, s.start_time, s.end_time) in busy_section:
                    continue

                chosen_room = None
                for room in suitable_rooms:
                    if (
                        is_room_available(room.id, s, unavail_rooms)
                        and (room.id, day, s.start_time, s.end_time) not in busy_rooms
                    ):
                        chosen_room = room
                        break

                if chosen_room:
                    entries_to_create.append(
                        TimetableEntry(
                            timetable=timetable,
                            section=m.section,
                            subject=m.subject,
                            faculty=m.faculty,
                            faculty_mapping=m,
                            classroom=chosen_room,
                            time_slot=s,
                            session_type=task.session_type,
                            is_practical_block=False,
                            sub_section_name=m.sub_section_name,
                        )
                    )
                    busy_faculty.add((m.faculty_id, day, s.start_time, s.end_time))
                    busy_rooms.add((chosen_room.id, day, s.start_time, s.end_time))
                    busy_section.add((*sec_key_base, day, s.start_time, s.end_time))
                    section_daily_count[(m.section_id, day)] += 1
                    faculty_daily_count[(m.faculty_id, day)] += 1
                    used_days.add(day)
                    placed = True
                    break

            if not placed:
                unscheduled.append(
                    {
                        "section": m.section.section_name,
                        "subject": m.subject.subject_code,
                        "faculty": m.faculty.name,
                        "type": task.session_type,
                        "reason": "No conflict-free slot/room available.",
                    }
                )

        TimetableEntry.objects.bulk_create(entries_to_create)

        validation_report = validate_timetable(timetable)
        total_req = len(practical_tasks) + len(single_tasks)
        scheduled_units = total_req - len(unscheduled)

        run.timetable = timetable
        run.total_required_sessions = total_req
        run.scheduled_sessions = scheduled_units
        run.clash_count = validation_report["total_clashes"]
        run.status = (
            TimetableGenerationRun.STATUS_COMPLETED
            if not unscheduled and validation_report["is_valid"]
            else TimetableGenerationRun.STATUS_PARTIAL
        )
        run.report = {
            "unscheduled": unscheduled,
            "validation": validation_report,
        }
        run.completed_at = timezone.now()
        run.save()

        TimetableChangeLog.objects.create(
            timetable=timetable,
            action="generated",
            actor=self.triggered_by,
            description=(
                f"Generated v{timetable.version}: {scheduled_units}/{total_req} sessions scheduled, "
                f"{validation_report['total_clashes']} clashes."
            ),
            new_data={
                "scheduled_sessions": scheduled_units,
                "total_required_sessions": total_req,
                "clash_count": validation_report["total_clashes"],
            },
        )

        return timetable, run, validation_report

