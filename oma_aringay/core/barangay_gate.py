"""Addresses that name one record ("farmers/<id>/", "farmers/parcels/<parcel_id>/crops/"): a Focal Person gets "not found" for a record outside their
barangays, for every method (open, print, change, delete).

Two tables, checked in one place (every API view, after sign-in and permission checks: core.apps wraps APIView.initial), so that no such address
can be forgotten view by view: GATES for ids in the address, and BODIES for records or barangays a change names in what it sends (refused as outside).
Lists, totals and file imports have no such field: each of those views applies core.barangay_scope itself. The tests fail when a SCOPED address
with an id is in neither GATES nor HANDLED_IN_VIEW."""
import json

from django.apps import apps
from rest_framework.exceptions import NotFound, PermissionDenied

from .barangay_scope import OUTSIDE_MESSAGE, SECTOR_MESSAGE, limit_of, scoped, sector_of
from .scope_catalog import ROUTES, route_sector

CITIZEN_ACCOUNT = 'citizen-account'   # a farmer / fisherfolk / cooperative sign-in account, by the barangay of the record it is for

_FARM_ORG = 'associations.FarmersOrganization'
_FISH_ORG = 'associations.FisherfolkOrganization'


def _organization_addresses(kind, org, member, officer, equipment, loan):
    base = f'organizations/{kind}/'
    by_org = ('<int:pk>/', '<int:pk>/distribute-assistance/', '<int:pk>/equipment-lend/', '<int:pk>/equipment-loans/', '<int:pk>/equipment/',
              '<int:pk>/equipment/import/', '<int:pk>/equipment/import/template/', '<int:pk>/member-search/', '<int:pk>/members/',
              '<int:pk>/members/import/', '<int:pk>/members/import/template/', '<int:pk>/officers/')
    gates = {base + tail: {'pk': org} for tail in by_org}
    # a member row of a cooperative: the cooperative decides (its list shows members from other barangays by name)
    for tail in ('<int:pk>/members/<int:member_id>/', '<int:pk>/members/<int:member_id>/set-main/'):
        gates[base + tail] = {'pk': org, 'member_id': member}
    gates[base + 'members/<int:member_id>/'] = {'member_id': member}
    gates[base + 'officers/<int:officer_id>/end-term/'] = {'officer_id': officer}
    for tail in ('', 'condition/', 'history/', 'lend-many/', 'lend/', 'repair/'):
        gates[base + 'equipment/<int:equip_id>/' + tail] = {'equip_id': equipment}
    for action in ('approve', 'reject', 'return'):
        gates[base + f'equipment-loans/<int:loan_id>/{action}/'] = {'loan_id': loan}
    return gates


