"""University-wide clash detection for faculty, classrooms, sections, and scheduling rules."""

from collections import defaultdict
from typing import Any

from master.models import Classroom, Timetable, TimetableEntry
from scheduler.constraints import get_active_cross_timetable_ids, slot_overlaps_lunch


def detect_clashes(timetable: Timetable) -> dict[str, Any]:
    """Detect all faculty, room, section, lunch, practical, and suitability conflicts."""
    entries = list(
        TimetableEntry.objects.select_related(
            "section",
            "subject",
            "faculty",
            "classroom",
            "time_slot",
        ).filter(timetable=timetable)
    )

    # Other latest active/published timetables in the same academic session for university-wide checks
    other_tt_ids = get_active_cross_timetable_ids(
        timetable.academic_session,
        exclude_programme_id=timetable.programme_id,
        exclude_semester=timetable.semester,
    )
    other_entries = list(
        TimetableEntry.objects.select_related(
            "timetable",
            "timetable__programme",
            "section",
            "faculty",
            "classroom",
            "time_slot",
        ).filter(timetable_id__in=other_tt_ids)
    )

    faculty_clashes: list[dict[str, Any]] = []
    room_clashes: list[dict[str, Any]] = []
    section_clashes: list[dict[str, Any]] = []
    lunch_violations: list[dict[str, Any]] = []
    practical_block_violations: list[dict[str, Any]] = []
    room_suitability_violations: list[dict[str, Any]] = []

    # Keyed by (entity_id, day_of_week, start_time, end_time) for cross-config safety
    fac_map: dict[tuple, list[TimetableEntry]] = defaultdict(list)
    room_map: dict[tuple, list[TimetableEntry]] = defaultdict(list)
    sec_map: dict[tuple, list[TimetableEntry]] = defaultdict(list)
    practical_groups: dict[str, list[TimetableEntry]] = defaultdict(list)

    for e in entries:
        slot_key = (e.time_slot.day_of_week, e.time_slot.start_time, e.time_slot.end_time)
        fac_map[(e.faculty_id, *slot_key)].append(e)
        room_map[(e.classroom_id, *slot_key)].append(e)
        sec_map[(e.section_id, e.sub_section_name or "", *slot_key)].append(e)

        if slot_overlaps_lunch(e.time_slot, timetable.configuration):
            lunch_violations.append(
                {
                    "entry_id": e.id,
                    "section": e.section.section_name,
                    "subject": e.subject.subject_code,
                    "slot": str(e.time_slot),
                    "description": f"{e.subject.subject_code} for {e.section.section_name} overlaps lunch break.",
                }
            )

        if e.session_type == TimetableEntry.SESSION_PRACTICAL:
            if e.classroom.room_type != Classroom.ROOM_LABORATORY:
                room_suitability_violations.append(
                    {
                        "entry_id": e.id,
                        "classroom": e.classroom.name,
                        "subject": e.subject.subject_code,
                        "description": f"Practical {e.subject.subject_code} assigned to non-lab {e.classroom.name}.",
                    }
                )
            if e.block_group_id:
                practical_groups[str(e.block_group_id)].append(e)
            else:
                practical_block_violations.append(
                    {
                        "entry_id": e.id,
                        "subject": e.subject.subject_code,
                        "section": e.section.section_name,
                        "description": "Practical entry is missing block_group_id.",
                    }
                )

        if e.classroom.capacity < e.section.student_count and not e.sub_section_name:
            room_suitability_violations.append(
                {
                    "entry_id": e.id,
                    "classroom": e.classroom.name,
                    "capacity": e.classroom.capacity,
                    "students": e.section.student_count,
                    "description": (
                        f"Room {e.classroom.name} (cap {e.classroom.capacity}) is smaller than "
                        f"{e.section.section_name} ({e.section.student_count} students)."
                    ),
                }
            )

    # Check intra-timetable duplicates (ignoring intentional combined-class groups)
    for key, group in fac_map.items():
        if len(group) > 1:
            cg_ids = {g.combined_group_id for g in group}
            if len(cg_ids) == 1 and next(iter(cg_ids)) is not None:
                continue
            faculty_clashes.append(
                {
                    "faculty": group[0].faculty.name,
                    "slot": str(group[0].time_slot),
                    "sections": [g.section.section_name for g in group],
                    "description": f"Faculty {group[0].faculty.name} double-booked at {group[0].time_slot}.",
                }
            )

    for key, group in room_map.items():
        if len(group) > 1:
            cg_ids = {g.combined_group_id for g in group}
            if len(cg_ids) == 1 and next(iter(cg_ids)) is not None:
                continue
            room_clashes.append(
                {
                    "classroom": group[0].classroom.name,
                    "slot": str(group[0].time_slot),
                    "sections": [g.section.section_name for g in group],
                    "description": f"Room {group[0].classroom.name} double-booked at {group[0].time_slot}.",
                }
            )

    for key, group in sec_map.items():
        if len(group) > 1:
            section_clashes.append(
                {
                    "section": group[0].section.section_name,
                    "slot": str(group[0].time_slot),
                    "subjects": [g.subject.subject_code for g in group],
                    "description": f"Section {group[0].section.section_name} has overlapping classes at {group[0].time_slot}.",
                }
            )

    # Check university-wide clashes against other timetables in same academic_session
    other_fac_keys = {
        (oe.faculty_id, oe.time_slot.day_of_week, oe.time_slot.start_time, oe.time_slot.end_time): oe
        for oe in other_entries
    }
    other_room_keys = {
        (oe.classroom_id, oe.time_slot.day_of_week, oe.time_slot.start_time, oe.time_slot.end_time): oe
        for oe in other_entries
    }

    for e in entries:
        fk = (e.faculty_id, e.time_slot.day_of_week, e.time_slot.start_time, e.time_slot.end_time)
        if fk in other_fac_keys:
            oe = other_fac_keys[fk]
            faculty_clashes.append(
                {
                    "faculty": e.faculty.name,
                    "slot": str(e.time_slot),
                    "other_programme": oe.timetable.programme.name,
                    "description": (
                        f"University-wide clash: {e.faculty.name} is already scheduled in "
                        f"{oe.timetable.programme.name} ({oe.section.section_name}) at {e.time_slot}."
                    ),
                }
            )

        rk = (e.classroom_id, e.time_slot.day_of_week, e.time_slot.start_time, e.time_slot.end_time)
        if rk in other_room_keys:
            oe = other_room_keys[rk]
            room_clashes.append(
                {
                    "classroom": e.classroom.name,
                    "slot": str(e.time_slot),
                    "other_programme": oe.timetable.programme.name,
                    "description": (
                        f"University-wide room clash: {e.classroom.name} is already used by "
                        f"{oe.timetable.programme.name} ({oe.section.section_name}) at {e.time_slot}."
                    ),
                }
            )

    # Validate practical blocks are consecutive on same day and same room
    req_consecutive = timetable.configuration.practical_consecutive_periods
    for gid, block_entries in practical_groups.items():
        ordered = sorted(block_entries, key=lambda x: x.time_slot.slot_number)
        if len(ordered) != req_consecutive:
            practical_block_violations.append(
                {
                    "block_group_id": gid,
                    "description": f"Practical block has {len(ordered)} periods, expected {req_consecutive}.",
                }
            )
            continue
        same_day = len({x.time_slot.day_of_week for x in ordered}) == 1
        same_room = len({x.classroom_id for x in ordered}) == 1
        consecutive = all(
            ordered[i + 1].time_slot.slot_number == ordered[i].time_slot.slot_number + 1
            for i in range(len(ordered) - 1)
        )
        if not (same_day and same_room and consecutive):
            practical_block_violations.append(
                {
                    "block_group_id": gid,
                    "section": ordered[0].section.section_name,
                    "subject": ordered[0].subject.subject_code,
                    "description": "Practical session periods are not consecutive in the same day/room.",
                }
            )

    total_clashes = (
        len(faculty_clashes)
        + len(room_clashes)
        + len(section_clashes)
        + len(lunch_violations)
        + len(practical_block_violations)
        + len(room_suitability_violations)
    )

    return {
        "total_clashes": total_clashes,
        "is_valid": total_clashes == 0,
        "faculty_clashes": faculty_clashes,
        "room_clashes": room_clashes,
        "section_clashes": section_clashes,
        "lunch_violations": lunch_violations,
        "practical_block_violations": practical_block_violations,
        "room_suitability_violations": room_suitability_violations,
    }

