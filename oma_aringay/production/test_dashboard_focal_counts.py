"""The two counts the Focal Person Dashboard adds: harvests within 7 days (or late) and disasters not yet recovered, per sector, within the
person's barangays and sector.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from core.test_focal_scope_sweep import everything
from core.test_support_scope import INSIDE, OUTSIDE, user
from fisheries.models import StockingRecord
from production.models import CropDisasterReport, CropMonitoringRecord

URL = '/api/production/dashboard/activity-status/'


def counts(client, account):
    client.force_authenticate(account)
    data = client.get(URL).json()
    return {s: (data[s]['harvest_soon'], data[s]['active_disasters']) for s in ('crop', 'fisheries')}


@override_settings(FOCAL_SCOPE_ENABLED=True)
class FocalCountTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.inside, cls.outside = everything(INSIDE, 'In'), everything(OUTSIDE, 'Out')
        cls.admin = user('fc-admin', 'ADMIN')
        cls.both = user('fc-both', 'EVALUATOR', [INSIDE])
        cls.fish = user('fc-fish', 'EVALUATOR', [INSIDE])
        cls.fish.monitoring_sector = 'FISHERFOLK'
        cls.fish.save(update_fields=['monitoring_sector'])

    def setUp(self):
        today = timezone.localdate()
        for x in (self.inside, self.outside):
            # one crop due in 5 days, one late; the harvested one is not counted whatever its date
            CropMonitoringRecord.objects.filter(pk=x['planting'].pk).update(status='Planted', expected_harvest_date=today + timedelta(days=5))
            CropMonitoringRecord.objects.filter(pk=x['harvested'].pk).update(expected_harvest_date=today - timedelta(days=3))
            StockingRecord.objects.filter(pk=x['stocking'].pk).update(status='Stocked', expected_harvest_date=today - timedelta(days=2))
            # the sample's other open stock is due later, so only the one above counts
            StockingRecord.objects.filter(fisherfolk=x['fisher']).exclude(pk=x['stocking'].pk).update(expected_harvest_date=today + timedelta(days=60))

    def test_counts_growing_records_due_within_seven_days_or_late(self):
        self.assertEqual(counts(self.client, self.both), {'crop': (1, 1), 'fisheries': (1, 2)})
        later = timezone.localdate() + timedelta(days=8)
        CropMonitoringRecord.objects.filter(pk=self.inside['planting'].pk).update(expected_harvest_date=later)
        self.assertEqual(counts(self.client, self.both)['crop'][0], 0)

    def test_harvested_total_loss_and_recovered_are_not_counted(self):
        CropMonitoringRecord.objects.filter(pk=self.inside['planting'].pk).update(status='Total Loss')
        # by the crop, not by inside['disaster']: that name holds the fisheries report, whose number only sometimes matches
        CropDisasterReport.objects.filter(monitoring_record=self.inside['planting']).update(status='Recovered')
        StockingRecord.objects.filter(pk=self.inside['stocking'].pk).update(status='Harvested')
        self.assertEqual(counts(self.client, self.both), {'crop': (0, 0), 'fisheries': (0, 2)})

    def test_only_the_focal_persons_barangays_and_sector(self):
        self.assertEqual(counts(self.client, self.fish), {'crop': (0, 0), 'fisheries': (1, 2)})
        self.assertEqual(counts(self.client, self.admin), {'crop': (2, 2), 'fisheries': (2, 4)})
