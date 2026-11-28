from django.urls import path

from . import views

urlpatterns = [
    path("brands/", views.BrandListView.as_view(), name="brand-list"),
    path("brands/<int:brand_id>/models/", views.BrandModelListView.as_view(), name="brand-models"),
    path("meta/", views.MetaView.as_view(), name="meta"),
]
