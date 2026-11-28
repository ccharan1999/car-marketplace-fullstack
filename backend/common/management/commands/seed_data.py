"""python manage.py seed_data [--reset]

Loads demo data (spec §14): admin, users, brands/models, ~80 cars across all statuses with
placeholder photos, favourites, enquiries and messages. Safe to run twice (skips existing data)."""

import random
from datetime import timedelta
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from accounts.models import User
from adminpanel.models import ActivityLog
from cars.models import Car, CarImage, CarStatus, CarView, Favorite, Report
from cars.services.lifecycle import refresh_search_vector
from catalog.models import Brand, CarModel
from common import choices
from enquiries.models import Enquiry, Message
from notifications.models import Notification

SEED_DOMAIN = "aurobotix.test"
ADMIN_EMAIL = f"admin@{SEED_DOMAIN}"
ADMIN_PASSWORD = "Admin@12345"
USER_PASSWORD = "User@12345"

# brand: [(model, body_type, (min_price, max_price) in lakh, [variants])]
CATALOG = {
    "Maruti Suzuki": [
        ("Swift", "hatchback", (4, 8), ["LXi", "VXi", "ZXi"]),
        ("Baleno", "hatchback", (5, 9), ["Delta", "Zeta", "Alpha"]),
        ("Dzire", "sedan", (5, 9), ["VXi", "ZXi"]),
        ("Brezza", "suv", (7, 13), ["VXi", "ZXi+"]),
        ("Ertiga", "muv", (7, 12), ["VXi", "ZXi"]),
    ],
    "Hyundai": [
        ("i20", "hatchback", (5, 10), ["Sportz", "Asta"]),
        ("Verna", "sedan", (8, 15), ["SX", "SX(O)"]),
        ("Creta", "suv", (9, 18), ["S", "SX", "SX(O)"]),
        ("Venue", "suv", (7, 12), ["S", "SX"]),
        ("Grand i10 Nios", "hatchback", (4, 7), ["Magna", "Sportz"]),
    ],
    "Tata": [
        ("Nexon", "suv", (7, 13), ["XM", "XZ+"]),
        ("Punch", "suv", (5, 9), ["Adventure", "Accomplished"]),
        ("Harrier", "suv", (13, 22), ["XZ", "XZA+"]),
        ("Altroz", "hatchback", (5, 9), ["XE", "XZ"]),
        ("Tiago", "hatchback", (3, 6), ["XE", "XZ"]),
    ],
    "Mahindra": [
        ("XUV700", "suv", (15, 25), ["AX5", "AX7"]),
        ("Scorpio-N", "suv", (13, 22), ["Z4", "Z8"]),
        ("Thar", "suv", (11, 17), ["LX", "AX"]),
        ("XUV300", "suv", (7, 12), ["W6", "W8"]),
    ],
    "Honda": [
        ("City", "sedan", (7, 14), ["V", "VX", "ZX"]),
        ("Amaze", "sedan", (5, 8), ["S", "VX"]),
        ("Elevate", "suv", (11, 16), ["V", "ZX"]),
        ("Jazz", "hatchback", (4, 8), ["V", "VX"]),
    ],
    "Toyota": [
        ("Innova Crysta", "muv", (14, 25), ["GX", "VX", "ZX"]),
        ("Fortuner", "suv", (25, 45), ["4x2", "4x4", "Legender"]),
        ("Glanza", "hatchback", (5, 9), ["G", "V"]),
        ("Urban Cruiser Hyryder", "suv", (10, 18), ["S", "G", "V"]),
    ],
    "Kia": [
        ("Seltos", "suv", (9, 18), ["HTE", "HTX", "GTX+"]),
        ("Sonet", "suv", (7, 13), ["HTK", "HTX"]),
        ("Carens", "muv", (9, 17), ["Premium", "Prestige"]),
    ],
    "MG": [("Hector", "suv", (12, 20), ["Shine", "Sharp"]), ("Astor", "suv", (9, 15), ["Style", "Smart"])],
    "Renault": [("Kwid", "hatchback", (3, 5), ["RXL", "RXT"]), ("Kiger", "suv", (5, 9), ["RXE", "RXZ"])],
    "Skoda": [("Slavia", "sedan", (10, 17), ["Active", "Style"]), ("Kushaq", "suv", (10, 17), ["Ambition", "Style"])],
    "Volkswagen": [("Virtus", "sedan", (10, 17), ["Comfortline", "Topline"]), ("Taigun", "suv", (10, 17), ["GT"])],
    "Ford": [("EcoSport", "suv", (5, 10), ["Trend", "Titanium"]), ("Endeavour", "suv", (20, 35), ["Titanium"])],
    "Nissan": [("Magnite", "suv", (5, 9), ["XL", "XV"])],
    "Jeep": [("Compass", "suv", (15, 26), ["Sport", "Limited"])],
    "BMW": [("3 Series", "sedan", (30, 55), ["320d", "330i"]), ("X1", "suv", (30, 45), ["sDrive20d"])],
}

