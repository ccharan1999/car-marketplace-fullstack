from io import BytesIO

import factory
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from accounts.tests.factories import UserFactory
from cars.models import Car, CarImage, CarStatus
from catalog.models import Brand, CarModel


def image_file(name="photo.jpg", fmt="JPEG", size=(800, 600), color=(30, 80, 200)):
    buf = BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    content_type = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp", "GIF": "image/gif"}[fmt]
    return SimpleUploadedFile(name, buf.getvalue(), content_type=content_type)


class BrandFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Brand
        django_get_or_create = ("name",)

    name = factory.Sequence(lambda n: f"Brand{n}")


class CarModelFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = CarModel

    brand = factory.SubFactory(BrandFactory)
    name = factory.Sequence(lambda n: f"Model{n}")
    body_type = "suv"


class CarFactory(factory.django.DjangoModelFactory):
    """A complete listing. Default status ACTIVE (approved) with one image."""

    class Meta:
        model = Car

    seller = factory.SubFactory(UserFactory)
    model = factory.SubFactory(CarModelFactory)
    variant = "SX"
    manufacture_year = 2020
    registration_year = 2020
    km_driven = 40000
    fuel = "petrol"
    transmission = "manual"
    owners = 1
    engine_cc = 1497
    color = "White"
    city = "Chennai"
    features = factory.LazyFunction(lambda: ["abs", "airbags"])
    service_history = "full"
    description = "Well maintained car with complete service history and no accidents."
    price = 800000
    last_approved_price = factory.SelfAttribute("price")
    status = CarStatus.ACTIVE
    approved_at = factory.LazyFunction(timezone.now)

    @factory.post_generation
    def with_image(obj, create, extracted, **kwargs):
        if create and extracted is not False:
            CarImage.objects.create(car=obj, image=image_file(), thumbnail=image_file(), sort_order=0)


def draft_car(seller, **kwargs):
    defaults = dict(
        status=CarStatus.DRAFT,
        approved_at=None,
        last_approved_price=None,
        km_driven=None,
        fuel="",
        transmission="",
        owners=None,
        engine_cc=None,
        color="",
        city="",
        features=[],
        service_history="",
        description="",
        price=None,
        with_image=False,
    )
    defaults.update(kwargs)
    return CarFactory(seller=seller, **defaults)
