"""The cooperative's reports about its current members.

GET /api/organizations/member-reports/
    report        members | records (crops or stocks) | harvests | losses (and disasters) | assistance | equipment   (required)
    date_from/to  on or after / on or before this date (YYYY-MM-DD): the date joined, planted or stocked, harvested, of the disaster,
                  the assistance given, or the equipment borrowed. What the cooperative owns is not narrowed by date.
    format        json (the page preview, default) | pdf

The cooperative's account only, for its own current members; read only. Built as a reports.documents document, so the screen and the
PDF always agree."""
from datetime import date

from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from farmers.models import Farmer
from fisheries import disaster_reports as fish_disasters
from fisheries.models import FisheriesHarvestRecord, Fisherfolk
from interventions.lifecycle import mark_distributions_received
from interventions.models import BeneficiaryRecord, DistributionStatus, FisherfolkBeneficiaryRecord
from production import crop_disaster_logs
from production.models import HarvestRecord
from reports.documents import make_document, respond, text
from reports.org_assistance import _parse_date, assistance_label
from reports.period import period_text

from . import equipment_ops
from .member_records import IsCooperative, _crop_rows, _kind_and_members, _stock_rows, harvest_day, stock_name
from .models import (
    EquipmentLoanStatus, FarmersOrganization, FarmersOrganizationEquipment, FarmersOrganizationEquipmentLoan, FarmersOrganizationMember,
    FisherfolkOrganization, FisherfolkOrganizationEquipment, FisherfolkOrganizationEquipmentLoan, FisherfolkOrganizationMember,
)

KINDS = {
    'FARMER': dict(org=FarmersOrganization, member=FarmersOrganizationMember, person=Farmer, field='farmer', records='Crops',
                   rows=_crop_rows, assistance=BeneficiaryRecord, equipment=FarmersOrganizationEquipment, loan=FarmersOrganizationEquipmentLoan),
    'FISHERFOLK': dict(org=FisherfolkOrganization, member=FisherfolkOrganizationMember, person=Fisherfolk, field='fisherfolk',
                       records='Stocks', rows=_stock_rows, assistance=FisherfolkBeneficiaryRecord, equipment=FisherfolkOrganizationEquipment,
                       loan=FisherfolkOrganizationEquipmentLoan),
}
# Loans that were actually handed over; a request that was refused or cancelled lent nothing.
LENT = (EquipmentLoanStatus.BORROWED, EquipmentLoanStatus.RETURN_PENDING, EquipmentLoanStatus.RETURNED)
NOTHING = '—'


def _day_text(day):
    return text(day) or NOTHING


def _kg(value):
    return NOTHING if value is None else f'{value:.2f}'


def _yes_no(flag):
    return 'Yes' if flag else 'No'


def _on_a_crop_that_counts(path):
    """Leave out crops on a parcel that was purged, as the crop list does."""
    return Q(**{f'{path}farm_parcel__isnull': True}) | Q(**{f'{path}farm_parcel__purged_at__isnull': True})


class Scope:
    """Whose report this is, and the days asked for."""

    def __init__(self, request):
        self.kind, self.member_ids = _kind_and_members(request.user)
        self.cfg = KINDS[self.kind]
        self.farm = self.kind == 'FARMER'
        self.organization = self.cfg['org'].objects.get(pk=request.user.linked_record_id)
        self.frm, self.to = _parse_date(request, 'date_from'), _parse_date(request, 'date_to')
        if self.frm and self.to and self.frm > self.to:
            raise ValidationError({'date_to': ['"To" cannot be before "From".']})

    def covers(self, day):
        """Whether `day` is inside the dates asked for. A record with no date is only shown when no date was asked for."""
        if not (self.frm or self.to):
            return True
        return day is not None and not (self.frm and day < self.frm) and not (self.to and day > self.to)

    def members(self):
        return self.cfg['person'].objects.filter(pk__in=self.member_ids).order_by('last_name', 'first_name', 'id')


def _table(headers, rows, empty, title=''):
    return {'title': title, 'headers': headers, 'rows': rows, 'empty': empty}


def _members(scope):
    counts = {}
    for row in scope.cfg['rows'](scope.member_ids):
        counts[row['member_id']] = counts.get(row['member_id'], 0) + 1
    joined = dict(scope.cfg['member'].objects.filter(organization=scope.organization, is_active=True)
                  .values_list(f'{scope.cfg["field"]}_id', 'date_joined'))
    rows = [[m.full_name, m.barangay or NOTHING, m.contact_number or NOTHING, _day_text(joined.get(m.id)), counts.get(m.id, 0)]
            for m in scope.members() if scope.covers(joined.get(m.id))]
    headers = ['Member', 'Barangay', 'Contact No.', 'Date Joined', scope.cfg['records']]
    return 'Members', [['Members', len(rows)]], [_table(headers, rows, 'No members.')]


