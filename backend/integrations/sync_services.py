"""Shared synchronization helpers, orchestration, and ApiSyncLog tracking."""

from decimal import Decimal, InvalidOperation
import logging
from typing import Any, Callable

from django.utils import timezone

from integrations.api_client import ExternalApiClient, ExternalApiError
from master.models import ApiSyncLog

logger = logging.getLogger("integrations.sync")


def to_decimal(value: Any) -> Decimal | None:
    """Convert numeric API value to Decimal while preserving None and 0."""
    if value is None:
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def safe_int(value: Any, default: int | None = None) -> int | None:
    """Convert value to int while preserving 0 and returning default on None."""
    if value is None:
        return default
    try:
        return int(value)
    except (ValueError, TypeError):
        return default


def run_sync_job(
    api_source: str,
    worker: Callable[[ApiSyncLog, ExternalApiClient], None],
    triggered_by=None,
    client: ExternalApiClient | None = None,
) -> ApiSyncLog:
    """Execute a synchronization worker inside tracked ApiSyncLog lifecycle."""
    sync_log = ApiSyncLog.objects.create(
        api_source=api_source,
        status=ApiSyncLog.STATUS_RUNNING,
        triggered_by=triggered_by,
    )
    api_client = client or ExternalApiClient()
    errors: list[dict[str, Any]] = list(sync_log.error_details or [])

    try:
        worker(sync_log, api_client)
        if sync_log.failed_count > 0 or sync_log.unresolved_count > 0:
            sync_log.status = ApiSyncLog.STATUS_PARTIAL
        else:
            sync_log.status = ApiSyncLog.STATUS_SUCCESS
    except ExternalApiError as exc:
        logger.error("API error during %s sync: %s", api_source, exc)
        errors.append({"stage": "api_fetch", "error": str(exc)})
        sync_log.error_details = errors
        sync_log.status = (
            ApiSyncLog.STATUS_PARTIAL
            if (sync_log.created_count + sync_log.updated_count) > 0
            else ApiSyncLog.STATUS_FAILED
        )
    except Exception as exc:
        logger.exception("Unexpected error during %s sync: %s", api_source, exc)
        errors.append({"stage": "unexpected", "error": str(exc)})
        sync_log.error_details = errors
        sync_log.status = ApiSyncLog.STATUS_FAILED
    finally:
        sync_log.completed_at = timezone.now()
        sync_log.save()

    return sync_log


def safe_delete_stale(queryset, errors: list[dict[str, Any]], label: str) -> int:
    """Delete stale records, falling back to per-row deletion if ProtectedError occurs."""
    from django.db.models import ProtectedError

    deleted_count = 0
    try:
        deleted_count, _ = queryset.delete()
        return deleted_count
    except ProtectedError:
        for obj in queryset:
            try:
                obj.delete()
                deleted_count += 1
            except ProtectedError as exc:
                errors.append(
                    {
                        "type": "protected_stale_record",
                        "model": label,
                        "id": obj.pk,
                        "error": str(exc),
                    }
                )
                logger.warning("Skipped pruning protected %s #%s: %s", label, obj.pk, exc)
        return deleted_count


def sync_all(triggered_by=None, client: ExternalApiClient | None = None) -> dict[str, ApiSyncLog]:
    """Run Sections and Faculty Mapping synchronizations in dependency order (skipping Prabandh Curriculum Scheme)."""
    from integrations.faculty_mapping import sync_faculty_mappings
    from integrations.sections import sync_sections

    api_client = client or ExternalApiClient()
    sections_log = sync_sections(triggered_by=triggered_by, client=api_client)
    faculty_log = sync_faculty_mappings(triggered_by=triggered_by, client=api_client)

    return {
        "sections": sections_log,
        "faculty_mappings": faculty_log,
    }

