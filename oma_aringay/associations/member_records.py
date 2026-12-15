"""GET /api/organizations/member-records/ - what a cooperative works with: its current members, and every one's crops (farmers' cooperative) or
pond/cage stocks (fisherfolk cooperative), with just enough to tell them apart, see how they are doing and compare what was harvested with the
estimate (the cooperative's Forecast page and Home totals). Opening one works on it as the member (associations.acting).

GET /api/organizations/member-totals/ - the other Home totals: ongoing disasters, assistance the members received, equipment units.

GET /api/organizations/member-parcels/ - a farmers' cooperative's current members' farm parcels, with the crops grown on each (its Farm Parcels page).

The cooperative's account only, for its own members; read only."""
from django.db.models import Q, Sum
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from farmers.models import FarmCrop, FarmParcel, Farmer
from fisheries import disaster_reports as fish_disasters
from fisheries.models import Fisherfolk, StockingRecord, stocking_display_status
from interventions.models import BeneficiaryRecord, FisherfolkBeneficiaryRecord
from production import crop_disaster_logs
from production.models import CropMonitoringRecord

from .member_logging import is_cooperative_for, loggable_member_ids
from .models import FarmersOrganizationEquipment, FisherfolkOrganizationEquipment


class IsCooperative(BasePermission):
    def has_permission(self, request, view):
        return is_cooperative_for(request.user, 'FARMER') or is_cooperative_for(request.user, 'FISHERFOLK')


def _day(value):
    return value.isoformat() if value else None


def _text(value):
    return None if value is None else str(value)


def harvest_day(harvest):
    """The day of a crop harvest, as the farmer's own Forecast page reads it (production.serializers)."""
    return harvest.harvest_start_date or (harvest.date_recorded.date() if harvest.date_recorded else None)


def stock_name(stock):
    """A stock as the cooperative's lists name it: its species and cycle."""
    species = stock.species.species_name if stock.species_id else 'Stock'
    cycle = stock.production_cycle
    return ', '.join(part for part in (species, cycle.cycle_name if cycle else '') if part)


def _kind_and_members(user):
    kind = 'FARMER' if is_cooperative_for(user, 'FARMER') else 'FISHERFOLK'
    return kind, loggable_member_ids(user, kind)


def _crop_rows(member_ids):
    crops = CropMonitoringRecord.objects.filter(farmer_id__in=member_ids).filter(
        Q(farm_parcel__isnull=True) | Q(farm_parcel__purged_at__isnull=True)).select_related('crop_type', 'farmer').prefetch_related(
            'harvest_records').order_by('-date_planted', '-id')
    for crop in crops:
        kind = crop.crop_type.name if crop.crop_type else 'Crop'
        days = [harvest_day(h) for h in crop.harvest_records.all()]     # the day of the latest harvest is shown
        yield {
            'id': crop.id, 'member_id': crop.farmer_id, 'member_name': crop.farmer.full_name,
            'name': f'{kind} ({crop.variety_used})' if crop.variety_used else kind,
            'place': crop.farm_location_barangay, 'size': str(crop.area_planted_ha) if crop.area_planted_ha is not None else None,
            'started': _day(crop.date_planted), 'expected': _day(crop.expected_harvest_date), 'status': crop.status,
            'group': kind, 'estimated_kg': _text(crop.estimated_yield_kg), 'actual_kg': _text(crop.actual_yield_kg),
            'harvested_on': _day(max((d for d in days if d), default=None)),
        }


def _stock_rows(member_ids):
    stocks = list(StockingRecord.objects.filter(fisherfolk_id__in=member_ids).select_related('fisherfolk', 'species', 'production_cycle')
                  .prefetch_related('production_cycle__units', 'harvests').order_by('-date_stocked', '-id'))
    for stock in stocks:
        cycle = stock.production_cycle
        species = stock.species.species_name if stock.species_id else 'Stock'
        harvests = stock.harvests.all()
        yield {
            'id': stock.id, 'member_id': stock.fisherfolk_id, 'member_name': stock.fisherfolk.full_name,
            'name': stock_name(stock),
            'place': stock.pond_location_barangay or '', 'size': len(cycle.units.all()) if cycle else stock.number_of_units,
            'started': _day(stock.date_stocked), 'expected': _day(stock.expected_harvest_date), 'status': stocking_display_status(stock),
            'cycle': stock.production_cycle_id,
            'group': species, 'estimated_kg': _text(stock.estimated_harvest_kg),
            'actual_kg': _text(sum(h.quantity_kg for h in harvests)) if harvests else None,
            'harvested_on': _day(max((h.harvest_date for h in harvests), default=None)),
        }


