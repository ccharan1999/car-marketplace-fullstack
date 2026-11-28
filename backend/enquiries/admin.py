from django.contrib import admin

from .models import Enquiry, Message


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0


@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ["id", "car", "buyer", "seller", "status", "last_message_at"]
    list_filter = ["status"]
    inlines = [MessageInline]
