"""Several activities of ONE crop logged together: POST /api/production/monitoring/<id>/logs/catch-up/.

Someone who did the scheduled work but is only logging it now (for example at harvest) saves it in one go, each entry with its own
date and details. Each is checked exactly like a single log on that crop, is tied to the schedule step it was ticked from, and all or
nothing is saved."""
from datetime import date, timedelta

from rest_framework.test import APITestCase

from associations.models import FarmersOrganization, FarmersOrganizationMember
from core.models import Notification
from production.models import CropActivityLog, CropActivityStage, CropMonitoringRecord, CropType
from production.test_bulk_crop_logs import make_citizen, make_farmer


class CatchUpLogTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        from django.contrib.auth import get_user_model
        cls.admin = get_user_model().objects.create_user(username='cu-adm', password='pw', role='ADMIN', email='cua@x.test')
        cls.ana, cls.ana_parcel = make_farmer('Cuana')
        cls.ben, cls.ben_parcel = make_farmer('Cuben')
        cls.ana_user = make_citizen('cu-ana', 'FARMER', cls.ana.id)
        cls.ben_user = make_citizen('cu-ben', 'FARMER', cls.ben.id)
        cls.rice = CropType.objects.create(name='Catch Up Rice', days_to_harvest=100, planting_type='Seed')
        CropActivityStage.objects.create(crop_type=cls.rice, stage_name='Basal Fertilizer', day_after_planting=14, window_days=3)
        CropActivityStage.objects.create(crop_type=cls.rice, stage_name='Weeding', day_after_planting=30, window_days=3)

    def setUp(self):
        self.planted = date.today() - timedelta(days=60)
        self.crop = CropMonitoringRecord.objects.create(
            farmer=self.ana, farm_parcel=self.ana_parcel, farm_location_barangay='Alaska', land_status='Owner', crop_type=self.rice,
            season='Wet', year=self.planted.year, date_planted=self.planted, area_planted_ha='1.00', status='Planted', variety_used='')
        self.client.force_authenticate(self.ana_user)

    def url(self, crop=None):
        return f'/api/production/monitoring/{(crop or self.crop).id}/logs/catch-up/'

    def day(self, n):
        return str(self.planted + timedelta(days=n))

    def two(self, **second):
        entry = {'activity_type': 'Weeding', 'target_day': 30, 'date_of_activity': self.day(31)}
        entry.update(second)
        return {'entries': [{'activity_type': 'Basal Fertilizer', 'target_day': 14, 'date_of_activity': self.day(20),
                             'fertilizer_type': 'Urea', 'quantity_applied': '2', 'quantity_unit': 'bags'}, entry]}

    def test_each_activity_is_saved_with_its_own_date_details_and_late_mark(self):
        r = self.client.post(self.url(), self.two(), format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()['logged'], 2)
        basal = CropActivityLog.objects.get(monitoring_record=self.crop, activity_type='Basal Fertilizer')
        weeding = CropActivityLog.objects.get(monitoring_record=self.crop, activity_type='Weeding')
        self.assertEqual((str(basal.date_of_activity), basal.target_day, basal.is_late), (self.day(20), 14, True))   # past day 14 + 3
        self.assertEqual((str(weeding.date_of_activity), weeding.target_day, weeding.is_late), (self.day(31), 30, False))
        self.assertEqual((basal.fertilizer_type, basal.quantity_unit, basal.recorded_by_id), ('Urea', 'bags', self.ana_user.id))
        steps = self.client.get(f'/api/production/monitoring/{self.crop.id}/suggestions/').json()['suggestions']
        self.assertEqual([s['status'] for s in steps], ['done', 'done'])

    def test_one_bad_entry_saves_nothing_and_is_named(self):
        r = self.client.post(self.url(), self.two(date_of_activity=str(date.today() + timedelta(days=1))), format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('Weeding', r.json()['detail'])
        self.assertIn('future', r.json()['detail'])
        self.assertEqual(r.json()['errors'][0]['index'], 1)
        self.assertEqual(CropActivityLog.objects.count(), 0)

    def test_the_list_of_entries_is_checked(self):
        for body in ({}, {'entries': []}, {'entries': 'Weeding'}, {'entries': ['Weeding']},
                     {'entries': [{'activity_type': 'Weeding', 'date_of_activity': self.day(30)}] * 101}):
            self.assertEqual(self.client.post(self.url(), body, format='json').status_code, 400, body)
        self.assertEqual(CropActivityLog.objects.count(), 0)

    def test_a_crop_that_is_not_growing_takes_no_log(self):
        self.crop.status = 'Harvested'
        self.crop.save(update_fields=['status'])
        r = self.client.post(self.url(), self.two(), format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(CropActivityLog.objects.count(), 0)

    def test_another_farmer_cannot_use_it(self):
        self.client.force_authenticate(self.ben_user)
        self.assertEqual(self.client.post(self.url(), self.two(), format='json').status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(self.url(), self.two(), format='json').status_code, 401)
        self.assertEqual(CropActivityLog.objects.count(), 0)

    def test_the_office_can_use_it_and_the_farmer_is_told_once(self):
        self.client.force_authenticate(self.admin)
        r = self.client.post(self.url(), self.two(), format='json')
        self.assertEqual(r.status_code, 201, r.content)
        told = Notification.objects.filter(recipient=self.ana_user)
        self.assertEqual(told.count(), 1)
        self.assertEqual(told.get().verb, 'logged 2 activities on')

    def test_the_cooperative_saves_them_for_a_member_and_not_for_a_non_member(self):
        coop = FarmersOrganization.objects.create(
            name='Catch Up Cooperative', barangay='Alaska', registration_number='CU-1', date_organized=date(2020, 1, 1),
            date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='Cu Contact', contact_number='09171234567')
        FarmersOrganizationMember.objects.create(organization=coop, farmer=self.ana, date_joined=date(2025, 1, 1), is_main=True)
        self.client.force_authenticate(make_citizen('cu-coop', 'FARMERS_ORG', coop.id))
        r = self.client.post(self.url(), self.two(), format='json', HTTP_X_ACTING_MEMBER=str(self.ben.id))
        self.assertIn(r.status_code, (403, 404), r.content)
        self.assertEqual(CropActivityLog.objects.count(), 0)
        r = self.client.post(self.url(), self.two(), format='json', HTTP_X_ACTING_MEMBER=str(self.ana.id))
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(CropActivityLog.objects.count(), 2)
