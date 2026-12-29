"""A cooperative working on one member's crops or ponds.

The request names the member (header X-Acting-Member: the farmer or fisherfolk id). Then, for that request only, the cooperative's account is
read as linked to that member (accounts.User.get_active_link), so every farmer / fisherfolk rule and query applies to the member's records and to
nothing else. request.user stays the cooperative: what is recorded says the cooperative did it, and so does the Audit Log. After a change, the
member's own account is told.

It is honoured only for a cooperative account, a CURRENT member of its own kind (associations.member_logging), and an address and method listed
in ALLOWED. Every other address is refused when a member is named, so a new one is closed to acting until it is added here on purpose. The
cooperative's own account pages (OWN) ignore the header.

Installed on every API view by associations.apps: after sign-in and before the permission checks."""
import logging
from types import SimpleNamespace

from rest_framework.exceptions import PermissionDenied

from .member_logging import is_cooperative_for, loggable_member_ids

logger = logging.getLogger(__name__)

HEADER = 'HTTP_X_ACTING_MEMBER'
NOT_ALLOWED = 'That cannot be done for a member.'
NOT_A_MEMBER = 'That is not a current member of your organization.'
READS = ('GET', 'HEAD', 'OPTIONS')

# The cooperative's own account: these run as the cooperative even while it is working for a member.
OWN = (
    'accounts/me/', 'accounts/logout/', 'accounts/token/refresh/', 'notifications/', 'notifications/<int:pk>/read/', 'notifications/read-all/',
    'organizations/member-records/',   # the member's name and list, asked from inside the member's screens
)

# What a farmer's and a fisherfolk's screens call: address -> the methods. Addresses are the ones of core.scope_catalog.
_FARM = {
    'farmers/me/parcels/': 'GET',
    'production/monitoring/': 'GET',
    'production/monitoring/<int:pk>/': 'GET',
    'production/monitoring/<int:pk>/pcic-form/': 'GET',
    'production/monitoring/<int:monitoring_id>/suggestions/': 'GET',
    'production/monitoring/<int:monitoring_id>/logs/': 'GET,POST',
    'production/monitoring/<int:monitoring_id>/logs/catch-up/': 'POST',
    'production/monitoring/logs/<int:id>/detail/': 'GET,PATCH',
    'production/monitoring/<int:monitoring_id>/disasters/': 'GET,POST',
    'production/monitoring/bulk-logs/': 'POST',
    'production/create/': 'POST',
    'production/<int:id>/': 'GET,PATCH',
    'production/forced-harvest/': 'POST',
    'production/forced-harvest/<int:pk>/': 'GET',
    'production/disasters/multi/': 'POST',
    'production/disaster-logs/': 'GET',
    'production/disaster-logs/<int:pk>/': 'GET',
    'production/disaster-logs/<int:pk>/pdf/': 'GET',
    'production/yield-analysis/': 'GET',
    'reports/farmer-crop-history/': 'GET',
    'production/crop-types/': 'GET',
    'production/crop-types/<int:crop_type_id>/stages/': 'GET',
    'production/input-types/': 'GET',
    'production/activity-types/': 'GET',
}
_FISH = {
    'fisheries/fisherfolk/': 'GET',
    'fisheries/fisherfolk/<int:fisherfolk_id>/ponds/': 'GET',
    'organizations/fisherfolk/': 'GET',
    'fisheries/stocking/': 'GET',
    'fisheries/stocking/form-options/': 'GET',
    'fisheries/stocking/filter-options/': 'GET',
    'fisheries/stocking/history/': 'GET',
    'fisheries/stocking/<int:pk>/': 'GET,PUT,PATCH',
    'fisheries/stocking/<int:pk>/pcic-form/': 'GET,POST',
    'fisheries/stocking/<int:stocking_id>/logs/': 'GET,POST',
    'fisheries/stocking/logs/<int:id>/detail/': 'GET,PATCH',
    'fisheries/stocking/<int:stocking_id>/disasters/': 'GET,POST',
    'fisheries/stocking/<int:stocking_id>/harvests/': 'GET,POST',
    'fisheries/stocking/harvests/<int:id>/detail/': 'GET,PATCH',
    'fisheries/stocking/<int:stocking_id>/suggestions/': 'GET',
    'fisheries/stocking/<int:pk>/variance-details/': 'GET',
    'fisheries/stocking/<int:pk>/production-units/': 'GET',
    'fisheries/disaster-reports/': 'GET',
    'fisheries/disaster-reports/stocks/': 'POST',
    'fisheries/disaster-reports/<int:pk>/': 'GET',
    'fisheries/disaster-reports/<int:pk>/pdf/': 'GET',
    'fisheries/force-harvest/': 'GET,POST',
    'fisheries/force-harvest/eligible/': 'GET',
    'fisheries/force-harvest/<int:pk>/': 'GET',
    'fisheries/yield-analysis/': 'GET',
    'fisheries/yield-analysis/summary/': 'GET',
    'reports/fisheries-yield-analysis/': 'GET',
    'monitoring/aquaculture-cycles/': 'GET,POST',
    'monitoring/aquaculture-cycles/estimate-harvest/': 'GET',
    'monitoring/aquaculture-cycles/stocking-check/': 'POST',
    'monitoring/aquaculture-cycles/<int:cycle_id>/feeding-recommendation/': 'GET',
    'monitoring/aquaculture-cycles/<int:pk>/': 'GET,PATCH',
    'monitoring/aquaculture-cycles/<int:cycle_id>/feeding/': 'GET,POST',
    'monitoring/aquaculture-cycles/feeding/<int:pk>/': 'DELETE',
    'monitoring/aquaculture-cycles/<int:cycle_id>/health/': 'GET,POST',
    'monitoring/aquaculture-cycles/health/<int:pk>/': 'DELETE',
    'monitoring/aquaculture-units/<int:pk>/': 'GET,PATCH',
    'monitoring/aquaculture-units/<int:pk>/pcic-form/': 'GET,POST,DELETE',
    'monitoring/aquaculture-cycles/bulk-feeding/': 'POST',
    'monitoring/aquaculture-cycles/bulk-health/': 'POST',
    'monitoring/fisherfolk-disasters/': 'GET,POST',
    'monitoring/fisherfolk-disasters/eligibility/': 'GET',
    'monitoring/fisherfolk-disasters/<int:pk>/': 'GET,PATCH',
    'fisheries/species/': 'GET',
    'fisheries/species/<int:species_id>/stages/': 'GET',
    'fisheries/feed-types/': 'GET',
    'fisheries/disease-types/': 'GET',
    'fisheries/fingerling-sources/': 'GET',
}
# Edit locks, taken on the member's record before editing it (core.views checks that the record is theirs), and the dropdown lists.
_BOTH = {
    'locks/acquire/': 'POST',
    'locks/heartbeat/': 'POST',
    'locks/release/': 'POST',
    'locks/status/': 'GET',
    'remembered-choices/<str:kind>/': 'GET',   # the names added to a dropdown
    'reports/harvest-record/': 'GET',          # the report of the member's own harvest
}


