"""DRF endpoints for triggering external API synchronization and viewing sync history."""

from rest_framework import status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from integrations.curriculum_scheme import sync_curriculum_scheme
from integrations.faculty_mapping import sync_faculty_mappings
from integrations.sections import sync_sections
from integrations.sync_services import sync_all
from master.models import ApiSyncLog
from master.permissions import IsAdministrator
from master.serializers import ApiSyncLogSerializer


class ApiSyncLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only endpoint for inspecting synchronization history and error logs."""

    queryset = ApiSyncLog.objects.all()
    serializer_class = ApiSyncLogSerializer
    filterset_fields = ["api_source", "status"]
    ordering_fields = ["started_at", "completed_at"]


class TriggerSyncAPIView(APIView):
    """Trigger synchronization for a specific API source or all APIs in dependency order."""

    permission_classes = [IsAdministrator]

    SOURCE_RUNNERS = {
        ApiSyncLog.SOURCE_SECTIONS: sync_sections,
        ApiSyncLog.SOURCE_CURRICULUM_SCHEME: sync_curriculum_scheme,
        ApiSyncLog.SOURCE_FACULTY_MAPPINGS: sync_faculty_mappings,
    }

    def post(self, request):
        source = request.data.get("source")
        user = request.user if request.user and request.user.is_authenticated else None

        if source == ApiSyncLog.SOURCE_ALL:
            logs = sync_all(triggered_by=user)
            return Response(
                {
                    "source": source,
                    "results": {
                        key: ApiSyncLogSerializer(log).data for key, log in logs.items()
                    },
                },
                status=status.HTTP_200_OK,
            )

        runner = self.SOURCE_RUNNERS.get(source)
        if runner is None:
            return Response(
                {
                    "detail": (
                        "Invalid 'source'. Must be one of: "
                        "'sections', 'curriculum_scheme', 'faculty_mappings', 'all'."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        log = runner(triggered_by=user)
        return Response(
            {"source": source, "result": ApiSyncLogSerializer(log).data},
            status=status.HTTP_200_OK,
        )
