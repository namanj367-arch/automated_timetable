"""Synchronization service for the external Sections API."""

import logging
from typing import Any

from django.db import transaction

from integrations.api_client import ExternalApiClient, get_configured_api_url
from integrations.sync_services import run_sync_job, safe_delete_stale, safe_int
from master.models import (
    AcademicSession,
    ApiSyncLog,
    Branch,
    ExternalProgrammeMapping,
    Programme,
    School,
    Section,
)

logger = logging.getLogger("integrations.sections")


def _upsert_school(school_data: dict[str, Any] | None, cache: dict[int, School]) -> School | None:
    if not school_data or school_data.get("id") is None:
        return None
    ext_id = int(school_data["id"])
    if ext_id in cache:
        return cache[ext_id]
    school, _ = School.objects.update_or_create(
        source="auth",
        external_id=ext_id,
        defaults={
            "name": school_data.get("name") or "",
            "short_form": school_data.get("short_form") or "",
            "raw_data": school_data,
        },
    )
    cache[ext_id] = school
    return school


def _upsert_external_programme(
    prog_data: dict[str, Any] | None,
    legacy_data: dict[str, Any] | None,
    school: School | None,
    cache: dict[tuple[str, int], ExternalProgrammeMapping],
) -> ExternalProgrammeMapping | None:
    if prog_data and prog_data.get("id") is not None:
        source = ExternalProgrammeMapping.SOURCE_AUTH_PROGRAMME
        ext_id = int(prog_data["id"])
        key = (source, ext_id)
        if key in cache:
            return cache[key]
        ext_name = prog_data.get("name") or ""
        short_form = prog_data.get("short_form") or ""
        mapping, created = ExternalProgrammeMapping.objects.update_or_create(
            source=source,
            external_id=ext_id,
            defaults={
                "external_name": ext_name,
                "school_external_id": school.external_id if school else None,
                "school_name": school.name if school else "",
                "raw_data": prog_data,
            },
        )
        if mapping.programme is None:
            programme = Programme.objects.create(
                name=ext_name,
                short_form=short_form,
                school=school,
                is_legacy=False,
            )
            mapping.programme = programme
            mapping.is_verified = True
            mapping.save(update_fields=["programme", "is_verified", "updated_at"])
        cache[key] = mapping
        return mapping

    if legacy_data and legacy_data.get("id") is not None:
        source = ExternalProgrammeMapping.SOURCE_AUTH_LEGACY
        ext_id = int(legacy_data["id"])
        key = (source, ext_id)
        if key in cache:
            return cache[key]
        ext_name = legacy_data.get("name") or ""
        mapping, _ = ExternalProgrammeMapping.objects.update_or_create(
            source=source,
            external_id=ext_id,
            defaults={
                "external_name": ext_name,
                "school_name": legacy_data.get("school_name") or "",
                "branch_name": legacy_data.get("branch") or "",
                "raw_data": legacy_data,
            },
        )
        if mapping.programme is None:
            programme = Programme.objects.create(
                name=ext_name,
                school=school,
                is_legacy=True,
            )
            mapping.programme = programme
            mapping.is_verified = True
            mapping.save(update_fields=["programme", "is_verified", "updated_at"])
        cache[key] = mapping
        return mapping

    return None


def _upsert_branch(
    branch_data: dict[str, Any] | None,
    programme: Programme | None,
    cache: dict[int, Branch],
) -> Branch | None:
    if not branch_data or branch_data.get("id") is None:
        return None
    ext_id = int(branch_data["id"])
    if ext_id in cache:
        return cache[ext_id]
    branch, _ = Branch.objects.update_or_create(
        source="auth",
        external_id=ext_id,
        defaults={
            "name": branch_data.get("name") or "",
            "short_form": branch_data.get("short_form") or "",
            "programme": programme,
            "raw_data": branch_data,
        },
    )
    cache[ext_id] = branch
    return branch


