from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("cars", views.CarViewSet, basename="car")

urlpatterns = [
    path("users/me/listings/", views.MyListingsView.as_view(), name="my-listings"),
    path("users/me/dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("users/me/recently-viewed/", views.RecentlyViewedView.as_view(), name="recently-viewed"),
    path("favorites/", views.FavoriteListCreateView.as_view(), name="favorite-list"),
    path("favorites/ids/", views.FavoriteIdsView.as_view(), name="favorite-ids"),
    path("favorites/<int:car_id>/", views.FavoriteDeleteView.as_view(), name="favorite-delete"),
    *router.urls,
]