def _records(scope):
    def day(value):
        return date.fromisoformat(value) if value else None

    records = [r for r in scope.cfg['rows'](scope.member_ids) if scope.covers(day(r['started']))]
    rows = [[r['member_name'], r['name'], r['place'] or NOTHING, r['size'] if r['size'] is not None else NOTHING,
             _day_text(day(r['started'])), _day_text(day(r['expected'])), r['status'], r['estimated_kg'] or NOTHING] for r in records]
    what, size, started = (('Crop', 'Area (ha)', 'Date Planted') if scope.farm else ('Species / Cycle', 'Ponds / Cages', 'Date Stocked'))
    headers = ['Member', what, 'Barangay', size, started, 'Expected Harvest', 'Status', 'Est. Harvest (kg)']
    stats = [[scope.cfg['records'], len(rows)]]
    if scope.farm:
        stats.append(['Area (ha)', f'{sum(float(r["size"] or 0) for r in records):.2f}'])
    return scope.cfg['records'], stats, [_table(headers, rows, f'No {scope.cfg["records"].lower()}.')]


def _crop_harvests(scope):
    harvests = (HarvestRecord.objects.filter(monitoring_record__farmer_id__in=scope.member_ids)
                .filter(_on_a_crop_that_counts('monitoring_record__'))
                .select_related('monitoring_record__farmer', 'monitoring_record__crop_type'))
    found = []
    for harvest in harvests:
        day = harvest_day(harvest)
        if scope.covers(day):
            crop = harvest.monitoring_record
            found.append((day, harvest.id, harvest.volume_kg, [
                crop.farmer.full_name, crop.crop_type.name if crop.crop_type else harvest.crop_name, _day_text(day),
                _kg(harvest.area_harvested_hectares), _kg(harvest.volume_kg),
                'Forced harvest' if harvest.force_harvest_reason else 'Harvest']))
    return ['Member', 'Crop', 'Harvest Date', 'Area Harvested (ha)', 'Quantity (kg)', 'Kind'], found


def _stock_harvests(scope):
    harvests = FisheriesHarvestRecord.objects.filter(stocking_record__fisherfolk_id__in=scope.member_ids).select_related(
        'stocking_record__fisherfolk', 'stocking_record__species', 'stocking_record__production_cycle')
    found = []
    for harvest in harvests:
        if scope.covers(harvest.harvest_date):
            forced = harvest.is_force_harvest or harvest.force_harvest_reason
            found.append((harvest.harvest_date, harvest.id, harvest.quantity_kg, [
                harvest.stocking_record.fisherfolk.full_name, stock_name(harvest.stocking_record), _day_text(harvest.harvest_date),
                _kg(harvest.quantity_kg), 'Forced harvest' if forced else 'Final harvest' if harvest.is_final else 'Partial harvest']))
    return ['Member', 'Species / Cycle', 'Harvest Date', 'Quantity (kg)', 'Kind'], found


def _harvests(scope):
    headers, found = (_crop_harvests if scope.farm else _stock_harvests)(scope)
    found.sort(key=lambda item: (item[0] is not None, item[0], item[1]), reverse=True)
    stats = [['Harvests', len(found)], ['Total (kg)', f'{sum(item[2] or 0 for item in found):.2f}']]
    return 'Harvest', stats, [_table(headers, [item[3] for item in found], 'No harvests.')]


