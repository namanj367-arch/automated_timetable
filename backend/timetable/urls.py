"""URL routing for timetable generation, entries, validation, and publication."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    TimetableEntryViewSet,
    TimetableGenerationRunViewSet,
    TimetableViewSet,
)

router = DefaultRouter()
router.register("timetables", TimetableViewSet, basename="timetable")
router.register("entries", TimetableEntryViewSet, basename="timetable-entry")
router.register("generation-runs", TimetableGenerationRunViewSet, basename="generation-run")

urlpatterns = [
    path("", include(router.urls)),
]

