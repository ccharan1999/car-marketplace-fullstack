import pytest

from cars.models import CarStatus as S
from cars.tests.factories import CarFactory

pytestmark = pytest.mark.django_db
FAV = "/api/v1/favorites/"


def test_requires_member(api_client, admin_client):
    assert api_client.get(FAV).status_code == 401
    assert admin_client.get(FAV).status_code == 403


def test_add_list_ids_remove(auth_client):
    car = CarFactory()
    res = auth_client.post(FAV, {"car_id": car.id}, format="json")
    assert res.status_code == 201 and res.json()["car"]["id"] == car.id
    assert auth_client.post(FAV, {"car_id": car.id}, format="json").status_code == 409
    assert auth_client.get(FAV + "ids/").json() == [car.id]
    listing = auth_client.get(FAV).json()
    assert listing["count"] == 1 and listing["results"][0]["is_available"] is True
    assert auth_client.get(f"/api/v1/cars/{car.id}/").json()["is_favorited"] is True
    assert auth_client.delete(f"{FAV}{car.id}/").status_code == 204
    assert auth_client.get(FAV + "ids/").json() == []


def test_cannot_favourite_non_public(auth_client):
    assert auth_client.post(FAV, {"car_id": CarFactory(status=S.PENDING).id}, format="json").status_code == 404


def test_unavailable_flag(auth_client):
    car = CarFactory()
    auth_client.post(FAV, {"car_id": car.id}, format="json")
    car.status = S.SOLD
    car.save()
    assert auth_client.get(FAV).json()["results"][0]["is_available"] is False