def _losses(scope):
    if scope.farm:
        reports = crop_disaster_logs.crop_queryset().filter(monitoring_record__farmer_id__in=scope.member_ids).filter(
            _on_a_crop_that_counts('monitoring_record__'))
        headers = ['Member', 'Crop', 'Disaster', 'Date', 'Area Affected (ha)', 'Total Loss', 'Status']
    else:
        # A report with no stock (nets, boats) is the member's loss too.
        reports = fish_disasters.report_queryset().filter(
            Q(stocking_record__fisherfolk_id__in=scope.member_ids) | Q(fisherfolk_id__in=scope.member_ids))
        headers = ['Member', 'Stock / Cycle', 'Disaster', 'Date', 'Volume Lost (kg)', 'Total Loss', 'Status']
    rows = []
    for report in reports.order_by('-date_of_occurrence', '-id'):
        if not scope.covers(report.date_of_occurrence):
            continue
        if scope.farm:
            crop = report.monitoring_record
            who, what = crop.farmer.full_name, crop.crop_type.name if crop.crop_type else 'Crop'
            label, amount = crop_disaster_logs.type_label(report), _kg(report.area_affected_ha)
        else:
            who = report.owner_fisherfolk.full_name
            what = fish_disasters.affected_stocks_label(report) or 'General (no stock)'
            label, amount = fish_disasters.disaster_type_label(report), _kg(report.volume_lost_kg)
        rows.append([who, what, label, _day_text(report.date_of_occurrence), amount, _yes_no(report.is_total_loss), report.status])
    stats = [['Reports', len(rows)], ['Active', sum(r[6] == 'Active' for r in rows)],
             ['Recovered', sum(r[6] == 'Recovered' for r in rows)], ['Total Losses', sum(r[5] == 'Yes' for r in rows)]]
    return 'Losses and Disasters', stats, [_table(headers, rows, 'No disasters or losses.')]


def _assistance(scope):
    mark_distributions_received()
    field = scope.cfg['field']
    records = [r for r in scope.cfg['assistance'].objects.filter(**{f'{field}_id__in': scope.member_ids})
               .select_related(field, 'distributed_by_organization').order_by('-date_given', '-id') if scope.covers(r.date_given)]
    rows = [[getattr(r, field).full_name, _day_text(r.date_given), assistance_label(r), ', '.join(r.source_agencies or []) or NOTHING,
             r.quantity or NOTHING, r.distributed_by_organization.name if r.distributed_by_organization else 'OMAg',
             r.get_status_display()] for r in records]
    stats = [['Entries', len(rows)], ['Received', sum(r.status == DistributionStatus.CONFIRMED for r in records)],
             ['Scheduled', sum(r.status == DistributionStatus.PENDING for r in records)]]
    headers = ['Member', 'Date Given', 'Assistance', 'Source Agency', 'Quantity', 'Given By', 'Status']
    return 'Assistance', stats, [_table(headers, rows, 'No assistance.')]


def _equipment(scope):
    lines = scope.cfg['equipment'].objects.filter(organization=scope.organization).order_by('equipment_name', 'id')
    held = [[equipment_ops.equipment_label(line), line.quantity, line.condition, _day_text(line.acquisition_date)] for line in lines]
    loans = (scope.cfg['loan'].objects.filter(equipment__organization=scope.organization, status__in=LENT)
             .select_related('equipment', 'member').order_by('-borrowed_at', '-requested_at', '-id'))
    rows, out = [], 0
    for loan in loans:
        if loan.status in equipment_ops.OUT_STATUSES:
            out += loan.quantity
        day = timezone.localtime(loan.borrowed_at or loan.requested_at).date()
        if scope.covers(day):
            returned = timezone.localtime(loan.returned_at).date() if loan.returned_at else None
            rows.append([loan.member.full_name, equipment_ops.equipment_label(loan.equipment), loan.quantity, _day_text(day),
                         _day_text(loan.due_date), _day_text(returned), loan.get_status_display()])
    stats = [['Units', sum(line.quantity for line in lines)], ['Units on loan', out]]
    return 'Equipment', stats, [
        _table(['Equipment', 'Quantity', 'Condition', 'Date Acquired'], held, 'No equipment.', title='Equipment'),
        _table(['Member', 'Equipment', 'Quantity', 'Borrowed', 'Due', 'Returned', 'Status'], rows, 'No borrowing.', title='Borrowed by Members'),
    ]


REPORTS = {'members': _members, 'records': _records, 'harvests': _harvests, 'losses': _losses, 'assistance': _assistance,
           'equipment': _equipment}


class MemberReportView(APIView):
    permission_classes = [IsAuthenticated, IsCooperative]

    def get(self, request):
        name = request.query_params.get('report', '')
        if name not in REPORTS:
            raise ValidationError({'report': [f'Use one of: {", ".join(REPORTS)}.']})
        scope = Scope(request)
        title, stats, sections = REPORTS[name](scope)
        organization = scope.organization.name
        doc = make_document(title, organization, stats, sections, heading=f'Cooperative {title} Report',
                            period=period_text(scope.frm, scope.to), detail=organization)
        doc['prepared_role'] = 'Cooperative Representative'     # the cooperative makes this one, not the office's records officer
        return respond(doc, request, f'cooperative_{name}_report')
