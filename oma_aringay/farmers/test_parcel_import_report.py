"""Who added a recent parcel import and what it added, as data and as a PDF (farmers.parcel_import_report).

Run ONLY against an isolated test database (never the shared Supabase database)."""
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from core import test_support_scope as support
from core.import_batches import start_batch
from core.models import ImportBatch
from farmers.models import FarmCrop, FarmParcel
from farmers.parcel_import import ALL_HEADERS
from farmers.test_parcel_import import crop_row, make_farmer, parcel_row, xlsx

FIRST = '01-33-02-005-001-02-201'
SECOND = '01-33-02-005-001-02-202'


def url(batch_id, suffix=''):
    return f'/api/farmers/parcel-imports/{batch_id}/{suffix}'


class ParcelImportReportTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = support.user('pir-admin', 'ADMIN')
        cls.admin.full_name = 'Ada Admin'
        cls.admin.save(update_fields=['full_name'])
        cls.ana, cls.ben = make_farmer('Ana'), make_farmer('Ben')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def import_file(self):
        """Ana gets a parcel with two crops, Ben a parcel with none."""
        rows = [
            [self.ana.rsbsa_number, *parcel_row(number=FIRST, area='2.5')],
            [self.ana.rsbsa_number, *parcel_row(number=FIRST, area='2.5', crop=crop_row('Mango', '0.5', 'No', '', 'Other', '', '', '12'))],
            [self.ben.rsbsa_number, *parcel_row(number=SECOND, area='1', crop=[''] * len(crop_row()))],
        ]
        res = self.client.post('/api/farmers/parcels/bulk-import/', {'file': xlsx(ALL_HEADERS, rows, 'march.xlsx')}, format='multipart')
        self.assertEqual((res.status_code, res.json()['created']), (200, 2), res.content)
        return ImportBatch.objects.get()

    def test_who_uploaded_what_and_one_row_per_crop(self):
        batch = self.import_file()
        data = self.client.get(url(batch.pk)).json()
        self.assertEqual({k: data[k] for k in ('uploaded_by', 'role', 'file_name', 'row_count', 'undone', 'gone')},
                         {'uploaded_by': 'Ada Admin', 'role': 'Admin', 'file_name': 'march.xlsx', 'row_count': 4, 'undone': False, 'gone': 0})
        self.assertEqual(data['created_at'], batch.created_at.isoformat())
        self.assertEqual(data['rows'], [
            {'farmer': self.ana.full_name, 'rsbsa': self.ana.rsbsa_number, 'parcel_number': FIRST, 'barangay': 'Alaska',
             'area_hectares': '2.50', 'crop': 'Palay (Rice)'},
            {'farmer': self.ana.full_name, 'rsbsa': self.ana.rsbsa_number, 'parcel_number': FIRST, 'barangay': 'Alaska',
             'area_hectares': '2.50', 'crop': 'Mango'},
            {'farmer': self.ben.full_name, 'rsbsa': self.ben.rsbsa_number, 'parcel_number': SECOND, 'barangay': 'Alaska',
             'area_hectares': '1.00', 'crop': ''},
        ])

    def test_records_removed_since_are_counted_and_the_rest_still_shows(self):
        batch = self.import_file()
        FarmCrop.objects.filter(farm_parcel__parcel_number=FIRST).delete()
        FarmParcel.objects.filter(parcel_number=SECOND).delete()
        data = self.client.get(url(batch.pk)).json()
        self.assertEqual(data['gone'], 3)
        self.assertEqual([(r['parcel_number'], r['crop']) for r in data['rows']], [(FIRST, '')])

    def test_an_importer_who_no_longer_exists_is_left_blank(self):
        batch = self.import_file()
        ImportBatch.objects.filter(pk=batch.pk).update(performed_by=None, undone_at=timezone.now())
        data = self.client.get(url(batch.pk)).json()
        self.assertEqual((data['uploaded_by'], data['role'], data['undone']), ('', '', True))

    def test_the_report_is_a_pdf(self):
        batch = self.import_file()
        res = self.client.get(url(batch.pk, 'report/?format=pdf'))
        self.assertEqual((res.status_code, res['Content-Type']), (200, 'application/pdf'))
        self.assertTrue(res.content.startswith(b'%PDF-'))

    def test_the_list_of_imports_names_the_farmers(self):
        self.import_file()
        batches = self.client.get('/api/imports/batches/', {'type': 'farm_parcels'}).json()['batches']
        self.assertEqual(batches[0]['farmers'], [self.ana.full_name, self.ben.full_name])

    def test_the_undo_list_names_the_farmer_of_each_record(self):
        batch = self.import_file()
        labels = [i['label'] for i in self.client.get(f'/api/imports/batches/{batch.pk}/undo-plan/').json()['items']]
        self.assertEqual([label.split(' — ')[0] for label in labels], [self.ana.full_name] * 3 + [self.ben.full_name])

    def test_only_parcel_imports_have_this_page(self):
        other = start_batch('crop_assistance', self.admin, 'a.xlsx')
        self.assertEqual(self.client.get(url(other.pk)).status_code, 404)
        self.assertEqual(self.client.get(url(other.pk, 'report/?format=pdf')).status_code, 404)

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_a_limited_focal_person_sees_only_their_own_import(self):
        focal = support.user('pir-focal', 'EVALUATOR', [support.INSIDE])
        others = self.import_file()
        mine = start_batch('farm_parcels', focal, 'mine.xlsx')
        self.client.force_authenticate(focal)
        self.assertEqual(self.client.get(url(others.pk)).status_code, 404)
        self.assertEqual(self.client.get(url(others.pk, 'report/?format=pdf')).status_code, 404)
        res = self.client.get(url(mine.pk))
        self.assertEqual((res.status_code, res.json()['role']), (200, 'Focal Person'))

    def test_a_citizen_is_refused(self):
        batch = self.import_file()
        self.client.force_authenticate(support.citizen('farmer', self.ana.pk))
        self.assertEqual(self.client.get(url(batch.pk)).status_code, 403)
        self.assertEqual(self.client.get(url(batch.pk, 'report/?format=pdf')).status_code, 403)
