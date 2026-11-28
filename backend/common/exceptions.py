"""Uniform error format for every API response (spec §8.1):

{"error": {"code": "...", "message": "...", "fields": {...}}}
"""

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class InvalidTransition(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This action is not allowed in the current state."
    default_code = "invalid_transition"


class Duplicate(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This already exists."
    default_code = "duplicate"


class LimitReached(APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Limit reached."
    default_code = "limit_reached"


class FileTooLarge(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "File is too large."
    default_code = "file_too_large"


class AppError(APIException):
    """Generic error with a custom code, e.g. AppError("...", code="email_not_verified", status=403)."""

    def __init__(self, detail, code, status_code=status.HTTP_400_BAD_REQUEST, extra=None):
        self.status_code = status_code
        self.extra = extra or {}
        super().__init__(detail=detail, code=code)


_CODE_BY_CLASS = {
    exceptions.ValidationError: "validation_error",
    exceptions.NotAuthenticated: "not_authenticated",
    exceptions.AuthenticationFailed: "token_invalid",
    exceptions.PermissionDenied: "permission_denied",
    exceptions.NotFound: "not_found",
    exceptions.MethodNotAllowed: "method_not_allowed",
    exceptions.Throttled: "throttled",
    exceptions.ParseError: "parse_error",
    exceptions.UnsupportedMediaType: "unsupported_media_type",
}

_MESSAGE_BY_CODE = {
    "validation_error": "Please correct the highlighted fields.",
    "not_authenticated": "Please sign in to continue.",
    "token_invalid": "Your session has expired. Please sign in again.",
    "permission_denied": "You do not have permission to perform this action.",
    "not_found": "Not found.",
}


def _first_message(detail):
    if isinstance(detail, list) and detail:
        return _first_message(detail[0])
    if isinstance(detail, dict) and detail:
        return _first_message(next(iter(detail.values())))
    return str(detail)


def custom_exception_handler(exc, context):
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()
    elif isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(
            exc.message_dict if hasattr(exc, "error_dict") else {"non_field_errors": exc.messages}
        )

    response = exception_handler(exc, context)
    if response is None:
        return None

    code = None
    for cls, mapped in _CODE_BY_CLASS.items():
        if isinstance(exc, cls):
            code = mapped
            break
    if code is None:
        codes = exc.get_codes() if hasattr(exc, "get_codes") else None
        code = codes if isinstance(codes, str) else "error"

    fields = {}
    if isinstance(exc, exceptions.ValidationError):
        detail = exc.detail
        if isinstance(detail, dict):
            fields = {k: [str(m) for m in (v if isinstance(v, list) else [v])] for k, v in detail.items()}
            message = _MESSAGE_BY_CODE["validation_error"]
            non_field = fields.get("non_field_errors")
            if non_field and len(fields) == 1:
                message = non_field[0]
        else:
            message = _first_message(detail)
    else:
        message = _first_message(exc.detail)
        # SimpleJWT invalid token detail is a dict; use a friendly message.
        if code == "token_invalid":
            message = _MESSAGE_BY_CODE["token_invalid"]

    body = {"error": {"code": code, "message": message, "fields": fields}}
    if isinstance(exc, AppError) and exc.extra:
        body["error"].update(exc.extra)
    response.data = body
    return response
