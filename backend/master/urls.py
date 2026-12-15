"""URL routing for master data, dashboard statistics, and internal configuration."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AcademicSessionViewSet,
    BranchViewSet,
    ClassroomViewSet,
    CombinedClassGroupViewSet,
    CurriculumSchemeViewSet,
    DashboardStatsAPIView,
    DynamicFilterOptionsAPIView,
    ExternalProgrammeMappingViewSet,
    FacultyAvailabilityViewSet,
    FacultyMappingViewSet,
    FacultyViewSet,
    ProgrammeViewSet,
    RoomAvailabilityViewSet,
    SchoolViewSet,
    SectionRoomAssignmentViewSet,
    SectionViewSet,
    SubjectRequirementViewSet,
    SubjectViewSet,
    TimeSlotViewSet,
    TimetableConfigurationViewSet,
)

router = DefaultRouter()
router.register("schools", SchoolViewSet, basename="school")
router.register("programmes", ProgrammeViewSet, basename="programme")
router.register("external-programmes", ExternalProgrammeMappingViewSet, basename="external-programme")
router.register("branches", BranchViewSet, basename="branch")
router.register("academic-sessions", AcademicSessionViewSet, basename="academic-session")
router.register("faculty", FacultyViewSet, basename="faculty")
router.register("sections", SectionViewSet, basename="section")
router.register("subjects", SubjectViewSet, basename="subject")
router.register("curriculum-schemes", CurriculumSchemeViewSet, basename="curriculum-scheme")
router.register("faculty-mappings", FacultyMappingViewSet, basename="faculty-mapping")
router.register("classrooms", ClassroomViewSet, basename="classroom")
router.register("configurations", TimetableConfigurationViewSet, basename="timetable-configuration")
router.register("time-slots", TimeSlotViewSet, basename="time-slot")
router.register("faculty-availabilities", FacultyAvailabilityViewSet, basename="faculty-availability")
router.register("room-availabilities", RoomAvailabilityViewSet, basename="room-availability")
router.register("subject-requirements", SubjectRequirementViewSet, basename="subject-requirement")
router.register("combined-classes", CombinedClassGroupViewSet, basename="combined-class")
router.register("section-rooms", SectionRoomAssignmentViewSet, basename="section-room")

urlpatterns = [
    path("dashboard-stats/", DashboardStatsAPIView.as_view(), name="dashboard-stats"),
    path("filter-options/", DynamicFilterOptionsAPIView.as_view(), name="filter-options"),
    path("", include(router.urls)),
]

