from django.contrib import admin

from .models import Car, CarImage, Favorite, Report


class CarImageInline(admin.TabularInline):
    model = CarImage
    extra = 0


@admin.register(Car)
class CarAdmin(admin.ModelAdmin):
    list_display = ["id", "__str__", "seller", "price", "status", "is_featured", "is_deleted", "updated_at"]
    list_filter = ["status", "is_featured", "is_deleted", "fuel", "city"]
    search_fields = ["variant", "model__name", "model__brand__name", "seller__email"]
    list_select_related = ["model__brand", "seller"]
    inlines = [CarImageInline]


admin.site.register(Favorite)


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ["id", "car", "reporter", "reason", "status", "created_at"]
    list_filter = ["status", "reason"]
