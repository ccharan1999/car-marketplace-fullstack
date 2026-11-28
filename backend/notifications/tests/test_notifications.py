import pytest

from notifications.models import Notification
from notifications.services import notify, notify_once_unread

pytestmark = pytest.mark.django_db


def test_list_count_and_mark_read(auth_client, user, other_user):
    first = notify(user, Notification.Type.LISTING_APPROVED, "Live", link="/cars/1")
    notify(user, Notification.Type.PRICE_DROP, "Cheaper", link="/cars/2")
    notify(other_user, Notification.Type.PRICE_DROP, "Not yours")
    assert auth_client.get("/api/v1/notifications/unread-count/").json() == {"count": 2}
    assert auth_client.get("/api/v1/notifications/").json()["count"] == 2
    auth_client.post(f"/api/v1/notifications/{first.id}/read/")
    assert auth_client.get("/api/v1/notifications/unread-count/").json() == {"count": 1}
    auth_client.post("/api/v1/notifications/read-all/")
    assert auth_client.get("/api/v1/notifications/unread-count/").json() == {"count": 0}


def test_notify_once_unread_updates_existing(user):
    a = notify_once_unread(user, Notification.Type.MESSAGE_NEW, "1", "first", "/my-enquiries/1")
    b = notify_once_unread(user, Notification.Type.MESSAGE_NEW, "2", "second", "/my-enquiries/1")
    assert a.pk == b.pk and b.body == "second"
    a.is_read = True
    a.save()
    c = notify_once_unread(user, Notification.Type.MESSAGE_NEW, "3", "third", "/my-enquiries/1")
    assert c.pk != a.pk
