import pytest

from cars.models import CarStatus as S
from cars.tests.factories import CarFactory
from notifications.models import Notification

pytestmark = pytest.mark.django_db
ENQ = "/api/v1/enquiries/"
MSG = "Hi, is this car still available for a test drive?"


@pytest.fixture
def car(other_user):
    return CarFactory(seller=other_user)


def start(client, car, message=MSG):
    return client.post(ENQ, {"car_id": car.id, "message": message}, format="json")


class TestCreate:
    def test_buyer_creates_enquiry_and_seller_is_notified(self, auth_client, car, other_user):
        res = start(auth_client, car)
        assert res.status_code == 201
        body = res.json()
        assert body["role"] == "buyer" and body["car"]["id"] == car.id and body["last_message"] == MSG
        assert Notification.objects.filter(user=other_user, type="enquiry_new").exists()

    def test_duplicate_returns_existing_id(self, auth_client, car):
        first = start(auth_client, car).json()["id"]
        res = start(auth_client, car)
        assert res.status_code == 409 and res.json()["error"]["enquiry_id"] == first

    def test_rules(self, auth_client, admin_client, user, car):
        assert start(auth_client, car, "short").status_code == 400
        assert start(admin_client, car).status_code == 403
        assert start(auth_client, CarFactory(seller=user)).status_code == 403
        assert start(auth_client, CarFactory(status=S.PENDING)).status_code == 409

    def test_contact_revealed_after_enquiry(self, auth_client, car):
        assert auth_client.get(f"/api/v1/cars/{car.id}/").json()["seller_contact"] is None
        start(auth_client, car)
        assert auth_client.get(f"/api/v1/cars/{car.id}/").json()["seller_contact"]["email"] == car.seller.email


class TestConversation:
    def test_messages_unread_and_read(self, auth_client, other_client, car, user):
        enquiry_id = start(auth_client, car).json()["id"]
        received = other_client.get(f"{ENQ}?box=received").json()["results"]
        assert received[0]["unread_count"] == 1 and received[0]["role"] == "seller"
        assert auth_client.get(f"{ENQ}?box=sent").json()["results"][0]["unread_count"] == 0

        res = other_client.post(f"{ENQ}{enquiry_id}/messages/", {"body": "Yes, come on Saturday."}, format="json")
        assert res.status_code == 201 and res.json()["is_mine"] is True
        assert Notification.objects.filter(user=user, type="message_new").count() == 1
        other_client.post(f"{ENQ}{enquiry_id}/messages/", {"body": "Morning is best."}, format="json")
        assert Notification.objects.filter(user=user, type="message_new").count() == 1  # de-duplicated

        assert other_client.post(f"{ENQ}{enquiry_id}/read/").json()["marked_read"] == 1
        thread = auth_client.get(f"{ENQ}{enquiry_id}/messages/").json()
        assert [m["is_mine"] for m in thread] == [True, False, False]

    def test_non_participant_gets_404(self, auth_client, client_for, car):
        from accounts.tests.factories import UserFactory

        enquiry_id = start(auth_client, car).json()["id"]
        stranger = client_for(UserFactory())
        assert stranger.get(f"{ENQ}{enquiry_id}/").status_code == 404
        assert stranger.post(f"{ENQ}{enquiry_id}/messages/", {"body": "hi"}, format="json").status_code == 404

    def test_only_seller_closes_and_closed_blocks_messages(self, auth_client, other_client, car):
        enquiry_id = start(auth_client, car).json()["id"]
        assert auth_client.post(f"{ENQ}{enquiry_id}/close/").status_code == 403
        assert other_client.post(f"{ENQ}{enquiry_id}/close/").json()["status"] == "closed"
        res = auth_client.post(f"{ENQ}{enquiry_id}/messages/", {"body": "Hello?"}, format="json")
        assert res.status_code == 409
        assert other_client.post(f"{ENQ}{enquiry_id}/reopen/").json()["status"] == "open"

    def test_cannot_reopen_after_sale(self, auth_client, other_client, car):
        enquiry_id = start(auth_client, car).json()["id"]
        other_client.post(f"/api/v1/cars/{car.id}/mark-sold/")
        assert auth_client.get(f"{ENQ}{enquiry_id}/").json()["status"] == "closed"
        assert other_client.post(f"{ENQ}{enquiry_id}/reopen/").status_code == 409

    def test_bad_box(self, auth_client):
        assert auth_client.get(f"{ENQ}?box=spam").status_code == 400