USERS = [
    ("Arjun Mehta", "Chennai"),
    ("Priya Sharma", "Bengaluru"),
    ("Rahul Verma", "Mumbai"),
    ("Sneha Iyer", "Hyderabad"),
    ("Vikram Singh", "Delhi"),
    ("Ananya Reddy", "Pune"),
    ("Karthik Nair", "Kochi"),
    ("Meera Joshi", "Ahmedabad"),
    ("Rohan Das", "Kolkata"),
    ("Divya Menon", "Coimbatore"),
]

# Only these models get electric variants in the demo data (keeps the data realistic).
ELECTRIC_MODELS = {"Nexon", "Punch", "Tiago", "XUV300"}

STATUS_PLAN = (
    [CarStatus.ACTIVE] * 56
    + [CarStatus.PENDING] * 8
    + [CarStatus.DRAFT] * 5
    + [CarStatus.REJECTED] * 3
    + [CarStatus.INACTIVE] * 3
    + [CarStatus.SOLD] * 5
)

PALETTE = [
    ((15, 23, 42), (29, 78, 216)),
    ((30, 41, 59), (14, 116, 144)),
    ((49, 46, 129), (124, 58, 237)),
    ((22, 101, 52), (16, 185, 129)),
    ((127, 29, 29), (234, 88, 12)),
    ((51, 65, 85), (100, 116, 139)),
]

DESCRIPTIONS = [
    "Single owner car, driven mostly on highways. All services done at the authorised service centre. "
    "New tyres fitted recently and the battery was replaced last year.",
    "Very well maintained family car with no accident history. Insurance valid for the next eight months, "
    "and all original documents are available for verification.",
    "Company-maintained vehicle with complete service records. Interior is clean, AC works perfectly and the "
    "car has been garage-parked throughout.",
    "Lady-driven car in excellent condition with low running. Minor scratch on the rear bumper; otherwise "
    "everything is original and in working order.",
]


