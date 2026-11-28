from django.utils import timezone
from rest_framework import serializers

from catalog.models import CarModel
from common import choices
from enquiries.models import Enquiry

from .models import Car, CarImage, CarStatus, Favorite, Report


def _abs_url(request, field):
    if not field:
        return None
    return request.build_absolute_uri(field.url) if request else field.url


# --- read serializers ---------------------------------------------------------
class CarImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = CarImage
        fields = ["id", "url", "thumbnail", "sort_order"]

    def get_url(self, obj):
        return _abs_url(self.context.get("request"), obj.image)

    def get_thumbnail(self, obj):
        return _abs_url(self.context.get("request"), obj.thumbnail)


class CarCardSerializer(serializers.ModelSerializer):
    """Fields shown on a car card — safe for guests (spec §8.5)."""

    title = serializers.CharField(read_only=True)
    brand = serializers.CharField(source="model.brand.name", read_only=True)
    model = serializers.CharField(source="model.name", read_only=True)
    primary_image = serializers.SerializerMethodField()
    is_verified = serializers.SerializerMethodField()

    class Meta:
        model = Car
        fields = [
            "id",
            "title",
            "brand",
            "model",
            "variant",
            "manufacture_year",
            "km_driven",
            "fuel",
            "transmission",
            "city",
            "price",
            "primary_image",
            "is_featured",
            "is_verified",
            "approved_at",
        ]

    def get_primary_image(self, obj):
        images = list(obj.images.all())  # uses prefetch
        return _abs_url(self.context.get("request"), images[0].thumbnail) if images else None

    def get_is_verified(self, obj):
        return obj.status == CarStatus.ACTIVE


class MyListingSerializer(CarCardSerializer):
    enquiry_count = serializers.IntegerField(read_only=True, default=0)

    class Meta(CarCardSerializer.Meta):
        fields = CarCardSerializer.Meta.fields + [
            "status",
            "reject_reason",
            "admin_note",
            "views_count",
            "enquiry_count",
            "submitted_at",
            "created_at",
            "updated_at",
        ]


class CarDetailSerializer(CarCardSerializer):
    model_id = serializers.IntegerField(source="model.id", read_only=True)
    brand_id = serializers.IntegerField(source="model.brand_id", read_only=True)
    body_type = serializers.CharField(source="model.body_type", read_only=True)
    images = CarImageSerializer(many=True, read_only=True)
    seller = serializers.SerializerMethodField()
    seller_contact = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()
    is_favorited = serializers.SerializerMethodField()
    my_enquiry_id = serializers.SerializerMethodField()

    class Meta(CarCardSerializer.Meta):
        fields = CarCardSerializer.Meta.fields + [
            "model_id",
            "brand_id",
            "body_type",
            "registration_year",
            "owners",
            "engine_cc",
            "color",
            "features",
            "service_history",
            "description",
            "images",
            "views_count",
            "status",
            "reject_reason",
            "admin_note",
            "submitted_at",
            "seller",
            "seller_contact",
            "is_owner",
            "is_favorited",
            "my_enquiry_id",
        ]

    def _user(self):
        request = self.context.get("request")
        return request.user if request and request.user.is_authenticated else None

    def _enquiry_id(self, obj):
        if not hasattr(self, "_enquiry_cache"):
            user = self._user()
            self._enquiry_cache = (
                Enquiry.objects.filter(car=obj, buyer=user).values_list("id", flat=True).first() if user else None
            )
        return self._enquiry_cache

    def get_seller(self, obj):
        return {
            "first_name": obj.seller.first_name,
            "city": obj.seller.city,
            "member_since": obj.seller.date_joined.date().isoformat(),
        }

    def get_seller_contact(self, obj):
        """Hidden until the buyer has sent an enquiry (spec D10 / DET-03)."""
        user = self._user()
        if user and (user == obj.seller or user.is_admin or self._enquiry_id(obj)):
            return {"phone": obj.seller.phone, "email": obj.seller.email}
        return None

    def get_is_owner(self, obj):
        return self._user() == obj.seller

    def get_is_favorited(self, obj):
        user = self._user()
        return bool(user) and Favorite.objects.filter(user=user, car=obj).exists()

    def get_my_enquiry_id(self, obj):
        return self._enquiry_id(obj)

    def to_representation(self, obj):
        data = super().to_representation(obj)
        user = self._user()
        if not (user and (user == obj.seller or user.is_admin)):
            for private in ("reject_reason", "admin_note", "submitted_at"):
                data.pop(private, None)
        return data


