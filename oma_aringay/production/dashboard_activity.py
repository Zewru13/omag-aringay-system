"""Municipality-wide activity-status aggregation for the staff dashboard.

The reference dashboard shows OVERDUE / DUE TODAY / UPCOMING counts per domain
and per barangay. Both numbers already exist in the system, but only one record
at a time: CropActivitySuggestionsView and the fisheries equivalent compute them
inside a detail view. This module lifts that same rule to a whole queryset.

IMPORTANT: the classification is the same one the record screens use (production/schedule_rules.py),
so the dashboard cannot disagree with them. The rule is:

    days_diff = occurrence_day - days_elapsed
    done      -> a matching activity log exists (a set-up step such as Land Preparation or Planting:
                 any log of that activity, whenever it was done)
    overdue   -> days_diff < -window_days   (a set-up step never recorded is not counted at all once its time has passed)
    due_now   -> abs(days_diff) <= window_days
    upcoming  -> otherwise

"DUE TODAY" on the dashboard therefore means "inside the activity's window",
which is the system's own definition of due — not literally today's date. The
two differ by `window_days` and the label follows the reference's wording.

Models are resolved through the app registry rather than imported at module
level, so this module can be used from either app without an import cycle.
"""

from core.barangay_scope import scoped
from collections import defaultdict
from datetime import datetime, time, timedelta

from django.apps import apps
from django.db.models import Sum
from django.utils import timezone

from .schedule_rules import done_date as step_done_date, is_scheduled_stage, is_setup_stage, step_status

# Records that are finished or written off carry no outstanding activities.
_CLOSED = ('Harvested', 'Total Loss')


def _blank():
    return {'overdue': 0, 'due_today': 0, 'upcoming': 0}


def _tally(records, stages_by_key, logs_by_record, *, key_attr, start_attr,
           stage_day_attr, stage_name_attr, log_name_attr, barangay_attr, is_setup=None, is_scheduled=None):
    """Walk every open record once and bucket its outstanding activities.

    Returns (totals, by_barangay) where by_barangay maps barangay -> counts.
    """
    today = timezone.localdate()
    totals = _blank()
    by_barangay = defaultdict(_blank)

    for rec in records:
        started = getattr(rec, start_attr, None)
        if not started:
            continue
        days_elapsed = (today - started).days
        stages = stages_by_key.get(getattr(rec, key_attr), ())
        if not stages:
            continue

        logs = logs_by_record.get(rec.id, ())
        barangay = (getattr(rec, barangay_attr, '') or '').strip() or 'Unspecified'

        for stage in stages:
            if is_scheduled and not is_scheduled(stage):
                continue
            days_list = stage.application_days or [getattr(stage, stage_day_attr)]
            window = stage.window_days
            stage_name = getattr(stage, stage_name_attr)
            setup = bool(is_setup and is_setup(stage))   # crops: Land Preparation / Planting style, see schedule_rules

            for occurrence_day in days_list:
                if occurrence_day is None:
                    continue
                due_date = started + timedelta(days=occurrence_day)

                # Same done-matching and classification as the detail views (schedule_rules).
                done = step_done_date(stage_name, occurrence_day, due_date, window, logs, setup) is not None
                status = step_status(occurrence_day, days_elapsed, window, done, setup)
                if status in ('done', 'passed'):
                    continue
                bucket = 'due_today' if status == 'due_now' else status
                totals[bucket] += 1
                by_barangay[barangay][bucket] += 1

    return totals, by_barangay


def crop_activity_status(user=None):
    """Outstanding crop activities across every open monitoring record."""
    Record = apps.get_model('production', 'CropMonitoringRecord')
    Stage = apps.get_model('production', 'CropActivityStage')
    Log = apps.get_model('production', 'CropActivityLog')

    records = list(
        scoped(Record.objects.all(), user).exclude(status__in=_CLOSED)
        # An estimated date_planted (see the field's own comment) is not a
        # real event date — including these would generate overdue/due/
        # upcoming noise across the whole municipality dashboard based on
        # dates nobody has confirmed. Same exclusion as CropActivitySuggestionsView.
        .exclude(date_planted_is_estimated=True)
        .only('id', 'crop_type_id', 'date_planted', 'farm_location_barangay')
    )
    stages_by_key = defaultdict(list)
    for s in Stage.objects.all():
        stages_by_key[s.crop_type_id].append(s)

    logs_by_record = defaultdict(list)
    for rec_id, name, date, target in Log.objects.values_list(
        'monitoring_record_id', 'activity_type', 'date_of_activity', 'target_day'
    ):
        logs_by_record[rec_id].append((name, date, target))

    return _tally(
        records, stages_by_key, logs_by_record,
        key_attr='crop_type_id', start_attr='date_planted',
        stage_day_attr='day_after_planting', stage_name_attr='stage_name',
        log_name_attr='activity_type', barangay_attr='farm_location_barangay',
        is_setup=is_setup_stage,
        is_scheduled=is_scheduled_stage,
    )


