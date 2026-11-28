from django.contrib import admin

from .models import Brand, CarModel


@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin):
    list_display = ["name", "is_active"]
    search_fields = ["name"]


@admin.register(CarModel)
class CarModelAdmin(admin.ModelAdmin):
    list_display = ["name", "brand", "body_type", "is_active"]
    list_filter = ["brand", "body_type", "is_active"]
    search_fields = ["name", "brand__name"]
