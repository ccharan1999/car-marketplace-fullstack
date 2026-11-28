import pytest


@pytest.mark.django_db
def test_health_endpoint(api_client):
    res = api_client.get("/api/v1/health/")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


@pytest.mark.django_db
def test_swagger_docs_available(api_client):
    assert api_client.get("/api/docs/").status_code == 200
    assert api_client.get("/api/schema/").status_code == 200


@pytest.mark.django_db
def test_unknown_url_returns_json_error(client):
    res = client.get("/api/v1/does-not-exist/")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "not_found"


@pytest.mark.django_db
def test_user_factory_and_custom_user_model(user, admin_user):
    assert user.check_password("Passw0rd!123")
    assert user.role == "user" and not user.is_admin
    assert admin_user.is_admin
    assert user.first_name == user.full_name.split(" ")[0]
