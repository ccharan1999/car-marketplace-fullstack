"""Admin reports, enquiries, activity log, analytics and CSV export (Priority 2)."""

import csv
import io
from datetime import timedelta

import pytest
from django.utils import timezone

from accounts.tests.factories import UserFactory
from adminpanel.activity import log_activity
from adminpanel.models import ActivityLog
from cars.models import CarStatus as S
from cars.models import Report
from cars.tests.factories import BrandFactory, CarFactory, CarModelFactory
from enquiries.models import Enquiry, Message

pytestmark = pytest.mark.django_db


def read_csv(response):
    assert response["Content-Type"].startswith("text/csv")
    assert "attachment" in response["Content-Disposition"]
    text = b"".join(response.streaming_content).decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


@pytest.mark.parametrize(
    "url",
    [
        "/api/v1/admin/reports/",
        "/api/v1/admin/enquiries/",
        "/api/v1/admin/activity/",
        "/api/v1/admin/analytics/",
        "/api/v1/admin/users/export/",
        "/api/v1/admin/cars/export/",
        "/api/v1/admin/activity/export/",
        "/api/v1/admin/enquiries/export/",
    ],
)
def test_admin_only(auth_client, url):
    assert auth_client.get(url).status_code == 403


class TestReports:
    def test_queue_resolve_dismiss(self, admin_client, user):
        car = CarFactory()
        first = Report.objects.create(car=car, reporter=user, reason="spam")
        second = Report.objects.create(car=CarFactory(), reporter=UserFactory(), reason="wrong_price")
        res = admin_client.get("/api/v1/admin/reports/?status=open").json()
        assert [r["id"] for r in res["results"]] == [first.id, second.id]
        assert res["results"][0]["car_title"] == car.title and res["results"][0]["reason_label"] == "Spam or fraud"

        url = f"/api/v1/admin/reports/{first.id}/"
        assert admin_client.post(url + "resolve/", {"note": ""}, format="json").status_code == 400
        res = admin_client.post(url + "resolve/", {"note": "Listing removed"}, format="json").json()
        assert res["status"] == "resolved" and res["resolved_by_email"]
        assert admin_client.post(url + "dismiss/", {"note": "again"}, format="json").status_code == 409
        res = admin_client.post(f"/api/v1/admin/reports/{second.id}/dismiss/", {"note": "Price is fine"}, format="json")
        assert res.json()["status"] == "dismissed"
        assert ActivityLog.objects.filter(action="report.resolved").exists()
        assert admin_client.get("/api/v1/admin/reports/?status=nope").status_code == 400

    def test_stats_counts_open_reports(self, admin_client, user):
        Report.objects.create(car=CarFactory(), reporter=user, reason="spam")
        assert admin_client.get("/api/v1/admin/stats/").json()["open_reports"] == 1


class TestEnquiries:
    def test_list_detail_and_filters(self, admin_client):
        buyer, car = UserFactory(email="buyer@x.com"), CarFactory()
        enquiry = Enquiry.objects.create(car=car, buyer=buyer, seller=car.seller, last_message_at=timezone.now())
        Message.objects.create(enquiry=enquiry, sender=buyer, body="Is it available?")
        Enquiry.objects.create(
            car=CarFactory(), buyer=UserFactory(), seller=UserFactory(), status="closed", last_message_at=timezone.now()
        )
        data = admin_client.get("/api/v1/admin/enquiries/?search=buyer@x").json()
        assert data["count"] == 1 and data["results"][0]["message_count"] == 1
        assert admin_client.get("/api/v1/admin/enquiries/?status=closed").json()["count"] == 1
        detail = admin_client.get(f"/api/v1/admin/enquiries/{enquiry.id}/").json()
        assert detail["messages"][0]["sender_email"] == "buyer@x.com"


class TestActivity:
    def test_filters(self, admin_client, admin_user, user):
        log_activity(admin_user, "listing.approved", user)
        log_activity(user, "user.registered", user)
        old = log_activity(user, "listing.created", user)
        ActivityLog.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=40))
        assert admin_client.get("/api/v1/admin/activity/?action=listing.").json()["count"] == 2
        assert admin_client.get(f"/api/v1/admin/activity/?actor={admin_user.email}").json()["count"] == 1
        today = timezone.localdate().isoformat()
        assert admin_client.get(f"/api/v1/admin/activity/?from={today}&to={today}").json()["count"] == 2


class TestExport:
    def test_users_csv_respects_filters(self, admin_client):
        UserFactory(full_name="Zara Khan", email="zara@x.com", is_blocked=True)
        UserFactory(full_name="Other Person")
        rows = read_csv(admin_client.get("/api/v1/admin/users/export/?blocked=true"))
        assert rows[0][:3] == ["ID", "Name", "Email"]
        assert [r[2] for r in rows[1:]] == ["zara@x.com"]

    def test_cars_csv(self, admin_client):
        CarFactory(price=850000)
        CarFactory(status=S.PENDING)
        rows = read_csv(admin_client.get("/api/v1/admin/cars/export/?status=active"))
        header = rows[0]
        assert "Price (INR)" in header and len(rows) == 2
        assert rows[1][header.index("Price (INR)")] == "850000"

    def test_activity_and_enquiries_csv(self, admin_client, admin_user, user):
        log_activity(admin_user, "user.blocked", user, reason="spam")
        rows = read_csv(admin_client.get("/api/v1/admin/activity/export/"))
        assert rows[1][1:4] == [admin_user.email, "user.blocked", f"user#{user.pk}"]
        assert rows[1][4] == "reason=spam"
        car = CarFactory()
        Enquiry.objects.create(car=car, buyer=user, seller=car.seller, last_message_at=timezone.now())
        rows = read_csv(admin_client.get("/api/v1/admin/enquiries/export/"))
        assert rows[1][2] == user.email


class TestAnalytics:
    def test_series_are_zero_filled(self, admin_client):
        today = timezone.localdate()
        brand = BrandFactory(name="Tata")
        CarFactory(model=CarModelFactory(brand=brand), city="Pune", submitted_at=timezone.now())
        CarFactory(model=CarModelFactory(brand=brand), city="Pune", status=S.PENDING, submitted_at=timezone.now())
        start = (today - timedelta(days=6)).isoformat()
        data = admin_client.get(f"/api/v1/admin/analytics/?from={start}&to={today.isoformat()}").json()
        assert len(data["new_listings"]) == 7 and data["new_listings"][-1] == {"date": today.isoformat(), "count": 2}
        assert data["active_by_city"] == [{"city": "Pune", "count": 1}]
        assert data["active_by_brand"] == [{"brand": "Tata", "count": 1}]
        assert {r["status"]: r["count"] for r in data["by_status"]} == {"pending": 1, "active": 1}
        assert len(data["new_users"]) == 7

    def test_default_range_and_validation(self, admin_client):
        assert len(admin_client.get("/api/v1/admin/analytics/").json()["new_users"]) == 30
        assert admin_client.get("/api/v1/admin/analytics/?from=2026-12-01&to=2026-11-01").status_code == 400
        assert admin_client.get("/api/v1/admin/analytics/?from=bad").status_code == 400
        assert admin_client.get("/api/v1/admin/analytics/?from=2024-01-01&to=2026-01-01").status_code == 400
