"""Part 5 of the Focal Person barangay limit (switched on here): assistance, reports and notifications.

The strongest check for lists, totals and reports: ask for everything as the Focal Person with only their own data, then add another barangay's
data and ask again. Every answer must be exactly the same.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import io
import json

import openpyxl
import pypdf
from django.test import override_settings
from rest_framework.test import APITestCase

from core.models import Notification
from core.notifications import notify_owner_and_staff, notify_staff
from core.test_support_scope import INSIDE, OUTSIDE, OUTSIDE_MARK, assistance_side, crop_side, fish_side, side, user
from interventions.models import BeneficiaryRecord, FisherfolkBeneficiaryRecord

ASSISTANCE = (
    'interventions/beneficiaries/adhoc/', 'interventions/fisherfolk-beneficiaries/adhoc/', 'interventions/beneficiaries/distributions/',
    'interventions/fisherfolk-beneficiaries/distributions/',
)
REPORTS = (
    'reports/farmers/masterlist/', 'reports/fisheries/masterlist/', 'reports/production/', 'reports/production/planting/',
    'reports/production/damage/', 'reports/monitoring/seasonal-variance/', 'reports/monitoring/farm-visits/', 'reports/monitoring/seasonal-catch/',
    'reports/production/barangay-crop-summary/?season=Wet&year=2026&format=csv', 'reports/production/crop-history/?crop_name=Palay+(Rice)&format=csv',
    'reports/monitoring/catch-summary/?season=Dry&year=2026&format=csv', 'reports/production/harvested-crop/', 'reports/fisheries/production/',
    'reports/farmer-crop-history/', 'reports/yield-analysis/', 'reports/fisheries-yield-analysis/', 'reports/disasters/crops/',
    'reports/disasters/fisheries/', 'reports/registered/?kind=farmers', 'reports/registered/?kind=fisherfolk', 'reports/registered/?kind=farmers_orgs',
    'reports/registered/?kind=fisherfolk_orgs', 'reports/registered/?kind=farmers&options=1', 'reports/registered/?kind=fisherfolk&options=1',
    'reports/registered/?kind=farmers_orgs&options=1', 'reports/registered/?kind=fisherfolk_orgs&options=1',
    'reports/organization-assistance/?kind=farmers', 'reports/organization-assistance/?kind=fisherfolk',
    'reports/organization-assistance/?kind=individual_farmers', 'reports/organization-assistance/?kind=individual_fisherfolk',
    'reports/aquaculture-records/', 'reports/all-crops/', 'reports/accounts/',
)


def readable(response):
    """An answer as text that can be compared: the rows of a spreadsheet, the words of a PDF, sorted JSON. Lines saying when it was made are
    left out."""
    kind = response['Content-Type']
    raw = response.getvalue()
    if 'spreadsheet' in kind:
        book = openpyxl.load_workbook(io.BytesIO(raw), read_only=True)
        lines = [f'{sheet.title}: {row}' for sheet in book.worksheets for row in sheet.iter_rows(values_only=True)]
    elif 'pdf' in kind:
        lines = [line for page in pypdf.PdfReader(io.BytesIO(raw)).pages for line in page.extract_text().splitlines()]
    elif 'json' in kind:
        lines = [json.dumps(json.loads(raw), sort_keys=True)]
    else:
        lines = raw.decode('utf-8', 'replace').splitlines()
    return '\n'.join(line for line in lines if 'Generated' not in line)


class Sides:
    @classmethod
    def make(cls, barangay, mark):
        x = side(barangay, mark)
        x.update(crop_side(x, mark, barangay))
        x.update(fish_side(x, mark, barangay))
        x.update(assistance_side(x, mark))
        return x


@override_settings(FOCAL_SCOPE_ENABLED=True)
class AssistanceAndReportScopeTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal = user('as-focal', 'EVALUATOR', [INSIDE])
        cls.admin = user('as-admin', 'ADMIN')
        cls.inside = Sides.make(INSIDE, 'Inside')

    def setUp(self):
        self.client.force_authenticate(self.focal)

    def add_outside(self):
        return Sides.make(OUTSIDE, OUTSIDE_MARK)

    def answers(self):
        found = {}
        for url in ASSISTANCE + REPORTS:
            response = self.client.get('/api/' + url)
            found[url] = (response.status_code, readable(response))
        return found

    def test_another_barangays_data_changes_nothing_a_focal_person_sees(self):
        before = self.answers()
        self.add_outside()
        after = self.answers()
        for url in ASSISTANCE + REPORTS:
            with self.subTest(url):
                self.assertEqual(before[url][0], 200, before[url][1][:300])
                self.assertEqual(after[url][0], 200)
                self.assertEqual(after[url][1], before[url][1])

    def test_the_admin_still_sees_both(self):
        self.add_outside()
        self.client.force_authenticate(self.admin)
        for url in ('interventions/beneficiaries/adhoc/', 'reports/farmers/masterlist/', 'reports/registered/?kind=fisherfolk'):
            with self.subTest(url):
                self.assertIn(OUTSIDE_MARK, readable(self.client.get('/api/' + url)))

    def ids(self, x):
        return [
            f"interventions/beneficiaries/adhoc/{x['crop_single'].id}/", f"interventions/beneficiaries/{x['crop_group'].id}/detail/",
            f"interventions/fisherfolk-beneficiaries/adhoc/{x['fish_single'].id}/",
            f"interventions/fisherfolk-beneficiaries/{x['fish_group'].id}/detail/",
            f"interventions/confirmed-for-members/farmers/{x['farm_org'].id}/",
            f"interventions/confirmed-for-members/farmers/{x['farm_org'].id}/assistances/",
            f"interventions/confirmed-for-members/fisherfolk/{x['fish_org'].id}/",
            f"reports/farmers/{x['farmer'].id}/profile/", f"reports/fisheries/{x['fisher'].id}/profile/",
            f"reports/registered/?kind=farmers&id={x['farmer'].id}", f"reports/registered/?kind=fisherfolk&id={x['fisher'].id}",
            f"reports/registered/?kind=farmers_orgs&id={x['farm_org'].id}",
            f"reports/organization-assistance/?kind=farmers&id={x['farm_org'].id}",
        ]

    def test_an_inside_record_opens_and_an_outside_one_is_not_found(self):
        outside = self.add_outside()
        for url in self.ids(self.inside):
            with self.subTest(inside=url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 200)
        for url in self.ids(outside):
            with self.subTest(outside=url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 404)

    def test_naming_an_outside_person_in_a_report_filter_gives_nothing_of_them(self):
        x = self.add_outside()
        for url in (f"reports/disasters/crops/?farmer={x['farmer'].id}", f"reports/disasters/fisheries/?fisherfolk={x['fisher'].id}",
                    f"reports/farmer-crop-history/?farmer={x['farmer'].id}", f"reports/aquaculture-records/?fisherfolk={x['fisher'].id}",
                    f"reports/aquaculture-records/?organization={x['fish_org'].id}"):
            with self.subTest(url):
                response = self.client.get('/api/' + url)
                self.assertIn(response.status_code, (200, 403, 404))
                self.assertNotIn(OUTSIDE_MARK, readable(response))

    def test_assistance_cannot_be_given_to_moved_to_or_taken_from_outside(self):
        x = self.add_outside()
        mine = self.inside
        body = {'assistance_type': 'Cash Assistance', 'source_agencies': ['DA'], 'quantity': '100', 'date_given': '2026-12-31', 'year': 2026,
                'distribution_place': 'Hall', 'distribution_time': '09:00'}
        counts = lambda: (BeneficiaryRecord.objects.count(), FisherfolkBeneficiaryRecord.objects.count())
        before = counts()
        for url, extra in (('beneficiaries/adhoc/', {'farmer': x['farmer'].id}), ('fisherfolk-beneficiaries/adhoc/', {'fisherfolk': x['fisher'].id})):
            with self.subTest(url):
                self.assertEqual(self.client.post('/api/interventions/' + url, {**body, **extra}, format='json').status_code, 403)
        for url, extra in ((f"beneficiaries/adhoc/{mine['crop_single'].id}/", {'farmer': x['farmer'].id}),
                           (f"fisherfolk-beneficiaries/adhoc/{mine['fish_single'].id}/", {'fisherfolk': x['fisher'].id})):
            with self.subTest(url):
                self.assertEqual(self.client.patch('/api/interventions/' + url, extra, format='json').status_code, 403)
        self.assertEqual(counts(), before)
        # many at once: the outside person is refused on their own row, without their name
        r = self.client.post('/api/interventions/beneficiaries/adhoc/bulk/', {**body, 'farmer_ids': [mine['farmer'].id, x['farmer'].id]}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([row['status'] for row in r.json()['results']][1], 'error')
        self.assertNotIn(OUTSIDE_MARK, r.content.decode())
        self.assertEqual(BeneficiaryRecord.objects.filter(farmer=x['farmer']).count(), 2)
        # removing: nothing outside is touched
        r = self.client.post('/api/interventions/assistance-removals/', {'domain': 'crop', 'record_ids': [x['crop_single'].id]}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertTrue(BeneficiaryRecord.objects.filter(pk=x['crop_single'].pk).exists())

    def test_an_assistance_file_row_for_an_outside_person_is_refused(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        x = self.add_outside()
        template = self.client.get('/api/interventions/beneficiaries/adhoc/import/template/')
        book = openpyxl.load_workbook(io.BytesIO(template.getvalue()))
        sheet = book.active
        header = next(r[0].row for r in sheet.iter_rows() if str(r[0].value or '').startswith('Farmer RSBSA'))
        sheet.delete_rows(header + 1, sheet.max_row)
        sheet.append([x['farmer'].rsbsa_number, 'Cash Assistance', 'DA', '100', '2026-02-02', '', ''])
        buffer = io.BytesIO()
        book.save(buffer)
        r = self.client.post('/api/interventions/beneficiaries/adhoc/import/', {'file': SimpleUploadedFile('a.xlsx', buffer.getvalue())}, format='multipart')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([row['status'] for row in r.json()['rows']], ['invalid'])
        self.assertIn('outside your assigned barangays', r.content.decode())
        self.assertNotIn(OUTSIDE_MARK, r.content.decode())


@override_settings(FOCAL_SCOPE_ENABLED=True)
class NotificationScopeTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal = user('ns-focal', 'EVALUATOR', [INSIDE])
        cls.admin = user('ns-admin', 'ADMIN')
        cls.inside = Sides.make(INSIDE, 'Inside')
        cls.outside = Sides.make(OUTSIDE, OUTSIDE_MARK)

    def events(self, x):
        return [
            ('FARMER', x['farmer'].id), ('FISHERFOLK', x['fisher'].id), ('FARMERS_ORG', x['farm_org'].id), ('FISHERFOLK_ORG', x['fish_org'].id),
            ('crop', x['planting'].id), ('stocking', x['stocking'].id), ('fisherfolk_disaster', x['fisher'].id),
            ('fisheries_disaster_report', x['disaster'].id), ('beneficiary', x['crop_single'].id), ('ff_beneficiary', x['fish_single'].id),
        ]

    def test_a_focal_person_is_told_only_about_their_own_barangays(self):
        for x in (self.inside, self.outside):
            for record_type, record_id in self.events(x):
                notify_staff(None, 'did something', record_type, record_id, f'{record_type} {record_id}')
        notify_owner_and_staff(None, None, 'stocking', self.outside['stocking'].id, ('a', 'b', 'c'), ('did something', 'outside pair', ''))
        told = lambda account: {(n.record_type, n.record_id) for n in Notification.objects.filter(recipient=account)}
        self.assertEqual(told(self.focal), set(self.events(self.inside)))
        self.assertEqual(told(self.admin), set(self.events(self.inside)) | set(self.events(self.outside)))

    def test_older_notifications_about_outside_records_are_not_listed_or_counted(self):
        for x in (self.inside, self.outside):
            Notification.objects.create(recipient=self.focal, verb='old', record_type='FARMER', record_id=x['farmer'].id,
                                        record_label=x['farmer'].full_name)
        self.client.force_authenticate(self.focal)
        response = self.client.get('/api/notifications/')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(OUTSIDE_MARK, response.content.decode())
        self.assertIn('InsideFarmer', response.content.decode())
        data = response.json()
        self.assertEqual(data['unread_count'], 1)
