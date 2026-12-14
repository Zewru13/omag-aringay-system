"""The displayed status of a crop, worked out the way a pond's is (fisheries.models.stocking_display_status): Planted, Near Harvest
(expected within 7 days), Late (past the expected date, still growing), Harvested, Forced Harvested, Total Loss. The rows, the status
filter (?display_status=) and the group counts read the same rule."""
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from production.models import CropMonitoringRecord, HarvestRecord
from production.test_monitoring_groups import GROUPS, LIST, crop_type, make_farmer, record

ALL = 'Planted,Near Harvest,Harvested,Total Loss'
LABELS = ('Planted', 'Near Harvest', 'Late', 'Harvested', 'Forced Harvested', 'Total Loss')


class CropDisplayStatusTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.admin = User.objects.create_user(username='ds-admin', password='pw', role='ADMIN', email='ds-admin@x.test')
        cls.farmer = make_farmer('Dina', 'Status')
        cls.crop = crop_type('Ds Rice')
        today = timezone.localdate()

        def make(status, days=None, estimated=False):
            rec = record(cls.farmer, cls.crop)
            # saving works the stored status out from the dates, so the columns under test are set directly
            CropMonitoringRecord.objects.filter(pk=rec.pk).update(
                status=status, date_planted_is_estimated=estimated,
                expected_harvest_date=None if days is None else today + timedelta(days=days))
            return rec

        def harvest(rec, reason=''):
            HarvestRecord.objects.create(monitoring_record=rec, season='Wet', year=2026, crop_name='Ds Rice',
                                         area_harvested_hectares=Decimal('1.00'), volume_kg=Decimal('10'), force_harvest_reason=reason)

        cls.rows = {
            'far': (make('Planted', 30), 'Planted'),
            'stale_planted': (make('Planted', 3), 'Near Harvest'),
            'due_today': (make('Near Harvest', 0), 'Near Harvest'),
            'last_day_of_window': (make('Near Harvest', 7), 'Near Harvest'),
            'past': (make('Near Harvest', -1), 'Late'),
            'past_planted': (make('Planted', -30), 'Late'),
            'estimated': (make('Planted', -30, estimated=True), 'Planted'),
            'undated': (make('Planted'), 'Planted'),
            'harvested': (make('Harvested', -5), 'Harvested'),
            'forced': (make('Harvested', 20), 'Forced Harvested'),
            'lost': (make('Total Loss', -5), 'Total Loss'),
        }
        harvest(cls.rows['harvested'][0])
        harvest(cls.rows['forced'][0], reason='super_typhoon')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def listed(self, **params):
        params.setdefault('status', ALL)
        params.setdefault('farmer', self.farmer.id)
        r = self.client.get(LIST, params)
        self.assertEqual(r.status_code, 200, r.content[:300])
        body = r.json()
        return body['results'] if isinstance(body, dict) else body

    def wanted(self, *labels):
        return {rec.id for rec, label in self.rows.values() if label in labels}

    def test_each_row_says_its_displayed_status(self):
        got = {row['id']: row['display_status'] for row in self.listed()}
        self.assertEqual(got, {rec.id: label for rec, label in self.rows.values()})

    def test_the_status_filter_lists_exactly_the_rows_that_say_it(self):
        for label in LABELS:
            self.assertEqual({row['id'] for row in self.listed(display_status=label)}, self.wanted(label), label)

    def test_several_statuses_can_be_asked_for_together(self):
        got = {row['id'] for row in self.listed(display_status='Near Harvest,Late')}
        self.assertEqual(got, self.wanted('Near Harvest', 'Late'))

    def test_the_grouped_by_farmer_data_says_the_same_status(self):
        r = self.client.get('/api/reports/farmer-crop-history/', {'format': 'json', 'farmer_id': self.farmer.id})
        self.assertEqual(r.status_code, 200, r.content[:300])
        self.assertEqual({row['id']: row['display_status'] for row in r.json()['records']}, {rec.id: label for rec, label in self.rows.values()})

    def test_total_loss_can_be_asked_for_without_naming_stored_statuses(self):
        r = self.client.get(LIST, {'display_status': 'Total Loss', 'farmer': self.farmer.id})
        self.assertEqual({row['id'] for row in r.json()}, self.wanted('Total Loss'))

    def test_an_unknown_status_is_ignored(self):
        self.assertEqual(len(self.listed(display_status='nonsense')), len(self.rows))

    def test_the_groups_count_near_harvest_as_the_rows_say_it(self):
        r = self.client.get(GROUPS, {'group_by': 'farmer', 'status': ALL})
        group = next(g for g in r.json()['results'] if g['id'] == self.farmer.id)
        self.assertEqual(group['near_harvest'], len(self.wanted('Near Harvest')))

    def test_the_groups_follow_the_status_filter(self):
        r = self.client.get(GROUPS, {'group_by': 'farmer', 'status': ALL, 'display_status': 'Forced Harvested'})
        self.assertEqual({g['id']: g['count'] for g in r.json()['results']}, {self.farmer.id: 1})