class MemberRecordsView(APIView):
    permission_classes = [IsAuthenticated, IsCooperative]

    def get(self, request):
        kind, member_ids = _kind_and_members(request.user)
        person, rows = (Farmer, _crop_rows) if kind == 'FARMER' else (Fisherfolk, _stock_rows)
        records = list(rows(member_ids))
        counts = {}
        for row in records:
            counts[row['member_id']] = counts.get(row['member_id'], 0) + 1
        members = [{'id': m.id, 'name': m.full_name, 'records': counts.get(m.id, 0)}
                   for m in person.objects.filter(pk__in=member_ids).order_by('last_name', 'first_name', 'id')]
        return Response({'kind': kind, 'members': members, 'records': records})


class IsFarmersCooperative(BasePermission):
    def has_permission(self, request, view):
        return is_cooperative_for(request.user, 'FARMER')


def _crop_name(crop):
    return crop.crop_name_other or crop.crop_name or ''   # the name typed under an Other choice, else the choice


class MemberParcelsView(APIView):
    """The farm parcels of the farmers' cooperative's current members (never anyone else's), each with the crops grown on it: those recorded
    on the parcel itself and those monitored on it, and how many of the monitored ones are still growing."""
    permission_classes = [IsAuthenticated, IsFarmersCooperative]

    def get(self, request):
        member_ids = loggable_member_ids(request.user, 'FARMER')
        parcels = list(FarmParcel.objects.filter(farmer_id__in=member_ids).select_related('farmer').order_by('farmer__last_name', 'farmer__first_name', 'parcel_number', 'id'))
        ids = [p.id for p in parcels]
        names = {pid: [] for pid in ids}
        for crop in FarmCrop.objects.filter(farm_parcel_id__in=ids).order_by('id'):
            if _crop_name(crop):
                names[crop.farm_parcel_id].append(_crop_name(crop))
        records, growing = {pid: 0 for pid in ids}, {pid: 0 for pid in ids}
        monitored = CropMonitoringRecord.objects.filter(farm_parcel_id__in=ids).select_related('crop_type').order_by('id')
        for crop in monitored:
            records[crop.farm_parcel_id] += 1
            growing[crop.farm_parcel_id] += crop.status not in ('Harvested', 'Total Loss')
            if crop.crop_type_id:
                names[crop.farm_parcel_id].append(crop.crop_type.name)
        rows, counts = [], {}
        for parcel in parcels:
            counts[parcel.farmer_id] = counts.get(parcel.farmer_id, 0) + 1
            rows.append({
                'id': parcel.id, 'member_id': parcel.farmer_id, 'member_name': parcel.farmer.full_name, 'parcel_number': parcel.parcel_number,
                'barangay': parcel.barangay, 'area_hectares': str(parcel.area_hectares), 'ownership': parcel.land_ownership,
                'farm_type': parcel.farm_type, 'cropping_schedule': parcel.cropping_schedule,
                'crops': list(dict.fromkeys(names[parcel.id])), 'crop_records': records[parcel.id], 'growing': growing[parcel.id],
            })
        members = [{'id': m.id, 'name': m.full_name, 'parcels': counts.get(m.id, 0)}
                   for m in Farmer.objects.filter(pk__in=member_ids).order_by('last_name', 'first_name', 'id')]
        return Response({'kind': 'FARMER', 'members': members, 'parcels': rows})


class MemberTotalsView(APIView):
    permission_classes = [IsAuthenticated, IsCooperative]

    def get(self, request):
        kind, member_ids = _kind_and_members(request.user)
        if kind == 'FARMER':
            disasters = crop_disaster_logs.crop_queryset().filter(monitoring_record__farmer_id__in=member_ids).count()
            assistance = BeneficiaryRecord.objects.filter(farmer_id__in=member_ids)
            equipment = FarmersOrganizationEquipment
        else:
            disasters = fish_disasters.report_queryset().filter(stocking_record__fisherfolk_id__in=member_ids).count()
            assistance = FisherfolkBeneficiaryRecord.objects.filter(fisherfolk_id__in=member_ids)
            equipment = FisherfolkOrganizationEquipment
        units = equipment.objects.filter(organization_id=request.user.linked_record_id).aggregate(total=Sum('quantity'))['total']
        return Response({'disasters': disasters, 'assistance': assistance.count(), 'equipment_units': units or 0})
