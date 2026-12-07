"""Addresses that name one record ("farmers/<id>/", "farmers/parcels/<parcel_id>/crops/"): a Focal Person gets "not found" for a record outside their
barangays, for every method (open, print, change, delete).

One table, checked in one place (every API view, after sign-in and permission checks: core.apps wraps APIView.initial), so that no such address
can be forgotten view by view. Lists, totals, new records and imports have no id in the address: each of those views applies
core.barangay_scope itself. The tests fail when a SCOPED address with an id is in neither table here."""
from django.apps import apps
from rest_framework.exceptions import NotFound

from .barangay_scope import limit_of, scoped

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

    **_organization_addresses('farmers', _FARM_ORG, 'associations.FarmersOrganizationMember', 'associations.OrganizationOfficer',
                              'associations.FarmersOrganizationEquipment', 'associations.FarmersOrganizationEquipmentLoan'),
    **_organization_addresses('fisherfolk', _FISH_ORG, 'associations.FisherfolkOrganizationMember', 'associations.FisherfolkOrganizationOfficer',
                              'associations.FisherfolkOrganizationEquipment', 'associations.FisherfolkOrganizationEquipmentLoan'),
}

# SCOPED addresses with an id that the view itself limits (an id the table above cannot judge).
HANDLED_IN_VIEW = {
    'farmers/rsbsa-import/batches/<uuid:batch_id>/undo/',
    'imports/batches/<uuid:batch_id>/undo-plan/',
    'imports/batches/<uuid:batch_id>/undo/',
    'staff/change-requests/<int:pk>/<str:action>/',
}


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
    for argument, kind in GATES.get(route, {}).items():
        if argument not in kwargs:
            continue
        if kind == CITIZEN_ACCOUNT:
            visible = _citizen_account_visible(user, kwargs[argument])
        else:
            visible = scoped(apps.get_model(kind)._default_manager.filter(pk=kwargs[argument]), user).exists()
        if not visible:
            raise NotFound()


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
