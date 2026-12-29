"""Synchronization service for the external Faculty Mapping API."""

import logging
from typing import Any

from django.db import transaction

from integrations.api_client import ExternalApiClient, get_configured_api_url
from integrations.sync_services import run_sync_job, safe_delete_stale, safe_int, to_decimal
from master.models import (
    AcademicSession,
    ApiSyncLog,
    Faculty,
    FacultyMapping,
    School,
    Section,
    Subject,
)

logger = logging.getLogger("integrations.faculty_mapping")


def _resolve_mapping_school(
    fac_data: dict[str, Any],
    section: Section | None,
    school_cache: dict[int, School],
) -> tuple[School | None, int | None, str]:
    ext_school_id = safe_int(fac_data.get("school_id"))
    ext_school_name = fac_data.get("school_name") or ""

    school = school_cache.get(ext_school_id) if ext_school_id is not None else None
    if school is None and ext_school_id is not None:
        school = School.objects.filter(source="auth", external_id=ext_school_id).first()
        if school:
            school_cache[ext_school_id] = school

    if school is None and section is not None and section.school_id:
        school = section.school
        if ext_school_id is None:
            ext_school_id = school.external_id
        if not ext_school_name:
            ext_school_name = school.name

    return school, ext_school_id, ext_school_name


def _upsert_faculty(
    fac_data: dict[str, Any],
    school_cache: dict[int, School],
    faculty_cache: dict[int, Faculty],
) -> Faculty:
    ext_id = fac_data.get("id")
    if ext_id is None:
        raise ValueError("Missing nested 'faculty.id' in faculty mapping record.")
    ext_id = int(ext_id)
    if ext_id in faculty_cache:
        return faculty_cache[ext_id]

    school, ext_school_id, ext_school_name = _resolve_mapping_school(fac_data, None, school_cache)

    faculty, created = Faculty.objects.update_or_create(
        external_id=ext_id,
        defaults={
            "name": fac_data.get("name") or "",
            "registration_no": fac_data.get("registration_no") or "",
            "kind": fac_data.get("kind") or "",
            "raw_data": fac_data,
        },
    )
    if (created or faculty.school_id is None) and (school is not None or ext_school_id is not None):
        faculty.school = school
        faculty.external_school_id = ext_school_id
        faculty.external_school_name = ext_school_name
        faculty.save(update_fields=["school", "external_school_id", "external_school_name"])
    faculty_cache[ext_id] = faculty
    return faculty


def _upsert_mapping_subject(
    subj_data: dict[str, Any],
    subject_cache: dict[tuple[str, int], Subject],
) -> Subject:
    ext_id = subj_data.get("id")
    if ext_id is None:
        raise ValueError("Missing nested 'subject.id' in faculty mapping record.")
    ext_id = int(ext_id)
    source = subj_data.get("source") or "mis"
    key = (source, ext_id)
    if key in subject_cache:
        return subject_cache[key]

    subject, _ = Subject.objects.update_or_create(
        source=source,
        external_id=ext_id,
        defaults={
            "subject_code": subj_data.get("subject_code") or "",
            "subject_name": subj_data.get("subject_name") or "",
            "subject_type": subj_data.get("subject_type") or "",
            "lecture_credits": to_decimal(subj_data.get("lecture_credits")),
            "tutorial_credits": to_decimal(subj_data.get("tutorial_credits")),
            "practical_credits": to_decimal(subj_data.get("practical_credits")),
            "contact_hours": to_decimal(subj_data.get("contact_hours")),
            "raw_data": subj_data,
        },
    )
    subject_cache[key] = subject
    return subject


