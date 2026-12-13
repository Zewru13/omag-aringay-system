"""GET /api/farmers/<farmer_id>/parcels/overview/          one farmer's parcels, the crops on them and the assistance the farmer received
GET /api/farmers/<farmer_id>/parcels/overview/report/  the same as a report (?format=pdf), of every parcel or of one (?parcel=<id>)

Staff only; a Focal Person's barangay limit is applied to the farmer in the address (core.barangay_gate). Assistance is recorded for a
farmer, never for a parcel, so it is listed once, as the farmer's. Read only."""
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrEvaluator
from core.barangay_scope import scoped
from core.models import ImportBatchItem
from interventions.models import BeneficiaryRecord, DistributionStatus
from interventions.types import ITEM_FIELDS
from production.models import CropMonitoringRecord
from reports.documents import make_document, respond

from .models import Farmer, FarmParcel

# Not yet claimed, or reported as not received: not something the farmer has received.
NOT_RECEIVED_YET = (DistributionStatus.PENDING, DistributionStatus.NOT_RECEIVED)


def _day(value):
    return value.isoformat() if value else None


def _name_of(user):
    return (user.full_name or user.email or user.username) if user else ''


def _imports_of(parcels):
    """For parcels with no date of their own: the import that added each, as {parcel id: (when, who)}."""
    old = [p.pk for p in parcels if p.created_at is None]
    items = ImportBatchItem.objects.filter(
        model_label=FarmParcel._meta.label_lower, object_id__in=old, action=ImportBatchItem.Action.CREATE,
    ).select_related('batch__performed_by')
    return {item.object_id: (item.batch.created_at, item.batch.performed_by) for item in items}


def _crop(record):
    return {'name': record.crop_type.name if record.crop_type else 'Crop', 'variety': record.variety_used or '',
            'area': str(record.area_planted_ha) if record.area_planted_ha is not None else None,
            'date_planted': _day(record.date_planted), 'expected_harvest': _day(record.expected_harvest_date), 'status': record.status}


def _listed_crop(crop):
    name = crop.crop_name_other if crop.crop_name == 'Other' or crop.crop_name_other else crop.crop_name
    area = crop.area_hectares   # four decimals are stored; show two unless the rest is not zero
    return {'name': name or crop.crop_name, 'variety': crop.variety_used or '',
            'area': f'{area:.2f}' if area == round(area, 2) else str(area)}


def parcel_rows(farmer):
    parcels = list(FarmParcel.objects.filter(farmer=farmer).select_related('created_by').prefetch_related('crops').order_by('id'))
    imports = _imports_of(parcels)
    crops = {}
    for record in CropMonitoringRecord.objects.filter(farm_parcel__in=parcels).select_related('crop_type').order_by('-date_planted', '-id'):
        crops.setdefault(record.farm_parcel_id, []).append(_crop(record))
    for parcel in parcels:
        when, who = (parcel.created_at, parcel.created_by) if parcel.created_at else imports.get(parcel.pk, (None, None))
        yield {
            'id': parcel.pk, 'parcel_number': parcel.parcel_number, 'barangay': parcel.barangay, 'area_hectares': str(parcel.area_hectares),
            'land_ownership': parcel.land_ownership, 'land_owner_name': parcel.land_owner_name,
            'land_owner_rsbsa_number': parcel.land_owner_rsbsa_number, 'tax_declaration_number': parcel.tax_declaration_number,
            'farm_type': parcel.farm_type, 'cropping_schedule': parcel.cropping_schedule, 'classifications': parcel.classifications or [],
            'date_registered': _day(timezone.localtime(when).date()) if when else None, 'registered_by': _name_of(who),
            'crops': crops.get(parcel.pk, []), 'listed_crops': [_listed_crop(c) for c in parcel.crops.all()],
        }


