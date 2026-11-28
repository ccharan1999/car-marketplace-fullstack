"""python manage.py prepare_e2e

Used by the Playwright E2E run: creates the E2E database if it does not exist, migrates it and
loads a small fresh seed. Refuses to run unless ENABLE_TEST_ENDPOINTS is on (test settings), so it
can never wipe your development database by accident."""

import psycopg
from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from psycopg import sql


class Command(BaseCommand):
    help = "Create, migrate and seed the E2E database."

    def handle(self, *args, **options):
        if not settings.ENABLE_TEST_ENDPOINTS:
            raise CommandError(
                "prepare_e2e only runs with test settings (DJANGO_SETTINGS_MODULE=config.settings.test)."
            )
        db = settings.DATABASES["default"]
        if not db["NAME"].endswith("_e2e"):
            raise CommandError("Refusing to reset a database whose name does not end with '_e2e'.")
        self._ensure_database(db)
        call_command("migrate", verbosity=0)
        call_command("seed_data", reset=True, cars=24, images=1, verbosity=0)
        self.stdout.write(self.style.SUCCESS(f"E2E database '{db['NAME']}' ready."))

    def _ensure_database(self, db):
        params = dict(user=db["USER"], password=db["PASSWORD"], host=db["HOST"], port=db["PORT"], dbname="postgres")
        with psycopg.connect(**params, autocommit=True) as conn:
            exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", [db["NAME"]]).fetchone()
            if not exists:
                conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(db["NAME"])))
                self.stdout.write(f"Created database {db['NAME']}.")
