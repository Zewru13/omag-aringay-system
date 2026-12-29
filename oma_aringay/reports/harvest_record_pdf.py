"""
GET /api/reports/harvest-record/?kind=crop|fish&ids=1,2 - the harvest report that the harvest windows Download and Print.

It is laid out from the SAVED harvest records, so a farmer, fisherfolk or cooperative account can have it too (POST /reports/spec-pdf/ takes
a document from the screen and stays staff only). Staff see any harvest (a Focal Person: their barangays and sector); a farmer or fisherfolk
account, or a cooperative working for a member, only that person's own. One harvest gives its full record; several saved together (a Force
Harvest) are listed in a table. Read-only: nothing is saved.
"""
import logging
from datetime import timedelta
from decimal import Decimal

from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from reportlab.lib.pagesizes import letter
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.permissions import STAFF_ROLES, farmer_scope, fisherfolk_scope
from core.barangay_scope import scoped
from fisheries.emergency_force_harvest import _estimate, unit_label
from fisheries.models import EMERGENCY_FORCE_HARVEST_REASON_LABELS, FisheriesHarvestRecord
from production.forced_harvest import _crop_label, harvest_factors
from production.models import HarvestRecord

from .disaster_log_pdf import build_disaster_log_pdf, fmt_datetime, safe_pdf_filename
from .spec_pdf import _header, _widths

logger = logging.getLogger(__name__)

MAX_RECORDS = 50
LONG_LIST = 12     # table rows from which a list may break across pages
KINDS = ('crop', 'fish')


def _date(value):
    return f'{value:%B} {value.day}, {value.year}' if value else ''


def _number(value, suffix=''):
    if value is None or value == '':
        return ''
    text = f'{Decimal(str(value)):,.2f}'
    return f'{text[:-3] if text.endswith(".00") else text}{suffix}'


def _kg(value):
    return '' if value is None else f'{Decimal(str(value)):,.2f}'


def _timing(days):
    if days is None:
        return ''
    if days == 0:
        return 'On the expected harvest date'
    return f'{abs(days)} day{"" if abs(days) == 1 else "s"} {"earlier" if days < 0 else "later"} than expected'


def _expected_date(record, harvest):
    """The expected date THIS harvest was timed against (its own days early or late); the crop's date when it has none.
    The crop's date can be recalculated later, and the report's date, timing and percentage must agree."""
    if harvest.harvest_variance_days is not None and harvest.harvest_start_date:
        return harvest.harvest_start_date - timedelta(days=harvest.harvest_variance_days)
    return record.expected_harvest_date if record else None


def _grown(record, harvest):
    """ (the crop had grown 80% of its expected time) for an early harvest with both dates; '' otherwise."""
    days = harvest.harvest_variance_days
    if not record or days is None or days >= 0:
        return ''
    planted, expected, day = record.date_planted, _expected_date(record, harvest), harvest.harvest_start_date
    if not (planted and expected and day) or expected <= planted:
        return ''
    percent = int((day - planted).days / (expected - planted).days * 100 + 0.5)
    return f' (the crop had grown {percent}% of its expected time)'


def _person(user):
    return (user.get_full_name() or getattr(user, 'full_name', '') or user.username) if user else ''


def _rows(title, pairs):
    """A label / value section, without the empty lines; None when there is nothing to say."""
    kept = [(label, str(value)) for label, value in pairs if value not in (None, '')]
    return {'title': title, 'rows': kept} if kept else None


def _table(title, head, rows, total=False):
    rows = [[str(cell) if cell not in (None, '') else '—' for cell in row] for row in rows]
    bold = {len(rows) - 1} if total else set()
    table = {'head': head, 'rows': rows, 'bold_rows': bold, 'widths': _widths(head, rows)}
    return {'title': title, 'split': len(rows) > LONG_LIST, 'table': table}


# ─── Crops ────────────────────────────────────────────────────────────────────

