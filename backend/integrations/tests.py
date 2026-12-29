"""Unit tests for ExternalApiClient and synchronization services (isolated mocks)."""

from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, TestCase, override_settings
import requests

from integrations.api_client import (
    ApiConfigurationError,
    ApiConnectionError,
    ApiPage,
    ApiResponseValidationError,
    ExternalApiClient,
    get_configured_api_url,
)
from integrations.curriculum_scheme import sync_curriculum_scheme
from integrations.faculty_mapping import sync_faculty_mappings
from integrations.sections import sync_sections
from master.models import (
    ApiSyncLog,
    CurriculumScheme,
    Faculty,
    FacultyMapping,
    Section,
    Subject,
)


class ExternalApiClientTests(SimpleTestCase):
    """Verify pagination, validation, and error handling using isolated mocks."""

    @override_settings(EXTERNAL_APIS={"SECTIONS_API_URL": ""})
    def test_missing_api_url_raises_configuration_error(self):
        with self.assertRaises(ApiConfigurationError):
            get_configured_api_url("SECTIONS_API_URL")

    def test_empty_url_raises_configuration_error(self):
        client = ExternalApiClient()
        with self.assertRaises(ApiConfigurationError):
            client.fetch_page("")

    def test_dynamic_offset_limit_pagination(self):
        client = ExternalApiClient(rate_limit_delay=0)
        page1 = MagicMock(
            status_code=200,
            json=lambda: {
                "count": 3,
                "limit": 2,
                "offset": 0,
                "results": [{"id": 1}, {"id": 2}],
            },
        )
        page2 = MagicMock(
            status_code=200,
            json=lambda: {
                "count": 3,
                "limit": 2,
                "offset": 2,
                "results": [{"id": 3}],
            },
        )

        with patch.object(client.session, "get", side_effect=[page1, page2]) as mock_get:
            records = client.fetch_all("https://example.invalid/api/items/", page_size=2)

        self.assertEqual([r["id"] for r in records], [1, 2, 3])
        self.assertEqual(mock_get.call_count, 2)

    def test_http_error_raises_connection_error(self):
        client = ExternalApiClient()
        error_resp = MagicMock(status_code=503, text="Service Unavailable")
        with patch.object(client.session, "get", return_value=error_resp):
            with self.assertRaises(ApiConnectionError):
                client.fetch_page("https://example.invalid/api/items/")

    def test_network_timeout_raises_connection_error(self):
        client = ExternalApiClient()
        with patch.object(
            client.session,
            "get",
            side_effect=requests.Timeout("Read timed out"),
        ):
            with self.assertRaises(ApiConnectionError):
                client.fetch_page("https://example.invalid/api/items/")

    def test_invalid_json_raises_validation_error(self):
        client = ExternalApiClient()
        bad_resp = MagicMock(status_code=200)
        bad_resp.json.side_effect = ValueError("Expecting value")
        with patch.object(client.session, "get", return_value=bad_resp):
            with self.assertRaises(ApiResponseValidationError):
                client.fetch_page("https://example.invalid/api/items/")

    def test_changed_pagination_structure_raises_validation_error(self):
        client = ExternalApiClient()
        changed_resp = MagicMock(
            status_code=200,
            json=lambda: {"items": [{"id": 1}], "total": 1},
        )
        with patch.object(client.session, "get", return_value=changed_resp):
            with self.assertRaises(ApiResponseValidationError):
                client.fetch_page("https://example.invalid/api/items/")


