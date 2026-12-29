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
    CombinedClassGroup,
    FacultyAvailability,
    FacultyMapping,
    Programme,
    RoomAvailability,
    Section,
    SectionRoomAssignment,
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
    get_active_cross_timetable_ids,
    is_faculty_available,
    is_room_available,
    is_room_suitable,
    slot_overlaps_lunch,
)
from scheduler.validators import validate_timetable


@dataclass
class SchedulingTask:
    """Single unit of work (1 theory/tutorial period or 1 consecutive practical block)."""

    mappings: list[FacultyMapping]
    session_type: str
    consecutive_periods: int
    requires_lab: bool
    required_capacity: int
    combined_group: CombinedClassGroup | None = None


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
                academic_session__name__iexact=self.academic_session.name,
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

        classroom_by_id = {c.id: c for c in classrooms}
        section_room_map: dict[int, tuple[int | None, int | None]] = {
            a.section_id: (a.preferred_classroom_id, a.preferred_lab_id)
            for a in SectionRoomAssignment.objects.filter(
                academic_session__name__iexact=self.academic_session.name,
                section__in=sections,
            )
        }

        # Load SubjectRequirements indexed by subject_id
        req_map: dict[int, SubjectRequirement] = {
            r.subject_id: r
            for r in SubjectRequirement.objects.filter(
                academic_session=self.academic_session,
                programme=self.programme,
                semester=self.semester,
            )
        }

        # Group combined-class mappings (same semester, same or different programmes)
        mapping_by_id = {m.id: m for m in mappings}
        combined_groups = list(
            CombinedClassGroup.objects.prefetch_related("mappings__section")
            .filter(
                academic_session__name__iexact=self.academic_session.name,
                semester=self.semester,
                is_active=True,
            )
        )
        scheduling_units: list[tuple[list[FacultyMapping], CombinedClassGroup | None]] = []
        extra_capacity_by_cg: dict[int, int] = {}
        grouped_mapping_ids: set[int] = set()
        for cg in combined_groups:
            all_cg_mappings = list(cg.mappings.all())
            cg_mappings = [
                mapping_by_id[m.id]
                for m in all_cg_mappings
                if m.id in mapping_by_id and m.id not in grouped_mapping_ids
            ]
            external_mappings = [m for m in all_cg_mappings if m.id not in mapping_by_id]
            if len(cg_mappings) >= 2 or (len(cg_mappings) >= 1 and len(external_mappings) >= 1):
                scheduling_units.append((cg_mappings, cg))
                grouped_mapping_ids.update(m.id for m in cg_mappings)
                extra_capacity_by_cg[cg.id] = sum(
                    em.sub_section_student_count
                    or em.student_count
                    or (em.section.student_count if em.section else 0)
                    or 1
                    for em in external_mappings
                )

        for m in mappings:
            if m.id not in grouped_mapping_ids:
                scheduling_units.append(([m], None))

        # Build scheduling tasks (practicals first, then theory/tutorials)
        practical_tasks: list[SchedulingTask] = []
        single_tasks: list[SchedulingTask] = []

        for unit_mappings, cg in scheduling_units:
            m = unit_mappings[0]
            req = req_map.get(m.subject_id)
            cap = sum(
                um.sub_section_student_count or um.student_count or um.section.student_count or 1
                for um in unit_mappings
            ) + (extra_capacity_by_cg.get(cg.id, 0) if cg else 0)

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
                        mappings=unit_mappings,
                        session_type=TimetableEntry.SESSION_PRACTICAL,
                        consecutive_periods=consec,
                        requires_lab=req_lab or True,
                        required_capacity=cap,
                        combined_group=cg,
                    )
                )
            for _ in range(theory_periods):
                single_tasks.append(
                    SchedulingTask(
                        mappings=unit_mappings,
                        session_type=TimetableEntry.SESSION_THEORY,
                        consecutive_periods=1,
                        requires_lab=False,
                        required_capacity=cap,
                        combined_group=cg,
                    )
                )
            for _ in range(tut_periods):
                single_tasks.append(
                    SchedulingTask(
                        mappings=unit_mappings,
                        session_type=TimetableEntry.SESSION_TUTORIAL,
                        consecutive_periods=1,
                        requires_lab=False,
                        required_capacity=cap,
                        combined_group=cg,
                    )
                )

        # Sort tasks hardest-first (combined classes & highest-load faculty first)
        fac_load: dict[int, int] = defaultdict(int)
        for t in practical_tasks:
            fac_load[t.mappings[0].faculty_id] += t.consecutive_periods
        for t in single_tasks:
            fac_load[t.mappings[0].faculty_id] += 1

        practical_tasks.sort(
            key=lambda t: (
                -len(t.mappings),
                sum(1 for r in classrooms if is_room_suitable(r, t.required_capacity, t.requires_lab)),
                -fac_load[t.mappings[0].faculty_id],
            )
        )
        single_tasks.sort(
            key=lambda t: (
                -len(t.mappings),
                -fac_load[t.mappings[0].faculty_id],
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

        # Existing university-wide bookings for latest active timetables of OTHER programmes/semesters
        other_tt_ids = get_active_cross_timetable_ids(
            self.academic_session,
            exclude_programme_id=self.programme.id,
            exclude_semester=self.semester,
        )
        existing_entries = TimetableEntry.objects.select_related("time_slot").filter(
            timetable_id__in=other_tt_ids,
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
        placed_units: list[dict] = []
        unscheduled: list[dict] = []

        def commit_unit(task_obj: SchedulingTask, unit_slots: list[TimeSlot], room_obj: Classroom) -> dict:
            primary_m = task_obj.mappings[0]
            unit_sec_bases = [(um.section_id, um.sub_section_name or "") for um in task_obj.mappings]
            is_prac = len(unit_slots) > 1 or task_obj.session_type == TimetableEntry.SESSION_PRACTICAL
            group_uuid = uuid.uuid4() if is_prac else None
            unit_entries: list[TimetableEntry] = []
            day_val = unit_slots[0].day_of_week

            for s_obj in unit_slots:
                for um, sb in zip(task_obj.mappings, unit_sec_bases):
                    entry = TimetableEntry(
                        timetable=timetable,
                        section=um.section,
                        subject=um.subject,
                        faculty=um.faculty,
                        faculty_mapping=um,
                        classroom=room_obj,
                        time_slot=s_obj,
                        session_type=task_obj.session_type,
                        is_practical_block=is_prac,
                        block_group_id=group_uuid,
                        combined_group=task_obj.combined_group,
                        sub_section_name=um.sub_section_name,
                    )
                    entries_to_create.append(entry)
                    unit_entries.append(entry)
                    busy_section.add((*sb, s_obj.day_of_week, s_obj.start_time, s_obj.end_time))
                busy_faculty.add((primary_m.faculty_id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time))
                busy_rooms.add((room_obj.id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time))

            for um in task_obj.mappings:
                section_daily_count[(um.section_id, day_val)] += len(unit_slots)
                if not is_prac:
                    section_subject_days[(um.section_id, primary_m.subject_id)].add(day_val)
            faculty_daily_count[(primary_m.faculty_id, day_val)] += len(unit_slots)

            unit = {
                "task": task_obj,
                "slots": unit_slots,
                "room": room_obj,
                "entries": unit_entries,
                "sec_bases": unit_sec_bases,
            }
            placed_units.append(unit)
            return unit

        def uncommit_unit(unit: dict) -> None:
            task_obj: SchedulingTask = unit["task"]
            primary_m = task_obj.mappings[0]
            day_val = unit["slots"][0].day_of_week
            for entry in unit["entries"]:
                if entry in entries_to_create:
                    entries_to_create.remove(entry)
            for s_obj in unit["slots"]:
                for sb in unit["sec_bases"]:
                    busy_section.discard((*sb, s_obj.day_of_week, s_obj.start_time, s_obj.end_time))
                busy_faculty.discard((primary_m.faculty_id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time))
                busy_rooms.discard((unit["room"].id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time))
            for um in task_obj.mappings:
                section_daily_count[(um.section_id, day_val)] = max(
                    0, section_daily_count[(um.section_id, day_val)] - len(unit["slots"])
                )
            faculty_daily_count[(primary_m.faculty_id, day_val)] = max(
                0, faculty_daily_count[(primary_m.faculty_id, day_val)] - len(unit["slots"])
            )
            if unit in placed_units:
                placed_units.remove(unit)

        def get_rooms_for_task(task_obj: SchedulingTask, req_lab: bool) -> list[Classroom]:
            suitable = [
                r for r in classrooms if is_room_suitable(r, task_obj.required_capacity, req_lab)
            ]
            preferred_ids: list[int] = []
            for um in task_obj.mappings:
                pref_cls_id, pref_lab_id = section_room_map.get(um.section_id, (None, None))
                pref_id = pref_lab_id if req_lab else pref_cls_id
                if pref_id and pref_id not in preferred_ids:
                    preferred_ids.append(pref_id)

            prioritized: list[Classroom] = []
            for pid in preferred_ids:
                r_obj = classroom_by_id.get(pid)
                if not r_obj:
                    continue
                if r_obj in suitable or (
                    len(task_obj.mappings) == 1
                    and (not req_lab or r_obj.room_type == Classroom.ROOM_LABORATORY)
                ):
                    prioritized.append(r_obj)

            return prioritized + [r for r in suitable if r not in prioritized]

        def find_free_placement(task_obj: SchedulingTask, candidate_slot_groups: list[list[TimeSlot]]):
            pm = task_obj.mappings[0]
            s_bases = [(um.section_id, um.sub_section_name or "") for um in task_obj.mappings]
            req_lab = task_obj.session_type == TimetableEntry.SESSION_PRACTICAL and task_obj.requires_lab
            rooms_for_task = get_rooms_for_task(task_obj, req_lab)
            for grp in candidate_slot_groups:
                d = grp[0].day_of_week
                if (
                    any(section_daily_count[(um.section_id, d)] + len(grp) > max_sec_daily for um in task_obj.mappings)
                    or faculty_daily_count[(pm.faculty_id, d)] + len(grp) > max_fac_daily
                ):
                    continue
                if not all(
                    is_faculty_available(pm.faculty_id, s_obj, unavail_faculty)
                    and (pm.faculty_id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time) not in busy_faculty
                    and all((*sb, s_obj.day_of_week, s_obj.start_time, s_obj.end_time) not in busy_section for sb in s_bases)
                    for s_obj in grp
                ):
                    continue
                for r_obj in rooms_for_task:
                    if all(
                        is_room_available(r_obj.id, s_obj, unavail_rooms)
                        and (r_obj.id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time) not in busy_rooms
                        for s_obj in grp
                    ):
                        return grp, r_obj
            return None

        def try_swap_repair(task_obj: SchedulingTask, candidate_slot_groups: list[list[TimeSlot]]) -> bool:
            pm = task_obj.mappings[0]
            s_bases = [(um.section_id, um.sub_section_name or "") for um in task_obj.mappings]
            req_lab = task_obj.session_type == TimetableEntry.SESSION_PRACTICAL and task_obj.requires_lab
            rooms_for_task = get_rooms_for_task(task_obj, req_lab)

            for grp in candidate_slot_groups:
                d = grp[0].day_of_week
                if faculty_daily_count[(pm.faculty_id, d)] + len(grp) > max_fac_daily:
                    continue
                if not all(
                    is_faculty_available(pm.faculty_id, s_obj, unavail_faculty)
                    and (pm.faculty_id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time) not in busy_faculty
                    for s_obj in grp
                ):
                    continue
                free_room = None
                for r_obj in rooms_for_task:
                    if all(
                        is_room_available(r_obj.id, s_obj, unavail_rooms)
                        and (r_obj.id, s_obj.day_of_week, s_obj.start_time, s_obj.end_time) not in busy_rooms
                        for s_obj in grp
                    ):
                        free_room = r_obj
                        break
                if not free_room:
                    continue

                grp_keys = {
                    (*sb, s_obj.day_of_week, s_obj.start_time, s_obj.end_time)
                    for sb in s_bases
                    for s_obj in grp
                }
                blockers = [
                    u
                    for u in placed_units
                    if any(
                        (*sb, s_obj.day_of_week, s_obj.start_time, s_obj.end_time) in grp_keys
                        for sb in u["sec_bases"]
                        for s_obj in u["slots"]
                    )
                ]
                if not blockers or len(blockers) > 2:
                    continue

                # Temporarily uncommit blockers and try relocating each to another free slot
                for b in blockers:
                    uncommit_unit(b)

                relocated: list[tuple[dict, list[TimeSlot], Classroom]] = []
                ok = True
                for b in blockers:
                    bt = b["task"]
                    if len(b["slots"]) > 1:
                        alt_groups = sorted(
                            consec_blocks,
                            key=lambda blk: (
                                max(section_daily_count[(um.section_id, blk[0].day_of_week)] for um in bt.mappings),
                                blk[0].day_of_week,
                                blk[0].slot_number,
                            ),
                        )
                    else:
                        alt_groups = [
                            [s_obj]
                            for s_obj in sorted(
                                teaching_slots,
                                key=lambda s_obj: (
                                    max(section_daily_count[(um.section_id, s_obj.day_of_week)] for um in bt.mappings),
                                    s_obj.day_of_week,
                                    s_obj.slot_number,
                                ),
                            )
                        ]
                    alt = find_free_placement(bt, alt_groups)
                    if not alt:
                        ok = False
                        break
                    alt_grp, alt_room = alt
                    new_b = commit_unit(bt, alt_grp, alt_room)
                    relocated.append((new_b, alt_grp, alt_room))

                if ok and find_free_placement(task_obj, [grp]):
                    commit_unit(task_obj, grp, free_room)
                    return True

                # Rollback relocated blockers and restore originals
                for new_b, _, _ in relocated:
                    uncommit_unit(new_b)
                for b in blockers:
                    commit_unit(b["task"], b["slots"], b["room"])

            return False

        # 1. Schedule practical blocks first
        consec_blocks = find_consecutive_slot_pairs(
            teaching_slots,
            self.configuration,
            consecutive_count=self.configuration.practical_consecutive_periods,
        )
        for task in practical_tasks:
            placed = False
            m = task.mappings[0]
            sec_bases = [(um.section_id, um.sub_section_name or "") for um in task.mappings]
            suitable_rooms = get_rooms_for_task(task, task.requires_lab)

            ordered_blocks = sorted(
                consec_blocks,
                key=lambda blk: (
                    max(section_daily_count[(um.section_id, blk[0].day_of_week)] for um in task.mappings),
                    blk[0].day_of_week,
                    blk[0].slot_number,
                ),
            )

            for block in ordered_blocks:
                day = block[0].day_of_week
                if (
                    any(section_daily_count[(um.section_id, day)] + len(block) > max_sec_daily for um in task.mappings)
                    or faculty_daily_count[(m.faculty_id, day)] + len(block) > max_fac_daily
                ):
                    continue

                if not all(
                    is_faculty_available(m.faculty_id, s, unavail_faculty)
                    and (m.faculty_id, s.day_of_week, s.start_time, s.end_time) not in busy_faculty
                    and all((*sb, s.day_of_week, s.start_time, s.end_time) not in busy_section for sb in sec_bases)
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
                    commit_unit(task, block, chosen_room)
                    placed = True
                    break

            if not placed:
                placed = try_swap_repair(task, ordered_blocks)

            if not placed:
                unscheduled.append(
                    {
                        "section": ", ".join(um.section.section_name for um in task.mappings),
                        "subject": m.subject.subject_code,
                        "faculty": m.faculty.name,
                        "type": task.session_type,
                        "reason": "No conflict-free consecutive lab block available.",
                    }
                )

        # 2. Schedule theory & tutorial periods (prefer days where subject isn't already scheduled)
        for task in single_tasks:
            placed = False
            m = task.mappings[0]
            sec_bases = [(um.section_id, um.sub_section_name or "") for um in task.mappings]
            suitable_rooms = get_rooms_for_task(task, False)
            used_days = set().union(*(section_subject_days[(um.section_id, m.subject_id)] for um in task.mappings))
            ordered_slots = sorted(
                teaching_slots,
                key=lambda s: (
                    1 if s.day_of_week in used_days else 0,
                    max(section_daily_count[(um.section_id, s.day_of_week)] for um in task.mappings),
                    s.day_of_week,
                    s.slot_number,
                ),
            )

            for s in ordered_slots:
                day = s.day_of_week
                if (
                    any(section_daily_count[(um.section_id, day)] + 1 > max_sec_daily for um in task.mappings)
                    or faculty_daily_count[(m.faculty_id, day)] + 1 > max_fac_daily
                ):
                    continue
                if not is_faculty_available(m.faculty_id, s, unavail_faculty):
                    continue
                if (m.faculty_id, day, s.start_time, s.end_time) in busy_faculty:
                    continue
                if any((*sb, day, s.start_time, s.end_time) in busy_section for sb in sec_bases):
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
                    commit_unit(task, [s], chosen_room)
                    placed = True
                    break

            if not placed:
                placed = try_swap_repair(task, [[s] for s in ordered_slots])

            if not placed:
                unscheduled.append(
                    {
                        "section": ", ".join(um.section.section_name for um in task.mappings),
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

