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


TOTALS = '/api/organizations/member-totals/'


class MemberHarvestFigureTests(Setup):
    """What the cooperative's Forecast page and Home totals are made of."""

    def rows(self, account):
        self.as_(account)
        return {r['id']: r for r in self.client.get(URL).json()['records']}

    def test_a_crop_row_names_its_crop_and_carries_the_estimate_and_the_actual_harvest(self):
        from datetime import date

        from production.models import CropMonitoringRecord, HarvestRecord
        planting, harvested = self.mine['planting'], self.mine['harvested']
        CropMonitoringRecord.objects.filter(pk=planting.pk).update(estimated_yield_kg='1500.00', actual_yield_kg=None)
        CropMonitoringRecord.objects.filter(pk=harvested.pk).update(estimated_yield_kg='1000.00', actual_yield_kg='900.00')
        HarvestRecord.objects.filter(pk=self.mine['harvest'].pk).update(harvest_start_date=date(2026, 4, 20))
        rows = self.rows(self.farm_coop)
        self.assertEqual({k: rows[planting.pk][k] for k in ('group', 'estimated_kg', 'actual_kg', 'harvested_on')},
                         {'group': 'Scope Crop', 'estimated_kg': '1500.00', 'actual_kg': None, 'harvested_on': None})
        self.assertEqual({k: rows[harvested.pk][k] for k in ('estimated_kg', 'actual_kg', 'harvested_on')},
                         {'estimated_kg': '1000.00', 'actual_kg': '900.00', 'harvested_on': '2026-04-20'})

    def test_a_stock_row_names_its_species_and_adds_up_its_harvests(self):
        from fisheries.models import StockingRecord
        done, open_ = self.mine['harvested_stocking'], self.mine['stocking']
        StockingRecord.objects.filter(pk=done.pk).update(estimated_harvest_kg='100.00')
        rows = self.rows(self.fish_coop)
        self.assertEqual({k: rows[done.pk][k] for k in ('group', 'estimated_kg', 'actual_kg', 'harvested_on')},
                         {'group': 'Scope Tilapia', 'estimated_kg': '100.00', 'actual_kg': '90.00', 'harvested_on': '2026-07-01'})
        self.assertEqual((rows[open_.pk]['actual_kg'], rows[open_.pk]['harvested_on']), (None, None))

    def test_the_totals_count_only_the_current_members(self):
        from core.test_support_scope import assistance_side
        assistance_side(self.mine, 'Mine')
        assistance_side(self.other, 'Other')
        for account in (self.farm_coop, self.fish_coop):
            self.as_(account)
            self.assertEqual(self.client.get(TOTALS).json(), {'open_disasters': 1, 'assistance': 2, 'equipment_units': 2})
        FarmersOrganizationMember.objects.filter(organization=self.mine['farm_org']).update(is_active=False)
        self.as_(self.farm_coop)
        self.assertEqual(self.client.get(TOTALS).json(), {'open_disasters': 0, 'assistance': 0, 'equipment_units': 2})

    def test_a_disaster_is_ongoing_only_while_it_can_still_be_recovered(self):
        from production.models import CropMonitoringRecord, CropDisasterReport
        report = self.mine['disaster']
        self.as_(self.farm_coop)
        CropMonitoringRecord.objects.filter(pk=self.mine['planting'].pk).update(status='Harvested')
        self.assertEqual(self.client.get(TOTALS).json()['open_disasters'], 0)
        CropMonitoringRecord.objects.filter(pk=self.mine['planting'].pk).update(status='Planted')
        CropDisasterReport.objects.filter(pk=report.pk).update(status='Recovered')
        self.assertEqual(self.client.get(TOTALS).json()['open_disasters'], 0)

    def test_only_a_cooperative_account_reads_the_totals(self):
        for account in (self.admin, self.member_account):
            self.as_(account)
            self.assertEqual(self.client.get(TOTALS).status_code, 403)
