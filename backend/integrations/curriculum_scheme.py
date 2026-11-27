"""Synchronization service for the external Curricular Scheme API."""

import logging
from typing import Any

from django.db import transaction

from integrations.api_client import ExternalApiClient, get_configured_api_url
from integrations.sync_services import run_sync_job, safe_int, to_decimal
from master.models import ApiSyncLog, CurriculumScheme, ExternalProgrammeMapping, Subject

logger = logging.getLogger("integrations.curriculum_scheme")


def _upsert_prabandh_programme(
    prog_data: dict[str, Any] | None,
    cache: dict[int, ExternalProgrammeMapping],
) -> ExternalProgrammeMapping | None:
    if not prog_data or prog_data.get("id") is None:
        return None
    ext_id = int(prog_data["id"])
    if ext_id in cache:
        return cache[ext_id]

    mapping, _ = ExternalProgrammeMapping.objects.update_or_create(
        source=ExternalProgrammeMapping.SOURCE_PRABANDH_PROGRAMME,
        external_id=ext_id,
        defaults={
            "external_name": prog_data.get("course") or "",
            "school_external_id": safe_int(prog_data.get("school_id")),
            "school_name": prog_data.get("school_name") or "",
            "branch_name": prog_data.get("branch") or "",
            "raw_data": prog_data,
        },
    )
    cache[ext_id] = mapping
    return mapping


def _sync_curriculum_worker(sync_log: ApiSyncLog, client: ExternalApiClient) -> None:
    url = get_configured_api_url("CURRICULUM_SCHEME_API_URL")
    prog_cache: dict[int, ExternalProgrammeMapping] = {}
    errors: list[dict[str, Any]] = []

    for page in client.iter_pages(url=url):
        sync_log.total_fetched += len(page.records)
        with transaction.atomic():
            for record in page.records:
                ext_id = record.get("id")
                try:
                    if ext_id is None:
                        raise ValueError("Missing required 'id' field in curriculum record.")

                    scheme_data = record.get("scheme") or {}
                    prog_data = record.get("programme") or {}

                    ext_prog = _upsert_prabandh_programme(prog_data, prog_cache)

                    subject, subj_created = Subject.objects.update_or_create(
                        source="prabandh",
                        external_id=int(ext_id),
                        defaults={
                            "subject_code": record.get("subject_code") or "",
                            "subject_name": record.get("subject_name") or "",
                            "subject_type": record.get("subject_type") or "",
                            "lecture_credits": to_decimal(scheme_data.get("lecture_credits")),
                            "tutorial_credits": to_decimal(scheme_data.get("tutorial_credits")),
                            "practical_credits": to_decimal(scheme_data.get("practical_credits")),
                            "contact_hours": to_decimal(scheme_data.get("contact_hours")),
                            "raw_data": record,
                        },
                    )

                    _, scheme_created = CurriculumScheme.objects.update_or_create(
                        subject=subject,
                        external_programme_mapping=ext_prog,
                        defaults={
                            "external_id": safe_int(scheme_data.get("id")),
                            "academic_year": prog_data.get("academic_year") or "",
                            "branch_name": prog_data.get("branch") or "",
                            "semester": prog_data.get("semester") or "",
                            "curriculum_type": prog_data.get("type") or "",
                            "midterm1": safe_int(scheme_data.get("midterm1")),
                            "midterm2": safe_int(scheme_data.get("midterm2")),
                            "class_participation": safe_int(scheme_data.get("class_participation")),
                            "endterm_theory": safe_int(scheme_data.get("endterm_theory")),
                            "endterm_practical": safe_int(scheme_data.get("endterm_practical")),
                            "internal_viva": safe_int(scheme_data.get("internal_viva")),
                            "prograssive": safe_int(scheme_data.get("prograssive")),
                            "lecture_credits": to_decimal(scheme_data.get("lecture_credits")),
                            "tutorial_credits": to_decimal(scheme_data.get("tutorial_credits")),
                            "practical_credits": to_decimal(scheme_data.get("practical_credits")),
                            "total_credits": to_decimal(scheme_data.get("total_credits")),
                            "total_tutorial_credits": to_decimal(
                                scheme_data.get("total_tutorial_credits")
                            ),
                            "total_practical_credits": to_decimal(
                                scheme_data.get("total_practical_credits")
                            ),
                            "contact_hours": to_decimal(scheme_data.get("contact_hours")),
                            "is_new": (
                                str(scheme_data["is_new"])
                                if scheme_data.get("is_new") is not None
                                else None
                            ),
                            "introduction_year": (
                                str(scheme_data["introduction_year"])
                                if scheme_data.get("introduction_year") is not None
                                else None
                            ),
                            "raw_data": record,
                        },
                    )

                    if subj_created or scheme_created:
                        sync_log.created_count += 1
                    else:
                        sync_log.updated_count += 1
                except Exception as exc:
                    sync_log.failed_count += 1
                    errors.append({"external_id": ext_id, "error": str(exc)})
                    logger.warning("Failed to import curriculum record %s: %s", ext_id, exc)

    sync_log.error_details = errors


def sync_curriculum_scheme(
    triggered_by=None,
    client: ExternalApiClient | None = None,
) -> ApiSyncLog:
    """Synchronize Subject and CurriculumScheme records from the Curricular Scheme API."""
    return run_sync_job(
        api_source=ApiSyncLog.SOURCE_CURRICULUM_SCHEME,
        worker=_sync_curriculum_worker,
        triggered_by=triggered_by,
        client=client,
    )

