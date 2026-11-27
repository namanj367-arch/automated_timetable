"""Management command to synchronize Subjects and Curriculum Schemes."""

from django.core.management.base import BaseCommand

from integrations.curriculum_scheme import sync_curriculum_scheme


class Command(BaseCommand):
    help = "Synchronize Subject and CurriculumScheme records from the Curricular Scheme API."

    def handle(self, *args, **options):
        log = sync_curriculum_scheme()
        self.stdout.write(
            f"[curriculum_scheme] status={log.status} fetched={log.total_fetched} "
            f"created={log.created_count} updated={log.updated_count} "
            f"failed={log.failed_count}"
        )