def _sync_faculty_mappings_worker(sync_log: ApiSyncLog, client: ExternalApiClient) -> None:
    url = get_configured_api_url("FACULTY_MAPPING_API_URL")
    session_cache: dict[str, AcademicSession] = {
        s.name: s for s in AcademicSession.objects.all()
    }
    school_cache: dict[int, School] = {
        s.external_id: s for s in School.objects.filter(source="auth", external_id__isnull=False)
    }
    section_cache: dict[int, Section] = {
        s.external_id: s for s in Section.objects.all()
    }
    faculty_cache: dict[int, Faculty] = {}
    subject_cache: dict[tuple[str, int], Subject] = {}
    seen_mapping_ids: set[int] = set()
    seen_faculty_ids: set[int] = set()
    seen_subject_keys: set[tuple[str, int]] = set()
    errors: list[dict[str, Any]] = []

    for page in client.iter_pages(url=url):
        sync_log.total_fetched += len(page.records)
        with transaction.atomic():
            for record in page.records:
                ext_id = record.get("id")
                try:
                    if ext_id is None:
                        raise ValueError("Missing required 'id' field in faculty mapping record.")

                    session_name = record.get("session")
                    if not session_name:
                        raise ValueError(f"FacultyMapping {ext_id} missing required 'session'.")
                    if session_name not in session_cache:
                        session_obj, _ = AcademicSession.objects.get_or_create(name=session_name)
                        session_cache[session_name] = session_obj
                    academic_session = session_cache[session_name]

                    fac_data = record.get("faculty")
                    if not isinstance(fac_data, dict):
                        raise ValueError(f"FacultyMapping {ext_id} missing nested 'faculty' object.")
                    faculty = _upsert_faculty(fac_data, school_cache, faculty_cache)

                    subj_data = record.get("subject")
                    if not isinstance(subj_data, dict):
                        raise ValueError(f"FacultyMapping {ext_id} missing nested 'subject' object.")
                    subject = _upsert_mapping_subject(subj_data, subject_cache)

                    sec_data = record.get("section") or {}
                    ext_section_id = safe_int(sec_data.get("id"))
                    section = section_cache.get(ext_section_id) if ext_section_id is not None else None
                    if section is None and ext_section_id is not None:
                        rel_status = FacultyMapping.STATUS_UNRESOLVED_SECTION
                        sync_log.unresolved_count += 1
                        errors.append(
                            {
                                "external_id": ext_id,
                                "type": "unresolved_section",
                                "external_section_id": ext_section_id,
                            }
                        )
                    else:
                        rel_status = FacultyMapping.STATUS_RESOLVED

                    sub_sec = record.get("sub_section") or {}
                    mapping_school, mapping_ext_school_id, mapping_ext_school_name = _resolve_mapping_school(
                        fac_data, section, school_cache
                    )

                    _, created = FacultyMapping.objects.update_or_create(
                        external_id=int(ext_id),
                        defaults={
                            "academic_session": academic_session,
                            "faculty": faculty,
                            "subject": subject,
                            "school": mapping_school,
                            "external_school_id": mapping_ext_school_id,
                            "external_school_name": mapping_ext_school_name,
                            "section": section,
                            "external_section_id": ext_section_id,
                            "sub_section_external_id": safe_int(sub_sec.get("id")),
                            "sub_section_name": sub_sec.get("name"),
                            "sub_section_student_count": safe_int(sub_sec.get("student_count")),
                            "student_count": safe_int(record.get("student_count"), 0) or 0,
                            "relationship_status": rel_status,
                            "raw_data": record,
                        },
                    )
                    if created:
                        sync_log.created_count += 1
                    else:
                        sync_log.updated_count += 1

                    seen_mapping_ids.add(int(ext_id))
                    seen_faculty_ids.add(faculty.external_id)
                    seen_subject_keys.add((subject.source, subject.external_id))
                except Exception as exc:
                    sync_log.failed_count += 1
                    errors.append({"external_id": ext_id, "error": str(exc)})
                    logger.warning("Failed to import faculty mapping %s: %s", ext_id, exc)

    if sync_log.failed_count == 0 and seen_mapping_ids:
        safe_delete_stale(
            FacultyMapping.objects.exclude(external_id__in=seen_mapping_ids),
            errors,
            "FacultyMapping",
        )
        safe_delete_stale(
            Faculty.objects.exclude(external_id__in=seen_faculty_ids),
            errors,
            "Faculty",
        )
        stale_subject_pks = [
            s.pk for s in Subject.objects.all() if (s.source, s.external_id) not in seen_subject_keys
        ]
        if stale_subject_pks:
            safe_delete_stale(
                Subject.objects.filter(pk__in=stale_subject_pks),
                errors,
                "Subject",
            )

    sync_log.error_details = errors


def sync_faculty_mappings(
    triggered_by=None,
    client: ExternalApiClient | None = None,
) -> ApiSyncLog:
    """Synchronize Faculty, Subject, and FacultyMapping records from Faculty Mapping API."""
    return run_sync_job(
        api_source=ApiSyncLog.SOURCE_FACULTY_MAPPINGS,
        worker=_sync_faculty_mappings_worker,
        triggered_by=triggered_by,
        client=client,
    )

