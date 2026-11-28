"""CSV export for admin tables (spec ADM-10). The export uses the same filters as the table."""

import csv

from django.http import StreamingHttpResponse
from django.utils import timezone
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.decorators import action


class _Echo:
    """File-like object whose write() just returns the line, for streaming csv.writer output."""

    def write(self, value):
        return value


def stream_csv(filename, columns, rows):
    """columns: [(header, fn(row) -> value)]"""
    writer = csv.writer(_Echo())

    def lines():
        yield "﻿"  # BOM so Excel opens UTF-8 (₹, names) correctly
        yield writer.writerow([header for header, _ in columns])
        for row in rows:
            yield writer.writerow(["" if (v := fn(row)) is None else v for _, fn in columns])

    response = StreamingHttpResponse(lines(), content_type="text/csv; charset=utf-8")
    stamp = timezone.localtime().strftime("%Y%m%d-%H%M")
    response["Content-Disposition"] = f'attachment; filename="{filename}-{stamp}.csv"'
    return response


class CsvExportMixin:
    """Adds GET <list-url>/export/ to a viewset. Subclasses set csv_filename and csv_columns."""

    csv_filename = "export"
    csv_columns = []
    csv_limit = 10_000

    @extend_schema(responses={200: OpenApiResponse(description="CSV file")})
    @action(detail=False, methods=["get"])
    def export(self, request):
        rows = self.filter_queryset(self.get_queryset())[: self.csv_limit]
        return stream_csv(self.csv_filename, self.csv_columns, rows.iterator(chunk_size=500))
