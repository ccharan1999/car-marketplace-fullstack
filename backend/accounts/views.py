from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from . import services
from .serializers import (
    AvatarSerializer,
    ChangePasswordSerializer,
    EmailSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    RefreshSerializer,
    RegisterSerializer,
    TokenSerializer,
    UserSerializer,
)

NEUTRAL_EMAIL_MESSAGE = "If an account exists for this email, you will receive a message shortly."


class AuthView(APIView):
    """Public, throttled auth endpoint base."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def validated(self, serializer_class):
        serializer = serializer_class(data=self.request.data, context={"request": self.request})
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data


@extend_schema(tags=["auth"], request=RegisterSerializer)
class RegisterView(AuthView):
    def post(self, request):
        data = self.validated(RegisterSerializer)
        services.register_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"],
            phone=data["phone"],
            city=data["city"],
        )
        return Response(
            {"message": "Account created. Check your email to verify your account."}, status=status.HTTP_201_CREATED
        )


@extend_schema(tags=["auth"], request=TokenSerializer)
class VerifyEmailView(AuthView):
    def post(self, request):
        services.verify_email(self.validated(TokenSerializer)["token"])
        return Response({"message": "Email verified. You can now sign in."})


@extend_schema(tags=["auth"], request=EmailSerializer)
class ResendVerificationView(AuthView):
    def post(self, request):
        services.resend_verification(self.validated(EmailSerializer)["email"])
        return Response({"message": NEUTRAL_EMAIL_MESSAGE})


@extend_schema(tags=["auth"], request=LoginSerializer)
class LoginView(AuthView):
    def post(self, request):
        data = self.validated(LoginSerializer)
        user, tokens = services.login(request, data["email"], data["password"])
        return Response({**tokens, "user": UserSerializer(user, context={"request": request}).data})


@extend_schema(tags=["auth"])
class RefreshView(TokenRefreshView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


@extend_schema(tags=["auth"], request=RefreshSerializer, responses={204: None})
class LogoutView(APIView):
    def post(self, request):
        serializer = RefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.logout(serializer.validated_data["refresh"])
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["auth"], request=EmailSerializer)
class PasswordResetView(AuthView):
    def post(self, request):
        services.request_password_reset(self.validated(EmailSerializer)["email"])
        return Response({"message": NEUTRAL_EMAIL_MESSAGE})


@extend_schema(tags=["auth"], request=PasswordResetConfirmSerializer)
class PasswordResetConfirmView(AuthView):
    def post(self, request):
        data = self.validated(PasswordResetConfirmSerializer)
        services.reset_password(data["uid"], data["token"], data["new_password"])
        return Response({"message": "Password updated. You can now sign in."})


@extend_schema(tags=["auth"], request=ChangePasswordSerializer)
class ChangePasswordView(APIView):
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        services.change_password(request.user, data["current_password"], data["new_password"])
        return Response({"message": "Password changed."})


@extend_schema(tags=["users"])
class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=UserSerializer)
    def get(self, request):
        return Response(UserSerializer(request.user, context={"request": request}).data)

    @extend_schema(request=UserSerializer, responses=UserSerializer)
    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


@extend_schema(tags=["users"])
class AvatarView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request=AvatarSerializer, responses=UserSerializer)
    def post(self, request):
        serializer = AvatarSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        if user.avatar:
            user.avatar.delete(save=False)
        user.avatar.save(serializer.validated_data["avatar"].name, serializer.validated_data["avatar"])
        return Response(UserSerializer(user, context={"request": request}).data)

    @extend_schema(responses={204: None})
    def delete(self, request):
        if request.user.avatar:
            request.user.avatar.delete(save=True)
        return Response(status=status.HTTP_204_NO_CONTENT)
