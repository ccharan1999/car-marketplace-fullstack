"""Listing lifecycle (spec §6). Every status change goes through these functions so the rules,
activity logging and notifications live in exactly one place."""

from django.conf import settings
from django.contrib.postgres.search import SearchVector
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import TextField, Value
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from adminpanel.activity import log_activity
from common.choices import Fuel
from common.exceptions import InvalidTransition
from notifications.models import Notification
from notifications.services import notify

from ..models import Car, CarStatus

S = CarStatus

# Statuses whose content was approved before: any change sends them back for review (spec D9).
REVIEWED_STATUSES = {S.ACTIVE, S.INACTIVE, S.REJECTED}

REQUIRED_FOR_SUBMIT = [
    "variant",
    "manufacture_year",
    "registration_year",
    "km_driven",
    "fuel",
    "transmission",
    "owners",
    "color",
    "city",
    "service_history",
    "description",
    "price",
]


def _require(car, allowed, action):
    if car.status not in allowed:
        raise InvalidTransition(f"Cannot {action} a listing that is {car.get_status_display().lower()}.")


def _email_seller(car, subject, body):
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [car.seller.email], fail_silently=True)


def refresh_search_vector(car):
    text = f"{car.model.brand.name} {car.model.name} {car.variant} {car.description}"
    Car.objects.filter(pk=car.pk).update(search_vector=SearchVector(Value(text, output_field=TextField())))


# --- validation ---------------------------------------------------------------
def validate_for_submit(car):
    """Completeness check before a listing can go to review (spec §6.4). Ranges are enforced on write."""
    errors = {}
    for field in REQUIRED_FOR_SUBMIT:
        if getattr(car, field) in (None, ""):
            errors[field] = ["This field is required."]
    if car.fuel != Fuel.ELECTRIC and not car.engine_cc:
        errors["engine_cc"] = ["This field is required."]
    if not car.features:
        errors["features"] = ["Select at least one feature."]
    if car.description and len(car.description) < 30:
        errors["description"] = ["Description must be at least 30 characters."]
    if not car.images.exists():
        errors["images"] = ["Upload at least one photo."]
    if errors:
        raise ValidationError(errors)


# --- seller actions -----------------------------------------------------------
@transaction.atomic
def create_draft(seller, **fields):
    car = Car.objects.create(seller=seller, status=S.DRAFT, **fields)
    refresh_search_vector(car)
    log_activity(seller, "listing.created", car)
    return car


def mark_content_changed(car, actor):
    """Called after any seller edit (fields or photos)."""
    if car.status == S.SOLD:
        raise InvalidTransition("Sold listings cannot be edited.")
    if car.status in REVIEWED_STATUSES:
        validate_for_submit(car)
        car.status = S.PENDING
        car.submitted_at = timezone.now()
        car.save(update_fields=["status", "submitted_at", "updated_at"])
        log_activity(actor, "listing.resubmitted", car)


@transaction.atomic
def update_car(car, actor, **fields):
    if car.status == S.SOLD:
        raise InvalidTransition("Sold listings cannot be edited.")
    for name, value in fields.items():
        setattr(car, name, value)
    if car.fuel == Fuel.ELECTRIC:
        car.engine_cc = None
    car.save()
    refresh_search_vector(car)
    mark_content_changed(car, actor)
    return car


@transaction.atomic
def submit(car, actor):
    _require(car, {S.DRAFT, S.REJECTED}, "submit")
    validate_for_submit(car)
    car.status = S.PENDING
    car.submitted_at = timezone.now()
    car.save(update_fields=["status", "submitted_at", "updated_at"])
    log_activity(actor, "listing.submitted", car)
    return car


def deactivate_by_owner(car, actor):
    _require(car, {S.ACTIVE}, "deactivate")
    car.status = S.INACTIVE
    car.save(update_fields=["status", "updated_at"])
    log_activity(actor, "listing.deactivated", car)
    return car