def _crop_records(user, ids):
    queryset = HarvestRecord.objects.select_related(
        'monitoring_record__crop_type', 'monitoring_record__farmer', 'monitoring_record__farmers_organization', 'farm_parcel__farmer',
        'recorded_by',
    )
    if user.role not in STAFF_ROLES:
        own = farmer_scope(user)
        queryset = queryset.filter(Q(monitoring_record__farmer_id=own) | Q(farm_parcel__farmer_id=own)) if own else queryset.none()
    return scoped(queryset, user).filter(pk__in=ids).order_by('id')


def _header_pairs(role, person, harvest):
    return [(role, person.full_name if person else '—'), ('Barangay', (person.barangay if person else '') or '—'),
            ('Date Recorded', _date(timezone.localtime(harvest.date_recorded).date()))]


def _crop_farmer(harvest):
    if harvest.monitoring_record:
        return harvest.monitoring_record.farmer
    return harvest.farm_parcel.farmer if harvest.farm_parcel else None


def _crop_name(harvest):
    record = harvest.monitoring_record
    return _crop_label(record) if record else harvest.crop_name


def _parcel_number(harvest):
    return (harvest.farm_parcel.parcel_number or '') if harvest.farm_parcel else ''


def _crop_quantity(harvest):
    kg = f'{_kg(harvest.volume_kg)} kg'
    unit = harvest.unit_of_measure or 'kg'
    if unit == 'kg' or harvest.quantity_harvested is None:
        return kg
    return f'{_number(harvest.quantity_harvested)} {harvest.get_unit_of_measure_display()} ({kg})'


def _one_crop(harvest):
    record, farmer = harvest.monitoring_record, _crop_farmer(harvest)
    forced = bool(harvest.force_harvest_reason)
    factors = harvest_factors(harvest) if forced and record else {}
    activities = factors.get('activities')
    days = harvest.harvest_variance_days
    reason_title = ('Reason for Forced Harvest' if forced else
                    'Reason for Early Harvest' if days and days < 0 else
                    'Reason for Late Harvest' if days and days > 0 else 'Reason')
    organization = record.farmers_organization if record else None
    sections = [
        _rows('Crop', [
            ('Crop', record.crop_type.name if record and record.crop_type else harvest.crop_name),
            ('Variety', record.variety_used if record else ''),
            ('Season', record.season if record else harvest.season),
            ('Date Planted', f'{_date(record.date_planted)}{" (estimated)" if record.date_planted_is_estimated else ""}'
             if record and record.date_planted else ''),
            ('Expected Harvest Date', _date(_expected_date(record, harvest))),
            ('Area Planted', _number(record.area_planted_ha, ' ha') if record else ''),
            ('Parcel No.', _parcel_number(harvest)),
            ('Location', record.farm_location_barangay if record else ''),
            ('Organization', organization.name if organization else ''),
        ]),
        _rows('Harvest Details', [
            ('Harvest Type', 'FORCED HARVEST (harvested before it was ready)' if forced else ''),
            ('Harvested Date', _date(harvest.harvest_start_date)),
            ('Harvest End Date', _date(harvest.harvest_end_date) if harvest.harvest_end_date != harvest.harvest_start_date else ''),
            ('Timing', _timing(days) + _grown(record, harvest)),
            ('Area Harvested', _number(harvest.area_harvested_hectares, ' ha')),
            ('Quantity Harvested', _crop_quantity(harvest)),
            ('Estimated Yield', _number(record.estimated_yield_kg, ' kg') if record else ''),
            ('Activities', f'{activities["done"]} of {activities["due"]} due by the harvest day were done' if activities and activities['due'] else ''),
            ('Possible Factors', factors.get('factors')),
            ('Recorded By', _person(harvest.recorded_by)),
        ]),
        _rows(reason_title if harvest.early_late_reason else 'Notes', [('Reason', harvest.early_late_reason), ('Notes', harvest.remarks)]),
    ]
    return ('FORCED HARVEST REPORT' if forced else 'HARVEST REPORT'), _header_pairs('Farmer', farmer, harvest), sections


