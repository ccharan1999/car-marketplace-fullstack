from rest_framework import serializers

from accounts.models import User
from cars.models import Report
from cars.serializers import CarDetailSerializer, MyListingSerializer
from enquiries.models import Enquiry, Message
from catalog.models import Brand, CarModel
from common.choices import BodyType

from .models import ActivityLog


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10, max_length=500, trim_whitespace=True)


class AdminUserSerializer(serializers.ModelSerializer):
    listing_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "phone",
            "city",
            "role",
            "is_verified",
            "is_blocked",
            "block_reason",
            "date_joined",
            "last_login",
            "listing_count",
        ]
        read_only_fields = [f for f in fields if f != "role"]


class AdminCarSerializer(MyListingSerializer):
    seller_email = serializers.EmailField(source="seller.email", read_only=True)
    seller_name = serializers.CharField(source="seller.full_name", read_only=True)

    class Meta(MyListingSerializer.Meta):
        fields = MyListingSerializer.Meta.fields + ["seller_email", "seller_name", "is_deleted"]


class AdminCarDetailSerializer(CarDetailSerializer):
    seller_id = serializers.IntegerField(read_only=True)
    seller_email = serializers.EmailField(source="seller.email", read_only=True)
    seller_name = serializers.CharField(source="seller.full_name", read_only=True)

    class Meta(CarDetailSerializer.Meta):
        fields = CarDetailSerializer.Meta.fields + ["seller_id", "seller_email", "seller_name", "is_deleted"]


class AdminBrandSerializer(serializers.ModelSerializer):
    model_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Brand
        fields = ["id", "name", "is_active", "model_count"]

    def validate_name(self, value):
        value = value.strip()
        qs = Brand.objects.filter(name__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A brand with this name already exists.")
        return value


class AdminCarModelSerializer(serializers.ModelSerializer):
    brand_name = serializers.CharField(source="brand.name", read_only=True)
    body_type = serializers.ChoiceField(choices=BodyType.choices)

    class Meta:
        model = CarModel
        fields = ["id", "brand", "brand_name", "name", "body_type", "is_active"]

    def validate(self, attrs):
        brand = attrs.get("brand", getattr(self.instance, "brand", None))
        name = attrs.get("name", getattr(self.instance, "name", "")).strip()
        qs = CarModel.objects.filter(brand=brand, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError({"name": ["This brand already has a model with this name."]})
        if "name" in attrs:
            attrs["name"] = name
        return attrs


class ActivityLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = ActivityLog
        fields = ["id", "actor_email", "action", "target_type", "target_id", "meta", "created_at"]


class NoteSerializer(serializers.Serializer):
    note = serializers.CharField(min_length=3, max_length=500, trim_whitespace=True)


class AdminReportSerializer(serializers.ModelSerializer):
    car_id = serializers.IntegerField(read_only=True)
    car_title = serializers.CharField(source="car.title", read_only=True)
    car_status = serializers.CharField(source="car.status", read_only=True)
    reporter_email = serializers.EmailField(source="reporter.email", read_only=True)
    resolved_by_email = serializers.EmailField(source="resolved_by.email", read_only=True, default=None)
    reason_label = serializers.CharField(source="get_reason_display", read_only=True)

    class Meta:
        model = Report
        fields = [
            "id",
            "car_id",
            "car_title",
            "car_status",
            "reporter_email",
            "reason",
            "reason_label",
            "details",
            "status",
            "resolution_note",
            "resolved_by_email",
            "resolved_at",
            "created_at",
        ]


class AdminMessageSerializer(serializers.ModelSerializer):
    sender_email = serializers.EmailField(source="sender.email", read_only=True)

    class Meta:
        model = Message
        fields = ["id", "sender_email", "body", "is_read", "created_at"]


class AdminEnquirySerializer(serializers.ModelSerializer):
    car_id = serializers.IntegerField(read_only=True)
    car_title = serializers.CharField(source="car.title", read_only=True)
    buyer_email = serializers.EmailField(source="buyer.email", read_only=True)
    seller_email = serializers.EmailField(source="seller.email", read_only=True)
    message_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Enquiry
        fields = [
            "id",
            "car_id",
            "car_title",
            "buyer_email",
            "seller_email",
            "status",
            "message_count",
            "last_message_at",
            "created_at",
        ]


class AdminEnquiryDetailSerializer(AdminEnquirySerializer):
    messages = AdminMessageSerializer(many=True, read_only=True)

    class Meta(AdminEnquirySerializer.Meta):
        fields = AdminEnquirySerializer.Meta.fields + ["messages"]
