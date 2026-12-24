"""Tests for Phase 11 scheduling infrastructure services and endpoints."""

from datetime import time

from django.contrib.auth.models import Group, User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from master.permissions import ROLE_ADMINISTRATOR

from master.models import (
    AcademicSession,
    Classroom,
    Faculty,
    FacultyMapping,
    Programme,
    School,
    Section,
    Subject,
    SubjectRequirement,
    TimeSlot,
    Timetable,
    TimetableConfiguration,
    TimetableEntry,
)
from scheduler.services import generate_time_slots_for_configuration


class SchedulingInfrastructureTests(APITestCase):
    """Verify TimeSlot generation and SubjectRequirement initialization."""

    def setUp(self):
        admin_group, _ = Group.objects.get_or_create(name=ROLE_ADMINISTRATOR)
        admin_user = User.objects.create_user(username="sched_admin1", password="pw")
        admin_user.groups.add(admin_group)
        self.client.force_authenticate(user=admin_user)

        self.school = School.objects.create(source="auth", external_id=9001, name="Test Sched School")
        self.config = TimetableConfiguration.objects.create(
            school=self.school,
            name="Standard 50m",
            working_days=[0, 1, 2, 3, 4],
            period_duration_minutes=50,
            lunch_start_time=time(12, 40),
            lunch_end_time=time(13, 40),
            is_default=True,
        )

    def test_generate_slots_honors_period_duration_and_lunch_break(self):
        url = reverse("timetable-configuration-generate-slots", args=[self.config.id])
        resp = self.client.post(
            url,
            {"day_start": "09:20", "day_end": "17:00", "overwrite": True},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        monday_slots = TimeSlot.objects.filter(configuration=self.config, day_of_week=0).order_by(
            "slot_number"
        )
        self.assertGreater(monday_slots.count(), 5)

        lunch_slots = monday_slots.filter(is_lunch_break=True)
        self.assertEqual(lunch_slots.count(), 1)
        self.assertEqual(lunch_slots.first().start_time, time(12, 40))
        self.assertEqual(lunch_slots.first().end_time, time(13, 40))

        # No teaching slot overlaps lunch break
        for slot in monday_slots.filter(is_lunch_break=False):
            overlaps_lunch = slot.start_time < time(13, 40) and slot.end_time > time(12, 40)
            self.assertFalse(overlaps_lunch, f"Slot {slot} overlaps lunch!")

    def test_initialize_subject_requirements_from_faculty_mappings(self):
        school = School.objects.create(source="auth", external_id=1, name="Test School")
        prog = Programme.objects.create(name="Test Prog", school=school)
        sess = AcademicSession.objects.create(name="2099-00")
        sec = Section.objects.create(
            external_id=10,
            section_name="A",
            semester="I",
            academic_session=sess,
            school=school,
            programme=prog,
        )
        fac = Faculty.objects.create(external_id=20, name="Prof. Test")
        subj = Subject.objects.create(
            source="mis",
            external_id=30,
            subject_code="CS-101",
            subject_name="Intro Lab",
            subject_type="Practical",
            lecture_credits=0,
            tutorial_credits=0,
            practical_credits=2,
        )
        FacultyMapping.objects.create(
            external_id=40,
            academic_session=sess,
            faculty=fac,
            subject=subj,
            section=sec,
        )

        url = reverse("subject-requirement-initialize")
        resp = self.client.post(
            url,
            {"academic_session": sess.id, "programme": prog.id, "semester": "I"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["count"], 1)
        self.assertTrue(resp.data["requirements"][0]["requires_lab"])


class TimetableGenerationEngineTests(APITestCase):
    """Verify automated generation, practical blocks, university-wide clash prevention, and publication."""

    def setUp(self):
        admin_group, _ = Group.objects.get_or_create(name=ROLE_ADMINISTRATOR)
        admin_user = User.objects.create_user(username="sched_admin1", password="pw")
        admin_user.groups.add(admin_group)
        self.client.force_authenticate(user=admin_user)

        self.school = School.objects.create(source="auth", external_id=1, name="Engineering")
        self.config = TimetableConfiguration.objects.create(
            school=self.school,
            name="Uni 50m",
            working_days=[0, 1, 2, 3, 4],
            period_duration_minutes=50,
            lunch_start_time=time(12, 40),
            lunch_end_time=time(13, 40),
            practical_consecutive_periods=2,
            is_default=True,
        )
        generate_time_slots_for_configuration(self.config, "09:20", "17:00", overwrite=True)

        self.prog1 = Programme.objects.create(name="B.Tech CSE", school=self.school)
        self.prog2 = Programme.objects.create(name="BCA", school=self.school)
        self.session = AcademicSession.objects.create(name="2099-00")

        self.sec_a = Section.objects.create(
            external_id=101,
            section_name="CSE-A",
            semester="III",
            academic_session=self.session,
            school=self.school,
            programme=self.prog1,
            student_count=50,
        )
        self.sec_b = Section.objects.create(
            external_id=102,
            section_name="CSE-B",
            semester="III",
            academic_session=self.session,
            school=self.school,
            programme=self.prog1,
            student_count=50,
        )
        self.sec_bca = Section.objects.create(
            external_id=103,
            section_name="BCA-A",
            semester="I",
            academic_session=self.session,
            school=self.school,
            programme=self.prog2,
            student_count=40,
        )

        self.fac1 = Faculty.objects.create(external_id=201, name="Dr. Alpha")
        self.fac2 = Faculty.objects.create(external_id=202, name="Prof. Beta")

        self.subj_theory = Subject.objects.create(
            source="mis",
            external_id=301,
            subject_code="CS-301",
            subject_name="Algorithms",
            subject_type="Theory",
        )
        self.subj_lab = Subject.objects.create(
            source="mis",
            external_id=302,
            subject_code="CS-302",
            subject_name="Algorithms Lab",
            subject_type="Practical",
        )

        self.room1 = Classroom.objects.create(
            name="CR-101", room_type=Classroom.ROOM_CLASSROOM, capacity=60
        )
        self.room2 = Classroom.objects.create(
            name="CR-102", room_type=Classroom.ROOM_CLASSROOM, capacity=60
        )
        self.lab1 = Classroom.objects.create(
            name="LAB-1", room_type=Classroom.ROOM_LABORATORY, capacity=60
        )

        # Shared faculty (fac1) teaches CSE-A and CSE-B and BCA-A
        FacultyMapping.objects.create(
            external_id=401,
            academic_session=self.session,
            faculty=self.fac1,
            subject=self.subj_theory,
            section=self.sec_a,
            student_count=50,
        )
        FacultyMapping.objects.create(
            external_id=402,
            academic_session=self.session,
            faculty=self.fac1,
            subject=self.subj_theory,
            section=self.sec_b,
            student_count=50,
        )
        FacultyMapping.objects.create(
            external_id=403,
            academic_session=self.session,
            faculty=self.fac2,
            subject=self.subj_lab,
            section=self.sec_a,
            student_count=50,
        )
        FacultyMapping.objects.create(
            external_id=404,
            academic_session=self.session,
            faculty=self.fac1,
            subject=self.subj_theory,
            section=self.sec_bca,
            student_count=40,
        )

        SubjectRequirement.objects.create(
            subject=self.subj_theory,
            academic_session=self.session,
            programme=self.prog1,
            semester="III",
            theory_periods_per_week=2,
            requires_lab=False,
        )
        SubjectRequirement.objects.create(
            subject=self.subj_lab,
            academic_session=self.session,
            programme=self.prog1,
            semester="III",
            practical_sessions_per_week=1,
            practical_consecutive_periods=2,
            requires_lab=True,
        )

    def test_generate_validate_review_publish_and_revise_workflow(self):
        gen_url = reverse("timetable-generate")
        resp = self.client.post(
            gen_url,
            {
                "academic_session": self.session.id,
                "programme": self.prog1.id,
                "semester": "III",
                "configuration": self.config.id,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        tt_id = resp.data["timetable"]["id"]
        self.assertTrue(resp.data["validation"]["is_valid"])
        self.assertEqual(resp.data["validation"]["total_clashes"], 0)

        # Verify practical block uses 2 consecutive periods in LAB-1
        prac_entries = TimetableEntry.objects.filter(
            timetable_id=tt_id, session_type=TimetableEntry.SESSION_PRACTICAL
        ).order_by("time_slot__slot_number")
        self.assertEqual(prac_entries.count(), 2)
        self.assertEqual(prac_entries[0].classroom.room_type, Classroom.ROOM_LABORATORY)
        self.assertEqual(
            prac_entries[1].time_slot.slot_number,
            prac_entries[0].time_slot.slot_number + 1,
        )

        # Generate for second programme in same session; fac1 must not clash university-wide
        resp2 = self.client.post(
            gen_url,
            {
                "academic_session": self.session.id,
                "programme": self.prog2.id,
                "semester": "I",
                "configuration": self.config.id,
            },
            format="json",
        )
        self.assertEqual(resp2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp2.data["validation"]["total_clashes"], 0)

        # Review & Publish v1
        self.assertEqual(
            self.client.post(reverse("timetable-review", args=[tt_id])).status_code,
            status.HTTP_200_OK,
        )
        pub = self.client.post(reverse("timetable-publish", args=[tt_id]))
        self.assertEqual(pub.status_code, status.HTTP_200_OK)
        self.assertEqual(pub.data["status"], Timetable.STATUS_PUBLISHED)

        # Revise creates v2 without overwriting v1
        rev = self.client.post(reverse("timetable-revise", args=[tt_id]))
        self.assertEqual(rev.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rev.data["version"], 2)
        self.assertEqual(Timetable.objects.get(pk=tt_id).status, Timetable.STATUS_PUBLISHED)

    def test_publish_blocks_invalid_timetable_with_clash(self):
        resp = self.client.post(
            reverse("timetable-generate"),
            {
                "academic_session": self.session.id,
                "programme": self.prog1.id,
                "semester": "III",
                "configuration": self.config.id,
            },
            format="json",
        )
        tt_id = resp.data["timetable"]["id"]
        # Inject a lunch-break entry to make it invalid
        lunch_slot = TimeSlot.objects.filter(configuration=self.config, is_lunch_break=True).first()
        TimetableEntry.objects.create(
            timetable_id=tt_id,
            section=self.sec_a,
            subject=self.subj_theory,
            faculty=self.fac2,
            classroom=self.room1,
            time_slot=lunch_slot,
            session_type=TimetableEntry.SESSION_THEORY,
        )
        pub = self.client.post(reverse("timetable-publish", args=[tt_id]))
        self.assertEqual(pub.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(pub.data["validation"]["is_valid"])
        self.assertGreater(len(pub.data["validation"]["lunch_violations"]), 0)
