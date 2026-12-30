"""The harvest outlook of Crop Forecasting and Fisheries Forecasting (staff): what is still growing, by expected harvest date and crop / species, and the
filters it shares with the lists: a month of expected harvests on the list and on the grouped view, and the soonest harvest first.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from farmers.models import FarmParcel
from fisheries.models import Fisherfolk, SpeciesCategory, SpeciesOption, StockingRecord
from production.models import CropMonitoringRecord
from production.test_farmer_scope import make_crop, make_farmer, make_staff

CROPS, CROP_OUTLOOK = '/api/production/monitoring/', '/api/production/forecast-outlook/'
FISH, FISH_OUTLOOK = '/api/fisheries/stocking/', '/api/fisheries/forecast-outlook/'
CROP_GROUPED, FISH_GROUPED = '/api/reports/farmer-crop-history/', '/api/fisheries/stocking/history/'
_RSBSA = itertools.count(975001)


class Base(APITestCase):
    def get(self, url, **params):
        r = self.client.get(url, params)
        self.assertEqual(r.status_code, 200, r.content[:300])
        return r.json()

    def ids(self, url, **params):
        body = self.get(url, **params)
        rows = body if isinstance(body, list) else body.get('results', body.get('records'))
        return [row['id'] for row in rows]


class CropOutlookTests(Base):
    @classmethod
    def setUpTestData(cls):
        cls.admin = make_staff('fo-admin')
        cls.ana, cls.ben = make_farmer('Ana', 'Outlook'), make_farmer('Ben', 'Forecast')
        cls.today = timezone.localdate()

        def crop(farmer, status, days, kg):
            rec = make_crop(farmer, status='Planted', date_planted=date(2026, 3, 1))
            expected = None if days is None else cls.today + timedelta(days=days)
            CropMonitoringRecord.objects.filter(pk=rec.pk).update(status=status, expected_harvest_date=expected, estimated_yield_kg=kg)
            return rec

        cls.late = crop(cls.ana, 'Planted', -3, Decimal('100'))
        cls.soon = crop(cls.ana, 'Near Harvest', 5, Decimal('200'))
        cls.soon_too = crop(cls.ben, 'Planted', 5, None)
        cls.later = crop(cls.ben, 'Planted', 60, Decimal('400'))
        cls.undated = crop(cls.ben, 'Planted', None, Decimal('50'))
        cls.harvested = crop(cls.ana, 'Harvested', 5, Decimal('999'))
        cls.lost = crop(cls.ana, 'Total Loss', 5, Decimal('999'))

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def by_date(self, **params):
        return {row['expected']: (row['count'], row['estimated_kg'], row['missing']) for row in self.get(CROP_OUTLOOK, **params)['rows']}

    def day(self, n):
        return (self.today + timedelta(days=n)).isoformat()

    def test_growing_crops_by_date_with_the_ones_that_have_no_estimate_counted(self):
        self.assertEqual(self.by_date(), {self.day(-3): (1, 100.0, 0), self.day(5): (2, 200.0, 1), self.day(60): (1, 400.0, 0), None: (1, 50.0, 0)})
        self.assertEqual({row['group'] for row in self.get(CROP_OUTLOOK)['rows']}, {self.late.crop_type.name})

    def test_it_follows_the_search_but_not_the_status_or_the_month(self):
        self.assertEqual(set(self.by_date(search='Ben')), {self.day(5), self.day(60), None})
        self.assertEqual(len(self.by_date(forecast_status='Harvested', expected_from=self.day(50))), 4)

    def test_a_purged_parcel_leaves_the_outlook_with_the_list(self):
        parcel = FarmParcel.objects.create(farmer=self.ana, barangay='Poblacion', area_hectares=Decimal('5'), purged_at=timezone.now())
        CropMonitoringRecord.objects.filter(pk=self.late.pk).update(farm_parcel=parcel)
        self.assertNotIn(self.day(-3), self.by_date())

    def test_the_list_and_the_grouped_view_take_a_month_of_expected_harvests(self):
        window = {'expected_from': self.day(0), 'expected_to': self.day(30)}
        self.assertEqual(set(self.ids(CROPS, status='Planted,Near Harvest', **window)), {self.soon.id, self.soon_too.id})
        self.assertEqual(set(self.ids(CROP_GROUPED, format='json', **window)), {self.soon.id, self.soon_too.id, self.harvested.id, self.lost.id})

    def test_the_grouped_view_follows_the_search(self):
        self.assertEqual(set(self.ids(CROP_GROUPED, format='json', search='forecast ben')), {self.soon_too.id, self.later.id, self.undated.id})

    def test_office_accounts_only(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(CROP_OUTLOOK).status_code, 401)


class FishOutlookTests(Base):
    @classmethod
    def setUpTestData(cls):
        cls.admin = make_staff('fo-admin-fish')
        cls.today = timezone.localdate()
        person = Fisherfolk.objects.create(first_name='Fe', last_name='Outlook', gender='Female', birthdate=date(1990, 1, 1), barangay='Poblacion',
                                           fisherfolk_type='Aquaculture', rsbsa_number='01-033-02-019-%06d' % next(_RSBSA))
        category, _ = SpeciesCategory.objects.get_or_create(name='Fish')
        species = SpeciesOption.objects.create(species_name='FO Tilapia', category=category, culture_environment='Freshwater', culture_duration_days=120,
                                               default_survival_rate_pct=Decimal('80'), default_avg_body_weight_kg=Decimal('0.25'))

        def stock(status, days, kg):
            rec = StockingRecord.objects.create(fisherfolk=person, species=species, culture_type='Pond', date_stocked=date(2026, 3, 1),
                                                number_of_fingerlings=100, season='Dry', year=2026, pond_location_barangay='Poblacion')
            StockingRecord.objects.filter(pk=rec.pk).update(status=status, expected_harvest_date=cls.today + timedelta(days=days), estimated_harvest_kg=kg)
            return rec

        cls.harvested = stock('Harvested', -40, Decimal('70'))
        cls.later = stock('Stocked', 60, Decimal('40'))
        cls.late = stock('Stocked', -3, Decimal('10'))
        cls.soon = stock('Stocked', 5, None)
        cls.lost = stock('Total Loss', 5, Decimal('99'))

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def test_growing_stocks_by_date(self):
        rows = self.get(FISH_OUTLOOK, status='Harvested')['rows']
        self.assertEqual([(r['expected'], r['group'], r['count'], r['estimated_kg'], r['missing']) for r in rows], [
            ((self.today - timedelta(days=3)).isoformat(), 'FO Tilapia', 1, 10.0, 0),
            ((self.today + timedelta(days=5)).isoformat(), 'FO Tilapia', 1, None, 1),
            ((self.today + timedelta(days=60)).isoformat(), 'FO Tilapia', 1, 40.0, 0),
        ])

    def test_the_forecast_order_is_the_soonest_harvest_first_then_the_harvested(self):
        self.assertEqual(self.ids(FISH, status='Stocked,Near Harvest,Harvested', ordering='forecast'), [self.late.id, self.soon.id, self.later.id, self.harvested.id])

    def test_the_list_and_the_grouped_view_take_a_month_of_expected_harvests(self):
        window = {'expected_from': self.today.isoformat(), 'expected_to': (self.today + timedelta(days=30)).isoformat()}
        self.assertEqual(self.ids(FISH, status='Stocked,Near Harvest', **window), [self.soon.id])
        self.assertEqual(set(self.ids(FISH_GROUPED, **window)), {self.soon.id, self.lost.id})

    def test_a_fisherfolk_or_farmer_account_has_no_office_outlook(self):
        from django.contrib.auth import get_user_model
        citizen = get_user_model().objects.create_user(username='fo-citizen', password='pw', role='CITIZEN', email='fo-citizen@x.test')
        self.client.force_authenticate(citizen)
        self.assertEqual([self.client.get(url).status_code for url in (FISH_OUTLOOK, CROP_OUTLOOK)], [403, 403])
