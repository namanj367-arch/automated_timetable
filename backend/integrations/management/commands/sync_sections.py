"""Management command to synchronize Sections from the external Sections API."""

from django.core.management.base import BaseCommand

from integrations.sections import sync_sections


class Command(BaseCommand):
    help = "Synchronize Section master records from the external Sections API."

    def handle(self, *args, **options):
        log = sync_sections()
        self.stdout.write(
            f"[sections] status={log.status} fetched={log.total_fetched} "
            f"created={log.created_count} updated={log.updated_count} "
            f"failed={log.failed_count}"
        )

