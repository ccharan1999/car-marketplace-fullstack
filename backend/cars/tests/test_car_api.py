import pytest
from django.utils import timezone
from freezegun import freeze_time

from accounts.tests.factories import UserFactory
from cars.models import Car
from cars.models import CarStatus as S
from cars.tests.factories import CarFactory, CarModelFactory, draft_car, image_file
from common.choices import MAX_IMAGES
from enquiries.models import Enquiry

pytestmark = pytest.mark.django_db
CARS = "/api/v1/cars/"


@pytest.fixture
def car_model():
    return CarModelFactory()


def step1(car_model, **extra):
    return {"model_id": car_model.id, "variant": "SX", "manufacture_year": 2020, "registration_year": 2021, **extra}


class TestCreateAndUpdate:
    def test_guest_and_admin_cannot_create(self, api_client, admin_client, car_model):
        assert api_client.post(CARS, step1(car_model), format="json").status_code == 401
        assert admin_client.post(CARS, step1(car_model), format="json").status_code == 403

    def test_create_draft_with_step1_only(self, auth_client, user, car_model):
        res = auth_client.post(CARS, step1(car_model), format="json")
        assert res.status_code == 201
        body = res.json()
        assert body["status"] == "draft" and body["is_owner"] and body["title"].endswith("SX")
        assert Car.objects.get(pk=body["id"]).seller == user

    @pytest.mark.parametrize(
        "override,field",
        [
            ({"manufacture_year": 1980}, "manufacture_year"),
            ({"registration_year": 2019}, "registration_year"),
            (
                {"manufacture_year": timezone.now().year + 1, "registration_year": timezone.now().year + 1},
                "manufacture_year",
            ),
            ({"variant": "   "}, "variant"),
            ({"price": 5000}, "price"),
            ({"km_driven": 10_000_000}, "km_driven"),
            ({"engine_cc": 100}, "engine_cc"),
            ({"features": ["teleporter"]}, "features"),
            ({"city": "Gotham"}, "city"),
            ({"color": "Invisible"}, "color"),
            ({"owners": 9}, "owners"),
        ],
    )
    def test_validation(self, auth_client, car_model, override, field):
        res = auth_client.post(CARS, step1(car_model, **override), format="json")
        assert res.status_code == 400
        assert field in res.json()["error"]["fields"]

    def test_missing_step1_field(self, auth_client, car_model):
        payload = step1(car_model)
        payload.pop("variant")
        assert "variant" in auth_client.post(CARS, payload, format="json").json()["error"]["fields"]

    def test_inactive_model_rejected(self, auth_client):
        model = CarModelFactory(is_active=False)
        assert "model_id" in auth_client.post(CARS, step1(model), format="json").json()["error"]["fields"]

    def test_partial_update_by_owner_only(self, auth_client, other_client, user):
        car = draft_car(user)
        res = auth_client.patch(f"{CARS}{car.id}/", {"km_driven": 12000, "features": ["abs", "abs"]}, format="json")
        assert res.status_code == 200 and res.json()["km_driven"] == 12000 and res.json()["features"] == ["abs"]
        assert other_client.patch(f"{CARS}{car.id}/", {"km_driven": 1}, format="json").status_code == 404

    def test_edit_active_listing_goes_pending_and_leaves_search(self, auth_client, api_client, user):
        car = CarFactory(seller=user)
        assert api_client.get(CARS).json()["count"] == 1
        res = auth_client.patch(f"{CARS}{car.id}/", {"price": 750000}, format="json")
        assert res.json()["status"] == "pending"
        assert api_client.get(CARS).json()["count"] == 0

    def test_sold_listing_not_editable(self, auth_client, user):
        car = CarFactory(seller=user, status=S.SOLD)
        res = auth_client.patch(f"{CARS}{car.id}/", {"price": 750000}, format="json")
        assert res.status_code == 409 and res.json()["error"]["code"] == "invalid_transition"


class TestLifecycleEndpoints:
    def test_submit_incomplete_returns_field_errors(self, auth_client, user):
        car = draft_car(user)
        res = auth_client.post(f"{CARS}{car.id}/submit/")
        assert res.status_code == 400 and "images" in res.json()["error"]["fields"]

    def test_submit_deactivate_reactivate_sold_delete(self, auth_client, user):
        car = CarFactory(seller=user, status=S.DRAFT)
        assert auth_client.post(f"{CARS}{car.id}/submit/").json()["status"] == "pending"
        car.status = S.ACTIVE
        car.save()
        assert auth_client.post(f"{CARS}{car.id}/deactivate/").json()["status"] == "inactive"
        assert auth_client.post(f"{CARS}{car.id}/reactivate/").json()["status"] == "active"
        assert auth_client.post(f"{CARS}{car.id}/mark-sold/").json()["status"] == "sold"
        assert auth_client.delete(f"{CARS}{car.id}/").status_code == 409  # sold can't be deleted

    def test_delete_is_soft(self, auth_client, user):
        car = CarFactory(seller=user)
        assert auth_client.delete(f"{CARS}{car.id}/").status_code == 204
        car.refresh_from_db()
        assert car.is_deleted
        assert auth_client.get(f"{CARS}{car.id}/").status_code == 404

    def test_other_user_cannot_act(self, other_client, user):
        car = CarFactory(seller=user)
        for action in ("submit", "deactivate", "mark-sold"):
            assert other_client.post(f"{CARS}{car.id}/{action}/").status_code == 404


