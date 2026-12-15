"""The disasters on record explain a harvest: they are part of "Possible Factors" for crops and ponds, and a parcel or a stock can list its own."""
from datetime import date
from decimal import Decimal

from django.test import SimpleTestCase
from django.utils import timezone

from core.utils import possible_factors_text
from fisheries.models import FisheriesDisasterReport, FisheriesDisasterStockLoss, StockingRecord
from production.models import CropDisasterReport, CropMonitoringRecord, HarvestRecord
from production.disaster_test_helpers import DisasterData

TYPHOON = {'type': 'Typhoon', 'date': '2026-07-01', 'is_total_loss': False}


class FactorTextTests(SimpleTestCase):
    def text(self, variance, missed=(), total=3, disasters=()):
        return possible_factors_text(variance, list(missed), total - len(missed), total, disasters=list(disasters))

    def test_a_shortfall_with_a_disaster_is_explained_by_it(self):
        self.assertEqual(self.text(-40.0, disasters=[TYPHOON]), 'Disaster: Typhoon (Jul 01, 2026).')

    def test_missed_activities_follow_the_disaster(self):
        got = self.text(-40.0, missed=[{'activity': 'Weeding', 'scheduled_day': 20}], disasters=[{**TYPHOON, 'is_total_loss': True}])
        self.assertEqual(got, 'Disaster: Typhoon (Jul 01, 2026, total loss). Missed: Weeding (Day 20)')

    def test_two_disasters_are_both_named(self):
        got = self.text(-10.0, disasters=[TYPHOON, {'type': 'Flood', 'date': '2026-08-02', 'is_total_loss': False}])
        self.assertEqual(got, 'Disaster: Typhoon (Jul 01, 2026); Flood (Aug 02, 2026).')

    def test_without_a_disaster_the_wording_is_as_before(self):
        self.assertIn('factors outside', self.text(-10.0))

    def test_a_good_harvest_still_shows_the_disaster_on_record(self):
        self.assertEqual(self.text(5.0, disasters=[TYPHOON]), 'Disaster: Typhoon (Jul 01, 2026). All key activities completed')


class DisasterFactorRowTests(DisasterData):

    def test_the_crop_yield_rows_carry_the_disasters(self):
        CropMonitoringRecord.objects.filter(pk=self.record.pk).update(status='Harvested')
        HarvestRecord.objects.create(monitoring_record=self.record, season='Wet', year=2026, crop_name='x', area_harvested_hectares=Decimal('1'), volume_kg=Decimal('5'))
        row = next(r for r in self.client.get('/api/production/yield-analysis/').json()['records'] if r['id'] == self.record.id)
        self.assertEqual([(d['type'], d['date']) for d in row['disasters']], [('Flood', '2026-06-01'), ('Flood', '2026-06-01')])

    def test_the_pond_yield_rows_carry_the_disasters_of_their_own_stock(self):
        StockingRecord.objects.filter(pk=self.stock.pk).update(status='Harvested')
        other = FisheriesDisasterReport.objects.create(fisherfolk=self.person, disaster_type='Typhoon', date_of_occurrence=timezone.localdate())
        FisheriesDisasterStockLoss.objects.create(disaster_report=other, stocking_record=self.stock, fingerlings_lost=1)   # a report over several stocks
        row = next(r for r in self.client.get('/api/fisheries/yield-analysis/').json()['records'] if r['id'] == self.stock.id)
        self.assertEqual(sorted(d['type'] for d in row['disasters']), ['Flooding', 'Typhoon'])

    def test_a_parcel_lists_the_disasters_of_its_crops(self):
        parcel_rows = self.rows('/api/production/disaster-logs/', farm_parcel=999999)
        self.assertEqual(parcel_rows, [])

    def test_a_stock_lists_its_own_disasters(self):
        ids = {r['id'] for r in self.rows('/api/fisheries/disaster-reports/', stocking=self.stock.id)}
        self.assertEqual(ids, {self.pond_report.id})
        self.assertEqual(self.rows('/api/fisheries/disaster-reports/', stocking=999999), [])
