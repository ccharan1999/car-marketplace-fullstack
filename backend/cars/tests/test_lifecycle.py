"""Every row of the transition table in spec §6.2."""

import pytest
from rest_framework.exceptions import ValidationError

from accounts.tests.factories import AdminFactory, UserFactory
from adminpanel.models import ActivityLog
from cars.models import CarStatus as S
from cars.models import Favorite
from cars.services import lifecycle
from cars.tests.factories import CarFactory, draft_car
from common.exceptions import InvalidTransition
from enquiries.models import Enquiry
from notifications.models import Notification

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin():
    return AdminFactory()


def test_submit_draft_requires_complete_data(user):
    car = draft_car(user)
    with pytest.raises(ValidationError) as exc:
        lifecycle.submit(car, user)
    fields = exc.value.detail
    for name in ("km_driven", "fuel", "price", "features", "images", "engine_cc", "description"):
        assert name in fields


def test_submit_complete_draft_goes_pending(user):
    car = CarFactory(seller=user, status=S.DRAFT, approved_at=None)
    lifecycle.submit(car, user)
    assert car.status == S.PENDING and car.submitted_at
    assert ActivityLog.objects.filter(action="listing.submitted", target_id=car.pk).exists()


def test_electric_car_needs_no_engine_cc(user):
    car = CarFactory(seller=user, status=S.DRAFT, fuel="electric", engine_cc=None)
    lifecycle.submit(car, user)
    assert car.status == S.PENDING


@pytest.mark.parametrize("status", [S.ACTIVE, S.INACTIVE, S.REJECTED])
def test_any_edit_of_reviewed_listing_goes_pending(user, status):
    car = CarFactory(seller=user, status=status)
    lifecycle.update_car(car, user, price=750000)
    assert car.status == S.PENDING


@pytest.mark.parametrize("status", [S.DRAFT, S.PENDING])
def test_edit_keeps_draft_and_pending(user, status):
    car = CarFactory(seller=user, status=status)
    lifecycle.update_car(car, user, variant="ZX")
    assert car.status == status


def test_sold_cannot_be_edited(user):
    car = CarFactory(seller=user, status=S.SOLD)
    with pytest.raises(InvalidTransition):
        lifecycle.update_car(car, user, price=700000)


def test_electric_update_clears_engine(user):
    car = CarFactory(seller=user, status=S.DRAFT)
    lifecycle.update_car(car, user, fuel="electric")
    assert car.engine_cc is None


def test_approve_notifies_and_records_price(user, admin):
    car = CarFactory(seller=user, status=S.PENDING, last_approved_price=None, price=900000)
    lifecycle.approve(car, admin)
    assert car.status == S.ACTIVE and car.approved_at and car.last_approved_price == 900000
    assert Notification.objects.filter(user=user, type="listing_approved").exists()
    assert not Notification.objects.filter(type="price_drop").exists()


def test_price_drop_notifies_favouriters_only_when_lower(user, admin):
    fan = UserFactory()
    car = CarFactory(seller=user, status=S.PENDING, price=700000, last_approved_price=800000)
    Favorite.objects.create(user=fan, car=car)
    lifecycle.approve(car, admin)
    assert Notification.objects.filter(user=fan, type="price_drop").count() == 1

    car.status, car.price = S.PENDING, 750000  # price went up
    car.save()
    lifecycle.approve(car, admin)
    assert Notification.objects.filter(user=fan, type="price_drop").count() == 1


def test_reject_requires_pending_and_notifies(user, admin):
    car = CarFactory(seller=user, status=S.PENDING)
    lifecycle.reject(car, admin, "Photos are blurry, please re-upload.")
    assert car.status == S.REJECTED and "blurry" in car.reject_reason
    assert Notification.objects.filter(user=user, type="listing_rejected").exists()
    with pytest.raises(InvalidTransition):
        lifecycle.reject(car, admin, "again")


def test_rejected_can_be_resubmitted(user, admin):
    car = CarFactory(seller=user, status=S.REJECTED)
    lifecycle.submit(car, user)
    assert car.status == S.PENDING


def test_owner_deactivate_and_reactivate(user):
    car = CarFactory(seller=user)
    lifecycle.deactivate_by_owner(car, user)
    assert car.status == S.INACTIVE
    lifecycle.reactivate(car, user)
    assert car.status == S.ACTIVE


def test_admin_deactivated_cannot_be_reactivated_by_owner(user, admin):
    car = CarFactory(seller=user, is_featured=True)
    lifecycle.deactivate_by_admin(car, admin, "Suspicious listing details")
    assert car.status == S.INACTIVE and not car.is_featured
    with pytest.raises(InvalidTransition):
        lifecycle.reactivate(car, user)


def test_mark_sold_closes_enquiries(user):
    buyer = UserFactory()
    car = CarFactory(seller=user)
    from django.utils import timezone

    enquiry = Enquiry.objects.create(car=car, buyer=buyer, seller=user, last_message_at=timezone.now())
    lifecycle.mark_sold(car, user)
    enquiry.refresh_from_db()
    assert car.status == S.SOLD and car.sold_at
    assert enquiry.status == Enquiry.Status.CLOSED


@pytest.mark.parametrize("status", [S.DRAFT, S.PENDING, S.REJECTED, S.SOLD])
def test_mark_sold_invalid_states(user, status):
    with pytest.raises(InvalidTransition):
        lifecycle.mark_sold(CarFactory(seller=user, status=status), user)


@pytest.mark.parametrize(
    "fn,status",
    [
        (lifecycle.deactivate_by_owner, S.PENDING),
        (lifecycle.reactivate, S.ACTIVE),
        (lifecycle.submit, S.ACTIVE),
        (lifecycle.submit, S.PENDING),
    ],
)
def test_invalid_owner_transitions(user, fn, status):
    with pytest.raises(InvalidTransition):
        fn(CarFactory(seller=user, status=status), user)


def test_soft_delete_rules(user, admin):
    car = CarFactory(seller=user)
    lifecycle.soft_delete(car, user)
    assert car.is_deleted and car.deleted_at
    with pytest.raises(InvalidTransition):
        lifecycle.soft_delete(car, user)
    with pytest.raises(InvalidTransition):
        lifecycle.soft_delete(CarFactory(seller=user, status=S.SOLD), user)
    removed = CarFactory(seller=user)
    lifecycle.soft_delete(removed, admin, "Duplicate listing")
    assert ActivityLog.objects.filter(action="listing.removed", target_id=removed.pk).exists()


def test_toggle_featured_only_active(user, admin):
    car = CarFactory(seller=user)
    lifecycle.toggle_featured(car, admin)
    assert car.is_featured
    lifecycle.toggle_featured(car, admin)
    assert not car.is_featured
    with pytest.raises(InvalidTransition):
        lifecycle.toggle_featured(CarFactory(seller=user, status=S.PENDING), admin)