class TestImages:
    def test_upload_resizes_and_creates_thumbnail(self, auth_client, user):
        car = draft_car(user)
        files = [image_file("a.jpg", size=(3000, 2000)), image_file("b.png", "PNG")]
        res = auth_client.post(f"{CARS}{car.id}/images/", {"images": files}, format="multipart")
        assert res.status_code == 201
        images = res.json()["images"]
        assert len(images) == 2 and images[0]["url"].endswith(".webp")
        assert car.images.first().image.width == 1600

    def test_rejects_bad_type_and_size(self, auth_client, user, monkeypatch):
        car = draft_car(user)
        res = auth_client.post(f"{CARS}{car.id}/images/", {"images": [image_file("x.gif", "GIF")]}, format="multipart")
        assert res.status_code == 400

        from functools import partial

        from cars.services import images as image_service
        from common.images import validate_image

        monkeypatch.setattr(image_service, "validate_image", partial(validate_image, max_bytes=10))
        res = auth_client.post(f"{CARS}{car.id}/images/", {"images": [image_file()]}, format="multipart")
        assert res.status_code == 413 and res.json()["error"]["code"] == "file_too_large"

    def test_max_images(self, auth_client, user):
        car = draft_car(user)
        files = [image_file(f"{i}.jpg", size=(100, 100)) for i in range(MAX_IMAGES + 1)]
        res = auth_client.post(f"{CARS}{car.id}/images/", {"images": files}, format="multipart")
        assert res.status_code == 400 and res.json()["error"]["code"] == "limit_reached"

    def test_reorder_and_delete(self, auth_client, user):
        car = draft_car(user)
        auth_client.post(
            f"{CARS}{car.id}/images/", {"images": [image_file("a.jpg"), image_file("b.jpg")]}, format="multipart"
        )
        first, second = list(car.images.order_by("sort_order").values_list("id", flat=True))
        res = auth_client.put(f"{CARS}{car.id}/images/order/", {"order": [second, first]}, format="json")
        assert [img["id"] for img in res.json()["images"]] == [second, first]
        assert auth_client.put(f"{CARS}{car.id}/images/order/", {"order": [first]}, format="json").status_code == 400
        res = auth_client.delete(f"{CARS}{car.id}/images/{second}/")
        assert [img["id"] for img in res.json()["images"]] == [first]

    def test_last_image_of_listing_cannot_be_removed(self, auth_client, user):
        car = CarFactory(seller=user, status=S.PENDING)
        image = car.images.first()
        assert auth_client.delete(f"{CARS}{car.id}/images/{image.id}/").status_code == 400

    def test_photo_change_on_active_listing_goes_pending(self, auth_client, user):
        car = CarFactory(seller=user)
        res = auth_client.post(f"{CARS}{car.id}/images/", {"images": [image_file()]}, format="multipart")
        assert res.json()["status"] == "pending"


class TestDetail:
    def test_guest_must_login(self, api_client):
        car = CarFactory()
        assert api_client.get(f"{CARS}{car.id}/").status_code == 401

    def test_contact_hidden_until_enquiry(self, auth_client, user):
        car = CarFactory()
        data = auth_client.get(f"{CARS}{car.id}/").json()
        assert data["seller_contact"] is None and data["my_enquiry_id"] is None
        assert "reject_reason" not in data
        enquiry = Enquiry.objects.create(car=car, buyer=user, seller=car.seller, last_message_at=timezone.now())
        data = auth_client.get(f"{CARS}{car.id}/").json()
        assert data["seller_contact"]["phone"] == car.seller.phone
        assert data["my_enquiry_id"] == enquiry.id

    def test_owner_sees_own_non_public_listing(self, auth_client, other_client, user):
        car = CarFactory(seller=user, status=S.REJECTED, reject_reason="Bad photos")
        data = auth_client.get(f"{CARS}{car.id}/").json()
        assert data["is_owner"] and data["reject_reason"] == "Bad photos" and data["seller_contact"]
        assert other_client.get(f"{CARS}{car.id}/").status_code == 404

    def test_blocked_seller_listing_hidden(self, auth_client):
        car = CarFactory(seller=UserFactory(is_blocked=True))
        assert auth_client.get(f"{CARS}{car.id}/").status_code == 404

    def test_views_counted_once_per_day(self, client_for, user):
        car = CarFactory(views_count=0)
        with freeze_time("2030-01-01 10:00"):  # tokens are issued inside the frozen clock
            client = client_for(user)
            client.get(f"{CARS}{car.id}/")
            client.get(f"{CARS}{car.id}/")
        car.refresh_from_db()
        assert car.views_count == 1
        with freeze_time("2030-01-02 10:00"):
            client_for(user).get(f"{CARS}{car.id}/")
        car.refresh_from_db()
        assert car.views_count == 2
        recent = client_for(user).get("/api/v1/users/me/recently-viewed/").json()
        assert [c["id"] for c in recent] == [car.id]

    def test_owner_view_not_counted(self, auth_client, user):
        car = CarFactory(seller=user, views_count=0)
        auth_client.get(f"{CARS}{car.id}/")
        car.refresh_from_db()
        assert car.views_count == 0


class TestMyListings:
    def test_counts_and_filter(self, auth_client, user):
        CarFactory(seller=user)
        CarFactory(seller=user, status=S.PENDING)
        draft_car(user)
        CarFactory(seller=user, is_deleted=True)
        CarFactory()  # someone else's
        res = auth_client.get("/api/v1/users/me/listings/").json()
        assert res["count"] == 3
        assert res["status_counts"]["all"] == 3 and res["status_counts"]["pending"] == 1
        pending = auth_client.get("/api/v1/users/me/listings/?status=pending").json()
        assert [c["status"] for c in pending["results"]] == ["pending"]
        assert auth_client.get("/api/v1/users/me/listings/?status=nope").status_code == 400
