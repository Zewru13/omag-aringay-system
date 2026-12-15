"""Registration > Citizen Accounts: the farmers and fisherfolk who already have an activated account.

"Activated" means set up by staff and still usable: an active citizen account with a password. A shell created at registration that nobody has run
through Set Up Account, and a setup that ran out before the first sign-in, are not activated. Read only, and nothing secret is ever answered."""
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import UNUSABLE_PASSWORD_PREFIX
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from associations.models import FarmersOrganization, FisherfolkOrganization
from core.barangay_scope import scoped
from core.utils import build_text_search_q, filter_people_search
from farmers.models import Farmer
from fisheries.models import Fisherfolk

from . import setup_window
from .models import UserLinkedRecord
from .permissions import IsAdminOrEvaluator

User = get_user_model()
KINDS = {'FARMER': Farmer, 'FISHERFOLK': Fisherfolk}
PAGE_SIZE = 20


def _page_of(queryset, params):
    """(page number, how many in all, the rows of that page)."""
    try:
        page = max(1, int(params.get('page', 1)))
    except ValueError:
        page = 1
    return page, queryset.count(), list(queryset[(page - 1) * PAGE_SIZE: page * PAGE_SIZE])


def _sign_in_state(links, shown):
    """{record id: the facts of its account} for the rows shown."""
    state = {}
    for link in links.filter(record_id__in=[row.id for row in shown]).select_related('user'):
        user = link.user
        waiting = user.must_change_password
        state[link.record_id] = {
            'account_id': user.id, 'email': user.email or '', 'status': 'waiting' if waiting else 'signed_in',
            'last_login': user.last_login, 'sign_in_by': user.temp_password_expires_at if waiting else None,
        }
    return state


def _by_status(links, status):
    if status == 'waiting':
        return links.filter(user__must_change_password=True)
    if status == 'signed_in':
        return links.filter(user__must_change_password=False)
    return links


def _links(kind):
    """The account links of activated citizens of this kind."""
    return (UserLinkedRecord.objects.filter(record_type=kind, is_active=True, user__role=User.Roles.CITIZEN, user__is_active=True)
            .exclude(user__password__startswith=UNUSABLE_PASSWORD_PREFIX))


class CitizenAccountListView(APIView):
    """GET ?type=FARMER|FISHERFOLK&search=&barangay=&status=waiting|signed_in&page= -> {count, page, page_size, totals, results}.
    `waiting`: given a temporary password and not yet replaced it with their own (`sign_in_by` is its deadline)."""
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get(self, request):
        setup_window.cancel_overdue_setups()
        params = request.query_params
        kind = params.get('type') if params.get('type') in KINDS else 'FARMER'
        model = KINDS[kind]
        links = _by_status(_links(kind), params.get('status'))

        people = scoped(model.objects.filter(id__in=links.values('record_id')), request.user)
        if params.get('barangay'):
            people = people.filter(barangay=params['barangay'])
        search = (params.get('search') or '').strip()
        if search:
            by_person = filter_people_search(people, search, ['first_name', 'middle_name', 'last_name'], ['rsbsa_number'])
            by_email = people.filter(id__in=links.filter(user__email__icontains=search).values('record_id'))
            people = people.filter(pk__in=by_person.values('pk')) | people.filter(pk__in=by_email.values('pk'))
        people = people.order_by('last_name', 'first_name', 'id')

        page, count, shown = _page_of(people, params)
        state = _sign_in_state(links, shown)
        results = [{
            'record_id': person.id, 'record_type': kind, 'name': person.full_name, 'rsbsa_number': person.rsbsa_number or '',
            'barangay': person.barangay, **state[person.id],
        } for person in shown if person.id in state]
        totals = {k: scoped(m.objects.filter(id__in=_links(k).values('record_id')), request.user).count() for k, m in KINDS.items()}
        return Response({'count': count, 'page': page, 'page_size': PAGE_SIZE, 'totals': totals, 'results': results})


