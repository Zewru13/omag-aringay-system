"""
All Crops report of the Reports page: every crop record on file, whatever its status, as a printable report.

GET /api/reports/all-crops/
    search           the farmer (name in any order, or RSBSA number), the crop, the organization or the barangay
    barangay         the barangay the crop is grown in
    crop             a crop type id
    status           Planted | Near Harvest | Late | Harvested | Forced Harvested | Total Loss   (what the Status column says)
    planted_from/to  date planted on or after / on or before (YYYY-MM-DD)
    format           json (the page preview, default) | pdf | excel      (+ prepared_by / reviewed_by / noted_by / approved_by, each with its _role, for the PDF)

The records are the Crop Records list's own (production.views._filter_monitoring_queryset, the same access rule, the same filters and the
same left-out purged parcels), with Total Loss kept in so nothing is missing, and the status read the way the page reads it. Nothing is stored
for the report. Staff only; a Focal Person gets the crops of their barangays and sector.
"""
from datetime import datetime

from django.db.models import Q
from django.http import QueryDict
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrEvaluator
from core.barangay_scope import scoped
from production.display_status import GROWING, LABELS, crop_display_status
from production.models import CropMonitoringRecord, CropType
from production.views import _filter_monitoring_queryset

from .documents import make_document, respond, text
from .period import period_text

TITLE = 'All Crops'
HEADERS = ['Farmer', 'RSBSA No.', 'Barangay', 'Crop', 'Variety', 'Area (ha)', 'Date Planted', 'Expected Harvest', 'Status']
EVERY_STATUS = ','.join(value for value, _ in CropMonitoringRecord.Status.choices)
DASH = '—'


def _day(request, name):
    raw = request.query_params.get(name, '').strip()
    if not raw:
        return None
    try:
        return datetime.strptime(raw, '%Y-%m-%d').date()
    except ValueError:
        raise ValidationError({name: ['Use the date format YYYY-MM-DD.']})


def _given(request, name):
    return request.query_params.get(name, '').strip()


class _Asked:
    """What the Crop Records filter reads from a request: the person asking and the filters, as the list names them."""

    def __init__(self, user, params):
        self.user = user
        self.query_params = params


def _dash(value):
    return value if value not in (None, '') else DASH


def _farmer_cells(rec):
    if rec.farmer_id:
        return rec.farmer.full_name, rec.farmer.rsbsa_number
    if rec.farmers_organization_id:
        return rec.farmers_organization.name, DASH
    return DASH, DASH


def _row(rec, status):
    who, rsbsa = _farmer_cells(rec)
    return [
        _dash(who), _dash(rsbsa), _dash(rec.farm_location_barangay), rec.crop_type.name, _dash(rec.variety_used),
        f'{rec.area_planted_ha:.2f}', text(rec.date_planted),
        text(rec.expected_harvest_date) if rec.expected_harvest_date and not rec.date_planted_is_estimated else DASH, status,
    ]


def _records(request, crop, status, frm, to):
    """The crop records the report lists, newest planted first: the list's access rule and filters, every status."""
    params = QueryDict(mutable=True)
    for name in ('search', 'barangay'):
        if _given(request, name):
            params[name] = _given(request, name)
    if crop:
        params['crop_type'] = crop
    if frm:
        params['planted_from'] = frm.isoformat()
    if to:
        params['planted_to'] = to.isoformat()
    if status:
        params['display_status'] = status
    else:
        params['status'] = EVERY_STATUS
    queryset = scoped(CropMonitoringRecord.objects.all(), request.user).select_related(
        'farmer', 'farmers_organization', 'crop_type', 'farm_parcel',
    ).prefetch_related('harvest_records')
    queryset = _filter_monitoring_queryset(queryset, _Asked(request.user, params))
    # the crops of a purged parcel (sold or transferred) are left out here as they are on the Crop Records list
    queryset = queryset.filter(Q(farm_parcel__isnull=True) | Q(farm_parcel__purged_at__isnull=True))
    return list(queryset.order_by('-date_planted', '-id'))


def build_document(request):
    crop = _given(request, 'crop')
    if crop and not crop.isdigit():
        raise ValidationError({'crop': ['Send the crop type id.']})
    status = _given(request, 'status')
    if status and status not in LABELS:
        raise ValidationError({'status': [f'Use one of: {", ".join(LABELS)}.']})
    frm, to = _day(request, 'planted_from'), _day(request, 'planted_to')
    if frm and to and frm > to:
        raise ValidationError({'planted_to': ['"To" cannot be before "From".']})

    records = _records(request, crop, status, frm, to)
    shown = [crop_display_status(rec) for rec in records]
    rows = [_row(rec, label) for rec, label in zip(records, shown)]

    parts = []
    if crop:
        parts.append(f'Crop: {CropType.objects.filter(pk=crop).values_list("name", flat=True).first() or f"#{crop}"}')
    if _given(request, 'barangay'):
        parts.append(f'Barangay: {_given(request, "barangay")}')
    if status:
        parts.append(f'Status: {status}')
    if _given(request, 'search'):
        parts.append(f'Search: "{_given(request, "search")}"')
    filters = ' · '.join(parts) or 'All crop records'

    area = sum(rec.area_planted_ha for rec in records)
    stats = [
        ['Crop Records', len(rows)],
        ['Farmers', len({rec.farmer_id for rec in records if rec.farmer_id})],
        ['Area Planted (ha)', f'{area:.2f}'],
        ['Growing', sum(1 for label in shown if label in (*GROWING, 'Late'))],
        ['Harvested', sum(1 for label in shown if label in ('Harvested', 'Forced Harvested'))],
        ['Total Loss', sum(1 for label in shown if label == 'Total Loss')],
    ]
    sections = [{'title': TITLE, 'headers': HEADERS, 'rows': rows, 'empty': 'No crop records match these filters.'}]
    doc = make_document(TITLE, filters, stats, sections, heading='All Crops Report', period=period_text(frm, to), detail=filters)
    return doc, 'all_crops'


class AllCropsReport(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get(self, request):
        doc, stem = build_document(request)
        return respond(doc, request, stem)
