"""Role-based permissions for Administrator, Timetable Manager, Reviewer, and Viewer."""

from rest_framework.permissions import SAFE_METHODS, BasePermission

ROLE_ADMINISTRATOR = "administrator"
ROLE_TIMETABLE_MANAGER = "timetable_manager"
ROLE_REVIEWER = "reviewer"
ROLE_VIEWER = "viewer"

ALL_ROLES = (
    ROLE_ADMINISTRATOR,
    ROLE_TIMETABLE_MANAGER,
    ROLE_REVIEWER,
    ROLE_VIEWER,
)


def get_user_role(user) -> str:
    """Resolve the highest-privilege role for a Django user."""
    if not user or not user.is_authenticated:
        return ROLE_VIEWER
    if user.is_superuser:
        return ROLE_ADMINISTRATOR
    group_names = set(user.groups.values_list("name", flat=True))
    for role in ALL_ROLES:
        if role in group_names:
            return role
    return ROLE_VIEWER


class IsAdministrator(BasePermission):
    """Allow access only to Administrators or superusers."""

    def has_permission(self, request, _view):
        return (
            bool(request.user and request.user.is_authenticated)
            and get_user_role(request.user) == ROLE_ADMINISTRATOR
        )


class IsTimetableManagerOrAdmin(BasePermission):
    """Allow access to Timetable Managers and Administrators."""

    def has_permission(self, request, _view):
        return (
            bool(request.user and request.user.is_authenticated)
            and get_user_role(request.user) in (ROLE_ADMINISTRATOR, ROLE_TIMETABLE_MANAGER)
        )


class IsReviewerOrAdmin(BasePermission):
    """Allow access to Reviewers and Administrators."""

    def has_permission(self, request, _view):
        return (
            bool(request.user and request.user.is_authenticated)
            and get_user_role(request.user) in (ROLE_ADMINISTRATOR, ROLE_REVIEWER)
        )


class IsManagerOrReadOnly(BasePermission):
    """Allow read-only access to anyone, and write access to Managers or Admins."""

    def has_permission(self, request, _view):
        if request.method in SAFE_METHODS:
            return True
        return (
            bool(request.user and request.user.is_authenticated)
            and get_user_role(request.user) in (ROLE_ADMINISTRATOR, ROLE_TIMETABLE_MANAGER)
        )

