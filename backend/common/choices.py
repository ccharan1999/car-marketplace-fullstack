"""Fixed lists shared by models, serializers and the /meta/ endpoint (spec §7)."""

from django.db import models

CITIES = [
    "Ahmedabad",
    "Bengaluru",
    "Chandigarh",
    "Chennai",
    "Coimbatore",
    "Delhi",
    "Hyderabad",
    "Jaipur",
    "Kochi",
    "Kolkata",
    "Lucknow",
    "Mumbai",
    "Pune",
]

COLORS = ["White", "Silver", "Grey", "Black", "Red", "Blue", "Brown", "Beige", "Green", "Orange", "Yellow", "Other"]

FEATURES = {
    "air_conditioning": "Air conditioning",
    "power_steering": "Power steering",
    "power_windows": "Power windows",
    "abs": "ABS",
    "airbags": "Airbags",
    "central_locking": "Central locking",
    "alloy_wheels": "Alloy wheels",
    "sunroof": "Sunroof",
    "touchscreen": "Touchscreen infotainment",
    "android_auto_carplay": "Android Auto / Apple CarPlay",
    "reverse_camera": "Reverse camera",
    "parking_sensors": "Parking sensors",
    "cruise_control": "Cruise control",
    "keyless_entry": "Keyless entry",
    "climate_control": "Climate control",
    "leather_seats": "Leather seats",
    "fog_lamps": "Fog lamps",
    "rear_ac_vents": "Rear AC vents",
}


class Fuel(models.TextChoices):
    PETROL = "petrol", "Petrol"
    DIESEL = "diesel", "Diesel"
    CNG = "cng", "CNG"
    LPG = "lpg", "LPG"
    ELECTRIC = "electric", "Electric"
    HYBRID = "hybrid", "Hybrid"


class Transmission(models.TextChoices):
    MANUAL = "manual", "Manual"
    AUTOMATIC = "automatic", "Automatic"


class BodyType(models.TextChoices):
    HATCHBACK = "hatchback", "Hatchback"
    SEDAN = "sedan", "Sedan"
    SUV = "suv", "SUV"
    MUV = "muv", "MUV"
    COUPE = "coupe", "Coupe"
    CONVERTIBLE = "convertible", "Convertible"
    PICKUP = "pickup", "Pickup"


class ServiceHistory(models.TextChoices):
    FULL = "full", "Full service history"
    PARTIAL = "partial", "Partial service history"
    NONE = "none", "No service history"


OWNERS = [(1, "1st owner"), (2, "2nd owner"), (3, "3rd owner"), (4, "4th owner"), (5, "5+ owners")]

SORT_OPTIONS = [
    ("-approved_at", "Newest first"),
    ("price", "Price: low to high"),
    ("-price", "Price: high to low"),
    ("-manufacture_year", "Year: newest"),
    ("km_driven", "Km: lowest"),
]

# Validation limits (spec §6.4) — single source for serializers and tests.
MIN_YEAR = 1990
MIN_PRICE = 10_000
MAX_PRICE = 5_00_00_000
MAX_KM = 9_99_999
MIN_ENGINE_CC = 600
MAX_ENGINE_CC = 8000
MAX_IMAGES = 10
MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
PHONE_REGEX = r"^[6-9]\d{9}$"


def as_options(choices):
    """[(value, label)] or TextChoices -> [{"value", "label"}] for the frontend."""
    items = choices.choices if hasattr(choices, "choices") else choices
    return [{"value": v, "label": label} for v, label in items]
