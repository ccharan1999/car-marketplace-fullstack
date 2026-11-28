from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common import choices

from .models import Brand, CarModel
from .serializers import BrandSerializer, CarModelSerializer


@extend_schema(tags=["catalog"])
class BrandListView(ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = BrandSerializer
    pagination_class = None
    queryset = Brand.objects.active()


@extend_schema(tags=["catalog"])
class BrandModelListView(ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = CarModelSerializer
    pagination_class = None

    def get_queryset(self):
        brand = get_object_or_404(Brand.objects.active(), pk=self.kwargs["brand_id"])
        return CarModel.objects.active().filter(brand=brand).select_related("brand")


@extend_schema(tags=["catalog"])
class MetaView(APIView):
    """Every fixed dropdown list the frontend needs, in one request."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "cities": choices.CITIES,
                "colors": choices.COLORS,
                "features": [{"value": k, "label": v} for k, v in choices.FEATURES.items()],
                "fuels": choices.as_options(choices.Fuel),
                "transmissions": choices.as_options(choices.Transmission),
                "body_types": choices.as_options(choices.BodyType),
                "service_history": choices.as_options(choices.ServiceHistory),
                "owners": choices.as_options(choices.OWNERS),
                "sort_options": choices.as_options(choices.SORT_OPTIONS),
                "limits": {
                    "min_year": choices.MIN_YEAR,
                    "min_price": choices.MIN_PRICE,
                    "max_price": choices.MAX_PRICE,
                    "max_km": choices.MAX_KM,
                    "min_engine_cc": choices.MIN_ENGINE_CC,
                    "max_engine_cc": choices.MAX_ENGINE_CC,
                    "max_images": choices.MAX_IMAGES,
                    "max_image_mb": choices.MAX_IMAGE_BYTES // (1024 * 1024),
                },
            }
        )
