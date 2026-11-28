from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from rest_framework.exceptions import ValidationError

from accounts.models import User
from accounts.services import blacklist_all_tokens

from .activity import log_activity


def _guard_self(admin, user, action):
    if admin.pk == user.pk:
        raise ValidationError({"non_field_errors": [f"You cannot {action} your own account."]})


@transaction.atomic
def block_user(admin, user, reason):
    _guard_self(admin, user, "block")
    user.is_blocked = True
    user.block_reason = reason
    user.save(update_fields=["is_blocked", "block_reason", "updated_at"])
    blacklist_all_tokens(user)  # signs the user out everywhere (spec ADM-12)
    log_activity(admin, "user.blocked", user, reason=reason)
    send_mail(
        "Your Aurobotix account was blocked",
        f"Your account has been blocked.\nReason: {reason}",
        settings.DEFAULT_FROM_EMAIL,
        [user.email],
        fail_silently=True,
    )
    return user


def unblock_user(admin, user):
    user.is_blocked = False
    user.block_reason = None
    user.save(update_fields=["is_blocked", "block_reason", "updated_at"])
    log_activity(admin, "user.unblocked", user)
    return user


def change_role(admin, user, role):
    if role not in User.Role.values:
        raise ValidationError({"role": ["Unknown role."]})
    if role != User.Role.ADMIN:
        _guard_self(admin, user, "demote")
    user.role = role
    user.is_staff = role == User.Role.ADMIN
    user.save(update_fields=["role", "is_staff", "updated_at"])
    log_activity(admin, "user.role_changed", user, role=role)
    return user
