import pytest

from cars.tests.factories import image_file

pytestmark = pytest.mark.django_db
ME = "/api/v1/users/me/"


def test_requires_login(api_client):
    assert api_client.get(ME).status_code == 401


def test_get_and_update_profile(auth_client, user):
    assert auth_client.get(ME).json()["email"] == user.email
    res = auth_client.patch(
        ME, {"full_name": "New Name", "city": "Pune", "email": "hack@x.com", "role": "admin"}, format="json"
    )
    assert res.status_code == 200
    user.refresh_from_db()
    assert (user.full_name, user.city) == ("New Name", "Pune")
    assert user.email != "hack@x.com" and user.role == "user"


@pytest.mark.parametrize("payload", [{"phone": "123"}, {"city": "Gotham"}, {"full_name": "1"}])
def test_profile_validation(auth_client, payload):
    res = auth_client.patch(ME, payload, format="json")
    assert res.status_code == 400
    assert next(iter(payload)) in res.json()["error"]["fields"]


def test_avatar_upload_and_delete(auth_client, user):
    res = auth_client.post(ME + "avatar/", {"avatar": image_file("me.png", "PNG", (900, 900))}, format="multipart")
    assert res.status_code == 200 and res.json()["avatar"].endswith(".webp")
    user.refresh_from_db()
    assert user.avatar.width == 256
    assert auth_client.delete(ME + "avatar/").status_code == 204
    user.refresh_from_db()
    assert not user.avatar


def test_avatar_rejects_non_image(auth_client):
    from django.core.files.uploadedfile import SimpleUploadedFile

    fake = SimpleUploadedFile("x.png", b"not an image", content_type="image/png")
    res = auth_client.post(ME + "avatar/", {"avatar": fake}, format="multipart")
    assert res.status_code == 400
