from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Type(models.TextChoices):
        ENQUIRY_NEW = "enquiry_new", "New enquiry"
        MESSAGE_NEW = "message_new", "New message"
        LISTING_APPROVED = "listing_approved", "Listing approved"
        LISTING_REJECTED = "listing_rejected", "Listing rejected"
        PRICE_DROP = "price_drop", "Price drop"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    type = models.CharField(max_length=30, choices=Type.choices)
    title = models.CharField(max_length=120)
    body = models.CharField(max_length=300, blank=True)
    link = models.CharField(max_length=200, blank=True)  # frontend path
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["user", "is_read"])]

    def __str__(self):
        return f"{self.type} → {self.user_id}"
