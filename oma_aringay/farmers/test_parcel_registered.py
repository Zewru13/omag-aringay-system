"""Who added a farm parcel and when (FarmParcel.created_by / created_at), for every way a parcel is added.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APITestCase

from core.import_undo import build_plan
from core.models import ImportBatch
from farmers.models import FarmParcel
from farmers.parcel_import import ALL_HEADERS, PARCEL_HEADERS
from farmers.test_parcel_import import make_farmer, parcel_row, xlsx


def body(number):
    return {'parcel_number': number, 'area_hectares': '1.00', 'barangay': 'Alaska', 'land_ownership': 'Owner',
            'farm_type': 'Irrigated', 'cropping_schedule': 'Single Cropping'}


NUMBERS = [f'01-33-02-005-001-02-{n:03d}' for n in range(101, 106)]


class ParcelRegisteredTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.admin = User.objects.create_user(username='pr-admin', password='pw', role='ADMIN', email='pr-admin@x.test')
        cls.other = User.objects.create_user(username='pr-other', password='pw', role='ADMIN', email='pr-other@x.test')
        cls.farmer = make_farmer('Registered')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def added_by_admin(self, number):
        parcel = FarmParcel.objects.get(parcel_number=number)
        self.assertEqual(parcel.created_by, self.admin, number)
        self.assertIsNotNone(parcel.created_at, number)

    def upload(self, url, headers, row):
        res = self.client.post(url, {'file': xlsx(headers, [row])}, format='multipart')
        self.assertEqual(res.status_code, 200, res.content)

    def test_each_way_of_adding_a_parcel_records_who_and_when(self):
        base = f'/api/farmers/{self.farmer.id}/parcels/'
        for url, data, number in ((base, body(NUMBERS[0]), NUMBERS[0]),
                                  (base + 'create/', body(NUMBERS[1]), NUMBERS[1]),
                                  (base + 'bulk/', [body(NUMBERS[2])], NUMBERS[2])):
            res = self.client.post(url, data, format='json')
            self.assertEqual(res.status_code, 201, (url, res.content))
            self.added_by_admin(number)
        self.upload(base + 'import/', PARCEL_HEADERS, parcel_row(number=NUMBERS[3], area='2'))
        self.added_by_admin(NUMBERS[3])
        self.upload('/api/farmers/parcels/bulk-import/', ALL_HEADERS,
                    [self.farmer.rsbsa_number, *parcel_row(number=NUMBERS[4], area='2')])
        self.added_by_admin(NUMBERS[4])

    def test_a_request_cannot_say_who_added_it(self):
        res = self.client.post(f'/api/farmers/{self.farmer.id}/parcels/',
                               {**body(NUMBERS[0]), 'created_by': self.other.id, 'created_at': '2001-01-01'}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        parcel = FarmParcel.objects.get(parcel_number=NUMBERS[0])
        self.assertEqual(parcel.created_by, self.admin)
        self.assertNotEqual(parcel.created_at.year, 2001)

    def test_an_import_recorded_before_these_columns_still_undoes(self):
        # A fingerprint taken before the columns existed did not include who added the parcel, so it must not count now.
        self.upload(f'/api/farmers/{self.farmer.id}/parcels/import/', PARCEL_HEADERS, parcel_row(number=NUMBERS[0]))
        FarmParcel.objects.filter(parcel_number=NUMBERS[0]).update(created_by=self.other, created_at=None)
        plan = build_plan(ImportBatch.objects.get())
        self.assertEqual([(p.can_undo, p.reason) for p in plan], [(True, '')] * len(plan))


class ParcelRegisteredMigrationTests(APITestCase):
    def test_parcels_that_already_exist_get_no_date(self):
        # Django fills an auto_now_add column with "now" for the rows already there, which would date every old parcel to the day of the
        # deploy. The migration must add the column empty.
        out = StringIO()
        call_command('sqlmigrate', 'farmers', '0038', stdout=out)
        self.assertNotRegex(out.getvalue(), r"20\d\d-\d\d-\d\d")