# --- write serializer ---------------------------------------------------------
class CarWriteSerializer(serializers.ModelSerializer):
    """Create (Step 1 fields required) and partial update of a listing (spec §6.4)."""

    model_id = serializers.PrimaryKeyRelatedField(
        source="model", queryset=CarModel.objects.active().select_related("brand")
    )
    variant = serializers.CharField(max_length=50)
    manufacture_year = serializers.IntegerField(min_value=choices.MIN_YEAR)
    registration_year = serializers.IntegerField(min_value=choices.MIN_YEAR)
    km_driven = serializers.IntegerField(min_value=0, max_value=choices.MAX_KM, required=False)
    fuel = serializers.ChoiceField(choices=choices.Fuel.choices, required=False)
    transmission = serializers.ChoiceField(choices=choices.Transmission.choices, required=False)
    owners = serializers.IntegerField(min_value=1, max_value=5, required=False)
    engine_cc = serializers.IntegerField(
        min_value=choices.MIN_ENGINE_CC, max_value=choices.MAX_ENGINE_CC, required=False, allow_null=True
    )
    color = serializers.ChoiceField(choices=choices.COLORS, required=False)
    city = serializers.ChoiceField(choices=choices.CITIES, required=False)
    features = serializers.ListField(
        child=serializers.ChoiceField(choices=list(choices.FEATURES)), required=False, max_length=len(choices.FEATURES)
    )
    service_history = serializers.ChoiceField(choices=choices.ServiceHistory.choices, required=False)
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    price = serializers.IntegerField(min_value=choices.MIN_PRICE, max_value=choices.MAX_PRICE, required=False)

    class Meta:
        model = Car
        fields = [
            "model_id",
            "variant",
            "manufacture_year",
            "registration_year",
            "km_driven",
            "fuel",
            "transmission",
            "owners",
            "engine_cc",
            "color",
            "city",
            "features",
            "service_history",
            "description",
            "price",
        ]

    def validate_variant(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("This field is required.")
        return value

    def validate_features(self, value):
        return sorted(set(value))

    def validate(self, attrs):
        current_year = timezone.now().year
        get = lambda name: attrs.get(name, getattr(self.instance, name, None))  # noqa: E731
        mfg, reg = get("manufacture_year"), get("registration_year")
        errors = {}
        if mfg and mfg > current_year:
            errors["manufacture_year"] = [f"Year cannot be later than {current_year}."]
        if reg and reg > current_year:
            errors["registration_year"] = [f"Year cannot be later than {current_year}."]
        if mfg and reg and reg < mfg:
            errors["registration_year"] = ["Registration year cannot be before the manufacture year."]
        if get("fuel") == choices.Fuel.ELECTRIC:
            attrs["engine_cc"] = None
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class ImageOrderSerializer(serializers.Serializer):
    order = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)


class FavoriteCreateSerializer(serializers.Serializer):
    car_id = serializers.IntegerField()


class FavoriteSerializer(serializers.ModelSerializer):
    car = CarCardSerializer(read_only=True)
    is_available = serializers.SerializerMethodField()

    class Meta:
        model = Favorite
        fields = ["id", "car", "is_available", "created_at"]

    def get_is_available(self, obj):
        return obj.car.is_public


class CompareGuestSerializer(CarCardSerializer):
    """Guests compare by price only (spec CMP-02)."""

    available = serializers.SerializerMethodField()

    class Meta(CarCardSerializer.Meta):
        fields = ["id", "title", "brand", "model", "variant", "manufacture_year", "price", "primary_image", "available"]

    def get_available(self, obj):
        return obj.is_public


class CompareFullSerializer(CompareGuestSerializer):
    body_type = serializers.CharField(source="model.body_type", read_only=True)

    class Meta(CompareGuestSerializer.Meta):
        fields = CompareGuestSerializer.Meta.fields + [
            "registration_year",
            "km_driven",
            "fuel",
            "transmission",
            "owners",
            "engine_cc",
            "color",
            "city",
            "body_type",
            "features",
            "service_history",
        ]


class ReportCreateSerializer(serializers.Serializer):
    reason = serializers.ChoiceField(choices=Report.Reason.choices)
    details = serializers.CharField(max_length=500, required=False, allow_blank=True, trim_whitespace=True)

    def validate(self, attrs):
        if attrs["reason"] == Report.Reason.OTHER and not attrs.get("details"):
            raise serializers.ValidationError({"details": ["Please describe the problem."]})
        return attrs


class ReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ["id", "reason", "details", "status", "created_at"]
