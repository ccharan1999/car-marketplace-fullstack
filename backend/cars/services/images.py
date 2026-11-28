from django.db import transaction
from rest_framework.exceptions import ValidationError

from common.choices import MAX_IMAGES
from common.exceptions import InvalidTransition, LimitReached
from common.images import resize_to_webp, validate_image

from ..models import CarImage, CarStatus
from .lifecycle import mark_content_changed


def _ensure_editable(car):
    if car.status == CarStatus.SOLD:
        raise InvalidTransition("Sold listings cannot be edited.")


@transaction.atomic
def add_images(car, files, actor):
    _ensure_editable(car)
    if not files:
        raise ValidationError({"images": ["Select at least one image."]})
    existing = car.images.count()
    if existing + len(files) > MAX_IMAGES:
        raise LimitReached(f"A listing can have at most {MAX_IMAGES} photos ({MAX_IMAGES - existing} more allowed).")
    created = []
    for offset, upload in enumerate(files):
        img = validate_image(upload)
        created.append(
            CarImage.objects.create(
                car=car,
                image=resize_to_webp(img, max_width=1600),
                thumbnail=resize_to_webp(img, max_width=480, quality=75),
                sort_order=existing + offset,
            )
        )
    mark_content_changed(car, actor)
    return created


@transaction.atomic
def delete_image(car, image, actor):
    _ensure_editable(car)
    if car.status != CarStatus.DRAFT and car.images.count() <= 1:
        raise ValidationError({"images": ["A listing needs at least one photo."]})
    image.delete()
    for index, img in enumerate(car.images.order_by("sort_order", "id")):
        if img.sort_order != index:
            img.sort_order = index
            img.save(update_fields=["sort_order"])
    mark_content_changed(car, actor)


@transaction.atomic
def reorder_images(car, ordered_ids, actor):
    _ensure_editable(car)
    images = {img.id: img for img in car.images.all()}
    if sorted(ordered_ids) != sorted(images):
        raise ValidationError({"order": ["Send every image id of this listing exactly once."]})
    for index, image_id in enumerate(ordered_ids):
        images[image_id].sort_order = index
    CarImage.objects.bulk_update(images.values(), ["sort_order"])
    mark_content_changed(car, actor)
