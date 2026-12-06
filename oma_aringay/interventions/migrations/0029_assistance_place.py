import unicodedata

from django.db import migrations, models


def _key(name):
    return ''.join(ch for ch in unicodedata.normalize('NFKC', str(name or '')).casefold() if ch.isalnum())


def places_already_used(apps, schema_editor):
    """The list starts from the places already used in saved distributions (crop and fisheries): each place once, written the way it was
    typed most often (all capitals loses a tie), extra spaces taken out. A place that is the same ignoring capitals, spaces and punctuation counts as one."""
    Place = apps.get_model('interventions', 'AssistancePlace')
    counts = {}
    for model in ('BeneficiaryRecord', 'FisherfolkBeneficiaryRecord'):
        for text in apps.get_model('interventions', model).objects.exclude(distribution_place='').values_list('distribution_place', flat=True):
            name = ' '.join(str(text).split())
            if _key(name):
                counts.setdefault(_key(name), {}).setdefault(name, 0)
                counts[_key(name)][name] += 1
    for spellings in counts.values():
        Place.objects.get_or_create(name=max(sorted(spellings), key=lambda s: (spellings[s], not s.isupper())))


class Migration(migrations.Migration):

    dependencies = [
        ('interventions', '0028_assistance_schedule'),
    ]

    operations = [
        migrations.CreateModel(
            name='AssistancePlace',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=200, unique=True)),
            ],
            options={'ordering': ['name']},
        ),
        migrations.RunPython(places_already_used, migrations.RunPython.noop),
    ]