def _sync_sections_worker(sync_log: ApiSyncLog, client: ExternalApiClient) -> None:
    url = get_configured_api_url("SECTIONS_API_URL")
    session_cache: dict[str, AcademicSession] = {
        s.name: s for s in AcademicSession.objects.all()
    }
    school_cache: dict[int, School] = {}
    prog_cache: dict[tuple[str, int], ExternalProgrammeMapping] = {}
    branch_cache: dict[int, Branch] = {}
    seen_section_ids: set[int] = set()
    seen_school_ids: set[int] = set()
    seen_branch_ids: set[int] = set()
    seen_ext_prog_keys: set[tuple[str, int]] = set()
    errors: list[dict[str, Any]] = []

    for page in client.iter_pages(url=url):
        sync_log.total_fetched += len(page.records)
        with transaction.atomic():
            for record in page.records:
                ext_id = record.get("id")
                try:
                    if ext_id is None:
                        raise ValueError("Missing required 'id' field in section record.")

                    session_name = record.get("session")
                    if not session_name:
                        raise ValueError(f"Section {ext_id} missing required 'session' field.")

                    if session_name not in session_cache:
                        session_obj, _ = AcademicSession.objects.get_or_create(name=session_name)
                        session_cache[session_name] = session_obj
                    academic_session = session_cache[session_name]

                    school = _upsert_school(record.get("school"), school_cache)
                    ext_prog = _upsert_external_programme(
                        record.get("programme"),
                        record.get("legacy_programme"),
                        school,
                        prog_cache,
                    )
                    programme = ext_prog.programme if ext_prog else None
                    branch = _upsert_branch(record.get("branch"), programme, branch_cache)

                    _, created = Section.objects.update_or_create(
                        external_id=int(ext_id),
                        defaults={
                            "section_name": record.get("section_name") or "",
                            "semester": record.get("semester") or "",
                            "academic_session": academic_session,
                            "batch": record.get("batch"),
                            "academic_year": record.get("academic_year"),
                            "school": school,
                            "programme": programme,
                            "branch": branch,
                            "external_programme_mapping": ext_prog,
                            "enrolled_students": safe_int(record.get("enrolled_students"), 0) or 0,
                            "student_count": safe_int(record.get("student_count"), 0) or 0,
                            "raw_data": record,
                        },
                    )
                    if created:
                        sync_log.created_count += 1
                    else:
                        sync_log.updated_count += 1

                    seen_section_ids.add(int(ext_id))
                    if school is not None and school.external_id is not None:
                        seen_school_ids.add(school.external_id)
                    if branch is not None and branch.external_id is not None:
                        seen_branch_ids.add(branch.external_id)
                    if ext_prog is not None:
                        seen_ext_prog_keys.add((ext_prog.source, ext_prog.external_id))
                except Exception as exc:
                    sync_log.failed_count += 1
                    errors.append({"external_id": ext_id, "error": str(exc)})
                    logger.warning("Failed to import section %s: %s", ext_id, exc)

    if sync_log.failed_count == 0 and seen_section_ids:
        safe_delete_stale(
            Section.objects.exclude(external_id__in=seen_section_ids),
            errors,
            "Section",
        )
        safe_delete_stale(
            Branch.objects.filter(source="auth", external_id__isnull=False).exclude(
                external_id__in=seen_branch_ids
            ),
            errors,
            "Branch",
        )
        auth_mappings = ExternalProgrammeMapping.objects.filter(
            source__in=[
                ExternalProgrammeMapping.SOURCE_AUTH_PROGRAMME,
                ExternalProgrammeMapping.SOURCE_AUTH_LEGACY,
            ]
        )
        stale_mapping_pks = [
            m.pk for m in auth_mappings if (m.source, m.external_id) not in seen_ext_prog_keys
        ]
        if stale_mapping_pks:
            safe_delete_stale(
                ExternalProgrammeMapping.objects.filter(pk__in=stale_mapping_pks),
                errors,
                "ExternalProgrammeMapping",
            )
        safe_delete_stale(
            School.objects.filter(source="auth", external_id__isnull=False).exclude(
                external_id__in=seen_school_ids
            ),
            errors,
            "School",
        )

    sync_log.error_details = errors


def sync_sections(triggered_by=None, client: ExternalApiClient | None = None) -> ApiSyncLog:
    """Synchronize Section master records from the external Sections API."""
    return run_sync_job(
        api_source=ApiSyncLog.SOURCE_SECTIONS,
        worker=_sync_sections_worker,
        triggered_by=triggered_by,
        client=client,
    )

