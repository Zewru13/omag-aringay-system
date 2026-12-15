"""A crop record and a disaster on it, for the disaster tests."""
import itertools
from datetime import date

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from farmers.models import Farmer
from fisheries.models import FisheriesDisasterReport, Fisherfolk, SpeciesCategory, SpeciesOption, StockingRecord
from production.models import CropDisasterReport, CropMonitoringRecord, CropType

_RSBSA = itertools.count(910501)


def make_record(status='Planted'):
    farmer = Farmer.objects.create(
        rsbsa_number='01-033-02-019-%06d' % next(_RSBSA), first_name='Rule', last_name='Crop', gender='Male',
        birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single')
    record = CropMonitoringRecord.objects.create(
        farmer=farmer, farm_location_barangay='Alaska', land_status='Owner', crop_type=CropType.objects.order_by('id').first(),
        season='Wet', year=2026, date_planted=date(2026, 5, 1), area_planted_ha='1.00')
    if status != 'Planted':
        CropMonitoringRecord.objects.filter(pk=record.pk).update(status=status)
    return farmer, record


def make_disaster(record, admin, **over):
    return CropDisasterReport.objects.create(monitoring_record=record, disaster_type='Flood', date_of_occurrence=date(2026, 6, 1),
                                             area_affected_ha='0.50', estimated_damage='x', reported_by=admin, **over)


class DisasterData(APITestCase):
    """A crop with two disasters (one marked recovered long ago) and a stock with one."""

    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(username='dr-admin', password='pw', role='ADMIN', email='dr-admin@x.test')
        cls.farmer, cls.record = make_record()
        cls.old = make_disaster(cls.record, cls.admin, status='Recovered')   # marked before recovery was removed
        cls.new = make_disaster(cls.record, cls.admin)
        cls.person = Fisherfolk.objects.create(
            first_name='Only', last_name='Record', gender='Male', birthdate=timezone.localdate().replace(year=1990),
            barangay='Poblacion', fisherfolk_type='Aquaculture', rsbsa_number='01-033-02-019-%06d' % next(_RSBSA))
        category, _ = SpeciesCategory.objects.get_or_create(name='Fish')
        species, _ = SpeciesOption.objects.get_or_create(species_name='Tilapia', defaults=dict(
            category=category, culture_environment='Freshwater', culture_duration_days=120,
            default_survival_rate_pct=80, default_avg_body_weight_kg='0.25'))
        cls.stock = StockingRecord.objects.create(
            fisherfolk=cls.person, species=species, date_stocked=timezone.localdate().replace(month=1, day=1), number_of_fingerlings=100,
            season='Dry', year=timezone.localdate().year, area_hectares='1.00')
        cls.pond_report = FisheriesDisasterReport.objects.create(
            stocking_record=cls.stock, disaster_type='Flooding', date_of_occurrence=timezone.localdate(), estimated_damage='x', status='Recovered')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def rows(self, url, **params):
        r = self.client.get(url, params)
        self.assertEqual(r.status_code, 200, r.content[:300])
        body = r.json()
        return body['results'] if isinstance(body, dict) and 'results' in body else body
