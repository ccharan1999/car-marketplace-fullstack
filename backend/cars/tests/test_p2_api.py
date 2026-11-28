"""Compare, reports and dashboard (Priority 2)."""

import pytest
from django.utils import timezone

from accounts.tests.factories import UserFactory
from cars.models import CarStatus as S
from cars.models import Favorite, Report
from cars.tests.factories import CarFactory, draft_car
from enquiries.models import Enquiry, Message

pytestmark = pytest.mark.django_db
CARS = "/api/v1/cars/"


class TestCompare:
    def test_guest_sees_price_only_user_sees_specs(self, api_client, auth_client):
        a, b = CarFactory(price=500000), CarFactory(price=700000)
        url = f"{CARS}compare/?ids={b.id},{a.id}"
        guest = api_client.get(url).json()
        assert [c["id"] for c in guest] == [b.id, a.id]  # keeps the requested order
        assert set(guest[0]) == {
            "id",
            "title",
            "brand",
            "model",
            "variant",
            "manufacture_year",
            "price",
            "primary_image",
            "available",
        }
        full = auth_client.get(url).json()
        assert full[0]["km_driven"] == b.km_driven and full[0]["features"] and full[0]["body_type"] == "suv"

    def test_unavailable_and_missing_cars(self, api_client):
        sold = CarFactory(status=S.SOLD)
        deleted = CarFactory(is_deleted=True)
        data = api_client.get(f"{CARS}compare/?ids={sold.id},{deleted.id},999999").json()
        assert [(c["id"], c["available"]) for c in data] == [(sold.id, False)]

    @pytest.mark.parametrize("ids", ["", "1,2,3,4", "a,b"])
    def test_bad_ids(self, api_client, ids):
        assert api_client.get(f"{CARS}compare/?ids={ids}").status_code == 400


class TestReports:
    def test_file_report_once(self, auth_client, user):
        car = CarFactory()
        url = f"{CARS}{car.id}/report/"
        res = auth_client.post(url, {"reason": "wrong_price", "details": "Price looks fake"}, format="json")
        assert res.status_code == 201 and res.json()["status"] == "open"
        assert auth_client.post(url, {"reason": "spam"}, format="json").status_code == 409

        Report.objects.update(status=Report.Status.RESOLVED)  # once closed, a new report is allowed
        assert auth_client.post(url, {"reason": "spam"}, format="json").status_code == 201

    def test_rules(self, auth_client, api_client, admin_client, user):
        car = CarFactory()
        assert api_client.post(f"{CARS}{car.id}/report/", {"reason": "spam"}, format="json").status_code == 401
        assert admin_client.post(f"{CARS}{car.id}/report/", {"reason": "spam"}, format="json").status_code == 403
        res = auth_client.post(f"{CARS}{car.id}/report/", {"reason": "other"}, format="json")
        assert res.status_code == 400 and "details" in res.json()["error"]["fields"]
        own = CarFactory(seller=user)
        assert auth_client.post(f"{CARS}{own.id}/report/", {"reason": "spam"}, format="json").status_code == 403
        pending = CarFactory(status=S.PENDING)
        assert auth_client.post(f"{CARS}{pending.id}/report/", {"reason": "spam"}, format="json").status_code == 404


def test_dashboard_counts(auth_client, user):
    other = UserFactory()
    CarFactory(seller=user, views_count=10)
    CarFactory(seller=user, status=S.PENDING, views_count=5)
    draft_car(user)
    theirs = CarFactory(seller=other)
    Favorite.objects.create(user=user, car=theirs)
    sent = Enquiry.objects.create(car=theirs, buyer=user, seller=other, last_message_at=timezone.now())
    Message.objects.create(enquiry=sent, sender=other, body="Reply to you")
    mine = CarFactory(seller=user)
    received = Enquiry.objects.create(car=mine, buyer=other, seller=user, last_message_at=timezone.now())
    Message.objects.create(enquiry=received, sender=other, body="Interested")
    Message.objects.create(enquiry=received, sender=user, body="Sure")

    data = auth_client.get("/api/v1/users/me/dashboard/").json()
    assert data["buying"] == {"favorites": 1, "enquiries_sent": 1, "unread_messages": 1}
    selling = data["selling"]
    assert selling["listings"]["all"] == 4 and selling["listings"]["pending"] == 1 and selling["listings"]["draft"] == 1
    assert selling["enquiries_received"] == 1 and selling["unread_messages"] == 1 and selling["total_views"] == 15


def test_dashboard_requires_member(admin_client, api_client):
    assert admin_client.get("/api/v1/users/me/dashboard/").status_code == 403
    assert api_client.get("/api/v1/users/me/dashboard/").status_code == 401
