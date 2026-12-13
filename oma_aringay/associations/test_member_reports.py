"""The cooperative's reports about its current members: members, crops or cycles, harvests, losses and disasters, assistance and equipment,
shown on screen and downloaded as PDF. Only for that cooperative's account, and only its own members.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date

from django.utils import timezone

from associations.models import FarmersOrganizationEquipmentLoan, FarmersOrganizationMember
from associations.test_acting_for_member import Setup
from core.test_support_scope import assistance_side
from farmers.models import Farmer
from production.models import CropMonitoringRecord, HarvestRecord

URL = '/api/organizations/member-reports/'


class ReportSetup(Setup):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        assistance_side(cls.mine, 'Mine')
        assistance_side(cls.other, 'Other')
        Farmer.objects.filter(pk=cls.mine['farmer'].pk).update(contact_number='09170000001')
        HarvestRecord.objects.filter(pk=cls.mine['harvest'].pk).update(harvest_start_date=date(2026, 4, 20))

    def report(self, account, name, **params):
        self.as_(account)
        response = self.client.get(URL, {'report': name, **params})
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def rows(self, account, name, section=0, **params):
        return self.report(account, name, **params)['sections'][section]['rows']


class MemberReportTests(ReportSetup):
    def test_members(self):
        farmer, fisher = self.mine['farmer'], self.mine['fisher']
        doc = self.report(self.farm_coop, 'members')
        self.assertEqual(doc['sections'][0]['headers'], ['Member', 'Barangay', 'Contact No.', 'Date Joined', 'Crops'])
        self.assertEqual(doc['sections'][0]['rows'], [[farmer.full_name, 'Samara', '09170000001', 'Jan 01, 2025', 2]])
        self.assertEqual((doc['subtitle'], doc['stats']), (self.mine['farm_org'].name, [['Members', 1]]))
        fish = self.report(self.fish_coop, 'members')
        self.assertEqual(fish['sections'][0]['headers'][-1], 'Stocks')
        self.assertEqual(fish['sections'][0]['rows'], [[fisher.full_name, 'Samara', '—', 'Jan 01, 2025', 3]])
        self.assertEqual(self.rows(self.farm_coop, 'members', date_from='2025-01-02'), [])

    def test_crops_are_filtered_by_the_date_planted(self):
        CropMonitoringRecord.objects.filter(pk=self.mine['planting'].pk).update(estimated_yield_kg='1500.00', expected_harvest_date='2026-08-09', status='Planted')
        rows = self.rows(self.farm_coop, 'records', date_from='2026-05-01')
        self.assertEqual(rows, [[self.mine['farmer'].full_name, 'Scope Crop (Mine Variety)', 'Samara', '1.50', 'May 01, 2026', 'Aug 09, 2026', 'Planted', '1500.00']])
        doc = self.report(self.farm_coop, 'records')
        self.assertEqual(len(doc['sections'][0]['rows']), 2)
        self.assertEqual(doc['stats'], [['Crops', 2], ['Area (ha)', '2.50']])

    def test_cycles_name_the_species_and_count_the_ponds(self):
        doc = self.report(self.fish_coop, 'records')
        self.assertEqual(doc['sections'][0]['headers'],
                         ['Member', 'Species / Cycle', 'Barangay', 'Ponds / Cages', 'Date Stocked', 'Expected Harvest', 'Status', 'Est. Harvest (kg)'])
        row = next(r for r in doc['sections'][0]['rows'] if r[1] == 'Scope Tilapia, Mine Open')
        self.assertEqual((row[0], row[2], row[3], row[4]), (self.mine['fisher'].full_name, 'Samara', 1, 'Mar 01, 2026'))
        self.assertEqual(doc['stats'], [['Stocks', 3]])

    def test_harvests_list_each_harvest_with_its_kind(self):
        doc = self.report(self.farm_coop, 'harvests')
        self.assertEqual(doc['sections'][0]['headers'], ['Member', 'Crop', 'Harvest Date', 'Area Harvested (ha)', 'Quantity (kg)', 'Kind'])
        self.assertEqual(doc['sections'][0]['rows'], [[self.mine['farmer'].full_name, 'Scope Crop', 'Apr 20, 2026', '1.00', '900.00', 'Harvest']])
        self.assertEqual(doc['stats'], [['Harvests', 1], ['Total (kg)', '900.00']])
        fish = self.report(self.fish_coop, 'harvests')
        name = self.mine['fisher'].full_name
        self.assertEqual(fish['sections'][0]['rows'], [[name, 'Scope Tilapia, Mine Done', 'Jul 01, 2026', '90.00', 'Final harvest'],
                                                       [name, 'Scope Tilapia, Mine Forced', 'Jun 01, 2026', '5.00', 'Forced harvest']])
        self.assertEqual(fish['stats'], [['Harvests', 2], ['Total (kg)', '95.00']])
        self.assertEqual(len(self.rows(self.fish_coop, 'harvests', date_to='2026-06-30')), 1)

    def test_losses_and_disasters(self):
        doc = self.report(self.farm_coop, 'losses')
        self.assertEqual(doc['sections'][0]['headers'], ['Member', 'Crop', 'Disaster', 'Date', 'Area Affected (ha)', 'Total Loss', 'Status'])
        self.assertEqual(doc['sections'][0]['rows'], [[self.mine['farmer'].full_name, 'Scope Crop', 'Typhoon', 'Jul 01, 2026', '0.50', 'No', 'Active']])
        self.assertEqual(doc['stats'], [['Reports', 1], ['Active', 1], ['Recovered', 0], ['Total Losses', 0]])
        fish = self.rows(self.fish_coop, 'losses')
        name = self.mine['fisher'].full_name
        # a report with no stock (nets, boats) is the member's loss too
        self.assertEqual([(r[0], r[1], r[2], r[3]) for r in fish], [
            (name, 'General (no stock)', 'Flood', 'May 02, 2026'), (name, 'Scope Tilapia · Mine Open', 'Typhoon', 'May 01, 2026')])
        self.assertEqual(self.rows(self.farm_coop, 'losses', date_to='2026-06-30'), [])

    def test_assistance_names_who_gave_it(self):
        doc = self.report(self.farm_coop, 'assistance')
        name, org = self.mine['farmer'].full_name, self.mine['farm_org'].name
        self.assertEqual(doc['sections'][0]['headers'], ['Member', 'Date Given', 'Assistance', 'Source Agency', 'Quantity', 'Given By', 'Status'])
        self.assertEqual([r[:6] for r in doc['sections'][0]['rows']], [
            [name, 'Mar 02, 2026', 'Cash Assistance', 'Mine Agency', '500', org],
            [name, 'Mar 01, 2026', 'Cash Assistance', 'Mine Agency', '500', 'OMAg']])
        self.assertEqual(len(self.rows(self.farm_coop, 'assistance', date_from='2026-03-02')), 1)
        self.assertEqual(len(self.rows(self.fish_coop, 'assistance')), 2)

    def test_equipment_and_who_borrowed_it(self):
        FarmersOrganizationEquipmentLoan.objects.filter(pk=self.mine['farm_loan'].pk).update(
            borrowed_at=timezone.make_aware(timezone.datetime(2026, 2, 3, 9)), due_date='2026-02-10')
        doc = self.report(self.farm_coop, 'equipment')
        held, loans = doc['sections']
        self.assertEqual((held['title'], held['headers']), ('Equipment', ['Equipment', 'Quantity', 'Condition', 'Date Acquired']))
        self.assertEqual(held['rows'], [['Other — Mine Tractor', 2, 'Good', '—']])
        self.assertEqual((loans['title'], loans['headers']), ('Borrowed by Members', ['Member', 'Equipment', 'Quantity', 'Borrowed', 'Due', 'Returned', 'Status']))
        self.assertEqual(loans['rows'], [[self.mine['farmer'].full_name, 'Other — Mine Tractor', 1, 'Feb 03, 2026', 'Feb 10, 2026', '—', 'Borrowed']])
        self.assertEqual(doc['stats'], [['Units', 2], ['Units on loan', 1]])
        later = self.report(self.farm_coop, 'equipment', date_from='2026-03-01')   # the dates narrow the borrowing, not what it owns
        self.assertEqual((len(later['sections'][0]['rows']), later['sections'][1]['rows']), (1, []))

    def test_a_former_member_is_left_out(self):
        FarmersOrganizationMember.objects.filter(organization=self.mine['farm_org']).update(is_active=False)
        for name in ('members', 'records', 'harvests', 'losses', 'assistance'):
            self.assertEqual(self.rows(self.farm_coop, name), [], name)

    def test_only_a_cooperative_account(self):
        for account in (self.admin, self.member_account):
            self.as_(account)
            self.assertEqual(self.client.get(URL, {'report': 'members'}).status_code, 403)

    def test_a_wrong_question_is_refused(self):
        self.as_(self.farm_coop)
        for params in ({'report': 'payroll'}, {}, {'report': 'members', 'date_from': 'May'},
                       {'report': 'members', 'date_from': '2026-05-02', 'date_to': '2026-05-01'}):
            self.assertEqual(self.client.get(URL, params).status_code, 400, params)

    def test_every_report_downloads_as_a_pdf(self):
        for account in (self.farm_coop, self.fish_coop):
            self.as_(account)
            for name in ('members', 'records', 'harvests', 'losses', 'assistance', 'equipment'):
                response = self.client.get(URL, {'report': name, 'format': 'pdf', 'date_from': '2026-01-01', 'date_to': '2026-12-31'})
                self.assertEqual((response.status_code, response['Content-Type']), (200, 'application/pdf'), name)
                self.assertTrue(response.content.startswith(b'%PDF'))
                self.assertIn(f'cooperative_{name}_report', response['Content-Disposition'])

    def test_the_pdf_is_signed_by_the_cooperative_not_by_an_office_records_officer(self):
        import io

        from pypdf import PdfReader
        self.as_(self.farm_coop)
        response = self.client.get(URL, {'report': 'members', 'format': 'pdf'})
        text = ' '.join(page.extract_text() for page in PdfReader(io.BytesIO(response.content)).pages)
        self.assertIn('Cooperative Representative', text)
        self.assertNotIn('Records Officer', text)
