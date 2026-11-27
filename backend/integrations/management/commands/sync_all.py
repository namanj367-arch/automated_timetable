"""Management command to run all external API synchronizations in dependency order."""

from django.core.management.base import BaseCommand

from integrations.sync_services import sync_all


class Command(BaseCommand):
    help = "Synchronize Sections, Curricular Scheme, and Faculty Mappings in dependency order."

    def handle(self, *args, **options):
        results = sync_all()
        for source, log in results.items():
            self.stdout.write(
                f"[{source}] status={log.status} fetched={log.total_fetched} "
                f"created={log.created_count} updated={log.updated_count} "
                f"unresolved={log.unresolved_count} failed={log.failed_count}"
            )

