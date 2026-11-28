"""Chart data for the admin Analytics page (spec ADM-02)."""

from datetime import date, timedelta

from django.db.models import Count
from django.db.models.functions import TruncDate
from rest_framework.exceptions import ValidationError

from accounts.models import User
from cars.models import Car, CarStatus
from enquiries.models import Enquiry

DEFAULT_DAYS = 30
MAX_DAYS = 366


def parse_range(params, today=None):
    today = today or date.today()
    try:
        end = date.fromisoformat(params["to"]) if params.get("to") else today
        start = date.fromisoformat(params["from"]) if params.get("from") else end - timedelta(days=DEFAULT_DAYS - 1)
    except ValueError:
        raise ValidationError({"from": ["Use dates like 2026-11-01."]})
    if start > end:
        raise ValidationError({"from": ["The start date must be before the end date."]})
    if (end - start).days >= MAX_DAYS:
        raise ValidationError({"from": ["Choose a range of at most one year."]})
    return start, end


def _daily(queryset, field, start, end):
    """[{date, count}] for every day in the range, zero-filled."""
    rows = (
        queryset.filter(**{f"{field}__date__gte": start, f"{field}__date__lte": end})
        .annotate(day=TruncDate(field))
        .values("day")
        .annotate(n=Count("id"))
    )
    counts = {r["day"]: r["n"] for r in rows}
    days = (end - start).days + 1
    return [{"date": (d := start + timedelta(days=i)).isoformat(), "count": counts.get(d, 0)} for i in range(days)]


def analytics(start, end):
    cars = Car.objects.not_deleted()
    active = cars.filter(status=CarStatus.ACTIVE)
    return {
        "from": start.isoformat(),
        "to": end.isoformat(),
        "new_listings": _daily(cars.exclude(submitted_at=None), "submitted_at", start, end),
        "new_users": _daily(User.objects.filter(role=User.Role.USER), "date_joined", start, end),
        "enquiries": _daily(Enquiry.objects.all(), "created_at", start, end),
        "active_by_city": list(
            active.values("city").annotate(count=Count("id")).order_by("-count", "city").values("city", "count")
        ),
        "active_by_brand": [
            {"brand": r["model__brand__name"], "count": r["count"]}
            for r in active.values("model__brand__name").annotate(count=Count("id")).order_by("-count")[:10]
        ],
        "by_status": [
            {"status": s, "count": c}
            for s, c in sorted(
                cars.values_list("status").annotate(c=Count("id")).values_list("status", "c"),
                key=lambda x: CarStatus.values.index(x[0]),
            )
        ],
    }
