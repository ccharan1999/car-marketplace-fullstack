from django.urls import path

from . import views
from .models import Enquiry

urlpatterns = [
    path("enquiries/", views.EnquiryListCreateView.as_view(), name="enquiry-list"),
    path("enquiries/<int:pk>/", views.EnquiryDetailView.as_view(), name="enquiry-detail"),
    path("enquiries/<int:pk>/messages/", views.EnquiryMessagesView.as_view(), name="enquiry-messages"),
    path("enquiries/<int:pk>/read/", views.EnquiryReadView.as_view(), name="enquiry-read"),
    path(
        "enquiries/<int:pk>/close/",
        views.EnquiryStatusView.as_view(target_status=Enquiry.Status.CLOSED),
        name="enquiry-close",
    ),
    path(
        "enquiries/<int:pk>/reopen/",
        views.EnquiryStatusView.as_view(target_status=Enquiry.Status.OPEN),
        name="enquiry-reopen",
    ),
]
