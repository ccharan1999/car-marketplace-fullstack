"""Settings for pytest and the Playwright E2E server."""

from .base import *  # noqa: F401,F403
from decouple import config

from .base import BASE_DIR, REST_FRAMEWORK

# The E2E server sets DJANGO_DEBUG=True so uploaded photos are served from /media/.
DEBUG = config("DJANGO_DEBUG", default=False, cast=bool)
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # fast tests
MEDIA_ROOT = BASE_DIR / "media_test"
ENABLE_TEST_ENDPOINTS = True
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {"auth": "1000/min"},
}
