"""Read-side queries (kept apart from write-side services)."""

from django.db.models import F
from django.utils import timezone

from .models import Car, CarView

FEATURED_LIMIT = 6
SIMILAR_LIMIT = 6


def featured_cars():
    public = Car.objects.public().with_card_data()
    featured = list(public.filter(is_featured=True).order_by("-approved_at")[:FEATURED_LIMIT])
    if featured:
        return featured
    return list(public.order_by("-approved_at")[:FEATURED_LIMIT])


def similar_cars(car):
    """Same body type within ±25% price; topped up with the same brand (spec DET-05)."""
    public = Car.objects.public().with_card_data().exclude(pk=car.pk)
    results = []
    if car.price:
        low, high = int(car.price * 0.75), int(car.price * 1.25)
        results = list(
            public.filter(model__body_type=car.model.body_type, price__gte=low, price__lte=high).order_by(
                "-approved_at"
            )[:SIMILAR_LIMIT]
        )
    if len(results) < SIMILAR_LIMIT:
        taken = [c.pk for c in results]
        results += list(
            public.filter(model__brand=car.model.brand)
            .exclude(pk__in=taken)
            .order_by("-approved_at")[: SIMILAR_LIMIT - len(results)]
        )
    return results


def record_view(user, car):
    """Upsert the user's view and count it at most once per user per day (spec DET-06)."""
    now = timezone.now()
    view, created = CarView.objects.get_or_create(user=user, car=car, defaults={"viewed_at": now})
    counts = created or timezone.localdate(view.viewed_at) < timezone.localdate(now)
    if not created:
        view.viewed_at = now
        view.save(update_fields=["viewed_at"])
    if counts:
        Car.objects.filter(pk=car.pk).update(views_count=F("views_count") + 1)


def recently_viewed(user, limit=10):
    car_ids = list(
        CarView.objects.filter(user=user, car__in=Car.objects.public()).values_list("car_id", flat=True)[:limit]
    )
    cars = {c.pk: c for c in Car.objects.filter(pk__in=car_ids).with_card_data()}
    return [cars[i] for i in car_ids if i in cars]
