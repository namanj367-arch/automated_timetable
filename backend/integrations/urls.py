"""URL routing for external API synchronization endpoints."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ApiSyncLogViewSet, TriggerSyncAPIView

router = DefaultRouter()
router.register("logs", ApiSyncLogViewSet, basename="api-sync-log")

urlpatterns = [
    path("sync/", TriggerSyncAPIView.as_view(), name="trigger-sync"),
    path("", include(router.urls)),
]

