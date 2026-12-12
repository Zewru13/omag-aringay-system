"""The cooperative's list of its members' records: every current member's crops (farmers' cooperative) or production cycles' stocks (fisherfolk
cooperative), and the members themselves. Only for that cooperative's account.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from rest_framework.test import APITestCase

from associations.models import FarmersOrganizationMember
from associations.test_acting_for_member import Setup

URL = '/api/organizations/member-records/'


class MemberRecordsTests(Setup):
    def get(self, account, **extra):
        self.as_(account)
        return self.client.get(URL, **extra)

    def test_a_farmers_cooperative_sees_every_current_members_crops(self):
        data = self.get(self.farm_coop).json()
        farmer = self.mine['farmer']
        self.assertEqual(data['kind'], 'FARMER')
        self.assertEqual(data['members'], [{'id': farmer.id, 'name': farmer.full_name, 'records': 2}])
        self.assertEqual(sorted(r['id'] for r in data['records']), sorted([self.mine['planting'].id, self.mine['harvested'].id]))
        row = next(r for r in data['records'] if r['id'] == self.mine['planting'].id)
        self.mine['planting'].refresh_from_db()
        self.assertEqual({k: row[k] for k in ('member_id', 'member_name', 'name', 'place', 'status', 'started')}, {
            'member_id': farmer.id, 'member_name': farmer.full_name, 'name': 'Scope Crop (Mine Variety)', 'place': 'Samara',
            'status': self.mine['planting'].status, 'started': '2026-05-01'})   # near harvest or planted by today's date
        self.assertEqual(float(row['size']), 1.5)

    def test_a_fisherfolk_cooperative_sees_its_members_ponds_and_cages(self):
        data = self.get(self.fish_coop).json()
        self.assertEqual(data['kind'], 'FISHERFOLK')
        self.assertEqual({r['member_id'] for r in data['records']}, {self.mine['fisher'].id})
        self.assertEqual(len(data['records']), 3)
        row = next(r for r in data['records'] if r['id'] == self.mine['stocking'].id)
        self.assertEqual((row['name'], row['place'], row['started'], row['size']), ('Scope Tilapia, Mine Open', 'Samara', '2026-03-01', 1))
        # the status shown is the one the member's own cycles page shows (near or past the harvest date), not only the stored one
        stock = self.mine['stocking']
        type(stock).objects.filter(pk=stock.pk).update(status='Stocked', expected_harvest_date='2026-06-01', date_stocked_is_estimated=False)
        rows = {r['id']: r for r in self.get(self.fish_coop).json()['records']}
        self.assertEqual(rows[stock.pk]['status'], 'Late')

    def test_a_member_with_nothing_is_still_listed_and_a_former_member_is_not(self):
        FarmersOrganizationMember.objects.create(organization=self.mine['farm_org'], farmer=self.other['farmer'], date_joined='2026-01-01', is_active=False)
        self.assertEqual([m['id'] for m in self.get(self.farm_coop).json()['members']], [self.mine['farmer'].id])
        from production.models import CropMonitoringRecord
        CropMonitoringRecord.objects.filter(farmer=self.mine['farmer']).delete()
        self.assertEqual(self.get(self.farm_coop).json()['members'], [{'id': self.mine['farmer'].id, 'name': self.mine['farmer'].full_name, 'records': 0}])

    def test_only_a_cooperative_account_and_it_runs_as_the_cooperative_even_while_acting(self):
        for account in (self.admin, self.member_account):
            self.assertEqual(self.get(account).status_code, 403)
        response = self.get(self.farm_coop, HTTP_X_ACTING_MEMBER=str(self.mine['farmer'].id))
        self.assertEqual((response.status_code, response.json()['kind']), (200, 'FARMER'))
