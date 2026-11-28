from rest_framework.pagination import PageNumberPagination


class DefaultPagination(PageNumberPagination):
    """Admin tables and general lists: 20 per page."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class CarPagination(DefaultPagination):
    """Car grids: 12 per page (3 or 4 columns)."""

    page_size = 12
