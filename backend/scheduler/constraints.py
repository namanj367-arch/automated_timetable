"""Scheduling constraints for the automated timetable generation engine."""

from master.models import Classroom, TimeSlot, Timetable, TimetableConfiguration


def get_active_cross_timetable_ids(
    academic_session,
    exclude_programme_id: int,
    exclude_semester: str,
) -> list[int]:
    """Return only the latest active Timetable ID per (programme, semester), excluding current scope."""
    qs = (
        Timetable.objects.filter(
            academic_session=academic_session,
            status__in=[
                Timetable.STATUS_PUBLISHED,
                Timetable.STATUS_REVIEWED,
                Timetable.STATUS_GENERATED,
            ],
        )
        .exclude(programme_id=exclude_programme_id, semester=exclude_semester)
        .order_by("programme_id", "semester", "-version")
    )
    latest: dict[tuple[int, str], Timetable] = {}
    for tt in qs:
        key = (tt.programme_id, tt.semester)
        existing = latest.get(key)
        if existing is None:
            latest[key] = tt
        elif tt.status == Timetable.STATUS_PUBLISHED and existing.status != Timetable.STATUS_PUBLISHED:
            latest[key] = tt
    return [tt.id for tt in latest.values()]


def is_room_suitable(
    classroom: Classroom,
    required_capacity: int,
    requires_lab: bool,
) -> bool:
    """Check whether a classroom meets capacity and laboratory requirements."""
    if not classroom.is_active:
        return False
    if classroom.capacity < required_capacity:
        return False
    if requires_lab and classroom.room_type != Classroom.ROOM_LABORATORY:
        return False
    if not requires_lab and classroom.room_type == Classroom.ROOM_LABORATORY:
        return False
    return True


def slot_overlaps_lunch(slot: TimeSlot, config: TimetableConfiguration) -> bool:
    """Return True if the time slot is marked as lunch or overlaps the configured lunch window."""
    if slot.is_lunch_break:
        return True
    return slot.start_time < config.lunch_end_time and slot.end_time > config.lunch_start_time


def is_faculty_available(
    faculty_id: int,
    slot: TimeSlot,
    unavailable_faculty_keys: set[tuple[int, int, int | None]],
) -> bool:
    """Check faculty availability for a specific day/slot (None slot_id means whole day)."""
    if (faculty_id, slot.day_of_week, None) in unavailable_faculty_keys:
        return False
    if (faculty_id, slot.day_of_week, slot.id) in unavailable_faculty_keys:
        return False
    return True


def is_room_available(
    classroom_id: int,
    slot: TimeSlot,
    unavailable_room_keys: set[tuple[int, int, int | None]],
) -> bool:
    """Check room availability for a specific day/slot (None slot_id means whole day)."""
    if (classroom_id, slot.day_of_week, None) in unavailable_room_keys:
        return False
    if (classroom_id, slot.day_of_week, slot.id) in unavailable_room_keys:
        return False
    return True


def find_consecutive_slot_pairs(
    slots: list[TimeSlot],
    config: TimetableConfiguration,
    consecutive_count: int = 2,
) -> list[list[TimeSlot]]:
    """Return valid consecutive teaching slot blocks on the same day without lunch interruption."""
    by_day: dict[int, list[TimeSlot]] = {}
    for s in slots:
        if not slot_overlaps_lunch(s, config) and s.is_active:
            by_day.setdefault(s.day_of_week, []).append(s)

    blocks: list[list[TimeSlot]] = []
    for day in sorted(by_day.keys()):
        day_slots = sorted(by_day[day], key=lambda x: x.slot_number)
        for i in range(len(day_slots) - consecutive_count + 1):
            window = day_slots[i : i + consecutive_count]
            is_contiguous = all(
                window[j + 1].slot_number == window[j].slot_number + 1
                and window[j + 1].start_time == window[j].end_time
                for j in range(len(window) - 1)
            )
            if is_contiguous:
                blocks.append(window)
    return blocks