COOPERATIVE_KINDS = {'FARMERS_ORG': FarmersOrganization, 'FISHERFOLK_ORG': FisherfolkOrganization}


class CooperativeAccountListView(APIView):
    """Cooperatives > Cooperative Accounts. GET ?type=FARMERS_ORG|FISHERFOLK_ORG&search=&barangay=&status=waiting|signed_in&page= ->
    {count, page, page_size, totals, results}: the cooperatives with an activated account, by name. Read only; a Focal Person sees those
    registered in their barangays."""
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get(self, request):
        setup_window.cancel_overdue_setups()
        params = request.query_params
        kind = params.get('type') if params.get('type') in COOPERATIVE_KINDS else 'FARMERS_ORG'
        model = COOPERATIVE_KINDS[kind]
        links = _by_status(_links(kind), params.get('status'))

        cooperatives = scoped(model.objects.filter(id__in=links.values('record_id')), request.user)
        if params.get('barangay'):
            cooperatives = cooperatives.filter(barangay=params['barangay'])
        search = (params.get('search') or '').strip()
        if search:
            by_record = cooperatives.filter(build_text_search_q(search, ['name', 'registration_number', 'contact_person']))
            by_email = cooperatives.filter(id__in=links.filter(user__email__icontains=search).values('record_id'))
            cooperatives = cooperatives.filter(pk__in=by_record.values('pk')) | cooperatives.filter(pk__in=by_email.values('pk'))

        page, count, shown = _page_of(cooperatives.order_by('name', 'id'), params)
        state = _sign_in_state(links, shown)
        results = [{
            'record_id': row.id, 'record_type': kind, 'name': row.name, 'registration_number': row.registration_number or '',
            'barangay': row.barangay, **state[row.id],
        } for row in shown if row.id in state]
        totals = {k: scoped(m.objects.filter(id__in=_links(k).values('record_id')), request.user).count() for k, m in COOPERATIVE_KINDS.items()}
        return Response({'count': count, 'page': page, 'page_size': PAGE_SIZE, 'totals': totals, 'results': results})


class MyBarangaysView(APIView):
    """Barangay Management: GET -> {sectors, barangays: [{name, <count>...}]}, one row per barangay the person looks after (every barangay
    for the Admin), counting only their sector: registered people and cooperatives, and activated accounts. Read only."""
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    COUNTS = {
        'FARMERS': (('farmers', Farmer, None), ('farmers_cooperatives', FarmersOrganization, None),
                    ('farmer_accounts', Farmer, 'FARMER'), ('farmers_cooperative_accounts', FarmersOrganization, 'FARMERS_ORG')),
        'FISHERFOLK': (('fisherfolk', Fisherfolk, None), ('fisherfolk_cooperatives', FisherfolkOrganization, None),
                       ('fisherfolk_accounts', Fisherfolk, 'FISHERFOLK'), ('fisherfolk_cooperative_accounts', FisherfolkOrganization, 'FISHERFOLK_ORG')),
    }

    def get(self, request):
        from django.db.models import Count

        from core.barangay_scope import NO_SECTOR, limit_of, sector_of
        from core.constants import BARANGAY_CHOICES

        limit = limit_of(request.user)
        names = [name for name, _ in BARANGAY_CHOICES if limit is None or name in limit]
        mine = sector_of(request.user)
        sectors = [] if mine == NO_SECTOR else ([mine] if mine else ['FARMERS', 'FISHERFOLK'])
        rows = {name: {'name': name} for name in names}
        for sector in sectors:
            for key, model, account_kind in self.COUNTS[sector]:
                records = model.objects.all()
                if account_kind:
                    records = records.filter(id__in=_links(account_kind).values('record_id'))
                counted = dict(scoped(records, request.user).values_list('barangay').annotate(n=Count('id')))
                for name in names:
                    rows[name][key] = counted.get(name, 0)
        return Response({'sectors': sectors, 'barangays': list(rows.values())})