# route (without "api/") -> {URL argument: the kind of record it names}
GATES = {
    'accounts/users/<int:id>/set-citizen-password/': {'id': CITIZEN_ACCOUNT},
    'accounts/users/<int:id>/regenerate-citizen-password/': {'id': CITIZEN_ACCOUNT},

    'farmers/<int:id>/': {'id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/machinery/': {'farmer_id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/parcels/': {'farmer_id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/parcels/bulk/': {'farmer_id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/parcels/create/': {'farmer_id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/parcels/import/': {'farmer_id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/parcels/overview/': {'farmer_id': 'farmers.Farmer'},
    'farmers/<int:farmer_id>/parcels/overview/report/': {'farmer_id': 'farmers.Farmer'},
    'farmers/parcels/<int:id>/': {'id': 'farmers.FarmParcel'},
    'farmers/parcels/<int:parcel_id>/crops/': {'parcel_id': 'farmers.FarmParcel'},
    'farmers/parcels/<int:parcel_id>/machinery/': {'parcel_id': 'farmers.FarmParcel'},
    'farmers/crops/<int:id>/': {'id': 'farmers.FarmCrop'},
    'farmers/crops/<int:id>/pcic-form/': {'id': 'farmers.FarmCrop'},
    'farmers/machinery/<int:id>/': {'id': 'farmers.FarmMachinery'},
    'farmers/farmer-machinery/<int:id>/': {'id': 'farmers.FarmerMachinery'},

    'fisheries/fisherfolk/<int:id>/': {'id': 'fisheries.Fisherfolk'},
    'fisheries/fisherfolk/<int:fisherfolk_id>/ponds/': {'fisherfolk_id': 'fisheries.Fisherfolk'},
    'fisheries/fisherfolk/<int:fisherfolk_id>/ponds/bulk/': {'fisherfolk_id': 'fisheries.Fisherfolk'},
    'fisheries/ponds/<int:pk>/': {'pk': 'fisheries.Pond'},
    'fisheries/ponds/<int:pk>/pcic-form/': {'pk': 'fisheries.Pond'},

    'production/<int:id>/': {'id': 'production.HarvestRecord'},
    'production/forced-harvest/<int:pk>/': {'pk': 'production.HarvestRecord'},
    'production/barangay-crop-summary/<int:pk>/': {'pk': 'production.BarangayCropSummary'},
    'production/barangay-crop-summary/<int:pk>/link-records/': {'pk': 'production.BarangayCropSummary'},
    'production/damage-reports/<int:pk>/': {'pk': 'production.DamageReport'},
    'production/planting/<int:pk>/': {'pk': 'production.PlantingRecord'},
    'production/remarks/<int:pk>/': {'pk': 'production.CropRemark'},
    'production/disaster-logs/<int:pk>/': {'pk': 'production.CropDisasterReport'},
    'production/disaster-logs/<int:pk>/pdf/': {'pk': 'production.CropDisasterReport'},
    'production/disasters/<int:pk>/resolve/': {'pk': 'production.CropDisasterReport'},
    'production/monitoring/<int:pk>/': {'pk': 'production.CropMonitoringRecord'},
    'production/monitoring/<int:pk>/pcic-form/': {'pk': 'production.CropMonitoringRecord'},
    **{f'production/monitoring/<int:monitoring_id>/{tail}/': {'monitoring_id': 'production.CropMonitoringRecord'}
       for tail in ('disasters', 'inputs', 'labor', 'logs', 'pest-disease', 'remarks', 'suggestions')},
    'production/monitoring/inputs/<int:pk>/': {'pk': 'production.FarmInputLog'},
    'production/monitoring/labor/<int:pk>/': {'pk': 'production.LaborOperationLog'},
    'production/monitoring/logs/<int:id>/detail/': {'id': 'production.CropActivityLog'},
    'production/monitoring/logs/<int:pk>/': {'pk': 'production.CropActivityLog'},
    'production/monitoring/pest-disease/<int:pk>/': {'pk': 'production.PestDiseaseReport'},

    **{f'fisheries/disaster-reports/<int:pk>/{tail}': {'pk': 'fisheries.FisheriesDisasterReport'} for tail in ('', 'pdf/')},
    'fisheries/disasters/<int:pk>/resolve/': {'pk': 'fisheries.FisheriesDisasterReport'},
    'fisheries/fishing-trips/<int:pk>/': {'pk': 'fisheries.FishingTripLog'},
    'fisheries/fishing-trips/<int:trip_id>/species/': {'trip_id': 'fisheries.FishingTripLog'},
    'fisheries/fishing-trips/species/<int:pk>/': {'pk': 'fisheries.TripSpeciesEntry'},
    'fisheries/force-harvest/<int:pk>/': {'pk': 'fisheries.FisheriesHarvestRecord'},
    **{f'fisheries/stocking/<int:pk>/{tail}': {'pk': 'fisheries.StockingRecord'}
       for tail in ('', 'pcic-form/', 'production-units/', 'variance-details/')},
    **{f'fisheries/stocking/<int:stocking_id>/{tail}/': {'stocking_id': 'fisheries.StockingRecord'}
       for tail in ('disasters', 'harvests', 'logs', 'suggestions')},
    'fisheries/stocking/harvests/<int:id>/detail/': {'id': 'fisheries.FisheriesHarvestRecord'},
    'fisheries/stocking/logs/<int:id>/detail/': {'id': 'fisheries.FisheriesActivityLog'},
    'fisheries/stocking/logs/<int:pk>/': {'pk': 'fisheries.FisheriesActivityLog'},

    'monitoring/aquaculture-cycles/<int:pk>/': {'pk': 'monitoring.AquacultureProductionCycle'},
    **{f'monitoring/aquaculture-cycles/<int:cycle_id>/{tail}/': {'cycle_id': 'monitoring.AquacultureProductionCycle'}
       for tail in ('feeding', 'health', 'inputs')},
    'monitoring/aquaculture-cycles/feeding/<int:pk>/': {'pk': 'monitoring.AquacultureFeedingLog'},
    'monitoring/aquaculture-cycles/health/<int:pk>/': {'pk': 'monitoring.AquacultureHealthLog'},
    'monitoring/aquaculture-inputs/<int:pk>/': {'pk': 'monitoring.FisheryInputLog'},
    'monitoring/aquaculture-units/<int:pk>/': {'pk': 'monitoring.AquacultureProductionUnit'},
    'monitoring/aquaculture-units/<int:pk>/pcic-form/': {'pk': 'monitoring.AquacultureProductionUnit'},
    'monitoring/farm-visits/<int:pk>/': {'pk': 'monitoring.FarmVisit'},
    'monitoring/fisherfolk-disasters/<int:pk>/': {'pk': 'fisheries.FisheriesDisasterReport'},

    'interventions/beneficiaries/<int:id>/detail/': {'id': 'interventions.BeneficiaryRecord'},
    'interventions/beneficiaries/adhoc/<int:id>/': {'id': 'interventions.BeneficiaryRecord'},
    'interventions/fisherfolk-beneficiaries/<int:id>/detail/': {'id': 'interventions.FisherfolkBeneficiaryRecord'},
    'interventions/fisherfolk-beneficiaries/adhoc/<int:id>/': {'id': 'interventions.FisherfolkBeneficiaryRecord'},
    'reports/farmers/<int:farmer_id>/profile/': {'farmer_id': 'farmers.Farmer'},
    'reports/fisheries/<int:fisherfolk_id>/profile/': {'fisherfolk_id': 'fisheries.Fisherfolk'},

    **_organization_addresses('farmers', _FARM_ORG, 'associations.FarmersOrganizationMember', 'associations.OrganizationOfficer',
                              'associations.FarmersOrganizationEquipment', 'associations.FarmersOrganizationEquipmentLoan'),
    **_organization_addresses('fisherfolk', _FISH_ORG, 'associations.FisherfolkOrganizationMember', 'associations.FisherfolkOrganizationOfficer',
                              'associations.FisherfolkOrganizationEquipment', 'associations.FisherfolkOrganizationEquipmentLoan'),
}

# SCOPED addresses with an id that the view itself limits (an id the table above cannot judge).
HANDLED_IN_VIEW = {
    'farmers/parcel-imports/<uuid:batch_id>/',          # only the person's own imports, like the undo addresses below
    'farmers/parcel-imports/<uuid:batch_id>/report/',
    'farmers/rsbsa-import/batches/<uuid:batch_id>/undo/',
    'imports/batches/<uuid:batch_id>/undo-plan/',
    'imports/batches/<uuid:batch_id>/undo/',
    'staff/change-requests/<int:pk>/<str:action>/',
    'interventions/confirmed-for-members/<str:org_type>/<int:pk>/',               # farmers or fisherfolk cooperative
    'interventions/confirmed-for-members/<str:org_type>/<int:pk>/assistances/',
}


BARANGAY = 'barangay'   # the field holds a barangay name

_CROP_FIELDS = {'farmer': 'farmers.Farmer', 'farm_parcel': 'farmers.FarmParcel', 'farmers_organization': _FARM_ORG}
_HARVEST_FIELDS = {'monitoring_record': 'production.CropMonitoringRecord', 'farm_parcel': 'farmers.FarmParcel'}
_SUMMARY_FIELDS = {'barangay': BARANGAY, 'causal_damage_report': 'production.DamageReport'}

_FISHER = {'fisherfolk': 'fisheries.Fisherfolk'}
_STOCKING_FIELDS = {**_FISHER, 'production_cycle': 'monitoring.AquacultureProductionCycle'}
_OF_A_STOCKING = {'stocking_record': 'fisheries.StockingRecord'}

# route -> {field of the request body: the kind of record it names}. "a[].b" is b of every entry of the list a; "[].b" when the body is the list.
BODIES = {
    'production/monitoring/': _CROP_FIELDS,
    'production/monitoring/<int:pk>/': _CROP_FIELDS,
    'production/monitoring/bulk/': {f'[].{name}': kind for name, kind in _CROP_FIELDS.items()},
    'production/create/': _HARVEST_FIELDS,
    'production/<int:id>/': _HARVEST_FIELDS,
    'production/disasters/multi/': {'crops[].monitoring_record': 'production.CropMonitoringRecord'},
    'production/forced-harvest/': {'crops[].monitoring_record': 'production.CropMonitoringRecord'},
    'production/damage-reports/': {'barangay': BARANGAY},
    'production/damage-reports/<int:pk>/': {'barangay': BARANGAY},
    'production/barangay-crop-summary/': _SUMMARY_FIELDS,
    'production/barangay-crop-summary/<int:pk>/': _SUMMARY_FIELDS,
    'production/barangay-crop-summary/<int:pk>/link-records/': {'monitoring_record_ids[]': 'production.CropMonitoringRecord'},
    'production/planting/': {'farm_parcel': 'farmers.FarmParcel'},
    'production/planting/<int:pk>/': {'farm_parcel': 'farmers.FarmParcel'},
    'production/remarks/': {'monitoring_record': 'production.CropMonitoringRecord'},
    'production/remarks/<int:pk>/': {'monitoring_record': 'production.CropMonitoringRecord'},
    'interventions/beneficiaries/adhoc/': {'farmer': 'farmers.Farmer'},
    'interventions/beneficiaries/adhoc/<int:id>/': {'farmer': 'farmers.Farmer'},
    'interventions/beneficiaries/<int:id>/detail/': {'farmer': 'farmers.Farmer'},
    'interventions/fisherfolk-beneficiaries/adhoc/': _FISHER,
    'interventions/fisherfolk-beneficiaries/adhoc/<int:id>/': _FISHER,
    'interventions/fisherfolk-beneficiaries/<int:id>/detail/': _FISHER,
    'fisheries/stocking/<int:pk>/': _STOCKING_FIELDS,
    'fisheries/stocking/<int:pk>/pcic-form/': _STOCKING_FIELDS,
    'fisheries/stocking/logs/<int:id>/detail/': _OF_A_STOCKING,
    'fisheries/stocking/harvests/<int:id>/detail/': _OF_A_STOCKING,
    'fisheries/disaster-reports/multi/': {'fisherfolk_groups[].fisherfolk': 'fisheries.Fisherfolk'},
    'fisheries/disaster-reports/stocks/': _FISHER,
    'fisheries/force-harvest/': {'cycles[].stocking_record': 'fisheries.StockingRecord'},
    'fisheries/fishing-trips/': _FISHER,
    'fisheries/fishing-trips/<int:pk>/': _FISHER,
    'monitoring/aquaculture-cycles/': _FISHER,
    'monitoring/aquaculture-cycles/<int:pk>/': _FISHER,
    'monitoring/aquaculture-cycles/bulk-start/': {'cycles[].fisherfolk': 'fisheries.Fisherfolk'},
    'monitoring/farm-visits/': {'farmer': 'farmers.Farmer'},
    'monitoring/farm-visits/<int:pk>/': {'farmer': 'farmers.Farmer'},
    'monitoring/fisherfolk-disasters/': _FISHER,
    'monitoring/fisherfolk-disasters/<int:pk>/': _FISHER,
}


# route -> {query parameter: the kind of record it names}, for reads that look one record up by a parameter instead of the address
QUERIES = {
    'production/monitoring/check-duplicate/': {'farmer': 'farmers.Farmer'},
    'fisheries/force-harvest/': {'production_cycle': 'monitoring.AquacultureProductionCycle'},
    'fisheries/force-harvest/eligible/': {'stocking_record': 'fisheries.StockingRecord', 'fisherfolk': 'fisheries.Fisherfolk'},
    'monitoring/fisherfolk-disasters/eligibility/': _FISHER,
    'reports/aquaculture-records/': _FISHER,                                      # its heading would name the person
}


def _values(data, path):
    """Every value the body holds at `path` (see BODIES). A list sent as JSON text (a form with files) is read."""
    if path.startswith('[].'):
        return [v for item in (data if isinstance(data, list) else []) for v in _values(item, path[3:])]
    if '[]' in path:
        name, rest = path.split('[]', 1)
        items = data.get(name) if hasattr(data, 'get') else None
        if isinstance(items, str):
            try:
                items = json.loads(items)
            except ValueError:
                return []
        if not isinstance(items, list):
            return []
        return [v for item in items for v in (_values(item, rest[1:]) if rest else [item])]
    value = data.get(path) if hasattr(data, 'get') else None
    return [] if value in (None, '') else [value]


def _check_body(request, route):
    fields = BODIES.get(route)
    if not fields or request.method not in ('POST', 'PUT', 'PATCH'):
        return
    user = request.user
    for path, kind in fields.items():
        values = _values(request.data, path)
        if not values:
            continue
        if kind == BARANGAY:
            if any(value not in limit_of(user) for value in values):
                raise PermissionDenied(OUTSIDE_MESSAGE)
            continue
        ids = [int(value) for value in values if str(value).isdigit()]   # anything else is for the view's own validation
        model = apps.get_model(kind)
        if ids and model._default_manager.filter(pk__in=ids).exclude(pk__in=scoped(model._default_manager.filter(pk__in=ids), user).values('pk')).exists():
            raise PermissionDenied(OUTSIDE_MESSAGE)


def _citizen_account_visible(user, account_id):
    from accounts.models import UserLinkedRecord
    from associations.models import FarmersOrganization, FisherfolkOrganization
    from farmers.models import Farmer
    from fisheries.models import Fisherfolk

    kinds = {'FARMER': Farmer, 'FISHERFOLK': Fisherfolk, 'FARMERS_ORG': FarmersOrganization, 'FISHERFOLK_ORG': FisherfolkOrganization}
    links = UserLinkedRecord.objects.filter(user_id=account_id, is_active=True)
    return any(scoped(kinds[link.record_type].objects.filter(pk=link.record_id), user).exists() for link in links)


def check(request, kwargs):
    """Raise NotFound when the address names a record outside the signed-in Focal Person's barangays."""
    user = getattr(request, 'user', None)
    if limit_of(user) is None:
        return
    match = getattr(request, 'resolver_match', None)
    if match is None:
        return
    route = match.route[4:] if match.route.startswith('api/') else match.route
    sector = sector_of(user)
    if sector and ROUTES.get(route) == 'SCOPED' and route_sector(route) not in (sector, 'ANY'):
        raise PermissionDenied(SECTOR_MESSAGE)
    for argument, kind in GATES.get(route, {}).items():
        if argument not in kwargs:
            continue
        if kind == CITIZEN_ACCOUNT:
            visible = _citizen_account_visible(user, kwargs[argument])
        else:
            visible = scoped(apps.get_model(kind)._default_manager.filter(pk=kwargs[argument]), user).exists()
        if not visible:
            raise NotFound()
    for parameter, kind in QUERIES.get(route, {}).items():
        value = request.query_params.get(parameter)
        model = apps.get_model(kind)
        if value and value.isdigit() and model._default_manager.filter(pk=value).exists() and not scoped(model._default_manager.filter(pk=value), user).exists():
            raise PermissionDenied(OUTSIDE_MESSAGE)
    _check_body(request, route)


def install():
    """Run the check on every API view, after DRF has signed the caller in and checked permissions."""
    from rest_framework.views import APIView

    if getattr(APIView.initial, 'checks_barangays', False):
        return
    original = APIView.initial

    def initial(self, request, *args, **kwargs):
        original(self, request, *args, **kwargs)
        check(request, kwargs)

    initial.checks_barangays = True
    APIView.initial = initial
