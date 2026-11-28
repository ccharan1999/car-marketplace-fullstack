from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "type", "title", "body", "link", "is_read", "created_at", "updated_at"]


@extend_schema(tags=["notifications"])
class NotificationListView(ListAPIView):
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)


@extend_schema(tags=["notifications"])
class UnreadCountView(APIView):
    def get(self, request):
        return Response({"count": services.unread_count(request.user)})


@extend_schema(tags=["notifications"], request=None)
class MarkReadView(APIView):
    def post(self, request, pk=None):
        return Response({"marked_read": services.mark_read(request.user, pk)})
