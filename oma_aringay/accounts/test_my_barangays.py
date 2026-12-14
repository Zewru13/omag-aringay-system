"""GET /api/accounts/my-barangays/: Barangay Management's counts, one row per barangay the person looks after, for their sector only.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from django.test import override_settings
from rest_framework.test import APITestCase

from core.constants import BARANGAY_CHOICES
from core.test_support_scope import INSIDE, OUTSIDE, citizen, side, user

URL = '/api/accounts/my-barangays/'
FARM = ('farmers', 'farmers_cooperatives', 'farmer_accounts', 'farmers_cooperative_accounts')
FISH = ('fisherfolk', 'fisherfolk_cooperatives', 'fisherfolk_accounts', 'fisherfolk_cooperative_accounts')


def focal(name, sector, barangays=(INSIDE,)):
    account = user(f'mb-{name}', 'EVALUATOR', list(barangays))
    account.monitoring_sector = sector
    account.save(update_fields=['monitoring_sector'])
    return account


@override_settings(FOCAL_SCOPE_ENABLED=True)
class MyBarangaysTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.inside, cls.outside = side(INSIDE, 'In'), side(OUTSIDE, 'Out')
        citizen('FARMER', cls.inside['farmer'].id)
        citizen('FISHERFOLK_ORG', cls.inside['fish_org'].id)
        cls.admin = user('mb-admin', 'ADMIN')

    def get(self, account):
        self.client.force_authenticate(account)
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_one_row_per_assigned_barangay_with_its_counts(self):
        data = self.get(focal('both', 'BOTH'))
        self.assertEqual(data['sectors'], ['FARMERS', 'FISHERFOLK'])
        self.assertEqual([r['name'] for r in data['barangays']], [INSIDE])
        row = data['barangays'][0]
        self.assertEqual({k: row[k] for k in FARM + FISH}, {
            'farmers': 1, 'farmers_cooperatives': 1, 'farmer_accounts': 1, 'farmers_cooperative_accounts': 0,
            'fisherfolk': 1, 'fisherfolk_cooperatives': 1, 'fisherfolk_accounts': 0, 'fisherfolk_cooperative_accounts': 1})

    def test_only_their_sector_is_counted(self):
        data = self.get(focal('fish', 'FISHERFOLK'))
        self.assertEqual(data['sectors'], ['FISHERFOLK'])
        row = data['barangays'][0]
        self.assertTrue(all(k not in row for k in FARM), row)
        self.assertEqual(row['fisherfolk'], 1)

    def test_the_admin_gets_every_barangay(self):
        rows = {r['name']: r for r in self.get(self.admin)['barangays']}
        self.assertEqual(sorted(rows), sorted(name for name, _ in BARANGAY_CHOICES))
        self.assertEqual((rows[INSIDE]['farmers'], rows[OUTSIDE]['farmers']), (1, 1))

    def test_not_for_citizens(self):
        self.client.force_authenticate(citizen('FARMER', self.outside['farmer'].id))
        self.assertEqual(self.client.get(URL).status_code, 403)
