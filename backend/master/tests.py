"""Automated tests for master data, infrastructure CRUD, and sync REST APIs."""

from datetime import time
from unittest.mock import patch

from django.contrib.auth.models import Group, User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from master.permissions import (
    ROLE_ADMINISTRATOR,
    ROLE_REVIEWER,
    ROLE_TIMETABLE_MANAGER,
    ROLE_VIEWER,
)

from master.models import (
    AcademicSession,
    ApiSyncLog,
    Branch,
    Classroom,
    Faculty,
    FacultyMapping,
    Programme,
    School,
    Section,
    Subject,
    TimetableConfiguration,
)


class MasterAndIntegrationApiTests(APITestCase):
    """Verify REST endpoints return database-backed records and enforce validation."""

    def setUp(self):
        admin_group, _ = Group.objects.get_or_create(name=ROLE_ADMINISTRATOR)
        self.admin_user = User.objects.create_user(username="admin_test", password="pw")
        self.admin_user.groups.add(admin_group)
        self.client.force_authenticate(user=self.admin_user)

        self.school = School.objects.create(
            source="auth", external_id=101, name="Test School", short_form="TS"
        )
        self.programme = Programme.objects.create(
            name="Test Programme", short_form="TP", school=self.school
        )
        self.branch = Branch.objects.create(
            source="auth", external_id=201, programme=self.programme, name="Test Branch", short_form="TB"
        )
        self.session = AcademicSession.objects.create(name="2099-00")
        self.section = Section.objects.create(
            external_id=301,
            section_name="A1",
            semester="III",
            academic_session=self.session,
            school=self.school,
            programme=self.programme,
            branch=self.branch,
            student_count=40,
        )
        self.faculty = Faculty.objects.create(
            external_id=401,
            name="Dr. Test",
            registration_no="FAC-01",
            school=self.school,
        )
        self.subject = Subject.objects.create(
            source="mis",
            external_id=501,
            subject_code="TST-301",
            subject_name="Test Subject",
            subject_type="Theory",
        )
        self.mapping = FacultyMapping.objects.create(
            external_id=601,
            academic_session=self.session,
            faculty=self.faculty,
            subject=self.subject,
            section=self.section,
            external_section_id=301,
            student_count=40,
        )

    def test_master_list_and_detail_endpoints(self):
        for name in (
            "school-list",
            "programme-list",
            "branch-list",
            "academic-session-list",
            "faculty-list",
            "section-list",
            "subject-list",
            "faculty-mapping-list",
        ):
            resp = self.client.get(reverse(name))
            self.assertEqual(resp.status_code, status.HTTP_200_OK, name)
            self.assertEqual(resp.data["count"], 1, name)

        detail = self.client.get(reverse("section-detail", args=[self.section.id]))
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertIn("raw_data", detail.data)

    def test_master_endpoints_are_read_only(self):
        resp = self.client.post(reverse("school-list"), {"name": "Fake"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_dashboard_stats_and_dynamic_filter_options(self):
        stats_resp = self.client.get(reverse("dashboard-stats"))
        self.assertEqual(stats_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_resp.data["counts"]["sections"], 1)
        self.assertEqual(stats_resp.data["counts"]["faculty"], 1)

        filter_resp = self.client.get(
            reverse("filter-options"),
            {"academic_session": self.session.id, "programme": self.programme.id},
        )
        self.assertEqual(filter_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(filter_resp.data["semesters"], ["III"])
        self.assertEqual(len(filter_resp.data["programmes"]), 1)

    def test_classroom_and_configuration_crud_and_validation(self):
        room_resp = self.client.post(
            reverse("classroom-list"),
            {"name": "Room-101", "room_type": "classroom", "capacity": 60},
            format="json",
        )
        self.assertEqual(room_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Classroom.objects.count(), 1)

        bad_cfg = self.client.post(
            reverse("timetable-configuration-list"),
            {
                "name": "Invalid Lunch",
                "lunch_start_time": "13:40:00",
                "lunch_end_time": "12:40:00",
            },
            format="json",
        )
        self.assertEqual(bad_cfg.status_code, status.HTTP_400_BAD_REQUEST)

        from master.models import School

        school = School.objects.create(source="auth", external_id=9901, name="Test School")
        good_cfg = self.client.post(
            reverse("timetable-configuration-list"),
            {
                "school": school.id,
                "name": "Default Rules",
                "period_duration_minutes": 50,
                "lunch_start_time": time(12, 40).isoformat(),
                "lunch_end_time": time(13, 40).isoformat(),
                "is_default": True,
            },
            format="json",
        )
        self.assertEqual(good_cfg.status_code, status.HTTP_201_CREATED)
        self.assertEqual(TimetableConfiguration.objects.count(), 1)

    def test_trigger_sync_endpoint_validation_and_execution(self):
        bad_resp = self.client.post(
            reverse("trigger-sync"), {"source": "unknown"}, format="json"
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        fake_log = ApiSyncLog.objects.create(
            api_source=ApiSyncLog.SOURCE_SECTIONS,
            status=ApiSyncLog.STATUS_SUCCESS,
            total_fetched=1,
            created_count=1,
        )
        with patch.dict(
            "integrations.views.TriggerSyncAPIView.SOURCE_RUNNERS",
            {ApiSyncLog.SOURCE_SECTIONS: lambda triggered_by=None: fake_log},
        ):
            ok_resp = self.client.post(
                reverse("trigger-sync"), {"source": "sections"}, format="json"
            )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_resp.data["result"]["status"], ApiSyncLog.STATUS_SUCCESS)

        logs_resp = self.client.get(reverse("api-sync-log-list"))
        self.assertEqual(logs_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(logs_resp.data["count"], 1)

    def test_rbac_permissions_and_token_login(self):
        viewer_group, _ = Group.objects.get_or_create(name=ROLE_VIEWER)
        viewer = User.objects.create_user(username="viewer_test", password="pw")
        viewer.groups.add(viewer_group)

        mgr_group, _ = Group.objects.get_or_create(name=ROLE_TIMETABLE_MANAGER)
        mgr = User.objects.create_user(username="mgr_test", password="pw")
        mgr.groups.add(mgr_group)

        # Unauthenticated write is rejected (401)
        self.client.force_authenticate(user=None)
        unauth_sync = self.client.post(reverse("trigger-sync"), {"source": "sections"}, format="json")
        self.assertEqual(unauth_sync.status_code, status.HTTP_401_UNAUTHORIZED)

        # Token login returns token + role
        login_resp = self.client.post(
            reverse("auth-login"),
            {"username": "mgr_test", "password": "pw"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(login_resp.data["user"]["role"], ROLE_TIMETABLE_MANAGER)
        self.assertIn("token", login_resp.data)

        # Manager cannot trigger sync (403)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {login_resp.data['token']}")
        mgr_sync = self.client.post(reverse("trigger-sync"), {"source": "sections"}, format="json")
        self.assertEqual(mgr_sync.status_code, status.HTTP_403_FORBIDDEN)

        # Viewer cannot create classroom (403)
        self.client.credentials()
        self.client.force_authenticate(user=viewer)
        viewer_room = self.client.post(
            reverse("classroom-list"),
            {"name": "Denied-Room", "room_type": "classroom", "capacity": 30},
            format="json",
        )
        self.assertEqual(viewer_room.status_code, status.HTTP_403_FORBIDDEN)


class DynamicEndToEndAdaptationTests(APITestCase):
    """Verify empty DB -> sync -> new API records -> filter-options -> generate -> publish."""

    def test_new_api_records_appear_and_schedule_without_code_changes(self):
        from datetime import time
        from unittest.mock import MagicMock, patch
        from integrations.api_client import ApiPage, ExternalApiClient
        from integrations.faculty_mapping import sync_faculty_mappings
        from integrations.sections import sync_sections
        from master.models import TimetableConfiguration
        from scheduler.services import generate_time_slots_for_configuration

        admin_group, _ = Group.objects.get_or_create(name=ROLE_ADMINISTRATOR)
        admin = User.objects.create_user(username="e2e_admin", password="pw")
        admin.groups.add(admin_group)
        self.client.force_authenticate(user=admin)

        mock_client = MagicMock(spec=ExternalApiClient)
        sec_record = {
            "id": 7701,
            "section_name": "E2E-A",
            "semester": "V",
            "session": "2099-00",
            "school": {"id": 8801, "name": "Dynamic School", "short_form": "DS"},
            "programme": {"id": 8802, "name": "Dynamic Prog", "short_form": "DP"},
            "branch": {"id": 8803, "name": "Dynamic Branch", "short_form": "DB"},
            "enrolled_students": 35,
            "student_count": 35,
        }
        fm_record = {
            "id": 7702,
            "session": "2099-00",
            "faculty": {
                "id": 8804,
                "kind": "campus",
                "name": "Dr. Dynamic",
                "registration_no": "DYN-1",
                "school_id": 8801,
                "school_name": "Dynamic School",
            },
            "subject": {
                "id": 8805,
                "source": "mis",
                "subject_code": "DYN-501",
                "subject_name": "Dynamic Systems",
                "subject_type": "Theory",
                "lecture_credits": 2.0,
                "tutorial_credits": 0.0,
                "practical_credits": 0.0,
                "contact_hours": 2.0,
            },
            "section": {"id": 7701, "section_name": "E2E-A"},
            "sub_section": None,
            "student_count": 35,
        }

        with self.settings(
            EXTERNAL_APIS={
                "SECTIONS_API_URL": "https://example.invalid/sections/",
                "FACULTY_MAPPING_API_URL": "https://example.invalid/fm/",
                "REQUEST_TIMEOUT": 10,
            }
        ):
            mock_client.iter_pages.return_value = [
                ApiPage(records=[sec_record], count=1, limit=500, offset=0, has_more=False)
            ]
            sync_sections(client=mock_client)

            mock_client.iter_pages.return_value = [
                ApiPage(records=[fm_record], count=1, limit=500, offset=0, has_more=False)
            ]
            sync_faculty_mappings(client=mock_client)

        # Verify filter-options dynamically surfaces the imported school/programme/semester
        opts = self.client.get(reverse("filter-options")).data
        self.assertEqual([s["name"] for s in opts["schools"]], ["Dynamic School"])
        self.assertEqual([p["name"] for p in opts["programmes"]], ["Dynamic Prog"])
        self.assertEqual(opts["semesters"], ["V"])

        # Configure room, config, and slots, then generate -> review -> publish
        self.client.post(
            reverse("classroom-list"),
            {"name": "DYN-101", "room_type": "classroom", "capacity": 50},
            format="json",
        )
        from master.models import School

        dyn_school = School.objects.get(name="Dynamic School")
        cfg = TimetableConfiguration.objects.create(
            school=dyn_school,
            name="E2E Config",
            period_duration_minutes=50,
            lunch_start_time=time(12, 40),
            lunch_end_time=time(13, 40),
            is_default=True,
        )
        generate_time_slots_for_configuration(cfg, "09:20", "17:00", overwrite=True)

        sess_id = AcademicSession.objects.get(name="2099-00").id
        prog_id = Programme.objects.get(name="Dynamic Prog").id
        gen = self.client.post(
            reverse("timetable-generate"),
            {"academic_session": sess_id, "programme": prog_id, "semester": "V"},
            format="json",
        )
        self.assertEqual(gen.status_code, status.HTTP_201_CREATED)
        tt_id = gen.data["timetable"]["id"]
        self.assertTrue(gen.data["validation"]["is_valid"])

        self.assertEqual(
            self.client.post(reverse("timetable-review", args=[tt_id])).status_code,
            status.HTTP_200_OK,
        )
        pub = self.client.post(reverse("timetable-publish", args=[tt_id]))
        self.assertEqual(pub.status_code, status.HTTP_200_OK)
        self.assertEqual(pub.data["status"], "published")
