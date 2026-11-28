import pytest

from accounts.tests.factories import UserFactory
from cars.models import CarStatus as S
from cars.services.lifecycle import refresh_search_vector
from cars.tests.factories import BrandFactory, CarFactory, CarModelFactory

pytestmark = pytest.mark.django_db
CARS = "/api/v1/cars/"


@pytest.fixture
def catalog():
    hyundai, tata = BrandFactory(name="Hyundai"), BrandFactory(name="Tata")
    creta = CarModelFactory(brand=hyundai, name="Creta", body_type="suv")
    i20 = CarModelFactory(brand=hyundai, name="i20", body_type="hatchback")
    nexon = CarModelFactory(brand=tata, name="Nexon", body_type="suv")
    cars = {
        "creta": CarFactory(
            model=creta,
            price=1200000,
            manufacture_year=2021,
            registration_year=2021,
            fuel="diesel",
            km_driven=30000,
            city="Chennai",
            transmission="automatic",
            owners=1,
        ),
        "i20": CarFactory(
            model=i20,
            price=600000,
            manufacture_year=2018,
            registration_year=2018,
            fuel="petrol",
            km_driven=70000,
            city="Pune",
            owners=2,
        ),
        "nexon": CarFactory(
            model=nexon,
            price=900000,
            manufacture_year=2022,
            registration_year=2022,
            fuel="electric",
            engine_cc=None,
            km_driven=15000,
            city="Chennai",
        ),
    }
    for car in cars.values():
        refresh_search_vector(car)
    return {"hyundai": hyundai, "creta_model": creta, **cars}


def ids(res):
    return sorted(c["id"] for c in res.json()["results"])


def test_list_is_public_and_hides_non_public(api_client, catalog):
    CarFactory(status=S.PENDING)
    CarFactory(is_deleted=True)
    CarFactory(seller=UserFactory(is_blocked=True))
    res = api_client.get(CARS)
    assert res.status_code == 200 and res.json()["count"] == 3
    card = res.json()["results"][0]
    assert "seller_contact" not in card and "description" not in card and card["is_verified"]


@pytest.mark.parametrize(
    "query,expected",
    [
        ("q=creta", ["creta"]),
        ("q=cre", ["creta"]),
        ("q=hyundai", ["creta", "i20"]),
        ("q=maintained", ["creta", "i20", "nexon"]),
        ("min_price=700000&max_price=1000000", ["nexon"]),
        ("min_year=2020", ["creta", "nexon"]),
        ("max_km=40000", ["creta", "nexon"]),
        ("fuel=diesel,electric", ["creta", "nexon"]),
        ("transmission=automatic", ["creta"]),
        ("owners=2", ["i20"]),
        ("body_type=suv", ["creta", "nexon"]),
        ("city=chennai", ["creta", "nexon"]),
        ("body_type=suv&city=Chennai&fuel=diesel", ["creta"]),
    ],
)
def test_filters(api_client, catalog, query, expected):
    assert ids(api_client.get(f"{CARS}?{query}")) == sorted(catalog[name].id for name in expected)


def test_brand_and_model_filters(api_client, catalog):
    assert ids(api_client.get(f"{CARS}?brand={catalog['hyundai'].id}")) == sorted(
        [catalog["creta"].id, catalog["i20"].id]
    )
    assert ids(api_client.get(f"{CARS}?model={catalog['creta_model'].id}")) == [catalog["creta"].id]


@pytest.mark.parametrize(
    "ordering,expected",
    [
        ("price", ["i20", "nexon", "creta"]),
        ("-price", ["creta", "nexon", "i20"]),
        ("-manufacture_year", ["nexon", "creta", "i20"]),
        ("km_driven", ["nexon", "creta", "i20"]),
    ],
)
def test_ordering(api_client, catalog, ordering, expected):
    res = api_client.get(f"{CARS}?ordering={ordering}")
    assert [c["id"] for c in res.json()["results"]] == [catalog[n].id for n in expected]


def test_pagination(api_client):
    CarFactory.create_batch(14, with_image=False)
    res = api_client.get(CARS).json()
    assert res["count"] == 14 and len(res["results"]) == 12 and res["next"]


def test_list_query_count_is_constant(api_client, django_assert_max_num_queries):
    CarFactory.create_batch(10)
    with django_assert_max_num_queries(4):
        api_client.get(CARS)


def test_featured_falls_back_to_newest(api_client, catalog):
    res = api_client.get(f"{CARS}featured/")
    assert len(res.json()) == 3
    catalog["i20"].is_featured = True
    catalog["i20"].save()
    assert [c["id"] for c in api_client.get(f"{CARS}featured/").json()] == [catalog["i20"].id]


def test_similar_same_body_type_then_brand(auth_client, catalog):
    res = auth_client.get(f"{CARS}{catalog['creta'].id}/similar/").json()
    similar_ids = [c["id"] for c in res]
    assert catalog["nexon"].id in similar_ids  # SUV within ±25% price
    assert catalog["i20"].id in similar_ids  # same brand top-up
    assert catalog["creta"].id not in similar_ids
