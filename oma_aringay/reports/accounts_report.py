"""
Registered Accounts report of the Reports page: the registered farmers and fisherfolk who have an activated account, and those who do not.

GET /api/reports/accounts/
    who         farmers | fisherfolk | both (default)
    account     activated | not_activated | all (default)
    barangay    the registered barangay (exactly)
    search      name in any order, or RSBSA number
    format      json (the page preview, default) | pdf | excel      (+ prepared_by / reviewed_by / noted_by / approved_by, each with its _role, for the PDF)

"Activated" is what Registration > Citizen Accounts lists (accounts.citizen_accounts._links): an active citizen account set up by staff, with a
password. A sign-in is "Signed in" once the person replaced the temporary password and "Waiting to sign in" before that. A registered person with no
such account is "Not activated". Read only; nothing secret is ever put in the report. Staff only, and a Focal Person gets the people of their
barangays and sector.
"""
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts import setup_window
from accounts.citizen_accounts import KINDS, _links, _sign_in_state
from accounts.permissions import IsAdminOrEvaluator
from core.barangay_scope import scoped
from core.utils import filter_people_search

from .documents import make_document, respond, text

TITLE = 'Registered Accounts'
HEADERS = ['Name', 'RSBSA No.', 'Barangay', 'Contact Number', 'Account', 'Email', 'Last Sign-in']
WHO = {'farmers': ('FARMER', 'Farmers'), 'fisherfolk': ('FISHERFOLK', 'Fisherfolk')}
ACCOUNTS = {'all': 'All', 'activated': 'Activated', 'not_activated': 'Not activated'}
DASH = '—'
ACCOUNT_TEXT = {'signed_in': 'Signed in', 'waiting': 'Waiting to sign in'}


def _given(request, name, default=''):
    return request.query_params.get(name, '').strip() or default


def _row(person, state):
    if state:
        account, email = ACCOUNT_TEXT[state['status']], state['email'] or DASH
        last = text(state['last_login'].date()) if state['last_login'] else 'Never'
    else:
        account, email, last = 'Not activated', DASH, DASH
    return [person.full_name, person.rsbsa_number or DASH, person.barangay or DASH, person.contact_number or DASH, account, email, last]


def build_document(request):
    who = _given(request, 'who', 'both')
    if who not in (*WHO, 'both'):
        raise ValidationError({'who': ['Use farmers, fisherfolk or both.']})
    account = _given(request, 'account', 'all')
    if account not in ACCOUNTS:
        raise ValidationError({'account': [f'Use one of: {", ".join(ACCOUNTS)}.']})
    barangay, search = _given(request, 'barangay'), _given(request, 'search')

    setup_window.cancel_overdue_setups()   # a setup that ran out is no longer an activated account, as on the Citizen Accounts page
    sections, counts = [], {'farmers': 0, 'fisherfolk': 0, 'activated': 0, 'not_activated': 0}
    for key in (k for k in WHO if who in (k, 'both')):
        kind, label = WHO[key]
        links = _links(kind)
        people = scoped(KINDS[kind].objects.all(), request.user)
        if barangay:
            people = people.filter(barangay=barangay)
        if search:
            people = filter_people_search(people, search, ['first_name', 'middle_name', 'last_name'], ['rsbsa_number'])
        people = people.order_by('last_name', 'first_name', 'id')
        activated_ids = set(links.values_list('record_id', flat=True))
        for wanted, heading in (('activated', 'with an activated account'), ('not_activated', 'without an activated account')):
            if account not in ('all', wanted):
                continue
            chosen = [p for p in people if (p.id in activated_ids) == (wanted == 'activated')]
            state = _sign_in_state(links, chosen) if wanted == 'activated' else {}
            rows = [_row(p, state.get(p.id)) for p in chosen]
            counts[key] += len(rows)
            counts[wanted] += len(rows)
            sections.append({'title': f'{label} {heading} ({len(rows)})', 'headers': HEADERS, 'rows': rows,
                             'empty': f'No {label.lower()} {heading} match these filters.'})

    parts = []
    if who != 'both':
        parts.append(f'Who: {WHO[who][1]}')
    if account != 'all':
        parts.append(f'Account: {ACCOUNTS[account]}')
    if barangay:
        parts.append(f'Barangay: {barangay}')
    if search:
        parts.append(f'Search: "{search}"')
    filters = ' · '.join(parts) or 'All registered farmers and fisherfolk'
    stats = [['Farmers', counts['farmers']], ['Fisherfolk', counts['fisherfolk']],
             ['Activated', counts['activated']], ['Not Activated', counts['not_activated']]]
    doc = make_document(TITLE, filters, stats, sections, heading='Registered Accounts Report', detail=filters)
    return doc, 'registered_accounts'


class RegisteredAccountsReport(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get(self, request):
        doc, stem = build_document(request)
        return respond(doc, request, stem)
