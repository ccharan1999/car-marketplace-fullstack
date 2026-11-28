import django_filters
from django.contrib.postgres.search import SearchQuery
from django.db.models import Q

from common.choices import BodyType, Transmission

from .models import Car


class CharInFilter(django_filters.BaseInFilter, django_filters.CharFilter):
    """Comma-separated list, e.g. ?fuel=petrol,diesel"""


class CarFilter(django_filters.FilterSet):
    q = django_filters.CharFilter(method="filter_q")
    brand = django_filters.NumberFilter(field_name="model__brand_id")
    model = django_filters.NumberFilter(field_name="model_id")
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")
    min_year = django_filters.NumberFilter(field_name="manufacture_year", lookup_expr="gte")
    max_year = django_filters.NumberFilter(field_name="manufacture_year", lookup_expr="lte")
    min_km = django_filters.NumberFilter(field_name="km_driven", lookup_expr="gte")
    max_km = django_filters.NumberFilter(field_name="km_driven", lookup_expr="lte")
    fuel = CharInFilter(field_name="fuel")
    transmission = django_filters.ChoiceFilter(choices=Transmission.choices)
    owners = django_filters.NumberFilter(field_name="owners")
    body_type = django_filters.ChoiceFilter(field_name="model__body_type", choices=BodyType.choices)
    city = django_filters.CharFilter(field_name="city", lookup_expr="iexact")

    class Meta:
        model = Car
        fields = []

    def filter_q(self, queryset, name, value):
        """Full-text on brand/model/variant/description, plus partial matches ("cre" → Creta)."""
        value = value.strip()
        if not value:
            return queryset
        partial = Q()
        for word in value.split():
            partial &= (
                Q(model__brand__name__icontains=word) | Q(model__name__icontains=word) | Q(variant__icontains=word)
            )
        return queryset.filter(Q(search_vector=SearchQuery(value, search_type="websearch")) | partial)