def _font(size):
    for name in ("DejaVuSans-Bold.ttf", "arialbd.ttf", "Arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def placeholder_image(title, subtitle, palette_index):
    """A 1200×675 gradient with the car name — no network or stock photos needed."""
    width, height = 1200, 675
    top, bottom = PALETTE[palette_index % len(PALETTE)]
    img = Image.new("RGB", (width, height))
    draw = ImageDraw.Draw(img)
    for y in range(height):
        t = y / height
        draw.line([(0, y), (width, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    # simple car silhouette, centred; text sits at the bottom so card badges never cover it
    draw.rounded_rectangle([330, 250, 870, 360], radius=40, outline=(255, 255, 255), width=5)
    draw.polygon([(440, 250), (520, 180), (700, 180), (780, 250)], outline=(255, 255, 255), width=5)
    for cx in (440, 760):
        draw.ellipse([cx - 45, 315, cx + 45, 405], outline=(255, 255, 255), width=6)
    draw.text((60, height - 200), title, fill=(255, 255, 255), font=_font(56))
    draw.text((60, height - 125), subtitle, fill=(191, 219, 254), font=_font(30))
    draw.text((60, height - 60), "AUROBOTIX · placeholder photo", fill=(226, 232, 240), font=_font(20))
    buf = BytesIO()
    img.save(buf, format="WEBP", quality=80)
    return buf.getvalue()


class Command(BaseCommand):
    help = "Load demo data (admin, users, catalog, cars with placeholder photos, enquiries)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete previously seeded data first.")
        parser.add_argument("--cars", type=int, default=len(STATUS_PLAN), help="Number of cars to create.")
        parser.add_argument("--images", type=int, default=3, help="Max photos per car (1–4).")

    def handle(self, *args, **opts):
        random.seed(42)
        if opts["reset"]:
            self._reset()
        with transaction.atomic():
            admin, users = self._users()
            self._catalog()
            if Car.objects.filter(seller__email__endswith=SEED_DOMAIN).exists():
                self.stdout.write("Cars already seeded — skipping cars (use --reset to reload).")
            else:
                cars = self._cars(users, opts["cars"], max(1, min(opts["images"], 4)))
                self._activity(users, cars)
                self._reports_and_log(admin, users, cars)
        self.stdout.write(self.style.SUCCESS("Seed data ready."))
        self.stdout.write(f"  Admin: {ADMIN_EMAIL} / {ADMIN_PASSWORD}")
        self.stdout.write(f"  Users: user1@{SEED_DOMAIN} … user10@{SEED_DOMAIN} / {USER_PASSWORD}")

    # ------------------------------------------------------------------------
    def _reset(self):
        seeded = User.objects.filter(email__endswith=SEED_DOMAIN)
        for image in CarImage.objects.filter(car__seller__in=seeded):
            image.delete()
        Car.objects.filter(seller__in=seeded).delete()
        seeded.delete()
        CarModel.objects.filter(cars__isnull=True).delete()
        Brand.objects.filter(models__isnull=True).delete()
        self.stdout.write("Previous seed data removed.")

    def _users(self):
        admin, created = User.objects.get_or_create(
            email=ADMIN_EMAIL,
            defaults={
                "full_name": "Aurobotix Admin",
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_verified": True,
                "phone": "9000000000",
                "city": "Chennai",
            },
        )
        if created:
            admin.set_password(ADMIN_PASSWORD)
            admin.save()
        users = []
        for index, (name, city) in enumerate(USERS, start=1):
            user, created = User.objects.get_or_create(
                email=f"user{index}@{SEED_DOMAIN}",
                defaults={"full_name": name, "city": city, "phone": f"98{index:08d}", "is_verified": True},
            )
            if created:
                user.set_password(USER_PASSWORD)
                user.date_joined = timezone.now() - timedelta(days=random.randint(30, 400))
                user.save()
            users.append(user)
        extras = [
            ("unverified", "Uma Unverified", {"is_verified": False}),
            ("blocked", "Bala Blocked", {"is_verified": True, "is_blocked": True, "block_reason": "Spam listings"}),
        ]
        for slug, name, flags in extras:
            user, created = User.objects.get_or_create(
                email=f"{slug}@{SEED_DOMAIN}",
                defaults={"full_name": name, "city": "Chennai", "phone": "9876500000", **flags},
            )
            if created:
                user.set_password(USER_PASSWORD)
                user.save()
        return admin, users

    def _catalog(self):
        for brand_name, models in CATALOG.items():
            brand, _ = Brand.objects.get_or_create(name=brand_name)
            for model_name, body_type, _range, _variants in models:
                CarModel.objects.get_or_create(brand=brand, name=model_name, defaults={"body_type": body_type})

    def _cars(self, users, count, max_images):
        lookup = {(m.brand.name, m.name): m for m in CarModel.objects.select_related("brand")}
        options = [(brand, spec) for brand, specs in CATALOG.items() for spec in specs]
        now = timezone.now()
        cars = []
        for index in range(count):
            status = STATUS_PLAN[index % len(STATUS_PLAN)]
            brand_name, (model_name, _body, (lo, hi), variants) = random.choice(options)
            year = random.randint(2014, now.year - 1)
            fuels = [choices.Fuel.PETROL, choices.Fuel.DIESEL, choices.Fuel.CNG]
            weights = [55, 35, 10]
            if model_name in ELECTRIC_MODELS:
                fuels, weights = fuels + [choices.Fuel.ELECTRIC], weights + [40]
            fuel = random.choices(fuels, weights=weights)[0]
            age_factor = max(0.45, 1 - (now.year - year) * 0.07)
            price = int(random.uniform(lo, hi) * 100_000 * age_factor / 5000) * 5000
            approved_at = now - timedelta(days=random.randint(0, 60), hours=random.randint(0, 23))
            car = Car.objects.create(
                seller=random.choice(users),
                model=lookup[(brand_name, model_name)],
                variant=random.choice(variants),
                manufacture_year=year,
                registration_year=min(year + random.choice([0, 0, 1]), now.year),
                km_driven=max(3, (now.year - year) * random.randint(6, 14)) * 1000,
                fuel=fuel,
                transmission=random.choice(choices.Transmission.values),
                owners=random.choices([1, 2, 3], weights=[60, 30, 10])[0],
                engine_cc=(
                    None
                    if fuel == choices.Fuel.ELECTRIC
                    else random.choice([1197, 1199, 1462, 1493, 1497, 1956, 2179, 2393])
                ),
                color=random.choice(choices.COLORS[:-1]),
                city=random.choice(choices.CITIES),
                features=sorted(random.sample(list(choices.FEATURES), random.randint(4, 10))),
                service_history=random.choice(choices.ServiceHistory.values),
                description=random.choice(DESCRIPTIONS),
                price=max(price, choices.MIN_PRICE),
                status=status,
                submitted_at=approved_at - timedelta(days=1) if status != CarStatus.DRAFT else None,
                approved_at=approved_at if status in (CarStatus.ACTIVE, CarStatus.INACTIVE, CarStatus.SOLD) else None,
                last_approved_price=price if status in (CarStatus.ACTIVE, CarStatus.INACTIVE, CarStatus.SOLD) else None,
                sold_at=now - timedelta(days=random.randint(0, 10)) if status == CarStatus.SOLD else None,
                reject_reason=(
                    "Photos are unclear. Please upload clear photos of the exterior and interior."
                    if status == CarStatus.REJECTED
                    else ""
                ),
                views_count=random.randint(0, 300) if status == CarStatus.ACTIVE else 0,
                is_featured=status == CarStatus.ACTIVE and index < 6,
            )
            title = f"{brand_name} {model_name}"
            for photo in range(random.randint(1, max_images)):
                data = placeholder_image(title, f"{year} · {car.variant} · photo {photo + 1}", index + photo)
                CarImage.objects.create(
                    car=car,
                    image=ContentFile(data, name=f"seed_{index}_{photo}.webp"),
                    thumbnail=ContentFile(data, name=f"seed_{index}_{photo}_t.webp"),
                    sort_order=photo,
                )
            refresh_search_vector(car)
            cars.append(car)
        self.stdout.write(f"Created {len(cars)} cars.")
        return cars

    def _activity(self, users, cars):
        active = [c for c in cars if c.status == CarStatus.ACTIVE]
        now = timezone.now()
        for user in users:
            others = [c for c in active if c.seller_id != user.pk]
            for car in random.sample(others, min(4, len(others))):
                Favorite.objects.get_or_create(user=user, car=car)
            for car in random.sample(others, min(5, len(others))):
                CarView.objects.get_or_create(user=user, car=car, defaults={"viewed_at": now})
        for car in active[:12]:
            buyer = random.choice([u for u in users if u.pk != car.seller_id])
            enquiry, created = Enquiry.objects.get_or_create(
                car=car, buyer=buyer, defaults={"seller": car.seller, "last_message_at": now}
            )
            if not created:
                continue
            started = now - timedelta(days=random.randint(0, 25), hours=random.randint(0, 23))
            Enquiry.objects.filter(pk=enquiry.pk).update(created_at=started, last_message_at=started)
            Message.objects.create(
                enquiry=enquiry,
                sender=buyer,
                body=f"Hi, is the {car.title} still available? Can I see it this weekend?",
            )
            Message.objects.create(
                enquiry=enquiry,
                sender=car.seller,
                is_read=random.random() < 0.5,
                body="Yes, it is available. Saturday morning works for me.",
            )
            Notification.objects.create(
                user=car.seller,
                type=Notification.Type.ENQUIRY_NEW,
                title="New enquiry on your car",
                body=f"{buyer.first_name} asked about {car.title}.",
                link=f"/my-enquiries/{enquiry.pk}",
                is_read=True,
            )

    def _reports_and_log(self, admin, users, cars):
        active = [c for c in cars if c.status == CarStatus.ACTIVE]
        samples = [
            (Report.Reason.WRONG_PRICE, "The price is far below market value — looks suspicious."),
            (Report.Reason.ALREADY_SOLD, "Seller told me on the phone it is already sold."),
            (Report.Reason.OTHER, "Photos look like they are from a different car."),
        ]
        for car, (reason, details) in zip(active[-3:], samples):
            reporter = next(u for u in users if u.pk != car.seller_id)
            Report.objects.get_or_create(
                car=car, reporter=reporter, status=Report.Status.OPEN, defaults={"reason": reason, "details": details}
            )
        # Back-dated history so the activity log and analytics have something to show.
        now = timezone.now()
        entries = []
        for car in cars:
            if car.approved_at:
                entries.append(
                    ActivityLog(
                        actor=admin,
                        action="listing.approved",
                        target_type="car",
                        target_id=car.pk,
                        created_at=car.approved_at,
                    )
                )
            elif car.status == CarStatus.REJECTED:
                entries.append(
                    ActivityLog(
                        actor=admin,
                        action="listing.rejected",
                        target_type="car",
                        target_id=car.pk,
                        meta={"reason": car.reject_reason},
                        created_at=now,
                    )
                )
        for user in users:
            entries.append(
                ActivityLog(
                    actor=user,
                    action="user.registered",
                    target_type="user",
                    target_id=user.pk,
                    created_at=user.date_joined,
                )
            )
        dates = [e.created_at for e in entries]
        created = ActivityLog.objects.bulk_create(entries)
        # auto_now_add overwrites created_at on insert, so restore the back-dated times afterwards.
        for entry, when in zip(created, dates):
            entry.created_at = when
        ActivityLog.objects.bulk_update(created, ["created_at"])
