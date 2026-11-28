import pytest
from django.core import mail
from django.core.management import call_command
from django.test import RequestFactory

from accounts.models import User
from accounts.tests.factories import AdminFactory, UserFactory
from adminpanel.activity import log_activity
from cars.models import Car
from common.permissions import IsAdmin, IsMember, IsOwner


def _request(user):
    request = RequestFactory().get("/")
    request.user = user
    return request


@pytest.mark.django_db
def test_permissions():
    user, admin = UserFactory(), AdminFactory()
    assert IsAdmin().has_permission(_request(admin), None)
    assert not IsAdmin().has_permission(_request(user), None)
    assert IsMember().has_permission(_request(user), None)
    assert not IsMember().has_permission(_request(admin), None)

    class Obj:
        seller = user

    assert IsOwner().has_object_permission(_request(user), None, Obj())
    assert not IsOwner().has_object_permission(_request(admin), None, Obj())


@pytest.mark.django_db
def test_log_activity_records_target():
    user = UserFactory()
    entry = log_activity(user, "user.registered", user, source="test")
    assert entry.target_type == "user" and entry.target_id == user.pk and entry.meta == {"source": "test"}


@pytest.mark.django_db
def test_test_outbox_endpoint(api_client):
    mail.send_mail("Hello", "Body", "a@b.c", ["x@y.z"])
    assert api_client.get("/api/v1/test/outbox/").json()[0]["subject"] == "Hello"
    assert api_client.delete("/api/v1/test/outbox/").status_code == 204
    assert api_client.get("/api/v1/test/outbox/").json() == []


@pytest.mark.django_db
def test_seed_command_is_idempotent():
    call_command("seed_data", cars=6, images=1)
    users, cars = User.objects.count(), Car.objects.count()
    call_command("seed_data", cars=6, images=1)
    assert (User.objects.count(), Car.objects.count()) == (users, cars) == (13, 6)
    assert User.objects.get(email="admin@aurobotix.test").is_admin
    call_command("seed_data", cars=6, images=1, reset=True)
    assert Car.objects.count() == 6
