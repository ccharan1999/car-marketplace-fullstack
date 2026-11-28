"""Image validation and resizing (spec D17). Used for car photos and avatars."""

import uuid
from io import BytesIO

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework.exceptions import ValidationError

from .choices import ALLOWED_IMAGE_FORMATS, MAX_IMAGE_BYTES
from .exceptions import FileTooLarge


def validate_image(upload, max_bytes=MAX_IMAGE_BYTES):
    """Check size and real content (not just the extension). Returns an opened PIL image."""
    if upload.size > max_bytes:
        raise FileTooLarge(f"{upload.name}: file is larger than {max_bytes // (1024 * 1024)} MB.")
    try:
        img = Image.open(upload)
        img.verify()  # detects truncated/corrupt files
        upload.seek(0)
        img = Image.open(upload)
    except (UnidentifiedImageError, OSError):
        raise ValidationError({"images": [f"{upload.name}: not a valid image."]})
    if img.format not in ALLOWED_IMAGE_FORMATS:
        raise ValidationError({"images": [f"{upload.name}: only JPG, PNG or WebP images are allowed."]})
    return img


def resize_to_webp(img, max_width, quality=82):
    """Return a ContentFile (WebP) no wider than max_width, honouring EXIF rotation."""
    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    if img.width > max_width:
        ratio = max_width / img.width
        img = img.resize((max_width, int(img.height * ratio)), Image.LANCZOS)
    buf = BytesIO()
    img.save(buf, format="WEBP", quality=quality)
    return ContentFile(buf.getvalue(), name=f"{uuid.uuid4().hex}.webp")
