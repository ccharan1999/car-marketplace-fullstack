"""Listing reports (spec §5.9): users file them, admins resolve or dismiss them."""

from django.db import IntegrityError, transaction
from django.utils import timezone

from adminpanel.activity import log_activity
from common.exceptions import AppError, Duplicate, InvalidTransition

from ..models import Report


def file_report(reporter, car, reason, details=""):
    if car.seller_id == reporter.pk:
        raise AppError("You cannot report your own listing.", code="permission_denied", status_code=403)
    try:
        with transaction.atomic():
            report = Report.objects.create(car=car, reporter=reporter, reason=reason, details=details)
    except IntegrityError:
        raise Duplicate("You have already reported this listing. Our team is looking into it.")
    log_activity(reporter, "report.created", report, car_id=car.pk, reason=reason)
    return report


def close_report(report, admin, status, note):
    if report.status != Report.Status.OPEN:
        raise InvalidTransition("This report is already closed.")
    report.status = status
    report.resolution_note = note
    report.resolved_by = admin
    report.resolved_at = timezone.now()
    report.save(update_fields=["status", "resolution_note", "resolved_by", "resolved_at"])
    log_activity(admin, f"report.{status}", report, car_id=report.car_id)
    return report
