"""What a forced harvest of a crop can give (crops are force harvested before they are ready, so these two rules apply only to them).

1. Nothing to harvest yet: a crop gives nothing before its first harvest day (the Crop Settings "First day it can give a harvest" of its crop
   type, or half of the growing time when none is set: the day Record Harvest opens). A forced harvest before that day records 0.
2. It cannot give more than the estimate: a forced harvest is always more than 7 days before the expected date, and the estimate is for the
   right harvest date, so the quantity cannot be more than the estimate for the area harvested (the share of the planted area). A crop with
   no estimate on record has no limit.
"""
import math
from datetime import timedelta
from decimal import Decimal


def first_harvest_date(record):
    """The first day the crop can give a harvest, or None when it cannot be worked out (no planting or expected date and no setting)."""
    planted = getattr(record, 'date_planted', None)
    if not planted:
        return None
    crop_type = record.crop_type if getattr(record, 'crop_type_id', None) else None
    days = getattr(crop_type, 'first_harvest_day', None)
    if days is not None:
        return planted + timedelta(days=days)
    expected = getattr(record, 'expected_harvest_date', None)
    if expected and expected > planted:
        return planted + timedelta(days=math.ceil((expected - planted).days / 2))
    return None


def gives_nothing_yet(record, harvest_date):
    """True when `harvest_date` is before the first day the crop can give a harvest."""
    first = first_harvest_date(record)
    return bool(first and harvest_date and harvest_date < first)


def estimate_for_area(record, area_ha):
    """The estimated kg for `area_ha` of the crop (the whole estimate for the whole planted area), or None when there is no estimate."""
    estimate = getattr(record, 'estimated_yield_kg', None)
    planted = getattr(record, 'area_planted_ha', None)
    if estimate is None or Decimal(str(estimate)) <= 0:
        return None
    if not planted or Decimal(str(planted)) <= 0 or area_ha in (None, ''):
        return Decimal(str(estimate))
    share = min(Decimal(str(area_ha)) / Decimal(str(planted)), Decimal(1))
    return (Decimal(str(estimate)) * share).quantize(Decimal('0.01'))


def over_estimate_problem(record, area_ha, volume_kg):
    """A message when a forced harvest of `volume_kg` is more than the estimate for the area, else None."""
    limit = estimate_for_area(record, area_ha)
    if limit is None or volume_kg is None:
        return None
    if Decimal(str(volume_kg)) > limit:
        return (f'A forced harvest cannot be more than the estimate for the area harvested ({limit:f} kg). The estimate is for the right '
                'harvest date, so only a crop harvested on time can give more.')
    return None