@override_settings(
    EXTERNAL_APIS={
        "SECTIONS_API_URL": "https://example.invalid/sections/",
        "CURRICULUM_SCHEME_API_URL": "https://example.invalid/curriculum/",
        "FACULTY_MAPPING_API_URL": "https://example.invalid/faculty-mappings/",
        "REQUEST_TIMEOUT": 10,
    }
)
class SynchronizationServiceTests(TestCase):
    """Verify idempotent sync, raw_data/zero/null preservation, and failure safety."""

    def test_sections_sync_is_idempotent_and_preserves_data(self):
        mock_client = MagicMock(spec=ExternalApiClient)
        sample_record = {
            "id": 9001,
            "section_name": "Sec-Test",
            "semester": "III",
            "session": "2099-00",
            "batch": None,
            "academic_year": None,
            "school": {"id": 10, "name": "Test School", "short_form": "TS"},
            "programme": {"id": 20, "name": "Test Prog", "short_form": "TP"},
            "branch": {"id": 30, "name": "Test Branch", "short_form": "TB"},
            "legacy_programme": None,
            "enrolled_students": 45,
            "student_count": 45,
        }
        mock_client.iter_pages.return_value = [
            ApiPage(records=[sample_record], count=1, limit=500, offset=0, has_more=False)
        ]

        log1 = sync_sections(client=mock_client)
        self.assertEqual(log1.status, ApiSyncLog.STATUS_SUCCESS)
        self.assertEqual(log1.created_count, 1)
        self.assertEqual(Section.objects.count(), 1)

        # Second run must update, never duplicate
        mock_client.iter_pages.return_value = [
            ApiPage(records=[sample_record], count=1, limit=500, offset=0, has_more=False)
        ]
        log2 = sync_sections(client=mock_client)
        self.assertEqual(log2.created_count, 0)
        self.assertEqual(log2.updated_count, 1)
        self.assertEqual(Section.objects.count(), 1)
        self.assertEqual(Section.objects.first().raw_data, sample_record)

    def test_curriculum_preserves_zero_and_null_values(self):
        mock_client = MagicMock(spec=ExternalApiClient)
        record = {
            "id": 8001,
            "subject_code": "TST-101",
            "subject_name": "Test Lab",
            "subject_type": "Practical",
            "programme": {
                "id": 20,
                "school_id": 10,
                "school_name": "Test School",
                "academic_year": "2099",
                "course": "Test Course",
                "branch": "Test Branch",
                "semester": "I",
                "type": "SemesterWise",
            },
            "scheme": {
                "id": 7001,
                "midterm1": 0,
                "midterm2": 0,
                "class_participation": 10,
                "endterm_theory": 0,
                "endterm_practical": 50,
                "internal_viva": 0,
                "prograssive": 0,
                "lecture_credits": 0,
                "tutorial_credits": 0,
                "practical_credits": 2,
                "total_credits": 2,
                "total_tutorial_credits": 0,
                "total_practical_credits": 2,
                "contact_hours": 4,
                "is_new": None,
                "introduction_year": None,
            },
        }
        mock_client.iter_pages.return_value = [
            ApiPage(records=[record], count=1, limit=500, offset=0, has_more=False)
        ]

        log = sync_curriculum_scheme(client=mock_client)
        self.assertEqual(log.status, ApiSyncLog.STATUS_SUCCESS)
        scheme = CurriculumScheme.objects.get(subject__external_id=8001)
        self.assertEqual(scheme.midterm1, 0)
        self.assertEqual(scheme.endterm_theory, 0)
        self.assertIsNone(scheme.is_new)
        self.assertIsNone(scheme.introduction_year)
        self.assertEqual(Subject.objects.get(external_id=8001).source, "prabandh")

    def test_faculty_mapping_deduplicates_faculty_and_logs_unresolved_section(self):
        mock_client = MagicMock(spec=ExternalApiClient)
        records = [
            {
                "id": 5001,
                "session": "2099-00",
                "faculty": {
                    "id": 3001,
                    "kind": "campus",
                    "name": "Prof. Mock",
                    "registration_no": "REG-1",
                    "school_id": 10,
                    "school_name": "Test School",
                },
                "subject": {
                    "id": 4001,
                    "source": "mis",
                    "subject_code": "M-101",
                    "subject_name": "Mock Subject",
                    "subject_type": "Theory",
                    "lecture_credits": 3.0,
                    "tutorial_credits": 0.0,
                    "practical_credits": 0.0,
                    "contact_hours": 3.0,
                },
                "section": {"id": 999999, "section_name": "Missing"},
                "sub_section": None,
                "student_count": 30,
            },
            {
                "id": 5002,
                "session": "2099-00",
                "faculty": {
                    "id": 3001,
                    "kind": "campus",
                    "name": "Prof. Mock",
                    "registration_no": "REG-1",
                    "school_id": 10,
                    "school_name": "Test School",
                },
                "subject": {
                    "id": 4002,
                    "source": "mis",
                    "subject_code": "M-102",
                    "subject_name": "Mock Subject 2",
                    "subject_type": "Theory",
                    "lecture_credits": 3.0,
                    "tutorial_credits": 0.0,
                    "practical_credits": 0.0,
                    "contact_hours": 3.0,
                },
                "section": {"id": 999999, "section_name": "Missing"},
                "sub_section": None,
                "student_count": 30,
            },
        ]
        mock_client.iter_pages.return_value = [
            ApiPage(records=records, count=2, limit=500, offset=0, has_more=False)
        ]

        log = sync_faculty_mappings(client=mock_client)
        self.assertEqual(log.status, ApiSyncLog.STATUS_PARTIAL)
        self.assertEqual(log.unresolved_count, 2)
        self.assertEqual(Faculty.objects.count(), 1)
        self.assertEqual(FacultyMapping.objects.count(), 2)
        self.assertEqual(Section.objects.count(), 0)

    def test_faculty_mapping_preserves_multiple_schools_per_faculty(self):
        from master.models import School

        school_a = School.objects.create(source="auth", external_id=101, name="School A", short_form="SA")
        school_b = School.objects.create(source="auth", external_id=102, name="School B", short_form="SB")
        mock_client = MagicMock(spec=ExternalApiClient)
        records = [
            {
                "id": 6001,
                "session": "2099-00",
                "faculty": {
                    "id": 3100,
                    "kind": "campus",
                    "name": "Prof. Cross School",
                    "registration_no": "REG-CS",
                    "school_id": 101,
                    "school_name": "School A",
                },
                "subject": {
                    "id": 4101,
                    "source": "mis",
                    "subject_code": "BCA-101",
                    "subject_name": "Intro to BCA",
                    "subject_type": "Theory",
                },
                "section": None,
                "sub_section": None,
                "student_count": 40,
            },
            {
                "id": 6002,
                "session": "2099-00",
                "faculty": {
                    "id": 3100,
                    "kind": "campus",
                    "name": "Prof. Cross School",
                    "registration_no": "REG-CS",
                    "school_id": 102,
                    "school_name": "School B",
                },
                "subject": {
                    "id": 4102,
                    "source": "mis",
                    "subject_code": "BT-101",
                    "subject_name": "Intro to B.Tech",
                    "subject_type": "Theory",
                },
                "section": None,
                "sub_section": None,
                "student_count": 50,
            },
        ]
        mock_client.iter_pages.return_value = [
            ApiPage(records=records, count=2, limit=500, offset=0, has_more=False)
        ]

        sync_faculty_mappings(client=mock_client)
        self.assertEqual(Faculty.objects.count(), 1)
        m1 = FacultyMapping.objects.get(external_id=6001)
        m2 = FacultyMapping.objects.get(external_id=6002)
        self.assertEqual(m1.school, school_a)
        self.assertEqual(m1.external_school_id, 101)
        self.assertEqual(m2.school, school_b)
        self.assertEqual(m2.external_school_id, 102)

    def test_failed_api_does_not_delete_existing_records(self):
        mock_client = MagicMock(spec=ExternalApiClient)
        mock_client.iter_pages.return_value = [
            ApiPage(
                records=[
                    {
                        "id": 9002,
                        "section_name": "Keep-Me",
                        "semester": "I",
                        "session": "2099-00",
                        "enrolled_students": 10,
                        "student_count": 10,
                    }
                ],
                count=1,
                limit=500,
                offset=0,
                has_more=False,
            )
        ]
        sync_sections(client=mock_client)
        self.assertEqual(Section.objects.count(), 1)

        mock_client.iter_pages.side_effect = ApiConnectionError("Simulated outage")
        failed_log = sync_sections(client=mock_client)
        self.assertEqual(failed_log.status, ApiSyncLog.STATUS_FAILED)
        self.assertEqual(Section.objects.count(), 1)
