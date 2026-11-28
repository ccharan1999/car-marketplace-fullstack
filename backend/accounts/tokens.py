"""Email verification (24 h signed token) and password reset (Django token generator, 1 h)."""

from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core import signing
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

VERIFY_SALT = "accounts.email-verification"
VERIFY_MAX_AGE = 60 * 60 * 24


# Validity is settings.PASSWORD_RESET_TIMEOUT (1 hour).
password_reset_token = PasswordResetTokenGenerator()


def make_verification_token(user):
    return signing.dumps({"uid": user.pk, "email": user.email}, salt=VERIFY_SALT)


def read_verification_token(token):
    """Returns the payload dict. Raises signing.SignatureExpired / signing.BadSignature."""
    return signing.loads(token, salt=VERIFY_SALT, max_age=VERIFY_MAX_AGE)


def encode_uid(user):
    return urlsafe_base64_encode(force_bytes(user.pk))


def decode_uid(uidb64):
    return force_str(urlsafe_base64_decode(uidb64))
