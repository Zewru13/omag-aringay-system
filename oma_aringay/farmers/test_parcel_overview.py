"""One farmer's parcels with their crops and the assistance the farmer received, as data and as a PDF (farmers.parcel_overview).

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, datetime

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from core import test_support_scope as support
from core.import_batches import record_created, start_batch
from farmers.models import FarmParcel
from interventions.models import BeneficiaryRecord, DistributionStatus
from production.models import CropMonitoringRecord, CropType


def url(farmer):
    return f'/api/farmers/{farmer.id}/parcels/overview/'


class ParcelOverviewTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = support.user('po-admin', 'ADMIN')
        cls.admin.full_name = 'Ada Admin'
        cls.admin.save(update_fields=['full_name'])
        cls.focal, cls.mine, cls.other = support.two_barangays()
        cls.farmer = cls.mine['farmer']
        cls.parcel = cls.mine['parcel']
        FarmParcel.objects.filter(pk=cls.parcel.pk).update(
            farm_type='Irrigated', cropping_schedule='Double Cropping', classifications=['Prime'], created_by=cls.admin,
            created_at=timezone.make_aware(datetime(2026, 12, 1, 8, 0)))
        crop_type = CropType.objects.create(name='Overview Rice', days_to_harvest=100)
        CropMonitoringRecord.objects.create(farmer=cls.farmer, farm_parcel=cls.parcel, crop_type=crop_type, variety_used='RC 222',
                                            area_planted_ha='2.00', date_planted=date(2026, 6, 1), farm_location_barangay='Samara', season='Wet', year=2026)

        def assistance(day, status, **over):
            row = BeneficiaryRecord.objects.create(farmer=cls.farmer, date_given=day, assistance_type='Seeds', seed_type='Hybrid',
                                                   quantity='2 sack', source_agencies=['DA', 'LGU'], year=day.year, season='Wet', **over)
            BeneficiaryRecord.all_objects.filter(pk=row.pk).update(status=status)

        assistance(date(2026, 3, 1), DistributionStatus.CONFIRMED)
        assistance(date(2026, 5, 1), DistributionStatus.CONFIRMED)
        assistance(date(2027, 1, 1), DistributionStatus.PENDING)          # not yet received
        assistance(date(2026, 4, 1), DistributionStatus.NOT_RECEIVED)

    def get(self, farmer, account=None, suffix=''):
        self.client.force_authenticate(account or self.admin)
        return self.client.get(url(farmer) + suffix)

    def test_the_farmers_parcels_with_their_details_and_crops(self):
        data = self.get(self.farmer).json()
        self.assertEqual(data['farmer'], {'id': self.farmer.id, 'name': self.farmer.full_name, 'rsbsa': self.farmer.rsbsa_number})
        self.assertEqual(len(data['parcels']), 1)
        parcel = data['parcels'][0]
        self.assertEqual(
            {k: parcel[k] for k in ('id', 'parcel_number', 'barangay', 'area_hectares', 'land_ownership', 'farm_type',
                                    'cropping_schedule', 'classifications', 'date_registered', 'registered_by')},
            {'id': self.parcel.id, 'parcel_number': self.parcel.parcel_number, 'barangay': 'Samara', 'area_hectares': '5.00',
             'land_ownership': 'Owner', 'farm_type': 'Irrigated', 'cropping_schedule': 'Double Cropping', 'classifications': ['Prime'],
             'date_registered': '2026-12-01', 'registered_by': 'Ada Admin'})
        self.assertEqual([(c['name'], c['variety'], c['area'], c['date_planted']) for c in parcel['crops']],
                         [('Overview Rice', 'RC 222', '2.00', '2026-06-01')])
        self.assertEqual([(c['name'], c['area']) for c in parcel['listed_crops']], [('Inside Greens', '1.00')])

    def test_only_assistance_the_farmer_has_received_newest_first(self):
        rows = self.get(self.farmer).json()['assistance']
        self.assertEqual([r['date'] for r in rows], ['2026-05-01', '2026-03-01'])
        self.assertEqual(rows[0], {'date': '2026-05-01', 'type': 'Seeds', 'item': 'Hybrid', 'quantity': '2 sack', 'agencies': ['DA', 'LGU']})

    def test_an_old_parcel_takes_date_and_person_from_its_import_or_shows_nothing(self):
        FarmParcel.objects.filter(pk=self.parcel.pk).update(created_at=None, created_by=None)
        parcel = self.get(self.farmer).json()['parcels'][0]
        self.assertEqual((parcel['date_registered'], parcel['registered_by']), (None, ''))
        batch = start_batch('farm_parcels', self.admin, 'old.xlsx')
        record_created(batch, FarmParcel.objects.get(pk=self.parcel.pk))
        parcel = self.get(self.farmer).json()['parcels'][0]
        self.assertEqual((parcel['date_registered'], parcel['registered_by']), (timezone.localdate().isoformat(), 'Ada Admin'))

    def test_a_farmer_with_nothing_has_empty_lists_and_a_report_that_says_so(self):
        farmer = support.side('Samara', 'Empty')['farmer']
        FarmParcel.objects.filter(farmer=farmer).delete()
        data = self.get(farmer).json()
        self.assertEqual((data['parcels'], data['assistance']), ([], []))
        preview = self.get(farmer, suffix='report/').json()
        self.assertEqual([s['empty'] for s in preview['sections']], ['No farm parcels on record.', 'No assistance on record.'])
        self.assertEqual(self.get(farmer, suffix='report/?format=pdf').status_code, 200)

    def test_the_report_is_a_pdf_of_all_the_parcels_or_of_one(self):
        second = FarmParcel.objects.create(farmer=self.farmer, parcel_number='', area_hectares='1.00', land_ownership='Owner',
                                           barangay='Samara')
        response = self.get(self.farmer, suffix='report/?format=pdf')
        self.assertEqual((response.status_code, response['Content-Type']), (200, 'application/pdf'))
        titles = [s['title'] for s in self.get(self.farmer, suffix='report/').json()['sections']]
        self.assertIn(f'Parcel {self.parcel.parcel_number}', titles)
        self.assertIn('Parcel (no number)', titles)
        titles = [s['title'] for s in self.get(self.farmer, suffix=f'report/?parcel={second.id}').json()['sections']]
        self.assertEqual([t for t in titles if t.startswith('Parcel ')], ['Parcel (no number)'])

    def test_a_parcel_of_another_farmer_is_not_found(self):
        for value in (self.other['parcel'].id, 'x', '999999'):
            self.assertEqual(self.get(self.farmer, suffix=f'report/?parcel={value}&format=pdf').status_code, 404, value)

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_a_focal_person_gets_only_farmers_of_their_barangays(self):
        for suffix in ('', 'report/?format=pdf'):
            self.assertEqual(self.get(self.farmer, self.focal, suffix).status_code, 200, suffix)
            self.assertEqual(self.get(self.other['farmer'], self.focal, suffix).status_code, 404, suffix)

    def test_a_farmers_own_account_cannot_use_it(self):
        account = support.citizen('FARMER', self.farmer.id)
        for suffix in ('', 'report/'):
            self.assertEqual(self.get(self.farmer, account, suffix).status_code, 403, suffix)
