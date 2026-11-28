from django.core import mail
from django.http import JsonResponse
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@extend_schema(tags=["health"])
@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    """Simple liveness check used by the frontend and tests."""
    return Response({"status": "ok"})


@extend_schema(exclude=True)
@api_view(["GET", "DELETE"])
@permission_classes([AllowAny])
def test_outbox(request):
    """E2E helper: emails captured by the locmem backend. Only routed when ENABLE_TEST_ENDPOINTS=True."""
    outbox = getattr(mail, "outbox", [])
    if request.method == "DELETE":
        outbox.clear()
        return Response(status=204)
    return Response([{"to": m.to, "subject": m.subject, "body": m.body} for m in outbox])


def json_404(request, exception=None):
    return JsonResponse({"error": {"code": "not_found", "message": "Not found.", "fields": {}}}, status=404)


def json_500(request):
    return JsonResponse(
        {"error": {"code": "server_error", "message": "Something went wrong. Please try again.", "fields": {}}},
        status=500,
    )