def fisheries_activity_status(user=None):
    """Outstanding fisheries activities across every open stocking record."""
    Record = apps.get_model('fisheries', 'StockingRecord')
    Stage = apps.get_model('fisheries', 'SpeciesActivityStage')
    Log = apps.get_model('fisheries', 'FisheriesActivityLog')

    records = list(
        scoped(Record.objects.all(), user).exclude(status__in=_CLOSED)
        # Same exclusion as crop_activity_status() above — an estimated
        # date_stocked is not a real event date. Same exclusion as
        # FisheriesActivitySuggestionsView.
        .exclude(date_stocked_is_estimated=True)
        .only('id', 'species_id', 'date_stocked', 'pond_location_barangay')
    )
    stages_by_key = defaultdict(list)
    for s in Stage.objects.all():
        stages_by_key[s.species_option_id].append(s)

    logs_by_record = defaultdict(list)
    for rec_id, name, date, target in Log.objects.values_list(
        'stocking_record_id', 'activity', 'date_of_activity', 'target_day'
    ):
        logs_by_record[rec_id].append((name, date, target))

    return _tally(
        records, stages_by_key, logs_by_record,
        key_attr='species_id', start_attr='date_stocked',
        stage_day_attr='day_after_stocking', stage_name_attr='activity_name',
        log_name_attr='activity', barangay_attr='pond_location_barangay',
    )


HARVEST_SOON_DAYS = 7


def focal_counts(user=None):
    """The Focal Person Dashboard's two extra counts, per sector: records still growing whose expected harvest date is within
    HARVEST_SOON_DAYS or already past, and disaster reports still Active. Narrowed like everything else here."""
    Crop = apps.get_model('production', 'CropMonitoringRecord')
    Stock = apps.get_model('fisheries', 'StockingRecord')
    CropDisaster = apps.get_model('production', 'CropDisasterReport')
    FishDisaster = apps.get_model('fisheries', 'FisheriesDisasterReport')
    soon = timezone.localdate() + timedelta(days=HARVEST_SOON_DAYS)

    def harvest_soon(model):
        return scoped(model.objects.all(), user).exclude(status__in=_CLOSED).filter(expected_harvest_date__lte=soon).count()

    def active(model):
        return scoped(model.objects.all(), user).filter(status='Active').count()

    return {
        'crop': {'harvest_soon': harvest_soon(Crop), 'active_disasters': active(CropDisaster)},
        'fisheries': {'harvest_soon': harvest_soon(Stock), 'active_disasters': active(FishDisaster)},
    }


def barangay_rows(by_barangay):
    """Sorted per-barangay rows, busiest first, for the Activity Status table."""
    rows = [
        {'barangay': name, **counts}
        for name, counts in by_barangay.items()
    ]
    rows.sort(key=lambda r: (-r['overdue'], -r['due_today'], r['barangay']))
    return rows


def active_disaster_rows(limit=12, user=None):
    """Active disaster reports across BOTH domains, newest first.

    The reference draws one "Active Disaster Reports" panel carrying a CROP or
    FISH pill per row, so this merges the two models rather than making the
    frontend call two endpoints and interleave them itself.

    Crop disasters previously had no municipality-wide list at all — they were
    only reachable per monitoring record — which is why this exists.

    On affected counts: the mockup shows "8 farmers affected". A disaster report
    links to exactly ONE monitoring/stocking record, so the system does not model
    a multi-farmer disaster event. Rather than invent a grouping, each row
    reports the record's own owner and area affected, which is what is true.
    """
    Crop = apps.get_model('production', 'CropDisasterReport')
    Fish = apps.get_model('fisheries', 'FisheriesDisasterReport')
    rows = []

    for d in (
        scoped(Crop.objects.all(), user).filter(status='Active')
        .select_related('monitoring_record', 'monitoring_record__farmer')
        .order_by('-date_of_occurrence')[:limit]
    ):
        rec = d.monitoring_record
        farmer = getattr(rec, 'farmer', None)
        rows.append({
            'id': d.id,
            'domain': 'crop',
            'record_id': getattr(rec, 'id', None),
            'disaster_type': d.disaster_type_other_specify or d.disaster_type,
            'date_of_occurrence': d.date_of_occurrence,
            'barangay': getattr(rec, 'farm_location_barangay', '') or '',
            'subject': getattr(farmer, 'full_name', '') or '',
            'area_affected_ha': d.area_affected_ha,
            'is_total_loss': d.is_total_loss,
        })

    for d in (
        scoped(Fish.objects.all(), user).filter(status='Active')
        .select_related('stocking_record', 'stocking_record__fisherfolk', 'fisherfolk')
        .order_by('-date_of_occurrence')[:limit]
    ):
        # Consolidated batch: d.fisherfolk is the fallback subject/barangay
        # source for reports with no stocking_record (Capture-type
        # fisherfolk have no cycle to attach one to).
        rec = d.stocking_record
        person = getattr(rec, 'fisherfolk', None) or d.fisherfolk
        rows.append({
            'id': d.id,
            'domain': 'fisheries',
            'record_id': getattr(rec, 'id', None),
            'disaster_type': d.disaster_type_other_specify or d.disaster_type,
            'date_of_occurrence': d.date_of_occurrence,
            'barangay': getattr(rec, 'pond_location_barangay', '') or getattr(person, 'barangay', '') or '',
            'subject': getattr(person, 'full_name', '') or '',
            'area_affected_ha': d.area_affected_ha,
            'is_total_loss': d.is_total_loss,
        })

    rows.sort(key=lambda r: (r['date_of_occurrence'] or ''), reverse=True)
    return rows[:limit]


