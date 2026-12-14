"""The displayed status of a crop, worked out from its dates when it is read, the way a pond's is
(fisheries.models.stocking_display_status):
  growing and past the expected harvest date   -> Late
  growing and expected within 0..7 days        -> Near Harvest
  growing otherwise                            -> Planted
  harvested by a forced harvest                -> Forced Harvested
Harvested and Total Loss show as stored. A record whose planting date is only an estimate, or with no expected date, keeps its stored status."""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from .models import HarvestRecord

NEAR_HARVEST_WINDOW_DAYS = 7
LATE = 'Late'
FORCED = 'Forced Harvested'
GROWING = ('Planted', 'Near Harvest')
LABELS = ('Planted', 'Near Harvest', LATE, 'Harvested', FORCED, 'Total Loss')


def crop_display_status(rec, today=None):
    if rec.status == 'Harvested':
        return FORCED if any(h.force_harvest_reason for h in rec.harvest_records.all()) else 'Harvested'
    if rec.status not in GROWING or not rec.expected_harvest_date or rec.date_planted_is_estimated:
        return rec.status
    days = (rec.expected_harvest_date - (today or timezone.localdate())).days
    if days < 0:
        return LATE
    return 'Near Harvest' if days <= NEAR_HARVEST_WINDOW_DAYS else 'Planted'


def crop_display_status_q(labels, today=None):
    """Q matching the records whose crop_display_status() is one of `labels`."""
    today = today or timezone.localdate()
    window_end = today + timedelta(days=NEAR_HARVEST_WINDOW_DAYS)
    growing = Q(status__in=GROWING)
    has_date = Q(expected_harvest_date__isnull=False, date_planted_is_estimated=False)
    dated, undated = growing & has_date, growing & ~has_date
    forced = Q(pk__in=HarvestRecord.objects.exclude(force_harvest_reason='').filter(monitoring_record__isnull=False).values('monitoring_record_id'))
    by_label = {
        LATE: dated & Q(expected_harvest_date__lt=today),
        'Near Harvest': (dated & Q(expected_harvest_date__gte=today, expected_harvest_date__lte=window_end)) | (undated & Q(status='Near Harvest')),
        'Planted': (dated & Q(expected_harvest_date__gt=window_end)) | (undated & Q(status='Planted')),
        'Harvested': Q(status='Harvested') & ~forced,
        FORCED: Q(status='Harvested') & forced,
        'Total Loss': Q(status='Total Loss'),
    }
    q = Q(pk__in=[])
    for label in labels:
        q |= by_label.get(label, Q(pk__in=[]))
    return q
