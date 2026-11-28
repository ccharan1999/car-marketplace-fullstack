from datetime import timedelta

from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from cars.models import Car, CarStatus, Report
from cars.services import lifecycle
from cars.services import reports as report_service
from catalog.models import Brand, CarModel
from common.permissions import IsAdmin
from enquiries.models import Enquiry

from . import services
from .activity import log_activity
from .analytics import analytics, parse_range
from .csv_export import CsvExportMixin
from .models import ActivityLog
from .serializers import (
    ActivityLogSerializer,
    AdminEnquiryDetailSerializer,
    AdminEnquirySerializer,
    AdminReportSerializer,
    NoteSerializer,
    AdminBrandSerializer,
    AdminCarDetailSerializer,
    AdminCarModelSerializer,
    AdminCarSerializer,
    AdminUserSerializer,
    ReasonSerializer,
)


def _flag(value):
    """Query-string boolean: 'true'/'false' → True/False, anything else → None (no filter)."""
    return {"true": True, "false": False}.get((value or "").lower())


def _reason(request):
    serializer = ReasonSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data["reason"]


class AdminBase:
    permission_classes = [IsAdmin]


@extend_schema(tags=["admin"])
class StatsView(AdminBase, APIView):
    def get(self, request):
        week_ago = timezone.now() - timedelta(days=7)
        cars = Car.objects.not_deleted()
        return Response(
            {
                "total_users": User.objects.filter(role=User.Role.USER).count(),
                "active_listings": cars.filter(status=CarStatus.ACTIVE).count(),
                "pending_approvals": cars.filter(status=CarStatus.PENDING).count(),
                "enquiries_this_week": Enquiry.objects.filter(created_at__gte=week_ago).count(),
                "cars_sold": cars.filter(status=CarStatus.SOLD).count(),
                "blocked_users": User.objects.filter(is_blocked=True).count(),
                "open_reports": Report.objects.filter(status=Report.Status.OPEN).count(),
                "recent_activity": ActivityLogSerializer(
                    ActivityLog.objects.select_related("actor")[:8], many=True
                ).data,
            }
        )


@extend_schema(tags=["admin"])
class AdminUserViewSet(
    AdminBase, CsvExportMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    serializer_class = AdminUserSerializer
    csv_filename = "users"
    csv_columns = [
        ("ID", lambda u: u.pk),
        ("Name", lambda u: u.full_name),
        ("Email", lambda u: u.email),
        ("Phone", lambda u: u.phone),
        ("City", lambda u: u.city),
        ("Role", lambda u: u.role),
        ("Verified", lambda u: "yes" if u.is_verified else "no"),
        ("Blocked", lambda u: "yes" if u.is_blocked else "no"),
        ("Listings", lambda u: u.listing_count),
        ("Joined", lambda u: u.date_joined.date().isoformat()),
    ]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ["email", "full_name", "phone"]
    ordering_fields = ["date_joined", "email", "full_name"]
    ordering = ["-date_joined"]

    def get_queryset(self):
        qs = User.objects.annotate(listing_count=Count("cars", filter=Q(cars__is_deleted=False)))
        params = self.request.query_params
        if params.get("role") in User.Role.values:
            qs = qs.filter(role=params["role"])
        for flag in ("blocked", "verified"):
            value = _flag(params.get(flag))
            if value is not None:
                qs = qs.filter(**{f"is_{flag}": value})
        return qs

    def partial_update(self, request, pk=None):
        user = self.get_object()
        services.change_role(request.user, user, request.data.get("role"))
        return Response(self.get_serializer(self.get_queryset().get(pk=user.pk)).data)

    @extend_schema(request=ReasonSerializer)
    @action(detail=True, methods=["post"])
    def block(self, request, pk=None):
        services.block_user(request.user, self.get_object(), _reason(request))
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def unblock(self, request, pk=None):
        services.unblock_user(request.user, self.get_object())
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data)


