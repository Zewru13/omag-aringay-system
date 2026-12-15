"""A forced harvest of a crop: it gives nothing before the crop's first harvest day (0 is recorded) and, after it, cannot be more than the
estimate for the area harvested. Run ONLY against an isolated test database (never the shared Supabase database)."""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from farmers.models import FarmParcel, Farmer
from production.forced_limits import estimate_for_area, first_harvest_date, gives_nothing_yet
from production.models import CropMonitoringRecord, CropType, HarvestRecord

MULTI_URL = '/api/production/forced-harvest/'
CREATE_URL = '/api/production/create/'
_RSBSA = itertools.count(950001)


class ForcedLimitTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(username='fl-adm', password='pw', role='ADMIN', email='fl@x.test')
        cls.farmer = Farmer.objects.create(rsbsa_number='01-033-02-019-%06d' % next(_RSBSA), first_name='Ana', last_name='Limit', gender='Female',
                                           birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single')
        cls.parcel = FarmParcel.objects.create(farmer=cls.farmer, parcel_number='LIM-1', area_hectares='9.00', land_ownership='Owner', barangay='Alaska')
        cls.plain = CropType.objects.create(name='Limit Plain', days_to_harvest=100, allowed_units=['kg', 'Sack'])               # no setting: half of the growing time
        cls.early = CropType.objects.create(name='Limit Early', days_to_harvest=100, first_harvest_day=10)
        cls.late = CropType.objects.create(name='Limit Late', days_to_harvest=100, first_harvest_day=70)

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def crop(self, crop_type, planted_days_ago, estimate=None, area='1.00'):
        record = CropMonitoringRecord.objects.create(
            farmer=self.farmer, farm_parcel=self.parcel, farm_location_barangay='Alaska', land_status='Owner', crop_type=crop_type, season='Wet',
            year=2026, date_planted=date.today() - timedelta(days=planted_days_ago), area_planted_ha=area, status='Planted')
        CropMonitoringRecord.objects.filter(pk=record.pk).update(estimated_yield_kg=estimate, expected_harvest_date=record.date_planted + timedelta(days=100))
        record.refresh_from_db()
        return record

    def force(self, crop, volume='100', area='1.00', **item):
        data = {'harvest_date': str(date.today()), 'force_harvest_reason': 'upcoming_typhoon', 'remarks': '',
                'crops': [{'monitoring_record': crop.id, 'area_harvested_hectares': area, 'volume_kg': volume, 'unit_of_measure': 'kg', **item}]}
        return self.client.post(MULTI_URL, data, format='json')

    # the first harvest day ------------------------------------------------------------------
    def test_the_first_harvest_day_is_the_crop_types_or_half_the_growing_time(self):
        today = date.today()
        self.assertEqual(first_harvest_date(self.crop(self.early, 20)), today - timedelta(days=20) + timedelta(days=10))
        self.assertEqual(first_harvest_date(self.crop(self.plain, 20)), today - timedelta(days=20) + timedelta(days=50))
        self.assertIsNone(first_harvest_date(CropMonitoringRecord(date_planted=None)))
        crop = self.crop(self.plain, 20)
        self.assertTrue(gives_nothing_yet(crop, today))
        self.assertFalse(gives_nothing_yet(crop, today + timedelta(days=40)))
        self.assertFalse(gives_nothing_yet(crop, None))

    def test_a_forced_harvest_before_that_day_records_zero_whatever_was_sent(self):
        for crop_type, planted in ((self.plain, 20), (self.late, 60)):
            crop = self.crop(crop_type, planted)
            res = self.force(crop, volume='100')
            self.assertEqual(res.status_code, 201, res.content)
            harvest = HarvestRecord.objects.get(monitoring_record=crop)
            self.assertEqual(harvest.volume_kg, Decimal('0.00'), crop_type.name)
            crop.refresh_from_db()
            self.assertEqual(crop.status, 'Harvested')

    def test_a_counted_quantity_before_that_day_is_zero_too_and_needs_no_unit_weight(self):
        crop = self.crop(self.plain, 20)
        res = self.force(crop, volume=None, quantity_harvested='12', unit_of_measure='Sack')
        self.assertEqual(res.status_code, 201, res.content)
        harvest = HarvestRecord.objects.get(monitoring_record=crop)
        self.assertEqual((harvest.volume_kg, harvest.quantity_harvested), (Decimal('0.00'), Decimal('0.00')))

    def test_a_forced_harvest_on_or_after_that_day_records_what_was_sent(self):
        crop = self.crop(self.early, 20)
        self.assertEqual(self.force(crop, volume='100').status_code, 201)
        self.assertEqual(HarvestRecord.objects.get(monitoring_record=crop).volume_kg, Decimal('100.00'))

    def test_the_single_crop_record_harvest_form_follows_the_same_rule(self):
        crop = self.crop(self.late, 60)
        body = {'monitoring_record': crop.id, 'farm_parcel': self.parcel.id, 'harvest_start_date': str(date.today()), 'season': 'Wet', 'year': 2026,
                'crop_name': crop.crop_type.name, 'area_harvested_hectares': '1.00', 'volume_kg': '80', 'unit_of_measure': 'kg',
                'force_harvest_reason': 'upcoming_typhoon'}
        res = self.client.post(CREATE_URL, body, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(HarvestRecord.objects.get(monitoring_record=crop).volume_kg, Decimal('0.00'))

    # the estimate -------------------------------------------------------------------------------
    def test_a_forced_harvest_cannot_be_more_than_the_estimate(self):
        crop = self.crop(self.early, 20, estimate='200.00')
        res = self.force(crop, volume='200.01')
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('estimate for the area harvested (200.00 kg)', res.json()['detail'])
        self.assertFalse(HarvestRecord.objects.filter(monitoring_record=crop).exists())
        self.assertEqual(self.force(crop, volume='200.00').status_code, 201)

    def test_the_limit_is_the_share_for_the_area_harvested(self):
        crop = self.crop(self.early, 20, estimate='200.00', area='2.00')
        self.assertEqual(estimate_for_area(crop, '0.50'), Decimal('50.00'))
        self.assertEqual(self.force(crop, volume='50.01', area='0.50').status_code, 400)
        self.assertEqual(self.force(crop, volume='50.00', area='0.50').status_code, 201)

    def test_no_estimate_means_no_limit_and_an_ordinary_harvest_is_never_limited(self):
        crop = self.crop(self.early, 20, estimate=None)
        self.assertIsNone(estimate_for_area(crop, '1'))
        self.assertEqual(self.force(crop, volume='99999').status_code, 201)
        on_time = self.crop(self.early, 100, estimate='200.00')
        body = {'monitoring_record': on_time.id, 'farm_parcel': self.parcel.id, 'harvest_start_date': str(date.today()), 'season': 'Wet', 'year': 2026,
                'crop_name': on_time.crop_type.name, 'area_harvested_hectares': '1.00', 'volume_kg': '500', 'unit_of_measure': 'kg'}
        self.assertEqual(self.client.post(CREATE_URL, body, format='json').status_code, 201)

    def test_the_crop_type_can_be_given_a_first_harvest_day(self):
        res = self.client.patch(f'/api/production/crop-types/{self.plain.id}/', {'first_harvest_day': 40}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['first_harvest_day'], 40)
        self.assertEqual(self.client.patch(f'/api/production/crop-types/{self.plain.id}/', {'first_harvest_day': None}, format='json').status_code, 200)
        self.plain.refresh_from_db()
        self.assertIsNone(self.plain.first_harvest_day)

    def test_the_first_harvest_day_must_fit_the_growing_time(self):
        for value in (0, 101):
            res = self.client.patch(f'/api/production/crop-types/{self.plain.id}/', {'first_harvest_day': value}, format='json')
            self.assertEqual(res.status_code, 400, value)
            self.assertIn('first_harvest_day', res.json())

    def test_the_crop_record_tells_the_screen_its_first_harvest_date(self):
        crop = self.crop(self.early, 20)
        res = self.client.get(f'/api/production/monitoring/{crop.id}/')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['first_harvest_date'], str(date.today() - timedelta(days=10)))


class ForcedHarvestDetailFactorsTests(ForcedLimitTests):
    """The details window of a forced harvest: Estimated vs Actual, and the factors from the activities that were due by the harvest day."""

    def test_each_crop_of_the_event_carries_its_estimate_actual_and_activity_factors(self):
        from production.models import CropActivityLog, CropActivityStage
        crop = self.crop(self.early, 20, estimate='200.00')
        for name, day in (('Weeding', 5), ('Fertilizer Application', 15), ('Spraying', 60)):
            CropActivityStage.objects.create(crop_type=self.early, stage_name=name, day_after_planting=day, priority='HIGH')
        CropActivityLog.objects.create(monitoring_record=crop, activity_type='Fertilizer Application', date_of_activity=date.today() - timedelta(days=5),
                                       target_day=15)
        self.assertEqual(self.force(crop, volume='100').status_code, 201)
        harvest = HarvestRecord.objects.get(monitoring_record=crop)
        res = self.client.get(f'/api/production/forced-harvest/{harvest.id}/')
        self.assertEqual(res.status_code, 200, res.content)
        row = res.json()['crops'][0]
        self.assertEqual((row['estimated_kg'], row['actual_kg'], row['variance_pct']), ('200.00', '100.00', -50.0))
        # Spraying (day 60) was never due: the crop was harvested on day 20
        self.assertEqual(row['activities'], {'due': 2, 'done': 1, 'missed': [{'activity': 'Weeding', 'scheduled_day': 5}]})
        self.assertEqual(row['factors'], 'Missed: Weeding (Day 5)')

    def test_a_crop_with_no_estimate_has_no_variance_and_says_so(self):
        crop = self.crop(self.early, 20, estimate=None)
        self.assertEqual(self.force(crop, volume='100').status_code, 201)
        row = self.client.get(f'/api/production/forced-harvest/{HarvestRecord.objects.get(monitoring_record=crop).id}/').json()['crops'][0]
        self.assertEqual((row['estimated_kg'], row['variance_pct']), (None, None))
        self.assertTrue(row['factors'])
