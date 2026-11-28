import pytest

from cars.tests.factories import BrandFactory, CarModelFactory

pytestmark = pytest.mark.django_db


def test_brands_only_active(api_client):
    BrandFactory(name="Tata")
    BrandFactory(name="Oldie", is_active=False)
    names = [b["name"] for b in api_client.get("/api/v1/brands/").json()]
    assert names == ["Tata"]


def test_models_of_brand_only_active(api_client):
    brand = BrandFactory(name="Tata")
    CarModelFactory(brand=brand, name="Nexon")
    CarModelFactory(brand=brand, name="Safari", is_active=False)
    res = api_client.get(f"/api/v1/brands/{brand.id}/models/")
    assert [m["name"] for m in res.json()] == ["Nexon"]
    inactive = BrandFactory(name="Gone", is_active=False)
    assert api_client.get(f"/api/v1/brands/{inactive.id}/models/").status_code == 404


def test_meta_has_every_list(api_client):
    data = api_client.get("/api/v1/meta/").json()
    for key in (
        "cities",
        "colors",
        "features",
        "fuels",
        "transmissions",
        "body_types",
        "service_history",
        "owners",
        "sort_options",
        "limits",
    ):
        assert data[key]
    assert "Chennai" in data["cities"]
    assert {"value": "electric", "label": "Electric"} in data["fuels"]