def reactivate(car, actor):
    _require(car, {S.INACTIVE}, "reactivate")
    if car.admin_note:
        raise InvalidTransition("This listing was hidden by an admin. Edit it to send it for review again.")
    car.status = S.ACTIVE
    car.save(update_fields=["status", "updated_at"])
    log_activity(actor, "listing.reactivated", car)
    return car


@transaction.atomic
def mark_sold(car, actor):
    from enquiries.services import close_all_for_car  # local import: enquiries depends on cars

    _require(car, {S.ACTIVE, S.INACTIVE}, "mark as sold")
    car.status = S.SOLD
    car.sold_at = timezone.now()
    car.is_featured = False
    car.save(update_fields=["status", "sold_at", "is_featured", "updated_at"])
    close_all_for_car(car)
    log_activity(actor, "listing.sold", car)
    return car


def soft_delete(car, actor, reason=""):
    if car.is_deleted:
        raise InvalidTransition("This listing is already deleted.")
    if car.status == S.SOLD and not actor.is_admin:
        raise InvalidTransition("Sold listings cannot be deleted.")
    car.is_deleted = True
    car.deleted_at = timezone.now()
    car.is_featured = False
    car.save(update_fields=["is_deleted", "deleted_at", "is_featured", "updated_at"])
    if actor.is_admin:
        log_activity(actor, "listing.removed", car, reason=reason)
        _email_seller(car, "Your listing was removed", f"Your listing '{car.title}' was removed.\nReason: {reason}")
    else:
        log_activity(actor, "listing.deleted", car)
    return car


# --- admin actions ------------------------------------------------------------
@transaction.atomic
def approve(car, admin):
    _require(car, {S.PENDING}, "approve")
    previous_price = car.last_approved_price
    car.status = S.ACTIVE
    car.approved_at = timezone.now()
    car.reject_reason = ""
    car.admin_note = ""
    car.last_approved_price = car.price
    car.save()
    log_activity(admin, "listing.approved", car)
    notify(
        car.seller,
        Notification.Type.LISTING_APPROVED,
        "Your listing is live",
        f"{car.title} is now visible to buyers.",
        f"/cars/{car.pk}",
    )
    if previous_price and car.price < previous_price:
        for fav in car.favorited_by.select_related("user"):
            notify(
                fav.user,
                Notification.Type.PRICE_DROP,
                "Price dropped on a car you saved",
                f"{car.title} is now ₹{car.price:,} (was ₹{previous_price:,}).",
                f"/cars/{car.pk}",
            )
    return car


def reject(car, admin, reason):
    _require(car, {S.PENDING}, "reject")
    car.status = S.REJECTED
    car.reject_reason = reason
    car.save(update_fields=["status", "reject_reason", "updated_at"])
    log_activity(admin, "listing.rejected", car, reason=reason)
    notify(
        car.seller,
        Notification.Type.LISTING_REJECTED,
        "Changes needed on your listing",
        f"{car.title}: {reason}",
        "/my-listings?status=rejected",
    )
    _email_seller(car, "Your listing needs changes", f"Your listing '{car.title}' was rejected.\nReason: {reason}")
    return car


def deactivate_by_admin(car, admin, reason):
    _require(car, {S.ACTIVE}, "deactivate")
    car.status = S.INACTIVE
    car.admin_note = reason
    car.is_featured = False
    car.save(update_fields=["status", "admin_note", "is_featured", "updated_at"])
    log_activity(admin, "listing.admin_deactivated", car, reason=reason)
    _email_seller(
        car, "Your listing was hidden", f"Your listing '{car.title}' was hidden by an admin.\nReason: {reason}"
    )
    return car


def toggle_featured(car, admin):
    _require(car, {S.ACTIVE}, "feature")
    car.is_featured = not car.is_featured
    car.save(update_fields=["is_featured", "updated_at"])
    log_activity(admin, "listing.featured" if car.is_featured else "listing.unfeatured", car)
    return car