def sector_summary(user=None):
    """The two sector cards: registry totals plus this-month new registrations.

    The reference prints "+23 this month" under each headline figure. Both
    Farmer and Fisherfolk carry `date_registered`, so this is a real count, not
    a placeholder.
    """
    today = timezone.localdate()
    # date_registered is a DateTimeField, so the boundary has to be an aware
    # datetime — comparing it against a plain date makes Django warn and
    # compare against a naive midnight, which silently shifts by the UTC offset.
    month_start = timezone.make_aware(datetime.combine(today.replace(day=1), time.min))

    Farmer = apps.get_model('farmers', 'Farmer')
    Fisherfolk = apps.get_model('fisheries', 'Fisherfolk')
    FOrg = apps.get_model('associations', 'FarmersOrganization')
    FFOrg = apps.get_model('associations', 'FisherfolkOrganization')

    return {
        'crop': {
            'registered': scoped(Farmer.objects.all(), user).count(),
            'new_this_month': scoped(Farmer.objects.all(), user).filter(date_registered__gte=month_start).count(),
            'organizations': scoped(FOrg.objects.all(), user).count(),
        },
        'fisheries': {
            'registered': scoped(Fisherfolk.objects.all(), user).count(),
            'new_this_month': scoped(Fisherfolk.objects.all(), user).filter(date_registered__gte=month_start).count(),
            'organizations': scoped(FFOrg.objects.all(), user).count(),
        },
    }


def crop_yield_variance(limit=8, user=None):
    """Season Snapshot — estimated vs actual yield per crop.

    "Target" here is the record's own `estimated_yield_kg`, set when the crop was
    planted; the model already computes `yield_variance_kg`/`yield_variance_pct`
    on save. Nothing new is calculated — this only groups by crop type and
    converts to mt/ha so the figures read the way the reference draws them.

    Only harvested records with BOTH an estimate and an actual can appear: a
    variance against a missing estimate would be meaningless.
    """
    Record = apps.get_model('production', 'CropMonitoringRecord')
    rows_by_crop = defaultdict(lambda: {'est': 0.0, 'act': 0.0, 'area': 0.0, 'n': 0, 'season': '', 'year': None})

    qs = (
        scoped(Record.objects.all(), user).filter(status='Harvested')
        .exclude(estimated_yield_kg__isnull=True)
        .exclude(actual_yield_kg__isnull=True)
        .select_related('crop_type')
        .order_by('-year')
    )
    for r in qs:
        name = getattr(r.crop_type, 'crop_name', None) or getattr(r.crop_type, 'name', None) or str(r.crop_type)
        b = rows_by_crop[name]
        b['est'] += float(r.estimated_yield_kg or 0)
        b['act'] += float(r.actual_yield_kg or 0)
        b['area'] += float(r.area_planted_ha or 0)
        b['n'] += 1
        if b['year'] is None or (r.year or 0) > b['year']:
            b['year'], b['season'] = r.year, r.season

    out = []
    for name, b in rows_by_crop.items():
        if not b['area']:
            continue
        target = b['est'] / b['area'] / 1000.0   # kg -> mt per hectare
        actual = b['act'] / b['area'] / 1000.0
        variance_pct = ((b['act'] - b['est']) / b['est'] * 100.0) if b['est'] else None
        out.append({
            'crop': name,
            'target_mt_ha': round(target, 2),
            'actual_mt_ha': round(actual, 2),
            'variance_pct': round(variance_pct, 1) if variance_pct is not None else None,
            'season': b['season'],
            'year': b['year'],
            'records': b['n'],
        })
    out.sort(key=lambda r: -abs(r['variance_pct'] or 0))
    return out[:limit]


