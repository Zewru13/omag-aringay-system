"""The sector limit: a Focal Person who monitors only Farmers, or only Fisherfolk, gets nothing of the other sector - not listed, found,
counted, exported, created or imported - inside their own barangays. A Focal Person with no sector assigned yet gets nothing of either sector
(never "Both"). "Both" works with both; the Admin and citizens are not limited by sector.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import re

from django.apps import apps
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from core.barangay_scope import PATHS, SECTOR_OF, scoped, sector_of
from core.models import Notification
from core.scope_catalog import ROUTES, route_sector
from core.test_focal_scope_sweep import QUERIES, TIMED, addresses, everything
from core.test_support_scope import INSIDE, user
from reports.test_focal_scope import readable

MESSAGE = 'That is outside your assigned sector.'
NO_SECTOR_MESSAGE = 'No sector is assigned to your account yet. Ask the Admin to assign one.'
# What the records of each sector made by everything(barangay, 'More') are called; none may reach a person of the other sector.
FARM_WORDS = ('MoreFarmer', 'More Farm Cooperative', 'More Variety', 'More Tractor', 'More Crop', 'More Greens', 'More weeding', 'More Storm')
FISH_WORDS = ('MoreFisher', 'More Fish Cooperative', 'More Pond', 'More Boat', 'More Open', 'More Done', 'More Ground', 'More Cleaning', 'More nets')


def focal(name, sector, barangays=(INSIDE,)):
    account = user(f'sector-{name}', 'EVALUATOR', list(barangays))
    account.monitoring_sector = sector
    account.save(update_fields=['monitoring_sector'])
    return account


def people():
    return {s: focal(s.lower() or 'unset', s) for s in ('FARMERS', 'FISHERFOLK', 'BOTH', '')}


@override_settings(FOCAL_SCOPE_ENABLED=True)
class RecordTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.people = people()
        cls.records = everything(INSIDE, 'Inside')
        cls.admin = user('sector-admin', 'ADMIN')

    def test_every_record_kind_has_a_sector(self):
        self.assertEqual(sorted(SECTOR_OF), sorted(PATHS))
        self.assertEqual(set(SECTOR_OF.values()), {'FARMERS', 'FISHERFOLK'})
        for label, sector in SECTOR_OF.items():
            if re.search('Fisher|Fishing|Fishery|Aquaculture|Stocking|Pond|TripSpecies', label):
                self.assertEqual(sector, 'FISHERFOLK', label)

    def test_who_is_limited_by_sector(self):
        self.assertEqual([sector_of(self.people[s]) for s in ('FARMERS', 'FISHERFOLK', 'BOTH', '')], ['FARMERS', 'FISHERFOLK', None, 'NONE'])
        self.assertIsNone(sector_of(self.admin))
        with override_settings(FOCAL_SCOPE_ENABLED=False):
            self.assertIsNone(sector_of(self.people['FARMERS']))

    def test_one_sector_sees_nothing_of_the_other(self):
        seen = {'FARMERS': 0, 'FISHERFOLK': 0}
        for label in PATHS:
            model = apps.get_model(label)
            everyone = scoped(model._default_manager.all(), self.people['BOTH']).count()
            self.assertEqual(scoped(model._default_manager.all(), self.people['']).count(), 0, f'{label} for a person with no sector')
            for sector in ('FARMERS', 'FISHERFOLK'):
                count = scoped(model._default_manager.all(), self.people[sector]).count()
                self.assertEqual(count, everyone if SECTOR_OF[label] == sector else 0, f'{label} for {sector}')
                seen[sector] += count
        self.assertTrue(seen['FARMERS'] and seen['FISHERFOLK'], seen)


class CatalogTests(SimpleTestCase):
    def test_every_limited_address_has_a_sector(self):
        unknown = [r for r, kind in ROUTES.items() if kind == 'SCOPED' and route_sector(r) not in ('FARMERS', 'FISHERFOLK', 'ANY')]
        self.assertEqual(unknown, [])


@override_settings(FOCAL_SCOPE_ENABLED=True)
class AddressTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.people = people()

    def visit(self, sector, route, method):
        self.client.force_authenticate(self.people[sector])
        url = '/api/' + re.sub(r'<uuid:[^>]+>', '00000000-0000-0000-0000-000000000000', re.sub(r'<str:org_type>', 'farmers', re.sub(r'<str:action>', 'approve', re.sub(r'<int:[^>]+>', '999999', route))))
        response = getattr(self.client, method)(url, {} if method == 'post' else None, format='json' if method == 'post' else None)
        return response.status_code, getattr(response, 'data', None)

    def refused(self, sector, route, method):
        status, data = self.visit(sector, route, method)
        return status == 403 and isinstance(data, dict) and str(data.get('detail')) == MESSAGE

    def test_each_sector_is_refused_the_other_sectors_addresses(self):
        wrong = []
        for route, kind in ROUTES.items():
            if kind != 'SCOPED':
                continue
            of = route_sector(route)
            for sector in ('FARMERS', 'FISHERFOLK'):
                for method in ('get', 'post'):     # post also covers creating and importing
                    expected = of not in (sector, 'ANY')
                    if self.refused(sector, route, method) != expected:
                        wrong.append((sector, method, route))
        self.assertEqual(wrong, [])

    def test_no_sector_is_refused_both_sectors_addresses(self):
        wrong = []
        for route, kind in ROUTES.items():
            if kind != 'SCOPED':
                continue
            of = route_sector(route)
            for method in ('get', 'post'):
                status, data = self.visit('', route, method)
                refused = status == 403 and isinstance(data, dict) and str(data.get('detail')) == NO_SECTOR_MESSAGE
                if refused != (of != 'ANY'):
                    wrong.append((method, route, status))
        self.assertEqual(wrong, [])


@override_settings(FOCAL_SCOPE_ENABLED=True)
class SharedPageTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.people = people()
        cls.records = everything(INSIDE, 'More')

    def shown(self, sector):
        """Every word of the sample records found on any page this person can open."""
        self.client.force_authenticate(self.people[sector])
        found = {}
        for route in addresses('SCOPED', 'SHARED', 'OWN'):
            if route in TIMED:
                continue
            query = QUERIES.get(route)
            queries = [query] if query else ['']
            if route in ('reports/registered/', 'reports/organization-assistance/'):
                queries = ['kind=farmers', 'kind=fisherfolk']
            for q in queries:
                response = self.client.get(f'/api/{route}' + (f'?{q}' if q else ''))
                if response.status_code < 400:
                    text = readable(response)
                    found.update({word: route for word in FARM_WORDS + FISH_WORDS if word in text})
        return found

    def test_no_page_shows_the_other_sector(self):
        farm, fish = self.shown('FARMERS'), self.shown('FISHERFOLK')
        self.assertEqual({w: r for w, r in farm.items() if w in FISH_WORDS}, {})
        self.assertEqual({w: r for w, r in fish.items() if w in FARM_WORDS}, {})
        # and each still sees their own, so the check above means something
        self.assertIn('MoreFarmer', farm)
        self.assertIn('MoreFisher', fish)

    def test_the_dashboard_counts_only_their_sector(self):
        self.client.force_authenticate(self.people['FISHERFOLK'])
        data = self.client.get('/api/production/dashboard/activity-status/').json()
        self.assertEqual((data['sectors']['crop']['registered'], data['sectors']['fisheries']['registered']), (0, 1))
        self.client.force_authenticate(self.people[''])
        data = self.client.get('/api/production/dashboard/activity-status/').json()
        self.assertEqual((data['sectors']['crop']['registered'], data['sectors']['fisheries']['registered']), (0, 0))

    def test_no_page_shows_anything_to_a_person_with_no_sector(self):
        self.assertEqual(self.shown(''), {})

    def test_the_signed_in_account_reports_its_limit(self):
        def limit(account):
            self.client.force_authenticate(account)
            return self.client.get('/api/accounts/me/').json()['sector_limit']

        self.assertEqual([limit(self.people[s]) for s in ('FARMERS', 'FISHERFOLK', 'BOTH', '')], ['FARMERS', 'FISHERFOLK', None, 'NONE'])

    def test_notices_about_the_other_sector_are_not_shown(self):
        records, account = self.records, self.people['FISHERFOLK']
        for record_type, record in (('FARMER', records['farmer']), ('FISHERFOLK', records['fisher'])):
            Notification.objects.create(recipient=account, verb=f'note about a {record_type}', record_type=record_type, record_id=record.id)
        self.client.force_authenticate(account)
        text = readable(self.client.get('/api/notifications/'))
        self.assertIn('note about a FISHERFOLK', text)
        self.assertNotIn('note about a FARMER', text)


@override_settings(FOCAL_SCOPE_ENABLED=True)
class RegistryImportTests(APITestCase):
    """The registry import is one address for both sectors, so it is judged row by row."""

    @classmethod
    def setUpTestData(cls):
        cls.people = people()

    def test_rows_of_the_other_sector_are_refused(self):
        from farmers.models import Farmer
        from farmers.test_no_dual_registration import COMMIT, PREVIEW, registry_row, workbook
        rows = [registry_row('01-033-02-019-956001'), registry_row('01-033-02-019-956002', farmer='NO', fisherfolk='YES')]
        for row in rows:
            row[6] = INSIDE.upper()
        self.client.force_authenticate(self.people['FISHERFOLK'])
        response = self.client.post(PREVIEW, {'file': workbook(rows)}, format='multipart')
        self.assertEqual(response.status_code, 200, response.content)
        preview = response.json()['rows']
        self.assertEqual([(r['status'], r['hold_back_reason']) for r in preview],
                         [('invalid', 'outside_your_sector'), ('unmatched', None)])
        # the commit checks again: a hand-made farmer row saves nothing
        before = Farmer.objects.count()
        forged = [{'row_number': 1, 'status': 'unmatched', 'classification': 'IMPORT-FARMER', 'rsbsa_number': '01-033-02-019-956003',
                   'matched_record_type': None, 'matched_record_id': None,
                   'incoming_values': {'first_name': 'Sneak', 'last_name': 'In', 'barangay': INSIDE, 'birthdate': '1980-01-01', 'gender': 'Male'},
                   'current_values': {}}]
        self.assertEqual(self.client.post(COMMIT, {'rows': forged}, format='json').status_code, 400)
        self.assertEqual(Farmer.objects.count(), before)
