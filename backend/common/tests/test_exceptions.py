from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions

from common.exceptions import AppError, InvalidTransition, custom_exception_handler


def handle(exc):
    return custom_exception_handler(exc, {})


def test_validation_error_has_fields():
    res = handle(exceptions.ValidationError({"email": ["Enter a valid email address."]}))
    assert res.status_code == 400
    err = res.data["error"]
    assert err["code"] == "validation_error"
    assert err["fields"] == {"email": ["Enter a valid email address."]}


def test_non_field_error_becomes_message():
    res = handle(exceptions.ValidationError({"non_field_errors": ["Passwords do not match."]}))
    assert res.data["error"]["message"] == "Passwords do not match."


def test_list_validation_error():
    res = handle(exceptions.ValidationError(["Bad thing."]))
    assert res.data["error"]["message"] == "Bad thing."
    assert res.data["error"]["fields"] == {}


def test_not_authenticated_and_permission_codes():
    assert handle(exceptions.NotAuthenticated()).data["error"]["code"] == "not_authenticated"
    assert handle(exceptions.PermissionDenied()).data["error"]["code"] == "permission_denied"
    assert handle(exceptions.AuthenticationFailed()).data["error"]["code"] == "token_invalid"


def test_django_exceptions_are_converted():
    assert handle(Http404()).status_code == 404
    res = handle(DjangoValidationError({"price": ["Too low."]}))
    assert res.data["error"]["fields"] == {"price": ["Too low."]}


def test_custom_codes():
    res = handle(InvalidTransition())
    assert res.status_code == 409
    assert res.data["error"]["code"] == "invalid_transition"
    res = handle(AppError("Verify first.", code="email_not_verified", status_code=403, extra={"email": "a@b.c"}))
    assert res.status_code == 403
    assert res.data["error"]["code"] == "email_not_verified"
    assert res.data["error"]["email"] == "a@b.c"


def test_non_api_exception_returns_none():
    assert handle(ValueError("boom")) is None
