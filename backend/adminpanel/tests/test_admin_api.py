import pytest

from accounts.tests.factories import UserFactory
from adminpanel.models import ActivityLog
from cars.models import CarStatus as S
from cars.tests.factories import BrandFactory, CarFactory, CarModelFactory

pytestmark = pytest.mark.django_db
REASON = {"reason": "Photos do not match the description."}

ADMIN_GET_URLS = [
    "/api/v1/admin/stats/",
    "/api/v1/admin/users/",
    "/api/v1/admin/cars/",
    "/api/v1/admin/brands/",
    "/api/v1/admin/models/",
]


@pytest.mark.parametrize("url", ADMIN_GET_URLS)
def test_non_admin_forbidden(auth_client, api_client, url):
    assert auth_client.get(url).status_code == 403
    assert api_client.get(url).status_code == 401


def test_non_admin_cannot_moderate(auth_client):
    car = CarFactory(status=S.PENDING)
    assert auth_client.post(f"/api/v1/admin/cars/{car.id}/approve/").status_code == 403


def test_stats(admin_client):
    CarFactory()
    CarFactory(status=S.PENDING)
    data = admin_client.get("/api/v1/admin/stats/").json()
    assert data["active_listings"] == 1 and data["pending_approvals"] == 1 and data["total_users"] == 2


class TestListingModeration:
    def test_pending_queue_oldest_first(self, admin_client):
        from datetime import timedelta

        from django.utils import timezone

        newer = CarFactory(status=S.PENDING, submitted_at=timezone.now())
        older = CarFactory(status=S.PENDING, submitted_at=timezone.now() - timedelta(days=2))
        CarFactory()
        res = admin_client.get("/api/v1/admin/cars/?status=pending").json()
        assert [c["id"] for c in res["results"]] == [older.id, newer.id]
        assert res["results"][0]["seller_email"]

    def test_approve_reject_deactivate_feature_remove(self, admin_client):
        car = CarFactory(status=S.PENDING)
        url = f"/api/v1/admin/cars/{car.id}/"
        assert admin_client.post(url + "reject/", {"reason": "short"}, format="json").status_code == 400
        assert admin_client.post(url + "reject/", REASON, format="json").json()["status"] == "rejected"
        car.status = S.PENDING
        car.save()
        assert admin_client.post(url + "approve/").json()["status"] == "active"
        assert admin_client.post(url + "feature/").json()["is_featured"] is True
        res = admin_client.post(url + "deactivate/", REASON, format="json").json()
        assert res["status"] == "inactive" and res["admin_note"]
        assert admin_client.post(url + "remove/", REASON, format="json").json()["is_deleted"] is True
        actions = set(ActivityLog.objects.filter(target_id=car.id).values_list("action", flat=True))
        assert {
            "listing.rejected",
            "listing.approved",
            "listing.featured",
            "listing.admin_deactivated",
            "listing.removed",
        } <= actions

    def test_invalid_transition(self, admin_client):
        car = CarFactory()
        assert admin_client.post(f"/api/v1/admin/cars/{car.id}/approve/").status_code == 409

    def test_deleted_filter_and_detail(self, admin_client):
        car = CarFactory(is_deleted=True)
        assert admin_client.get("/api/v1/admin/cars/").json()["count"] == 0
        assert admin_client.get("/api/v1/admin/cars/?deleted=true").json()["count"] == 1
        detail = admin_client.get(f"/api/v1/admin/cars/{car.id}/").json()
        assert detail["seller_email"] == car.seller.email and detail["seller_contact"]


class TestUsers:
    def test_search_and_filters(self, admin_client):
        UserFactory(full_name="Zara Khan", email="zara@example.com")
        UserFactory(is_blocked=True)
        assert admin_client.get("/api/v1/admin/users/?search=zara").json()["count"] == 1
        assert admin_client.get("/api/v1/admin/users/?blocked=true").json()["count"] == 1
        assert admin_client.get("/api/v1/admin/users/?role=admin").json()["count"] == 1

    def test_block_signs_out_and_hides_listings(self, admin_client, api_client, user, client_for):
        car = CarFactory(seller=user)
        login = api_client.post(
            "/api/v1/auth/login/", {"email": user.email, "password": "Passw0rd!123"}, format="json"
        ).json()
        res = admin_client.post(f"/api/v1/admin/users/{user.id}/block/", REASON, format="json")
        assert res.json()["is_blocked"] is True
        assert api_client.post("/api/v1/auth/refresh/", {"refresh": login["refresh"]}, format="json").status_code == 401
        assert api_client.get("/api/v1/cars/").json()["count"] == 0

        admin_client.post(f"/api/v1/admin/users/{user.id}/unblock/")
        assert api_client.get("/api/v1/cars/").json()["results"][0]["id"] == car.id

    def test_cannot_block_or_demote_self(self, admin_client, admin_user):
        assert (
            admin_client.post(f"/api/v1/admin/users/{admin_user.id}/block/", REASON, format="json").status_code == 400
        )
        assert (
            admin_client.patch(f"/api/v1/admin/users/{admin_user.id}/", {"role": "user"}, format="json").status_code
            == 400
        )

    def test_change_role(self, admin_client, user):
        res = admin_client.patch(f"/api/v1/admin/users/{user.id}/", {"role": "admin"}, format="json")
        assert res.json()["role"] == "admin"
        user.refresh_from_db()
        assert user.is_staff
        assert admin_client.patch(f"/api/v1/admin/users/{user.id}/", {"role": "god"}, format="json").status_code == 400


class TestMasterData:
    def test_brand_crud_and_deactivate_hides_from_public(self, admin_client, api_client):
        res = admin_client.post("/api/v1/admin/brands/", {"name": "Lotus"}, format="json")
        assert res.status_code == 201
        brand_id = res.json()["id"]
        assert admin_client.post("/api/v1/admin/brands/", {"name": "lotus"}, format="json").status_code == 400
        assert "Lotus" in [b["name"] for b in api_client.get("/api/v1/brands/").json()]
        admin_client.patch(f"/api/v1/admin/brands/{brand_id}/", {"is_active": False}, format="json")
        assert "Lotus" not in [b["name"] for b in api_client.get("/api/v1/brands/").json()]
        assert ActivityLog.objects.filter(action="brand.created").exists()

    def test_model_crud(self, admin_client):
        brand = BrandFactory(name="Kia")
        CarModelFactory(brand=brand, name="Seltos")
        payload = {"brand": brand.id, "name": "Sonet", "body_type": "suv"}
        assert admin_client.post("/api/v1/admin/models/", payload, format="json").status_code == 201
        dup = {**payload, "name": "seltos"}
        assert admin_client.post("/api/v1/admin/models/", dup, format="json").status_code == 400
        assert len(admin_client.get(f"/api/v1/admin/models/?brand={brand.id}").json()) == 2