def assistance_rows(farmer, user):
    records = scoped(BeneficiaryRecord.objects.filter(farmer=farmer), user).exclude(status__in=NOT_RECEIVED_YET).order_by('-date_given', '-id')
    for record in records:
        field = ITEM_FIELDS['crop'].get(record.assistance_type, (None,))[0]
        yield {'date': _day(record.date_given), 'type': record.assistance_type, 'item': getattr(record, field, '') if field else '',
               'quantity': record.quantity, 'agencies': record.source_agencies or []}


def _parcel_title(parcel):
    return f'Parcel {parcel["parcel_number"] or "(no number)"}'


def _parcel_sections(parcel):
    owner = ' / '.join(part for part in (parcel['land_owner_name'], parcel['land_owner_rsbsa_number']) if part)
    registered = (f'{parcel["date_registered"]} by {parcel["registered_by"]}' if parcel['registered_by'] else parcel['date_registered']) \
        if parcel['date_registered'] else 'Not recorded'
    details = [
        ['Barangay', parcel['barangay']], ['Area (ha)', parcel['area_hectares']], ['Land Ownership', parcel['land_ownership']],
        ['Land Owner', owner], ['Tax Declaration No.', parcel['tax_declaration_number']], ['Farm Type', parcel['farm_type']],
        ['Cropping Schedule', parcel['cropping_schedule']], ['Classifications', ', '.join(parcel['classifications'])],
        ['Date Registered', registered],
    ]
    rows = [[c['name'], c['variety'] or '—', c['area'] or '—', c['date_planted'] or '—', c['expected_harvest'] or '—', c['status']]
            for c in parcel['crops']]
    rows += [[c['name'], c['variety'] or '—', c['area'], '—', '—', 'Listed on the parcel'] for c in parcel['listed_crops']]
    return [
        {'title': _parcel_title(parcel), 'pairs': details},
        {'title': 'Crops', 'headers': ['Crop', 'Variety', 'Area (ha)', 'Planted', 'Expected Harvest', 'Status'], 'rows': rows,
         'empty': 'No crops on this parcel.'},
    ]


def report_document(farmer, parcels, assistance):
    sections = [section for parcel in parcels for section in _parcel_sections(parcel)]
    if not sections:
        sections = [{'title': 'Farm Parcels', 'headers': [], 'rows': [], 'empty': 'No farm parcels on record.'}]
    sections.append({
        'title': f'Assistance received by {farmer.full_name}', 'headers': ['Date', 'Type', 'Item', 'Quantity', 'Source Agency'],
        'rows': [[a['date'], a['type'], a['item'] or '—', a['quantity'] or '—', ', '.join(a['agencies']) or '—'] for a in assistance],
        'empty': 'No assistance on record.',
    })
    subtitle = f'{farmer.full_name} ({farmer.rsbsa_number})'
    return make_document('Farm Parcels', subtitle, [['Parcels', len(parcels)], ['Assistance Received', len(assistance)]], sections)


class _FarmerView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def farmer(self):
        return get_object_or_404(Farmer, pk=self.kwargs['farmer_id'])


class ParcelOverviewView(_FarmerView):
    def get(self, request, farmer_id):
        farmer = self.farmer()
        return Response({
            'farmer': {'id': farmer.pk, 'name': farmer.full_name, 'rsbsa': farmer.rsbsa_number},
            'parcels': list(parcel_rows(farmer)),
            'assistance': list(assistance_rows(farmer, request.user)),
        })


class ParcelOverviewReportView(_FarmerView):
    def get(self, request, farmer_id):
        farmer = self.farmer()
        parcels = list(parcel_rows(farmer))
        wanted = request.query_params.get('parcel')
        if wanted:
            parcels = [p for p in parcels if str(p['id']) == wanted]
            if not parcels:
                raise Http404('This farmer has no such parcel.')
        return respond(report_document(farmer, parcels, list(assistance_rows(farmer, request.user))), request, f'farm_parcels_{farmer.pk}')
