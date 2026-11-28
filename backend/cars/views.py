from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter
from rest_framework.generics import ListAPIView
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import Duplicate
from common.pagination import CarPagination
from common.permissions import IsMember

from . import selectors
from .filters import CarFilter
from enquiries.models import Enquiry, Message

from .models import Car, CarStatus, Favorite
from .serializers import (
    CompareFullSerializer,
    CompareGuestSerializer,
    ReportCreateSerializer,
    ReportSerializer,
    CarCardSerializer,
    CarDetailSerializer,
    CarWriteSerializer,
    FavoriteCreateSerializer,
    FavoriteSerializer,
    ImageOrderSerializer,
    MyListingSerializer,
)
from .services import images as image_service
from .services import lifecycle
from .services import reports as report_service

MAX_COMPARE = 3


def owned_car(request, pk):
    """The requester's own (non-deleted) car, else 404 — never reveals other users' drafts."""
    return get_object_or_404(Car.objects.not_deleted().with_card_data(), pk=pk, seller=request.user)


@extend_schema(tags=["cars"])
class CarViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """
    list      GET    /cars/                 public, filters + ordering (spec §8.5)
    retrieve  GET    /cars/{id}/            logged-in users (spec DET-01)
    create    POST   /cars/                 member → draft
    partial   PATCH  /cars/{id}/            owner (any edit of a reviewed listing → pending)
    destroy   DELETE /cars/{id}/            owner, soft delete
    + lifecycle actions, images, featured, similar
    """

    pagination_class = CarPagination
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = CarFilter
    ordering_fields = ["price", "manufacture_year", "km_driven", "approved_at"]
    ordering = ["-approved_at", "-id"]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        return Car.objects.public().with_card_data()

    def get_permissions(self):
        if self.action in ("list", "featured", "compare"):
            return [AllowAny()]
        if self.action in ("retrieve", "similar"):
            return [IsAuthenticated()]
        return [IsMember()]

    def get_serializer_class(self):
        return CarCardSerializer

    def _detail(self, car, code=status.HTTP_200_OK):
        car = Car.objects.with_card_data().select_related("seller").get(pk=car.pk)
        return Response(CarDetailSerializer(car, context={"request": self.request}).data, status=code)

    # --- read -----------------------------------------------------------------
    def retrieve(self, request, pk=None):
        user = request.user
        base = Car.objects.not_deleted().with_card_data().select_related("seller")
        car = get_object_or_404(base, pk=pk)
        if not (car.seller_id == user.pk or user.is_admin) and not car.is_public:
            return Response(
                {"error": {"code": "not_found", "message": "This car is no longer available.", "fields": {}}},
                status=status.HTTP_404_NOT_FOUND,
            )
        if car.is_public and car.seller_id != user.pk and not user.is_admin:
            selectors.record_view(user, car)
            car.refresh_from_db(fields=["views_count"])
        return Response(CarDetailSerializer(car, context={"request": request}).data)

    @action(detail=False, methods=["get"])
    def featured(self, request):
        return Response(CarCardSerializer(selectors.featured_cars(), many=True, context={"request": request}).data)

    @action(detail=True, methods=["get"])
    def similar(self, request, pk=None):
        car = get_object_or_404(Car.objects.not_deleted().select_related("model__brand"), pk=pk)
        return Response(CarCardSerializer(selectors.similar_cars(car), many=True, context={"request": request}).data)

    @extend_schema(parameters=[OpenApiParameter("ids", str, description="Comma-separated car ids (max 3)")])
    @action(detail=False, methods=["get"])
    def compare(self, request):
        """Guests get title/year/price only; logged-in users get every spec (spec CMP-02)."""
        try:
            ids = [int(x) for x in request.query_params.get("ids", "").split(",") if x.strip()]
        except ValueError:
            raise ValidationError({"ids": ["Use comma-separated numbers, e.g. ?ids=1,2,3"]})
        if not 1 <= len(ids) <= MAX_COMPARE:
            raise ValidationError({"ids": [f"Choose between 1 and {MAX_COMPARE} cars."]})
        found = {
            c.pk: c for c in Car.objects.not_deleted().with_card_data().select_related("seller").filter(pk__in=ids)
        }
        cars = [found[i] for i in dict.fromkeys(ids) if i in found]
        serializer = CompareFullSerializer if request.user.is_authenticated else CompareGuestSerializer
        return Response(serializer(cars, many=True, context={"request": request}).data)

    @extend_schema(request=ReportCreateSerializer, responses=ReportSerializer)
    @action(detail=True, methods=["post"])
    def report(self, request, pk=None):
        car = get_object_or_404(Car.objects.public(), pk=pk)
        serializer = ReportCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report = report_service.file_report(request.user, car, **serializer.validated_data)
        return Response(ReportSerializer(report).data, status=status.HTTP_201_CREATED)

    # --- write ----------------------------------------------------------------
    @extend_schema(request=CarWriteSerializer, responses=CarDetailSerializer)
    def create(self, request):
        serializer = CarWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        car = lifecycle.create_draft(request.user, **serializer.validated_data)
        return self._detail(car, status.HTTP_201_CREATED)

    @extend_schema(request=CarWriteSerializer, responses=CarDetailSerializer)
    def partial_update(self, request, pk=None):
        car = owned_car(request, pk)
        serializer = CarWriteSerializer(car, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        lifecycle.update_car(car, request.user, **serializer.validated_data)
        return self._detail(car)

    def destroy(self, request, pk=None):
        lifecycle.soft_delete(owned_car(request, pk), request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _transition(self, request, pk, fn):
        car = owned_car(request, pk)
        fn(car, request.user)
        return self._detail(car)

    @extend_schema(request=None, responses=CarDetailSerializer)
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._transition(request, pk, lifecycle.submit)

    @extend_schema(request=None, responses=CarDetailSerializer)
    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        return self._transition(request, pk, lifecycle.deactivate_by_owner)

    @extend_schema(request=None, responses=CarDetailSerializer)
    @action(detail=True, methods=["post"])
    def reactivate(self, request, pk=None):
        return self._transition(request, pk, lifecycle.reactivate)

    @extend_schema(request=None, responses=CarDetailSerializer)
    @action(detail=True, methods=["post"], url_path="mark-sold")
    def mark_sold(self, request, pk=None):
        return self._transition(request, pk, lifecycle.mark_sold)

    # --- images ---------------------------------------------------------------
    @extend_schema(
        request={"multipart/form-data": {"type": "object", "properties": {"images": {"type": "array"}}}},
        responses=CarDetailSerializer,
    )
    @action(detail=True, methods=["post"], url_path="images")
    def add_images(self, request, pk=None):
        car = owned_car(request, pk)
        image_service.add_images(car, request.FILES.getlist("images"), request.user)
        return self._detail(car, status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=CarDetailSerializer)
    @action(detail=True, methods=["delete"], url_path=r"images/(?P<image_id>\d+)")
    def delete_image(self, request, pk=None, image_id=None):
        car = owned_car(request, pk)
        image = get_object_or_404(car.images, pk=image_id)
        image_service.delete_image(car, image, request.user)
        return self._detail(car)

    @extend_schema(request=ImageOrderSerializer, responses=CarDetailSerializer)
    @action(detail=True, methods=["put"], url_path="images/order")
    def order_images(self, request, pk=None):
        car = owned_car(request, pk)
        serializer = ImageOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        image_service.reorder_images(car, serializer.validated_data["order"], request.user)
        return self._detail(car)


@extend_schema(tags=["users"], parameters=[OpenApiParameter("status", str)])
class MyListingsView(ListAPIView):
    """The seller's own listings with per-status counts (spec LST-01)."""

    permission_classes = [IsMember]
    serializer_class = MyListingSerializer

    def get_base_queryset(self):
        return Car.objects.not_deleted().filter(seller=self.request.user)

    def get_queryset(self):
        qs = (
            self.get_base_queryset().with_card_data().annotate(enquiry_count=Count("enquiries")).order_by("-updated_at")
        )
        wanted = self.request.query_params.get("status")
        if wanted:
            if wanted not in CarStatus.values:
                raise ValidationError({"status": ["Unknown status."]})
            qs = qs.filter(status=wanted)
        return qs

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        counts = {s: 0 for s in CarStatus.values}
        for row in self.get_base_queryset().values("status").annotate(n=Count("id")):
            counts[row["status"]] = row["n"]
        response.data["status_counts"] = {"all": sum(counts.values()), **counts}
        return response


@extend_schema(tags=["users"])
class RecentlyViewedView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        cars = selectors.recently_viewed(request.user)
        return Response(CarCardSerializer(cars, many=True, context={"request": request}).data)


@extend_schema(tags=["favorites"])
class FavoriteListCreateView(ListAPIView):
    permission_classes = [IsMember]
    serializer_class = FavoriteSerializer

    def get_queryset(self):
        return (
            Favorite.objects.filter(user=self.request.user)
            .select_related("car__model__brand", "car__seller")
            .prefetch_related("car__images")
        )

    @extend_schema(request=FavoriteCreateSerializer, responses=FavoriteSerializer)
    def post(self, request):
        serializer = FavoriteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        car = get_object_or_404(Car.objects.public(), pk=serializer.validated_data["car_id"])
        favorite, created = Favorite.objects.get_or_create(user=request.user, car=car)
        if not created:
            raise Duplicate("This car is already in your favourites.")
        return Response(FavoriteSerializer(favorite, context={"request": request}).data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["favorites"])
class FavoriteIdsView(APIView):
    permission_classes = [IsMember]

    def get(self, request):
        return Response(list(Favorite.objects.filter(user=request.user).values_list("car_id", flat=True)))


@extend_schema(tags=["favorites"])
class FavoriteDeleteView(APIView):
    permission_classes = [IsMember]

    def delete(self, request, car_id):
        Favorite.objects.filter(user=request.user, car_id=car_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["users"])
class DashboardView(APIView):
    """Counts for the Buying and Selling sections of /dashboard (spec DSH-01)."""

    permission_classes = [IsMember]

    def get(self, request):
        user = request.user
        listings = {s: 0 for s in CarStatus.values}
        for row in Car.objects.not_deleted().filter(seller=user).values("status").annotate(n=Count("id")):
            listings[row["status"]] = row["n"]
        unread = Message.objects.filter(is_read=False).exclude(sender=user)
        return Response(
            {
                "buying": {
                    "favorites": Favorite.objects.filter(user=user).count(),
                    "enquiries_sent": Enquiry.objects.filter(buyer=user).count(),
                    "unread_messages": unread.filter(enquiry__buyer=user).count(),
                },
                "selling": {
                    "listings": {"all": sum(listings.values()), **listings},
                    "enquiries_received": Enquiry.objects.filter(seller=user).count(),
                    "unread_messages": unread.filter(enquiry__seller=user).count(),
                    "total_views": Car.objects.not_deleted()
                    .filter(seller=user)
                    .aggregate(total=Sum("views_count"))["total"]
                    or 0,
                },
            }
        )
