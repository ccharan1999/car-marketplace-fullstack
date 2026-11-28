from rest_framework.permissions import BasePermission


class IsAdmin(BasePermission):
    """Only users with role=admin."""

    message = "Admin access required."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_admin)


class IsMember(BasePermission):
    """Authenticated, non-admin user (buyers/sellers). Admins can't sell or enquire (spec D7)."""

    message = "This action is not available to admin accounts."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and not request.user.is_admin)


class IsOwner(BasePermission):
    """Object-level: obj.seller (or obj.user / obj.owner) must be the requester."""

    message = "You do not own this item."

    def has_object_permission(self, request, view, obj):
        owner = getattr(obj, "seller", None) or getattr(obj, "user", None) or getattr(obj, "owner", None)
        return owner == request.user