def _several_crops(harvests):
    first = harvests[0]
    farmer = _crop_farmer(first)
    forced = all(h.force_harvest_reason for h in harvests)
    rows, factor_rows, total, estimated_total = [], [], Decimal('0'), Decimal('0')
    for h in harvests:
        factors = harvest_factors(h)
        total += Decimal(str(h.volume_kg or 0))
        estimated_total += Decimal(factors.get('estimated_kg') or 0)
        rows.append([_crop_name(h), _parcel_number(h), _date(h.harvest_start_date), _number(h.area_harvested_hectares), _crop_quantity(h),
                     _kg(h.volume_kg), _kg(factors.get('estimated_kg'))])
        activities = factors.get('activities')
        factor_rows.append([_crop_name(h),
                            f'{activities["done"]} of {activities["due"]} done' if activities and activities['due'] else '',
                            factors.get('factors')])
    rows.append(['TOTAL', '', '', '', '', _kg(total), _kg(estimated_total) if estimated_total else ''])
    sections = [
        _rows('Harvest Details', [('Reason', first.early_late_reason), ('Remarks', first.remarks), ('Recorded By', _person(first.recorded_by))]),
        _table('Crops Harvested', ['Crop', 'Parcel', 'Harvested', 'Area (ha)', 'Quantity', 'Actual (kg)', 'Estimated (kg)'], rows, total=True),
        _table('Activities and Possible Factors', ['Crop', 'Activities', 'Possible Factors'], factor_rows),
    ]
    return ('FORCED HARVEST REPORT' if forced else 'HARVEST REPORT'), _header_pairs('Farmer', farmer, first), sections


# ─── Fisheries ────────────────────────────────────────────────────────────────

def _fish_records(user, ids):
    queryset = FisheriesHarvestRecord.objects.select_related(
        'stocking_record__species', 'stocking_record__fisherfolk', 'stocking_record__production_cycle', 'recorded_by',
    ).prefetch_related('production_units', 'unit_harvests')
    if user.role not in STAFF_ROLES:
        own = fisherfolk_scope(user)
        queryset = queryset.filter(stocking_record__fisherfolk_id=own) if own else queryset.none()
    return scoped(queryset, user).filter(pk__in=ids).order_by('id')


def _forced_fish(harvest):
    return bool(harvest.force_harvest_reason or harvest.is_force_harvest)


def _fish_reason(harvest):
    label = EMERGENCY_FORCE_HARVEST_REASON_LABELS.get(harvest.force_harvest_reason, '')
    return label or harvest.early_late_reason


def _species(stock):
    return stock.species.species_name if stock.species else ''


def _cycle(stock):
    number = stock.compute_production_cycle_no()
    name = stock.production_cycle.cycle_name if stock.production_cycle else ''
    return ' · '.join(part for part in (f'Cycle {number}' if number else '', name) if part)


def _units(harvest):
    return sorted(harvest.production_units.all(), key=lambda u: (u.unit_type, u.unit_number))


def _estimated_kg(harvest):
    values = [_estimate(unit, harvest.stocking_record) for unit in _units(harvest)]
    return sum((Decimal(str(v)) for v in values), Decimal('0')) if values and all(v is not None for v in values) else None


