from rest_framework import serializers

from .models import Enquiry, Message


class MessageSerializer(serializers.ModelSerializer):
    is_mine = serializers.SerializerMethodField()
    sender_name = serializers.CharField(source="sender.first_name", read_only=True)

    class Meta:
        model = Message
        fields = ["id", "body", "sender_name", "is_mine", "is_read", "created_at"]
        read_only_fields = fields

    def get_is_mine(self, obj):
        request = self.context.get("request")
        return bool(request) and obj.sender_id == request.user.pk


class MessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=1000, trim_whitespace=True)


class EnquiryCreateSerializer(serializers.Serializer):
    car_id = serializers.IntegerField()
    message = serializers.CharField(min_length=10, max_length=1000, trim_whitespace=True)


class EnquiryCarSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    price = serializers.IntegerField()
    status = serializers.CharField()
    primary_image = serializers.SerializerMethodField()

    def get_primary_image(self, car):
        images = list(car.images.all())
        request = self.context.get("request")
        if not images:
            return None
        return request.build_absolute_uri(images[0].thumbnail.url) if request else images[0].thumbnail.url


class EnquirySerializer(serializers.ModelSerializer):
    car = EnquiryCarSerializer(read_only=True)
    other_party = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    unread_count = serializers.IntegerField(read_only=True, default=0)
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Enquiry
        fields = [
            "id",
            "car",
            "status",
            "role",
            "other_party",
            "unread_count",
            "last_message",
            "last_message_at",
            "created_at",
        ]

    def _user(self):
        return self.context["request"].user

    def get_role(self, obj):
        return "buyer" if obj.buyer_id == self._user().pk else "seller"

    def get_other_party(self, obj):
        other = obj.other_party(self._user())
        return {"first_name": other.first_name, "city": other.city}

    def get_last_message(self, obj):
        msg = getattr(obj, "latest", None)
        if msg is None:
            msg = obj.messages.order_by("-created_at", "-id").first()
        return msg.body[:120] if msg else ""
