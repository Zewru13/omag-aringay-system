from django.db import migrations, models

# The feeds the Feeding Log has always offered, in their feeding order. They get a Feeding Order and NO duration: the durations are the
# office's to set in Fisheries Settings > Feed Types. Natural Pond Food has no order (it is open at any age).
STAGE_FEEDS = ['Starter/Fingerling Feed', 'Grower Feed', 'Production Feed', 'Finisher Feed']
OTHER_FEEDS = ['Natural Pond Food']


def seed_stage_feeds(apps, schema_editor):
    """Adds the missing feeds and numbers the stage ones. A feed that is already in the list (same name) is kept as it is: it only gets its
    order when it has none and nothing else holds that number. The existing feeds (Commercial Pellet Feed, Natural/Pond Feed ...) are not
    touched, and the new ones are not linked to any species, so the species-based recommendation on the stocking records stays as it was."""
    FeedType = apps.get_model('fisheries', 'FeedType')
    for number, name in enumerate(STAGE_FEEDS, start=1):
        feed, created = FeedType.objects.get_or_create(name=name, defaults={'stage_order': number})
        if not created and feed.stage_order is None and not FeedType.objects.filter(stage_order=number).exists():
            feed.stage_order = number
            feed.save(update_fields=['stage_order'])
    for name in OTHER_FEEDS:
        FeedType.objects.get_or_create(name=name)


class Migration(migrations.Migration):

    dependencies = [
        ('fisheries', '0079_fisherfolk_aquaculture'),
    ]

    operations = [
        migrations.AddField(
            model_name='feedtype',
            name='duration_days',
            field=models.PositiveIntegerField(blank=True, help_text='How many days a cycle is fed this feed. Shown beside the feed in the Feeding Log. Blank = not set.', null=True),
        ),
        migrations.AddField(
            model_name='feedtype',
            name='stage_order',
            field=models.PositiveSmallIntegerField(blank=True, help_text='Position of this feed in the feeding order (1 = first). Blank = not one of the stages; the feed stays open at any age.', null=True),
        ),
        migrations.RunPython(seed_stage_feeds, migrations.RunPython.noop),
    ]