def _table():
    allowed = {}
    for addresses, kinds in ((_FARM, ('FARMER',)), (_FISH, ('FISHERFOLK',)), (_BOTH, ('FARMER', 'FISHERFOLK'))):
        for route, methods in addresses.items():
            for method in methods.split(','):
                allowed.setdefault(route, {})[method] = kinds
    return allowed


ALLOWED = _table()   # address -> {method: the kinds of member it may be done for}

# How the member is told what was done: (part of the address, words). The first match; anything else is "updated your records".
_DONE = (
    ('forced-harvest', 'recorded a forced harvest'), ('force-harvest', 'recorded a force harvest'),
    ('disaster', 'reported a disaster'),
    ('harvests', 'recorded a harvest'), ('production/create', 'recorded a harvest'),
    ('logs', 'logged an activity'), ('feeding', 'logged a feeding'), ('health', 'logged a health check'),
    ('pcic', 'updated crop insurance details'), ('aquaculture-cycles/', 'started or changed a production cycle'),
)


def _route(request):
    match = getattr(request, 'resolver_match', None)
    if match is None:
        return ''
    return match.route[4:] if match.route.startswith('api/') else match.route


def begin(request):
    """Honour the header, or refuse it. Nothing happens without one."""
    raw = request.META.get(HEADER)
    user = request.user
    if raw is None or not getattr(user, 'is_authenticated', False):   # not signed in: the permission check answers
        return
    route = _route(request)
    if route in OWN:
        return
    kind = next((k for k in ('FARMER', 'FISHERFOLK') if is_cooperative_for(user, k)), None)
    method = 'GET' if request.method in READS else request.method
    if kind is None or kind not in ALLOWED.get(route, {}).get(method, ()):
        raise PermissionDenied(NOT_ALLOWED)
    member_id = int(raw) if raw.isdigit() else None
    if member_id is None or member_id not in loggable_member_ids(user, kind):
        raise PermissionDenied(NOT_A_MEMBER)
    name = user.get_linked_record().name   # read before the account is seen as the member
    user._acting_link = SimpleNamespace(record_type=kind, record_id=member_id, is_active=True, pk=None)
    request.acting = SimpleNamespace(user=user, kind=kind, member_id=member_id, cooperative=name, route=route)


def finish(request, response):
    """The request is over: the account is the cooperative's again, and a change is told to the member."""
    acting = getattr(request, 'acting', None)
    if acting is None:
        return
    acting.user._acting_link = None
    request.acting = None
    if request.method not in READS and response.status_code < 300 and not acting.route.startswith('locks/'):
        _tell_member(acting)


def _tell_member(acting):
    from core.notifications import notify_user, resolve_owner_user
    try:
        farm = acting.kind == 'FARMER'
        owner = resolve_owner_user(**{'farmer_id' if farm else 'fisherfolk_id': acting.member_id})
        done = next((words for part, words in _DONE if part in acting.route), 'updated your records')
        notify_user(recipient=owner, actor=acting.user, verb=f"{done} on your {'crops' if farm else 'ponds and cages'}",
                    record_type='crop' if farm else 'stocking', record_id=None, record_label=acting.cooperative[:255])
    except Exception:
        logger.exception('Telling a member what their organization did failed (non-fatal): %s %s', acting.kind, acting.member_id)


def install():
    """Run begin() after DRF has signed the caller in and before it checks permissions, and finish() on the way out."""
    from rest_framework.views import APIView

    if getattr(APIView.perform_authentication, 'acts_for_members', False):
        return
    authenticate, finalize = APIView.perform_authentication, APIView.finalize_response

    def perform_authentication(self, request):
        authenticate(self, request)
        begin(request)

    def finalize_response(self, request, response, *args, **kwargs):
        response = finalize(self, request, response, *args, **kwargs)
        finish(request, response)
        return response

    perform_authentication.acts_for_members = True
    APIView.perform_authentication = perform_authentication
    APIView.finalize_response = finalize_response
