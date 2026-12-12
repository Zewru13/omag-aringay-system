"""GET /api/organizations/member-records/ - what a cooperative works with: its current members, and every one's crops (farmers' cooperative) or
pond/cage stocks (fisherfolk cooperative), with just enough to tell them apart and see how they are doing. Opening one works on it as the member
(associations.acting). The cooperative's account only, for its own members; read only."""
from django.db.models import Q
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from farmers.models import Farmer
from fisheries.models import Fisherfolk, StockingRecord, stocking_display_status
from production.models import CropMonitoringRecord

from .member_logging import is_cooperative_for, loggable_member_ids


class IsCooperative(BasePermission):
    def has_permission(self, request, view):
        return is_cooperative_for(request.user, 'FARMER') or is_cooperative_for(request.user, 'FISHERFOLK')


def _day(value):
    return value.isoformat() if value else None


def _crop_rows(member_ids):
    crops = CropMonitoringRecord.objects.filter(farmer_id__in=member_ids).filter(
        Q(farm_parcel__isnull=True) | Q(farm_parcel__purged_at__isnull=True)).select_related('crop_type', 'farmer').order_by('-date_planted', '-id')
    for crop in crops:
        kind = crop.crop_type.name if crop.crop_type else 'Crop'
        yield {
            'id': crop.id, 'member_id': crop.farmer_id, 'member_name': crop.farmer.full_name,
            'name': f'{kind} ({crop.variety_used})' if crop.variety_used else kind,
            'place': crop.farm_location_barangay, 'size': str(crop.area_planted_ha) if crop.area_planted_ha is not None else None,
            'started': _day(crop.date_planted), 'expected': _day(crop.expected_harvest_date), 'status': crop.status,
        }


def _stock_rows(member_ids):
    stocks = list(StockingRecord.objects.filter(fisherfolk_id__in=member_ids).select_related('fisherfolk', 'species', 'production_cycle')
                  .prefetch_related('production_cycle__units').order_by('-date_stocked', '-id'))
    for stock in stocks:
        cycle = stock.production_cycle
        yield {
            'id': stock.id, 'member_id': stock.fisherfolk_id, 'member_name': stock.fisherfolk.full_name,
            'name': ', '.join(part for part in (stock.species.species_name if stock.species_id else 'Stock', cycle.cycle_name if cycle else '') if part),
            'place': stock.pond_location_barangay or '', 'size': len(cycle.units.all()) if cycle else stock.number_of_units,
            'started': _day(stock.date_stocked), 'expected': _day(stock.expected_harvest_date), 'status': stocking_display_status(stock),
            'cycle': stock.production_cycle_id,
        }


class MemberRecordsView(APIView):
    permission_classes = [IsAuthenticated, IsCooperative]

    def get(self, request):
        kind = 'FARMER' if is_cooperative_for(request.user, 'FARMER') else 'FISHERFOLK'
        member_ids = loggable_member_ids(request.user, kind)
        person, rows = (Farmer, _crop_rows) if kind == 'FARMER' else (Fisherfolk, _stock_rows)
        records = list(rows(member_ids))
        counts = {}
        for row in records:
            counts[row['member_id']] = counts.get(row['member_id'], 0) + 1
        members = [{'id': m.id, 'name': m.full_name, 'records': counts.get(m.id, 0)}
                   for m in person.objects.filter(pk__in=member_ids).order_by('last_name', 'first_name', 'id')]
        return Response({'kind': kind, 'members': members, 'records': records})
