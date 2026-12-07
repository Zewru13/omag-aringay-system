"""Registration > Citizen Accounts: the farmers and fisherfolk who already have an activated account.

"Activated" means set up by staff and still usable: an active citizen account with a password. A shell created at registration that nobody has run
through Set Up Account, and a setup that ran out before the first sign-in, are not activated. Read only, and nothing secret is ever answered."""
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import UNUSABLE_PASSWORD_PREFIX
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.barangay_scope import scoped
from core.utils import filter_people_search
from farmers.models import Farmer
from fisheries.models import Fisherfolk

from . import setup_window
from .models import UserLinkedRecord
from .permissions import IsAdminOrEvaluator

User = get_user_model()
KINDS = {'FARMER': Farmer, 'FISHERFOLK': Fisherfolk}
PAGE_SIZE = 20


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
        links = _links(kind)
        if params.get('status') == 'waiting':
            links = links.filter(user__must_change_password=True)
        elif params.get('status') == 'signed_in':
            links = links.filter(user__must_change_password=False)

        people = scoped(model.objects.filter(id__in=links.values('record_id')), request.user)
        if params.get('barangay'):
            people = people.filter(barangay=params['barangay'])
        search = (params.get('search') or '').strip()
        if search:
            by_person = filter_people_search(people, search, ['first_name', 'middle_name', 'last_name'], ['rsbsa_number'])
            by_email = people.filter(id__in=links.filter(user__email__icontains=search).values('record_id'))
            people = people.filter(pk__in=by_person.values('pk')) | people.filter(pk__in=by_email.values('pk'))
        people = people.order_by('last_name', 'first_name', 'id')

        try:
            page = max(1, int(params.get('page', 1)))
        except ValueError:
            page = 1
        count = people.count()
        shown = list(people[(page - 1) * PAGE_SIZE: page * PAGE_SIZE])
        accounts = {link.record_id: link.user for link in links.filter(record_id__in=[p.id for p in shown]).select_related('user')}

        results = []
        for person in shown:
            user = accounts.get(person.id)
            if user is None:
                continue
            waiting = user.must_change_password
            results.append({
                'account_id': user.id,
                'record_id': person.id,
                'record_type': kind,
                'name': person.full_name,
                'rsbsa_number': person.rsbsa_number or '',
                'barangay': person.barangay,
                'email': user.email or '',
                'status': 'waiting' if waiting else 'signed_in',
                'last_login': user.last_login,
                'sign_in_by': user.temp_password_expires_at if waiting else None,
            })
        totals = {k: scoped(m.objects.filter(id__in=_links(k).values('record_id')), request.user).count() for k, m in KINDS.items()}
        return Response({'count': count, 'page': page, 'page_size': PAGE_SIZE, 'totals': totals, 'results': results})
