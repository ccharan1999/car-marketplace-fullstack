from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVectorField
from django.db import models
from django.db.models import Q

from catalog.models import CarModel
from common.choices import MAX_PRICE, MIN_PRICE, MIN_YEAR, Fuel, ServiceHistory, Transmission


class CarStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    PENDING = "pending", "Pending review"
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    REJECTED = "rejected", "Rejected"
    SOLD = "sold", "Sold"


class CarQuerySet(models.QuerySet):
    def not_deleted(self):
        return self.filter(is_deleted=False)

    def public(self):
        """What buyers may see: active, not deleted, seller not blocked (spec BRW-08)."""
        return self.filter(status=CarStatus.ACTIVE, is_deleted=False, seller__is_blocked=False)

    def with_card_data(self):
        return self.select_related("model__brand").prefetch_related(
            models.Prefetch("images", queryset=CarImage.objects.order_by("sort_order", "id"))
        )


class Car(models.Model):
    seller = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="cars")
    model = models.ForeignKey(CarModel, on_delete=models.PROTECT, related_name="cars")
    variant = models.CharField(max_length=50)
    manufacture_year = models.PositiveSmallIntegerField()
    registration_year = models.PositiveSmallIntegerField()

    km_driven = models.PositiveIntegerField(null=True, blank=True)
    fuel = models.CharField(max_length=10, choices=Fuel.choices, blank=True)
    transmission = models.CharField(max_length=10, choices=Transmission.choices, blank=True)
    owners = models.PositiveSmallIntegerField(null=True, blank=True)
    engine_cc = models.PositiveSmallIntegerField(null=True, blank=True)
    color = models.CharField(max_length=20, blank=True)
    city = models.CharField(max_length=50, blank=True)

    features = ArrayField(models.CharField(max_length=40), default=list, blank=True)
    service_history = models.CharField(max_length=10, choices=ServiceHistory.choices, blank=True)
    description = models.TextField(blank=True, default="")

    price = models.PositiveIntegerField(null=True, blank=True)
    last_approved_price = models.PositiveIntegerField(null=True, blank=True)

    status = models.CharField(max_length=10, choices=CarStatus.choices, default=CarStatus.DRAFT, db_index=True)
    reject_reason = models.TextField(blank=True, default="")
    admin_note = models.TextField(blank=True, default="")
    is_featured = models.BooleanField(default=False)
    views_count = models.PositiveIntegerField(default=0)

    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True, db_index=True)
    sold_at = models.DateTimeField(null=True, blank=True)
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)

    search_vector = SearchVectorField(null=True, editable=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = CarQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "city"]),
            models.Index(fields=["model", "manufacture_year"]),
            models.Index(fields=["price"]),
            GinIndex(fields=["search_vector"]),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(manufacture_year__gte=MIN_YEAR), name="car_year_min"),
            models.CheckConstraint(
                condition=Q(registration_year__gte=models.F("manufacture_year")), name="car_reg_after_mfg"
            ),
            models.CheckConstraint(
                condition=Q(price__isnull=True) | Q(price__gte=MIN_PRICE, price__lte=MAX_PRICE), name="car_price_range"
            ),
            models.CheckConstraint(
                condition=Q(owners__isnull=True) | Q(owners__gte=1, owners__lte=5), name="car_owners_range"
            ),
        ]

    def __str__(self):
        return f"{self.title} ({self.status})"

    @property
    def brand(self):
        return self.model.brand

    @property
    def title(self):
        return f"{self.model.brand.name} {self.model.name} {self.variant}".strip()

    @property
    def is_public(self):
        return self.status == CarStatus.ACTIVE and not self.is_deleted and not self.seller.is_blocked


class CarImage(models.Model):
    car = models.ForeignKey(Car, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="cars/%Y/%m/")
    thumbnail = models.ImageField(upload_to="cars/%Y/%m/thumbs/")
    sort_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def delete(self, *args, **kwargs):
        storage_files = [(self.image.storage, self.image.name), (self.thumbnail.storage, self.thumbnail.name)]
        result = super().delete(*args, **kwargs)
        for storage, name in storage_files:
            if name:
                storage.delete(name)
        return result


class Favorite(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favorites")
    car = models.ForeignKey(Car, on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "car"], name="uniq_favorite")]


class CarView(models.Model):
    """Last time a user opened a car (recently viewed + once-per-day view counting)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="car_views")
    car = models.ForeignKey(Car, on_delete=models.CASCADE, related_name="views")
    viewed_at = models.DateTimeField()

    class Meta:
        ordering = ["-viewed_at"]
        constraints = [models.UniqueConstraint(fields=["user", "car"], name="uniq_car_view")]
        indexes = [models.Index(fields=["user", "viewed_at"])]


class Report(models.Model):
    """A buyer flags a suspicious listing (spec REP-01..03)."""

    class Reason(models.TextChoices):
        FAKE = "fake_listing", "Fake listing"
        WRONG_PRICE = "wrong_price", "Wrong price"
        ALREADY_SOLD = "already_sold", "Already sold"
        SPAM = "spam", "Spam or fraud"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved"
        DISMISSED = "dismissed", "Dismissed"

    car = models.ForeignKey(Car, on_delete=models.CASCADE, related_name="reports")
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports")
    reason = models.CharField(max_length=20, choices=Reason.choices)
    details = models.TextField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True)
    resolution_note = models.TextField(blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["car", "reporter"], condition=Q(status="open"), name="uniq_open_report_per_user_car"
            )
        ]
