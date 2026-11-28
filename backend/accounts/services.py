"""Account use-cases. Views stay thin and call these functions."""

from django.conf import settings
from django.contrib.auth import authenticate
from django.core import signing
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from adminpanel.activity import log_activity
from common.exceptions import AppError

from .models import User
from .tokens import (
    decode_uid,
    encode_uid,
    make_verification_token,
    password_reset_token,
    read_verification_token,
)


# --- emails -------------------------------------------------------------------
def _send(subject, body, to):
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)


def send_verification_email(user):
    link = f"{settings.FRONTEND_URL}/verify-email?token={make_verification_token(user)}"
    _send(
        "Verify your Aurobotix account",
        f"Hi {user.first_name},\n\nPlease verify your email by opening this link (valid 24 hours):\n{link}\n",
        user.email,
    )


def send_password_reset_email(user):
    link = (
        f"{settings.FRONTEND_URL}/reset-password?uid={encode_uid(user)}&token={password_reset_token.make_token(user)}"
    )
    _send(
        "Reset your Aurobotix password",
        f"Hi {user.first_name},\n\nReset your password with this link:\n{link}\n\n"
        "If you did not request this, you can ignore this email.\n",
        user.email,
    )


# --- registration & verification ---------------------------------------------
@transaction.atomic
def register_user(*, email, password, full_name, phone, city):
    user = User.objects.create_user(email=email, password=password, full_name=full_name, phone=phone, city=city)
    log_activity(user, "user.registered", user)
    transaction.on_commit(lambda: send_verification_email(user))
    return user


def verify_email(token):
    try:
        payload = read_verification_token(token)
    except signing.SignatureExpired:
        raise AppError("This verification link has expired.", code="token_expired")
    except signing.BadSignature:
        raise AppError("This verification link is invalid.", code="token_invalid")
    user = User.objects.filter(pk=payload["uid"], email=payload["email"]).first()
    if user is None:
        raise AppError("This verification link is invalid.", code="token_invalid")
    if not user.is_verified:
        user.is_verified = True
        user.save(update_fields=["is_verified", "updated_at"])
    return user


def resend_verification(email):
    user = User.objects.filter(email__iexact=email, is_verified=False).first()
    if user:
        send_verification_email(user)


# --- login / logout -----------------------------------------------------------
def issue_tokens(user):
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def login(request, email, password):
    user = authenticate(request, email=email.lower(), password=password)
    if user is None:
        # A blocked or unverified user still authenticates; only wrong credentials land here.
        raise AppError(
            "Invalid email or password.", code="invalid_credentials", status_code=status.HTTP_401_UNAUTHORIZED
        )
    if user.is_blocked:
        raise AppError("Your account has been blocked. Contact support.", code="account_blocked", status_code=403)
    if not user.is_verified:
        raise AppError(
            "Please verify your email before signing in.",
            code="email_not_verified",
            status_code=403,
            extra={"email": user.email},
        )
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    return user, issue_tokens(user)


def logout(refresh_token):
    try:
        RefreshToken(refresh_token).blacklist()
    except Exception:  # already blacklisted / invalid: logout is idempotent
        pass


def blacklist_all_tokens(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


# --- passwords ----------------------------------------------------------------
def request_password_reset(email):
    user = User.objects.filter(email__iexact=email, is_active=True).first()
    if user:
        send_password_reset_email(user)


def reset_password(uidb64, token, new_password):
    try:
        user = User.objects.get(pk=decode_uid(uidb64))
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        user = None
    if user is None or not password_reset_token.check_token(user, token):
        raise AppError("This reset link is invalid or has expired.", code="token_invalid")
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])
    blacklist_all_tokens(user)  # sign out other sessions
    return user


def change_password(user, current_password, new_password):
    if not user.check_password(current_password):
        raise ValidationError({"current_password": ["Current password is incorrect."]})
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])