@extend_schema(tags=["admin"])
class AdminCarViewSet(AdminBase, CsvExportMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = AdminCarSerializer
    csv_filename = "listings"
    csv_columns = [
        ("ID", lambda c: c.pk),
        ("Brand", lambda c: c.model.brand.name),
        ("Model", lambda c: c.model.name),
        ("Variant", lambda c: c.variant),
        ("Year", lambda c: c.manufacture_year),
        ("Km", lambda c: c.km_driven),
        ("Fuel", lambda c: c.fuel),
        ("City", lambda c: c.city),
        ("Price (INR)", lambda c: c.price),
        ("Status", lambda c: c.status),
        ("Featured", lambda c: "yes" if c.is_featured else "no"),
        ("Views", lambda c: c.views_count),
        ("Enquiries", lambda c: c.enquiry_count),
        ("Seller email", lambda c: c.seller.email),
        ("Submitted", lambda c: c.submitted_at and c.submitted_at.date().isoformat()),
        ("Approved", lambda c: c.approved_at and c.approved_at.date().isoformat()),
    ]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ["variant", "model__name", "model__brand__name", "seller__email"]
    ordering_fields = ["submitted_at", "created_at", "updated_at", "price"]
    ordering = ["-updated_at"]

    def get_queryset(self):
        qs = Car.objects.with_card_data().select_related("seller").annotate(enquiry_count=Count("enquiries"))
        params = self.request.query_params
        deleted = _flag(params.get("deleted"))
        qs = qs.filter(is_deleted=bool(deleted))
        if params.get("status"):
            if params["status"] not in CarStatus.values:
                raise ValidationError({"status": ["Unknown status."]})
            qs = qs.filter(status=params["status"])
        if params.get("brand"):
            qs = qs.filter(model__brand_id=params["brand"])
        if params.get("city"):
            qs = qs.filter(city__iexact=params["city"])
        if params.get("seller"):
            qs = qs.filter(seller_id=params["seller"])
        featured = _flag(params.get("featured"))
        if featured is not None:
            qs = qs.filter(is_featured=featured)
        if params.get("status") == CarStatus.PENDING:
            qs = qs.order_by("submitted_at")  # oldest first in the review queue
        return qs

    def _car(self, pk):
        return get_object_or_404(Car.objects.with_card_data().select_related("seller"), pk=pk)

    def _detail(self, pk):
        return Response(AdminCarDetailSerializer(self._car(pk), context={"request": self.request}).data)

    def retrieve(self, request, pk=None):
        return self._detail(pk)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        lifecycle.approve(self._car(pk), request.user)
        return self._detail(pk)

    @extend_schema(request=ReasonSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        lifecycle.reject(self._car(pk), request.user, _reason(request))
        return self._detail(pk)

    @extend_schema(request=ReasonSerializer)
    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        lifecycle.deactivate_by_admin(self._car(pk), request.user, _reason(request))
        return self._detail(pk)

    @extend_schema(request=ReasonSerializer)
    @action(detail=True, methods=["post"])
    def remove(self, request, pk=None):
        lifecycle.soft_delete(self._car(pk), request.user, _reason(request))
        return self._detail(pk)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def feature(self, request, pk=None):
        lifecycle.toggle_featured(self._car(pk), request.user)
        return self._detail(pk)


class _MasterDataViewSet(
    AdminBase, mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet
):
    pagination_class = None
    http_method_names = ["get", "post", "patch"]
    activity_name = ""

    def perform_create(self, serializer):
        log_activity(self.request.user, f"{self.activity_name}.created", serializer.save())

    def perform_update(self, serializer):
        log_activity(self.request.user, f"{self.activity_name}.updated", serializer.save())


@extend_schema(tags=["admin"])
class AdminBrandViewSet(_MasterDataViewSet):
    serializer_class = AdminBrandSerializer
    activity_name = "brand"

    def get_queryset(self):
        return Brand.objects.annotate(model_count=Count("models")).order_by("name")


@extend_schema(tags=["admin"])
class AdminCarModelViewSet(_MasterDataViewSet):
    serializer_class = AdminCarModelSerializer
    activity_name = "model"

    def get_queryset(self):
        qs = CarModel.objects.select_related("brand").order_by("brand__name", "name")
        brand = self.request.query_params.get("brand")
        return qs.filter(brand_id=brand) if brand else qs


@extend_schema(tags=["admin"])
class AdminReportViewSet(AdminBase, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = AdminReportSerializer

    def get_queryset(self):
        qs = Report.objects.select_related("car__model__brand", "reporter", "resolved_by")
        wanted = self.request.query_params.get("status")
        if wanted:
            if wanted not in Report.Status.values:
                raise ValidationError({"status": ["Unknown status."]})
            qs = qs.filter(status=wanted)
        return qs.order_by("created_at") if wanted == Report.Status.OPEN else qs

    def _close(self, request, pk, status):
        serializer = NoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report = report_service.close_report(
            get_object_or_404(self.get_queryset(), pk=pk), request.user, status, serializer.validated_data["note"]
        )
        return Response(self.get_serializer(report).data)

    @extend_schema(request=NoteSerializer)
    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        return self._close(request, pk, Report.Status.RESOLVED)

    @extend_schema(request=NoteSerializer)
    @action(detail=True, methods=["post"])
    def dismiss(self, request, pk=None):
        return self._close(request, pk, Report.Status.DISMISSED)


@extend_schema(tags=["admin"])
class AdminEnquiryViewSet(
    AdminBase, CsvExportMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Read-only view of all conversations (spec ADM-06)."""

    filter_backends = [SearchFilter]
    search_fields = ["car__variant", "car__model__name", "car__model__brand__name", "buyer__email", "seller__email"]
    csv_filename = "enquiries"
    csv_columns = [
        ("ID", lambda e: e.pk),
        ("Car", lambda e: e.car.title),
        ("Buyer", lambda e: e.buyer.email),
        ("Seller", lambda e: e.seller.email),
        ("Status", lambda e: e.status),
        ("Messages", lambda e: e.message_count),
        ("Started", lambda e: e.created_at.date().isoformat()),
        ("Last message", lambda e: e.last_message_at.isoformat(timespec="minutes")),
    ]

    def get_serializer_class(self):
        return AdminEnquiryDetailSerializer if self.action == "retrieve" else AdminEnquirySerializer

    def get_queryset(self):
        qs = (
            Enquiry.objects.select_related("car__model__brand", "buyer", "seller")
            .annotate(message_count=Count("messages"))
            .order_by("-last_message_at", "-id")
        )
        params = self.request.query_params
        if params.get("status") in Enquiry.Status.values:
            qs = qs.filter(status=params["status"])
        if params.get("car"):
            qs = qs.filter(car_id=params["car"])
        if self.action == "retrieve":
            qs = qs.prefetch_related("messages__sender")
        return qs


@extend_schema(tags=["admin"])
class AdminActivityViewSet(AdminBase, CsvExportMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Read-only audit trail (spec ADM-09) with filters: actor (email contains), action (prefix), from, to."""

    serializer_class = ActivityLogSerializer
    csv_filename = "activity"
    csv_columns = [
        ("When", lambda a: a.created_at.isoformat(timespec="seconds")),
        ("Actor", lambda a: a.actor.email if a.actor else "system"),
        ("Action", lambda a: a.action),
        ("Target", lambda a: f"{a.target_type}#{a.target_id}" if a.target_type else ""),
        ("Details", lambda a: "; ".join(f"{k}={v}" for k, v in a.meta.items())),
    ]

    def get_queryset(self):
        qs = ActivityLog.objects.select_related("actor")
        params = self.request.query_params
        if params.get("actor"):
            qs = qs.filter(actor__email__icontains=params["actor"])
        if params.get("action"):
            qs = qs.filter(action__startswith=params["action"])
        if params.get("from") or params.get("to"):
            start, end = parse_range(params)
            qs = qs.filter(created_at__date__gte=start, created_at__date__lte=end)
        return qs


@extend_schema(tags=["admin"])
class AnalyticsView(AdminBase, APIView):
    def get(self, request):
        start, end = parse_range(request.query_params, today=timezone.localdate())
        return Response(analytics(start, end))
