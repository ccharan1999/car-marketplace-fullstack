import factory

from accounts.models import User


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User
        skip_postgeneration_save = True

    email = factory.Sequence(lambda n: f"user{n}@example.com")
    full_name = factory.Faker("name", locale="en_IN")
    phone = factory.Sequence(lambda n: f"98{n:08d}")
    city = "Chennai"
    is_verified = True
    password = factory.PostGenerationMethodCall("set_password", "Passw0rd!123")

    @classmethod
    def _after_postgeneration(cls, instance, create, results=None):
        if create:
            instance.save()


class AdminFactory(UserFactory):
    role = User.Role.ADMIN
    is_staff = True
    full_name = "Admin User"
