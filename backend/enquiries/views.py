from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from cars.models import Car
from common.permissions import IsMember

from . import services
from .models import Enquiry
from .serializers import EnquiryCreateSerializer, EnquirySerializer, MessageCreateSerializer, MessageSerializer


def participant_enquiry(request, pk):
    """Enquiry the requester takes part in, else 404."""
    qs = Enquiry.objects.select_related("car__model__brand", "buyer", "seller").prefetch_related("car__images")
    return get_object_or_404(qs.filter(Q(buyer=request.user) | Q(seller=request.user)), pk=pk)


@extend_schema(tags=["enquiries"], parameters=[OpenApiParameter("box", str, enum=["sent", "received"])])
class EnquiryListCreateView(ListAPIView):
    permission_classes = [IsMember]
    serializer_class = EnquirySerializer

    def get_queryset(self):
        user = self.request.user
        box = self.request.query_params.get("box", "sent")
        if box not in ("sent", "received"):
            raise ValidationError({"box": ["Use 'sent' or 'received'."]})
        qs = Enquiry.objects.filter(buyer=user) if box == "sent" else Enquiry.objects.filter(seller=user)
        return (
            qs.select_related("car__model__brand", "buyer", "seller")
            .prefetch_related("car__images")
            .annotate(unread_count=Count("messages", filter=Q(messages__is_read=False) & ~Q(messages__sender=user)))
            .order_by("-last_message_at", "-id")
        )

    @extend_schema(request=EnquiryCreateSerializer, responses=EnquirySerializer)
    def post(self, request):
        serializer = EnquiryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        car = get_object_or_404(Car.objects.not_deleted(), pk=serializer.validated_data["car_id"])
        enquiry = services.create_enquiry(request.user, car, serializer.validated_data["message"])
        return Response(
            EnquirySerializer(participant_enquiry(request, enquiry.pk), context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=["enquiries"])
class EnquiryDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        return Response(EnquirySerializer(participant_enquiry(request, pk), context={"request": request}).data)


@extend_schema(tags=["enquiries"])
class EnquiryMessagesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=MessageSerializer(many=True))
    def get(self, request, pk):
        enquiry = participant_enquiry(request, pk)
        messages = enquiry.messages.select_related("sender")
        return Response(MessageSerializer(messages, many=True, context={"request": request}).data)

    @extend_schema(request=MessageCreateSerializer, responses=MessageSerializer)
    def post(self, request, pk):
        enquiry = participant_enquiry(request, pk)
        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = services.send_message(enquiry, request.user, serializer.validated_data["body"])
        return Response(MessageSerializer(message, context={"request": request}).data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["enquiries"], request=None)
class EnquiryReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        updated = services.mark_read(participant_enquiry(request, pk), request.user)
        return Response({"marked_read": updated})


@extend_schema(tags=["enquiries"], request=None, responses=EnquirySerializer)
class EnquiryStatusView(APIView):
    permission_classes = [IsAuthenticated]
    target_status = None

    def post(self, request, pk):
        enquiry = services.set_status(participant_enquiry(request, pk), request.user, self.target_status)
        return Response(EnquirySerializer(enquiry, context={"request": request}).data)
