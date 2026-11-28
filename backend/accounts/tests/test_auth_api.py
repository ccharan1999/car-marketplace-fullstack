import re

import pytest
from django.core import mail
from freezegun import freeze_time

from accounts.models import User
from accounts.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

REGISTER = "/api/v1/auth/register/"
LOGIN = "/api/v1/auth/login/"
VALID = {
    "full_name": "Arjun Mehta",
    "email": "Arjun@Example.com",
    "phone": "9876543210",
    "city": "Chennai",
    "password": "Str0ngPass!9",
    "confirm_password": "Str0ngPass!9",
    "accept_terms": True,
}


def _link_param(body, name):
    return re.search(rf"{name}=([^&\s]+)", body).group(1)


class TestRegister:
    def test_creates_unverified_user_and_sends_link(self, api_client, django_capture_on_commit_callbacks):
        with django_capture_on_commit_callbacks(execute=True):
            res = api_client.post(REGISTER, VALID, format="json")
        assert res.status_code == 201
        user = User.objects.get(email="arjun@example.com")
        assert not user.is_verified and user.role == "user"
        assert len(mail.outbox) == 1 and "/verify-email?token=" in mail.outbox[0].body

    def test_duplicate_email_rejected(self, api_client):
        UserFactory(email="arjun@example.com")
        res = api_client.post(REGISTER, VALID, format="json")
        assert res.status_code == 400
        assert "email" in res.json()["error"]["fields"]

    @pytest.mark.parametrize(
        "field,value",
        [
            ("phone", "12345"),
            ("phone", "5876543210"),
            ("city", "Atlantis"),
            ("full_name", "A"),
            ("accept_terms", False),
            ("confirm_password", "Different1!"),
            ("email", "not-an-email"),
        ],
    )
    def test_field_validation(self, api_client, field, value):
        res = api_client.post(REGISTER, {**VALID, field: value}, format="json")
        assert res.status_code == 400
        assert field in res.json()["error"]["fields"]

    def test_weak_password_rejected(self, api_client):
        res = api_client.post(
            REGISTER, {**VALID, "password": "12345678", "confirm_password": "12345678"}, format="json"
        )
        assert res.status_code == 400
        assert "password" in res.json()["error"]["fields"]


class TestVerifyAndLogin:
    def _registered_token(self, api_client, django_capture_on_commit_callbacks):
        with django_capture_on_commit_callbacks(execute=True):
            api_client.post(REGISTER, VALID, format="json")
        return _link_param(mail.outbox[-1].body, "token")

    def test_full_flow(self, api_client, django_capture_on_commit_callbacks):
        token = self._registered_token(api_client, django_capture_on_commit_callbacks)
        creds = {"email": VALID["email"], "password": VALID["password"]}

        res = api_client.post(LOGIN, creds, format="json")
        assert res.status_code == 403 and res.json()["error"]["code"] == "email_not_verified"

        assert api_client.post("/api/v1/auth/verify-email/", {"token": token}, format="json").status_code == 200
        res = api_client.post(LOGIN, creds, format="json")
        assert res.status_code == 200
        body = res.json()
        assert {"access", "refresh", "user"} <= set(body)
        assert body["user"]["email"] == "arjun@example.com"

    def test_invalid_and_expired_tokens(self, api_client, django_capture_on_commit_callbacks):
        res = api_client.post("/api/v1/auth/verify-email/", {"token": "garbage"}, format="json")
        assert res.json()["error"]["code"] == "token_invalid"
        token = self._registered_token(api_client, django_capture_on_commit_callbacks)
        with freeze_time("2099-01-01"):
            res = api_client.post("/api/v1/auth/verify-email/", {"token": token}, format="json")
        assert res.json()["error"]["code"] == "token_expired"

    def test_resend_is_neutral(self, api_client):
        UserFactory(email="pending@example.com", is_verified=False)
        a = api_client.post("/api/v1/auth/resend-verification/", {"email": "pending@example.com"}, format="json")
        b = api_client.post("/api/v1/auth/resend-verification/", {"email": "nobody@example.com"}, format="json")
        assert a.status_code == b.status_code == 200 and a.json() == b.json()
        assert len(mail.outbox) == 1

    def test_wrong_password(self, api_client, user):
        res = api_client.post(LOGIN, {"email": user.email, "password": "wrong"}, format="json")
        assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_credentials"

    def test_blocked_user_cannot_login_or_use_token(self, api_client, auth_client, user):
        user.is_blocked = True
        user.save()
        res = api_client.post(LOGIN, {"email": user.email, "password": "Passw0rd!123"}, format="json")
        assert res.json()["error"]["code"] == "account_blocked"
        assert auth_client.get("/api/v1/users/me/").status_code == 401


class TestTokens:
    def _login(self, api_client, user):
        return api_client.post(LOGIN, {"email": user.email, "password": "Passw0rd!123"}, format="json").json()

    def test_refresh_rotates_and_logout_blacklists(self, api_client, user):
        tokens = self._login(api_client, user)
        res = api_client.post("/api/v1/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
        assert res.status_code == 200 and "access" in res.json()
        new_refresh = res.json()["refresh"]
        # old refresh is blacklisted after rotation
        assert (
            api_client.post("/api/v1/auth/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code == 401
        )

        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.json()['access']}")
        assert api_client.post("/api/v1/auth/logout/", {"refresh": new_refresh}, format="json").status_code == 204
        assert api_client.post("/api/v1/auth/refresh/", {"refresh": new_refresh}, format="json").status_code == 401


class TestPasswords:
    def test_reset_flow(self, api_client, user):
        res = api_client.post("/api/v1/auth/password-reset/", {"email": user.email}, format="json")
        assert res.status_code == 200 and len(mail.outbox) == 1
        body = mail.outbox[0].body
        payload = {
            "uid": _link_param(body, "uid"),
            "token": _link_param(body, "token"),
            "new_password": "BrandNew#2026",
            "confirm_password": "BrandNew#2026",
        }
        assert api_client.post("/api/v1/auth/password-reset/confirm/", payload, format="json").status_code == 200
        user.refresh_from_db()
        assert user.check_password("BrandNew#2026")
        # the same link cannot be reused
        res = api_client.post("/api/v1/auth/password-reset/confirm/", payload, format="json")
        assert res.json()["error"]["code"] == "token_invalid"

    def test_reset_unknown_email_is_neutral(self, api_client):
        res = api_client.post("/api/v1/auth/password-reset/", {"email": "ghost@example.com"}, format="json")
        assert res.status_code == 200 and len(mail.outbox) == 0

    def test_reset_bad_uid(self, api_client):
        payload = {"uid": "xx", "token": "bad", "new_password": "BrandNew#2026", "confirm_password": "BrandNew#2026"}
        res = api_client.post("/api/v1/auth/password-reset/confirm/", payload, format="json")
        assert res.json()["error"]["code"] == "token_invalid"

    def test_change_password(self, auth_client, user):
        url = "/api/v1/auth/change-password/"
        bad = {"current_password": "nope", "new_password": "BrandNew#2026", "confirm_password": "BrandNew#2026"}
        assert auth_client.post(url, bad, format="json").json()["error"]["fields"]["current_password"]
        good = {**bad, "current_password": "Passw0rd!123"}
        assert auth_client.post(url, good, format="json").status_code == 200
        user.refresh_from_db()
        assert user.check_password("BrandNew#2026")
