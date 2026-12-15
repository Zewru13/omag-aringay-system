"""Reports page: the All Crops report (every crop record, whatever its status) and the Registered Accounts report (registered farmers and
fisherfolk with an activated account against those without one). JSON preview, PDF and Excel, staff only, filters, and a Focal Person's scope.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import io
from datetime import date, timedelta

import openpyxl
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from pypdf import PdfReader
from rest_framework.test import APITestCase

from accounts.test_citizen_accounts_list import account, farmer, fisher
from farmers.models import FarmParcel
from production.models import CropMonitoringRecord, CropType

User = get_user_model()
CROPS = '/api/reports/all-crops/'
ACCOUNTS = '/api/reports/accounts/'


def pdf_text(response):
    return '\n'.join(page.extract_text() for page in PdfReader(io.BytesIO(response.content)).pages)


def rows(response, section=0):
    return response.json()['sections'][section]['rows']


class AllCropsReportTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='ac-admin', password='pw', role='ADMIN', email='ac-admin@x.test')
        cls.citizen = User.objects.create_user(username='ac-cit', password='pw', role='CITIZEN', email='ac-cit@x.test')
        cls.ana, cls.ben = farmer('Ana', 'Santos', 'Samara'), farmer('Ben', 'Reyes', 'Dulao')
        cls.rice = CropType.objects.create(name='AC Rice', days_to_harvest=110)
        cls.corn = CropType.objects.create(name='AC Corn', days_to_harvest=90)
        today = date.today()

        def crop(person, crop_type, barangay, planted, status='Planted', area='1.00', **extra):
            parcel = FarmParcel.objects.create(farmer=person, parcel_number='01-33-02-005-001-04-%03d' % (person.id * 10 + crop_type.id % 10),
                                               area_hectares='9.00', land_ownership='Owner', barangay=barangay)
            return CropMonitoringRecord.objects.create(
                farmer=person, farm_parcel=parcel, farm_location_barangay=barangay, land_status='Owner', crop_type=crop_type, season='Wet',
                year=planted.year, date_planted=planted, area_planted_ha=area, status=status, variety_used='V-' + crop_type.name[-4:], **extra)

        cls.growing = crop(cls.ana, cls.rice, 'Samara', today - timedelta(days=20))
        cls.harvested = crop(cls.ben, cls.corn, 'Dulao', today - timedelta(days=100), area='2.50')
        cls.lost = crop(cls.ana, cls.corn, 'Samara', today - timedelta(days=60), area='0.50')
        CropMonitoringRecord.objects.filter(pk=cls.harvested.pk).update(status='Harvested')
        CropMonitoringRecord.objects.filter(pk=cls.lost.pk).update(status='Total Loss')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def names(self, **params):
        res = self.client.get(CROPS, params)
        self.assertEqual(res.status_code, 200, res.content)
        return [(r[0], r[3], r[8]) for r in rows(res)]

    def test_every_crop_record_is_listed_newest_planted_first_whatever_its_status(self):
        res = self.client.get(CROPS)
        self.assertEqual(res.status_code, 200, res.content)
        doc = res.json()
        self.assertEqual(doc['heading'], 'All Crops Report')
        self.assertEqual(doc['sections'][0]['headers'],
                         ['Farmer', 'RSBSA No.', 'Barangay', 'Crop', 'Variety', 'Area (ha)', 'Date Planted', 'Expected Harvest', 'Status'])
        self.assertEqual([(r[0], r[3], r[8]) for r in rows(res)], [
            ('Ana Santos', 'AC Rice', 'Planted'), ('Ana Santos', 'AC Corn', 'Total Loss'), ('Ben Reyes', 'AC Corn', 'Harvested')])
        self.assertEqual(dict(map(tuple, doc['stats'])), {'Crop Records': 3, 'Farmers': 2, 'Area Planted (ha)': '4.00', 'Growing': 1,
                                                           'Harvested': 1, 'Total Loss': 1})

    def test_the_filters_narrow_the_rows_and_are_told_in_words(self):
        self.assertEqual([n[0] for n in self.names(barangay='Dulao')], ['Ben Reyes'])
        self.assertEqual({n[1] for n in self.names(crop=self.corn.id)}, {'AC Corn'})
        self.assertEqual([n[2] for n in self.names(status='Total Loss')], ['Total Loss'])
        self.assertEqual(len(self.names(planted_from=str(date.today() - timedelta(days=70)), planted_to=str(date.today()))), 2)
        self.assertEqual([n[0] for n in self.names(search='reyes')], ['Ben Reyes'])
        doc = self.client.get(CROPS, {'barangay': 'Samara', 'crop': self.corn.id, 'status': 'Total Loss'}).json()
        for words in ('Crop: AC Corn', 'Barangay: Samara', 'Status: Total Loss'):
            self.assertIn(words, doc['subtitle'])

    def test_a_bad_filter_is_refused(self):
        for params in ({'status': 'Gone'}, {'crop': 'x'}, {'planted_from': 'soon'}, {'planted_from': '2026-05-02', 'planted_to': '2026-05-01'}):
            self.assertEqual(self.client.get(CROPS, params).status_code, 400, params)

    def test_the_pdf_and_the_excel_carry_the_same_rows(self):
        res = self.client.get(CROPS, {'format': 'pdf'})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Type'], 'application/pdf')
        text = pdf_text(res)
        for words in ('ALL CROPS REPORT', 'Ana Santos', 'Ben Reyes', 'AC Rice', 'Total Loss'):
            self.assertIn(words, text)
        sheet = openpyxl.load_workbook(io.BytesIO(self.client.get(CROPS, {'format': 'excel'}).content)).active
        self.assertIn('Ben Reyes', [cell.value for row in sheet.iter_rows() for cell in row])

    def test_only_staff_may_ask(self):
        self.client.force_authenticate(self.citizen)
        self.assertEqual(self.client.get(CROPS).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(CROPS).status_code, 401)

    def test_a_crop_on_a_purged_parcel_is_left_out_like_the_crop_records_list(self):
        FarmParcel.objects.filter(pk=self.growing.farm_parcel_id).update(purged_at=timezone.now())
        self.assertNotIn('AC Rice', [n[1] for n in self.names()])


class RegisteredAccountsReportTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='ra-admin', password='pw', role='ADMIN', email='ra-admin@x.test')
        cls.citizen = User.objects.create_user(username='ra-cit', password='pw', role='CITIZEN', email='ra-cit@x.test')
        cls.signed = farmer('Ana', 'Active', 'Samara')
        cls.waiting = farmer('Ben', 'Waiting', 'Dulao')
        cls.shell = farmer('Cora', 'Shell', 'Samara')        # a shell nobody set up
        cls.none = farmer('Dan', 'Nothing', 'Dulao')         # no account at all
        cls.fish_on = fisher('Eli', 'Fisher', 'Samara')
        cls.fish_off = fisher('Fay', 'Dry', 'Samara')
        account('FARMER', cls.signed, email='ana@x.test', signed_in=timezone.now() - timedelta(days=2))
        account('FARMER', cls.waiting, waiting=True, email='ben@x.test')
        account('FARMER', cls.shell, active=False)
        account('FISHERFOLK', cls.fish_on, email='eli@x.test', signed_in=timezone.now())

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def sections(self, **params):
        res = self.client.get(ACCOUNTS, params)
        self.assertEqual(res.status_code, 200, res.content)
        return {s['title']: [r[0] for r in s['rows']] for s in res.json()['sections']}

    def test_activated_and_not_activated_are_listed_apart_for_both_kinds(self):
        self.assertEqual(self.sections(), {
            'Farmers with an activated account (2)': ['Ana Active', 'Ben Waiting'],
            'Farmers without an activated account (2)': ['Dan Nothing', 'Cora Shell'],
            'Fisherfolk with an activated account (1)': ['Eli Fisher'],
            'Fisherfolk without an activated account (1)': ['Fay Dry'],
        })
        doc = self.client.get(ACCOUNTS).json()
        self.assertEqual(dict(map(tuple, doc['stats'])), {'Farmers': 4, 'Fisherfolk': 2, 'Activated': 3, 'Not Activated': 3})

    def test_each_row_says_the_account_state_and_never_a_secret(self):
        doc = self.client.get(ACCOUNTS, {'who': 'farmers'}).json()
        first = {r[0]: r for r in doc['sections'][0]['rows']}
        self.assertEqual(first['Ana Active'][4:6], ['Signed in', 'ana@x.test'])
        self.assertEqual(first['Ben Waiting'][4:], ['Waiting to sign in', 'ben@x.test', 'Never'])
        none = {r[0]: r for r in doc['sections'][1]['rows']}
        self.assertEqual(none['Dan Nothing'][4:], ['Not activated', '—', '—'])
        self.assertNotIn('password', str(doc).lower())

    def test_the_filters_narrow_it(self):
        self.assertEqual(list(self.sections(who='fisherfolk')), ['Fisherfolk with an activated account (1)', 'Fisherfolk without an activated account (1)'])
        self.assertEqual(self.sections(who='farmers', account='not_activated'), {'Farmers without an activated account (2)': ['Dan Nothing', 'Cora Shell']})
        self.assertEqual(self.sections(who='farmers', account='activated', barangay='Dulao'), {'Farmers with an activated account (1)': ['Ben Waiting']})
        self.assertEqual(self.sections(who='farmers', search='nothing')['Farmers without an activated account (1)'], ['Dan Nothing'])
        doc = self.client.get(ACCOUNTS, {'who': 'farmers', 'account': 'activated', 'barangay': 'Dulao'}).json()
        for words in ('Who: Farmers', 'Account: Activated', 'Barangay: Dulao'):
            self.assertIn(words, doc['subtitle'])

    def test_a_bad_filter_is_refused(self):
        for params in ({'who': 'everyone'}, {'account': 'maybe'}):
            self.assertEqual(self.client.get(ACCOUNTS, params).status_code, 400, params)

    def test_the_pdf_and_the_excel_carry_the_same_rows(self):
        res = self.client.get(ACCOUNTS, {'format': 'pdf'})
        self.assertEqual(res['Content-Type'], 'application/pdf')
        text = pdf_text(res)
        for words in ('REGISTERED ACCOUNTS REPORT', 'Ana Active', 'Dan Nothing', 'Not activated', 'Waiting'):
            self.assertIn(words, text)
        book = openpyxl.load_workbook(io.BytesIO(self.client.get(ACCOUNTS, {'format': 'excel'}).content))
        self.assertIn('Dan Nothing', [cell.value for sheet in book for row in sheet.iter_rows() for cell in row])

    def test_only_staff_may_ask(self):
        self.client.force_authenticate(self.citizen)
        self.assertEqual(self.client.get(ACCOUNTS).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(ACCOUNTS).status_code, 401)

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_a_focal_person_gets_only_their_barangays(self):
        focal = User.objects.create_user(username='ra-focal', password='pw', role='EVALUATOR', email='ra-focal@x.test')
        focal.barangays = ['Dulao']
        focal.monitoring_sector = 'BOTH'   # a Focal Person with no sector assigned sees neither sector
        focal.save()
        self.client.force_authenticate(focal)
        listed = {name for names in self.sections().values() for name in names}
        self.assertEqual(listed, {'Ben Waiting', 'Dan Nothing'})
