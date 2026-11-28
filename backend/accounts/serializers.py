import re

from django.contrib.auth import password_validation
from rest_framework import serializers

from common.choices import CITIES, PHONE_REGEX
from common.images import resize_to_webp, validate_image

from .models import User

AVATAR_MAX_BYTES = 2 * 1024 * 1024


def validate_phone(value):
    if not re.match(PHONE_REGEX, value or ""):
        raise serializers.ValidationError("Enter a valid 10-digit Indian mobile number.")
    return value


def validate_full_name(value):
    value = " ".join((value or "").split())
    if len(value) < 2 or not re.match(r"^[A-Za-z .'-]+$", value):
        raise serializers.ValidationError("Enter your full name (letters only).")
    return value


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=100)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=10)
    city = serializers.ChoiceField(choices=CITIES)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(write_only=True)
    accept_terms = serializers.BooleanField()

    def validate_full_name(self, value):
        return validate_full_name(value)

    def validate_phone(self, value):
        return validate_phone(value)

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_accept_terms(self, value):
        if not value:
            raise serializers.ValidationError("You must accept the terms to register.")
        return value

    def validate(self, attrs):
        if attrs.get("password") != attrs.get("confirm_password"):
            raise serializers.ValidationError({"confirm_password": ["Passwords do not match."]})
        candidate = User(email=attrs.get("email", ""), full_name=attrs.get("full_name", ""))
        try:
            password_validation.validate_password(attrs["password"], user=candidate)
        except Exception as exc:  # django ValidationError -> field error
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField()


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()


class RefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, max_length=128)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": ["Passwords do not match."]})
        try:
            password_validation.validate_password(attrs["new_password"])
        except Exception as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs


class ChangePasswordSerializer(PasswordResetConfirmSerializer):
    uid = None
    token = None
    current_password = serializers.CharField(write_only=True)


class UserSerializer(serializers.ModelSerializer):
    """The logged-in user's own profile."""

    avatar = serializers.ImageField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "phone", "city", "avatar", "role", "is_verified", "date_joined"]
        read_only_fields = ["id", "email", "role", "is_verified", "date_joined", "avatar"]

    def validate_full_name(self, value):
        return validate_full_name(value)

    def validate_phone(self, value):
        return validate_phone(value)

    def validate_city(self, value):
        if value not in CITIES:
            raise serializers.ValidationError("Choose a city from the list.")
        return value


class AvatarSerializer(serializers.Serializer):
    avatar = serializers.ImageField()

    def validate_avatar(self, upload):
        img = validate_image(upload, max_bytes=AVATAR_MAX_BYTES)
        return resize_to_webp(img, max_width=256)
