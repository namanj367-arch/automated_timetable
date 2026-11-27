"""Management command to synchronize Faculty and FacultyMapping records."""

from django.core.management.base import BaseCommand

from integrations.faculty_mapping import sync_faculty_mappings


class Command(BaseCommand):
    help = "Synchronize Faculty and FacultyMapping records from the Faculty Mapping API."

    def handle(self, *args, **options):
        log = sync_faculty_mappings()
        self.stdout.write(
            f"[faculty_mappings] status={log.status} fetched={log.total_fetched} "
            f"created={log.created_count} updated={log.updated_count} "
            f"unresolved={log.unresolved_count} failed={log.failed_count}"
        )