def fisheries_yield_variance(limit=8, user=None):
    """Season Snapshot, fisheries side: estimated vs actual harvest per species.

    "Target" is the stocking's own `estimated_harvest_kg` (fingerlings x survival % x average body weight, set when it
    was stocked); "actual" is everything recorded in its harvests. Ponds and cages have no comparable area, so these are
    totals in kg per species, not per hectare. Only HARVESTED stockings that have both an estimate and at least one
    recorded harvest appear: a variance against a missing figure would be meaningless. Same shape as
    crop_yield_variance(), biggest variance first.
    """
    Stocking = apps.get_model('fisheries', 'StockingRecord')
    qs = (
        scoped(Stocking.objects.all(), user).filter(status='Harvested')
        .exclude(estimated_harvest_kg__isnull=True)
        .annotate(actual_kg=Sum('harvests__quantity_kg'))
        .exclude(actual_kg__isnull=True)
        .select_related('species')
        .order_by('-year', '-id')
    )
    by_species = defaultdict(lambda: {'est': 0.0, 'act': 0.0, 'n': 0, 'season': '', 'year': None})
    for r in qs:
        b = by_species[r.species.species_name]
        b['est'] += float(r.estimated_harvest_kg or 0)
        b['act'] += float(r.actual_kg or 0)
        b['n'] += 1
        if b['year'] is None or (r.year or 0) > b['year']:
            b['year'], b['season'] = r.year, r.season

    out = []
    for name, b in by_species.items():
        if not b['est']:
            continue
        out.append({
            'species': name,
            'target_kg': round(b['est'], 1),
            'actual_kg': round(b['act'], 1),
            'variance_pct': round((b['act'] - b['est']) / b['est'] * 100.0, 1),
            'season': b['season'],
            'year': b['year'],
            'records': b['n'],
        })
    out.sort(key=lambda r: -abs(r['variance_pct']))
    return out[:limit]


def month_range(start, end):
    """The (year, month) pairs from `start` to `end` inclusive; both are (year, month)."""
    months, (y, m) = [], start
    while (y, m) <= end:
        months.append((y, m))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return months


def disaster_trends(start, end, user=None):
    """Disaster reports per month (crop and fisheries) from the first day of `start` to the last day of `end`, both (year, month),
    plus the same range broken down by disaster type. "Other" shows the name the person typed. Counts only: the figures are the
    reports as they were saved."""
    from calendar import monthrange
    from datetime import date

    Crop = apps.get_model('production', 'CropDisasterReport')
    Fish = apps.get_model('fisheries', 'FisheriesDisasterReport')
    first, last = date(start[0], start[1], 1), date(end[0], end[1], monthrange(end[0], end[1])[1])
    months = {ym: {'month': f'{ym[0]}-{ym[1]:02d}', 'crop': 0, 'fisheries': 0} for ym in month_range(start, end)}
    by_type, active = {}, 0
    for domain, model in (('crop', Crop), ('fisheries', Fish)):
        rows = scoped(model.objects.all(), user).filter(date_of_occurrence__range=(first, last)).values_list(
            'date_of_occurrence', 'disaster_type', 'disaster_type_other_specify', 'status')
        for when, kind, other, status in rows:
            months[(when.year, when.month)][domain] += 1
            name = (other or '').strip() or kind
            entry = by_type.setdefault(name, {'type': name, 'crop': 0, 'fisheries': 0, 'total': 0})
            entry[domain] += 1
            entry['total'] += 1
            active += 1 if status == 'Active' else 0
    month_list = list(months.values())
    crop_total, fish_total = sum(m['crop'] for m in month_list), sum(m['fisheries'] for m in month_list)
    return {
        'months': month_list,
        'by_type': sorted(by_type.values(), key=lambda t: (-t['total'], t['type'])),
        'totals': {'reports': crop_total + fish_total, 'active': active, 'crop': crop_total, 'fisheries': fish_total},
    }


def classify_comparison(per_person, total_people):
    """Counts of people whose total actual harvest exceeded (increased), fell short of (decreased) or matched (on_target) their
    total estimate. `per_person` is {person_id: (estimated, actual)} for the people that have both figures; everyone else in
    `total_people` is no_data."""
    increased = sum(1 for est, act in per_person.values() if act > est)
    decreased = sum(1 for est, act in per_person.values() if act < est)
    on_target = len(per_person) - increased - decreased
    return {
        'total': total_people, 'compared': len(per_person), 'increased': increased, 'decreased': decreased,
        'on_target': on_target, 'no_data': total_people - len(per_person),
    }


def parse_comparison_year(raw, default):
    """The `year` query value: a four-digit year, 'all' (None) or, when absent, `default`. Raises ValueError otherwise."""
    if raw in (None, ''):
        return default
    if str(raw).lower() == 'all':
        return None
    if not str(raw).isdigit() or len(str(raw)) != 4:
        raise ValueError('year must be a four-digit year or "all".')
    return int(raw)
