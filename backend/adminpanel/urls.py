from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("admin/users", views.AdminUserViewSet, basename="admin-user")
router.register("admin/cars", views.AdminCarViewSet, basename="admin-car")
router.register("admin/brands", views.AdminBrandViewSet, basename="admin-brand")
router.register("admin/models", views.AdminCarModelViewSet, basename="admin-model")
router.register("admin/reports", views.AdminReportViewSet, basename="admin-report")
router.register("admin/enquiries", views.AdminEnquiryViewSet, basename="admin-enquiry")
router.register("admin/activity", views.AdminActivityViewSet, basename="admin-activity")

urlpatterns = [
    path("admin/stats/", views.StatsView.as_view(), name="admin-stats"),
    path("admin/analytics/", views.AnalyticsView.as_view(), name="admin-analytics"),
    *router.urls,
]
