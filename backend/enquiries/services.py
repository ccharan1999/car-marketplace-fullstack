from django.db import IntegrityError, transaction
from django.utils import timezone

from adminpanel.activity import log_activity
from common.exceptions import AppError, InvalidTransition
from notifications.models import Notification
from notifications.services import notify, notify_once_unread

from .models import Enquiry, Message


def _thread_link(enquiry):
    return f"/my-enquiries/{enquiry.pk}"


@transaction.atomic
def create_enquiry(buyer, car, first_message):
    if buyer.is_admin:
        raise AppError("Admin accounts cannot send enquiries.", code="permission_denied", status_code=403)
    if car.seller_id == buyer.pk:
        raise AppError("You cannot enquire about your own listing.", code="permission_denied", status_code=403)
    if not car.is_public:
        raise InvalidTransition("This car is no longer available.")
    existing = Enquiry.objects.filter(car=car, buyer=buyer).first()
    if existing:
        raise AppError(
            "You already have a conversation about this car.",
            code="duplicate",
            status_code=409,
            extra={"enquiry_id": existing.pk},
        )
    now = timezone.now()
    try:
        with transaction.atomic():
            enquiry = Enquiry.objects.create(car=car, buyer=buyer, seller=car.seller, last_message_at=now)
    except IntegrityError:  # double-click race
        existing = Enquiry.objects.get(car=car, buyer=buyer)
        raise AppError(
            "You already have a conversation about this car.",
            code="duplicate",
            status_code=409,
            extra={"enquiry_id": existing.pk},
        )
    Message.objects.create(enquiry=enquiry, sender=buyer, body=first_message)
    notify(
        car.seller,
        Notification.Type.ENQUIRY_NEW,
        "New enquiry on your car",
        f"{buyer.first_name} asked about {car.title}.",
        _thread_link(enquiry),
    )
    log_activity(buyer, "enquiry.created", enquiry, car_id=car.pk)
    return enquiry


@transaction.atomic
def send_message(enquiry, sender, body):
    if enquiry.status == Enquiry.Status.CLOSED:
        raise InvalidTransition("This conversation is closed.")
    message = Message.objects.create(enquiry=enquiry, sender=sender, body=body)
    enquiry.last_message_at = message.created_at
    enquiry.save(update_fields=["last_message_at", "updated_at"])
    recipient = enquiry.other_party(sender)
    notify_once_unread(
        recipient,
        Notification.Type.MESSAGE_NEW,
        f"New message from {sender.first_name}",
        body[:120],
        _thread_link(enquiry),
    )
    return message


def mark_read(enquiry, reader):
    return enquiry.messages.filter(is_read=False).exclude(sender=reader).update(is_read=True)


def set_status(enquiry, actor, status):
    if actor.pk != enquiry.seller_id:
        raise AppError(
            "Only the seller can close or reopen this conversation.", code="permission_denied", status_code=403
        )
    if status == Enquiry.Status.OPEN and not enquiry.car.is_public:
        raise InvalidTransition("The car is no longer available, so this conversation cannot be reopened.")
    enquiry.status = status
    enquiry.save(update_fields=["status", "updated_at"])
    return enquiry


def close_all_for_car(car):
    return Enquiry.objects.filter(car=car, status=Enquiry.Status.OPEN).update(status=Enquiry.Status.CLOSED)
