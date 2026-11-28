from .models import Notification


def notify(user, type, title, body="", link=""):
    return Notification.objects.create(user=user, type=type, title=title, body=body, link=link)


def notify_once_unread(user, type, title, body="", link=""):
    """Update an existing unread notification with the same link instead of stacking duplicates
    (used for chat messages: at most one unread 'new message' per thread)."""
    existing = Notification.objects.filter(user=user, type=type, link=link, is_read=False).first()
    if existing:
        existing.title, existing.body = title, body
        existing.save(update_fields=["title", "body", "updated_at"])
        return existing
    return notify(user, type, title, body, link)


def unread_count(user):
    return Notification.objects.filter(user=user, is_read=False).count()


def mark_read(user, notification_id=None):
    qs = Notification.objects.filter(user=user, is_read=False)
    if notification_id is not None:
        qs = qs.filter(pk=notification_id)
    return qs.update(is_read=True)
