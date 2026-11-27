"""Timetable validation service combining clash detection and requirement coverage."""

from typing import Any

from master.models import Timetable
from scheduler.clash_detector import detect_clashes


def validate_timetable(timetable: Timetable) -> dict[str, Any]:
    """Run clash detection, persist validation status on the Timetable, and return report."""
    report = detect_clashes(timetable)
    entry_count = timetable.entries.count()
    if entry_count == 0:
        report["is_valid"] = False
        report["empty_timetable"] = True
    else:
        report["empty_timetable"] = False

    timetable.is_valid = report["is_valid"]
    timetable.validation_summary = report
    timetable.save(update_fields=["is_valid", "validation_summary", "updated_at"])
    return report

