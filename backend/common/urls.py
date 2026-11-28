from django.conf import settings
from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health, name="health"),
]

if settings.ENABLE_TEST_ENDPOINTS:
    urlpatterns.append(path("test/outbox/", views.test_outbox, name="test-outbox"))