def _one_fish(harvest):
    stock = harvest.stocking_record
    fisher = stock.fisherfolk
    forced = _forced_fish(harvest)
    actual = {row.production_unit_id: row.quantity_kg for row in harvest.unit_harvests.all()}
    units = _units(harvest)
    sections = [
        _rows('Production Cycle', [
            ('Species', _species(stock)), ('Cycle', _cycle(stock)), ('Date Stocked', _date(stock.date_stocked)),
            ('Expected Harvest Date', _date(stock.expected_harvest_date)), ('Fingerlings Stocked', f'{stock.number_of_fingerlings:,}'),
        ]),
        _rows('Harvest Details', [
            ('Harvest Type', 'FORCE HARVEST' if forced else ''),
            ('Harvest Date', _date(harvest.harvest_date)),
            ('Timing', _timing(harvest.harvest_variance_days)),
            ('Actual Harvest', f'{_kg(harvest.quantity_kg)} kg'),
            ('Area / Units Harvested', harvest.area_or_units_harvested),
            ('Recorded By', _person(harvest.recorded_by)),
        ]),
    ]
    if units:
        sections.append(_table('Ponds and Cages', ['Production Unit', 'Estimated (kg)', 'Actual (kg)'], [
            [unit_label(u), _kg(_estimate(u, stock)), _kg(actual.get(u.id))] for u in units
        ]))
    reason = _fish_reason(harvest)
    sections.append(_rows('Reason' if reason else 'Notes', [('Reason', reason), ('Notes', harvest.notes)]))
    return ('FORCE HARVEST REPORT' if forced else 'HARVEST REPORT'), _header_pairs('Fisherfolk', fisher, harvest), sections


def _several_fish(harvests):
    first = harvests[0]
    fisher = first.stocking_record.fisherfolk
    rows, total = [], Decimal('0')
    for h in harvests:
        total += Decimal(str(h.quantity_kg or 0))
        rows.append([_species(h.stocking_record), _cycle(h.stocking_record), ', '.join(unit_label(u) for u in _units(h)),
                     _date(h.harvest_date), _kg(_estimated_kg(h)), _kg(h.quantity_kg)])
    rows.append(['TOTAL', '', '', '', '', _kg(total)])
    sections = [
        _rows('Harvest Details', [('Reason', _fish_reason(first)), ('Recorded By', _person(first.recorded_by))]),
        _table('Harvests', ['Species', 'Cycle', 'Ponds and Cages', 'Harvest Date', 'Estimated (kg)', 'Actual (kg)'], rows, total=True),
    ]
    forced = all(_forced_fish(h) for h in harvests)
    return ('FORCE HARVEST REPORT' if forced else 'HARVEST REPORT'), _header_pairs('Fisherfolk', fisher, first), sections


# ─── The view ─────────────────────────────────────────────────────────────────

def _asked_ids(request):
    try:
        ids = sorted({int(part) for part in request.query_params.get('ids', '').split(',') if part.strip()})
    except ValueError:
        raise ValidationError({'ids': 'Send harvest record numbers.'})
    if not ids or len(ids) > MAX_RECORDS:
        raise ValidationError({'ids': f'Ask for 1 to {MAX_RECORDS} harvest records.'})
    return ids


class HarvestRecordPdfView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        kind = request.query_params.get('kind')
        if kind not in KINDS:
            raise ValidationError({'kind': 'Choose crop or fish.'})
        ids = _asked_ids(request)
        harvests = list((_crop_records if kind == 'crop' else _fish_records)(request.user, ids))
        if len(harvests) != len(ids):
            raise NotFound('Harvest record not found.')
        one, several = (_one_crop, _several_crops) if kind == 'crop' else (_one_fish, _several_fish)
        title, header, sections = one(harvests[0]) if len(harvests) == 1 else several(harvests)
        reference = f'{"HR" if kind == "crop" else "FHR"}-{harvests[0].id:06d}'
        note = f'Generated {fmt_datetime(timezone.now())} from the saved harvest record, report {reference}.'
        pdf = build_disaster_log_pdf(
            title=title, header_rows=_header([(k, str(v)) for k, v in header], reference, False),
            sections=[s for s in sections if s], photo_paths=[], reference=reference, pdf_title=f'{title} {reference}', pagesize=letter,
            signatures=['Prepared by', 'Noted by'], generated_note=note, compact=True,
        )
        response = HttpResponse(pdf, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{safe_pdf_filename(title, reference)}"'
        response['Cache-Control'] = 'no-store'
        return response
