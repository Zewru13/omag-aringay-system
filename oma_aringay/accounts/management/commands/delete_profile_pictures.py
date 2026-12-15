"""Delete every uploaded profile picture and cooperative logo: no picture is shown or uploaded any more (each account shows
the default avatar of its kind). Without --yes it only counts them and changes nothing.

    python manage.py delete_profile_pictures          # count, delete nothing
    python manage.py delete_profile_pictures --yes    # delete the files and clear the fields

Only the picture fields change: User.profile_picture, Farmer.profile_picture, Fisherfolk.profile_picture and the two
cooperative models' logo. Nothing else on those records is touched."""
from django.core.management.base import BaseCommand

from accounts.models import User
from associations.models import FarmersOrganization, FisherfolkOrganization
from farmers.models import Farmer
from fisheries.models import Fisherfolk

PICTURES = [
    (User, 'profile_picture', 'staff profile picture'),
    (Farmer, 'profile_picture', 'farmer profile picture'),
    (Fisherfolk, 'profile_picture', 'fisherfolk profile picture'),
    (FarmersOrganization, 'logo', 'farmers organization logo'),
    (FisherfolkOrganization, 'logo', 'fisherfolk organization logo'),
]


class Command(BaseCommand):
    help = 'Delete every uploaded profile picture and organization logo (dry run unless --yes).'

    def add_arguments(self, parser):
        parser.add_argument('--yes', action='store_true', help='Really delete them (otherwise only count).')

    def handle(self, *args, yes=False, **options):
        total = 0
        for model, field, label in PICTURES:
            rows = model.objects.exclude(**{f'{field}__isnull': True}).exclude(**{field: ''})
            count = rows.count()
            total += count
            self.stdout.write(f'{label}: {count}')
            if not yes:
                continue
            for record in rows.iterator():
                picture = getattr(record, field)
                try:
                    picture.delete(save=False)   # the file in storage
                except Exception as exc:          # a file already missing must not stop the rest
                    self.stderr.write(f'  {label} {record.pk}: the file could not be deleted ({exc}); the field is cleared anyway')
                model.objects.filter(pk=record.pk).update(**{field: None})
        if yes:
            self.stdout.write(f'Deleted {total} picture(s).')
        else:
            self.stdout.write(f'{total} picture(s) found. Nothing was deleted; run again with --yes to delete them.')
