import csv

from django.conf import settings
from django.core.management.base import BaseCommand

from origins.models import Factory


class Command(BaseCommand):
    help = 'Load/refresh factories from plant_codes.csv (safe to re-run).'

    def add_arguments(self, parser):
        parser.add_argument('--csv', default=str(settings.PLANT_CODES_CSV))

    def handle(self, *args, **opts):
        created = updated = 0
        with open(opts['csv'], newline='', encoding='utf-8') as f:
            for row in csv.DictReader(f):
                _, was_created = Factory.objects.update_or_create(
                    plant_code=row['code'].strip().upper(),
                    defaults={
                        'city': row['city'].strip(),
                        'state': row['state'].strip(),
                        'country': row['country'].strip(),
                    },
                )
                created += was_created
                updated += not was_created
        self.stdout.write(self.style.SUCCESS(f'{created} created, {updated} updated'))
