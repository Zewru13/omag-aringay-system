"""Part 3 of the Focal Person barangay limit (switched on here): crops, crop disasters, the dashboard and forecasting.

The strongest check for totals and charts: ask for everything as the Focal Person with only their own data, then add another barangay's data and
ask again. Every answer must be exactly the same.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import json

from django.test import override_settings
from rest_framework.test import APITestCase

from core.test_support_scope import INSIDE, OUTSIDE, OUTSIDE_MARK, crop_side, side, user
from production.models import CropDisasterReport, CropMonitoringRecord

P = '/api/production/'
# every GET of the crop side without an id (with the filters the screens use)
LISTS = (
    '', 'monitoring/', 'monitoring/?status=Planted,Near+Harvest', 'monitoring/groups/?group_by=barangay', 'monitoring/groups/?group_by=farmer',
    'monitoring/groups/?group_by=crop', 'disaster-logs/', 'disasters/targets/', 'disasters/event-report/?disaster_type=Typhoon&date_from=2026-01-01&date_to=2026-12-31',
    'dashboard/', 'dashboard/agri/', 'dashboard/agri/?year=2026', 'dashboard/activity-status/', 'dashboard/disaster-trends/', 'dashboard/extended/',
    'analytics/by-barangay/', 'analytics/commodities/', 'analytics/seasonal/', 'analytics/yearly-trend/', 'analytics/municipality-crops/?season=Wet&year=2026',
    'analytics/crop-history/?crop_name=Palay+(Rice)', 'analytics/submission-status/?season=Wet&year=2026', 'analytics/monitoring/seasonal/?year=2026',
    'analytics/monitoring/yoy/', 'barangay-crop-summary/', 'damage-reports/', 'planting/', 'remarks/', 'yield-analysis/', 'yield-analysis/summary/',
)


@override_settings(FOCAL_SCOPE_ENABLED=True)
class CropScopeTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal = user('cs-focal', 'EVALUATOR', [INSIDE])
        cls.admin = user('cs-admin', 'ADMIN')
        cls.inside = side(INSIDE, 'Inside')
        cls.inside.update(crop_side(cls.inside, 'Inside', INSIDE))

    def setUp(self):
        self.client.force_authenticate(self.focal)

    def add_outside(self):
        outside = side(OUTSIDE, OUTSIDE_MARK)
        outside.update(crop_side(outside, OUTSIDE_MARK, OUTSIDE))
        return outside

    def answers(self):
        found = {}
        for url in LISTS:
            response = self.client.get(P + url)
            body = response.content.decode()
            if response.status_code == 200 and response['Content-Type'].startswith('application/json'):
                body = json.dumps(response.json(), sort_keys=True)
            found[url] = (response.status_code, body)
        return found

    def test_another_barangays_data_changes_nothing_a_focal_person_sees(self):
        before = self.answers()
        self.add_outside()
        after = self.answers()
        for url in LISTS:
            with self.subTest(url):
                self.assertIn(before[url][0], (200, 400), before[url][1][:200])
                self.assertEqual(after[url][0], before[url][0])
                self.assertEqual(after[url][1], before[url][1])

    def test_the_admin_still_sees_both(self):
        self.add_outside()
        self.client.force_authenticate(self.admin)
        self.assertIn(OUTSIDE_MARK, self.client.get(P + 'monitoring/').content.decode())

    def ids(self, x):
        return [
            f"{x['harvest'].id}/", f"monitoring/{x['planting'].id}/", f"monitoring/{x['planting'].id}/logs/", f"monitoring/{x['planting'].id}/disasters/",
            f"monitoring/{x['planting'].id}/inputs/", f"monitoring/{x['planting'].id}/labor/", f"monitoring/{x['planting'].id}/pest-disease/",
            f"monitoring/{x['planting'].id}/remarks/", f"monitoring/{x['planting'].id}/suggestions/", f"monitoring/logs/{x['log'].id}/detail/",
            f"disaster-logs/{x['disaster'].id}/", f"disaster-logs/{x['disaster'].id}/pdf/", f"planting/{x['planting_record'].id}/",
            f"damage-reports/{x['damage'].id}/", f"barangay-crop-summary/{x['summary'].id}/", f"remarks/{x['remark'].id}/",
        ]

    def test_an_inside_crop_record_opens_and_an_outside_one_is_not_found(self):
        outside = self.add_outside()
        for url in self.ids(self.inside):
            with self.subTest(inside=url):
                self.assertEqual(self.client.get(P + url).status_code, 200)
        for url in self.ids(outside):
            with self.subTest(outside=url):
                self.assertEqual(self.client.get(P + url).status_code, 404)

    def test_nothing_can_be_written_on_an_outside_crop_or_farmer(self):
        x = self.add_outside()
        planting, crop_type = x['planting'], x['planting'].crop_type
        crop = {'farmer': x['farmer'].id, 'farm_parcel': x['parcel'].id, 'farm_location_barangay': OUTSIDE, 'crop_type': crop_type.id,
                'land_status': 'Owner', 'season': 'Wet', 'year': 2026, 'date_planted': '2026-10-01', 'area_planted_ha': '0.50', 'variety_used': 'New'}
        mine = self.inside['planting']
        calls = [
            ('post', 'monitoring/', crop),
            ('post', 'monitoring/bulk/', [crop]),
            ('patch', f'monitoring/{mine.id}/', {'farmer': x['farmer'].id, 'farm_parcel': x['parcel'].id}),
            ('post', f'monitoring/{planting.id}/logs/', {'activity_type': 'Weeding', 'date_of_activity': '2026-06-09'}),
            ('delete', f"monitoring/logs/{x['log'].id}/", None),
            ('delete', f"monitoring/inputs/{x['input'].id}/", None),
            ('post', 'disasters/multi/', {'disaster_type': 'Flood', 'date_of_occurrence': '2026-07-02',
                                          'crops': [{'monitoring_record': mine.id, 'area_affected_ha': '0.10'}, {'monitoring_record': planting.id, 'area_affected_ha': '0.10'}]}),
            ('post', f"disasters/{x['disaster'].id}/resolve/", {'recovery_note': 'x'}),
            ('post', 'forced-harvest/', {'reason': 'Typhoon', 'harvest_date': '2026-07-05', 'crops': [{'monitoring_record': planting.id}]}),
            ('post', 'create/', {'monitoring_record': planting.id, 'volume_kg': '10', 'area_harvested_hectares': '0.5', 'harvest_date': '2026-07-05',
                                 'season': 'Wet', 'year': 2026, 'crop_name': 'X'}),
            ('post', 'damage-reports/', {'barangay': OUTSIDE, 'calamity_name': 'New', 'calamity_date': '2026-07-01', 'season': 'Wet', 'year': 2026}),
            ('post', 'barangay-crop-summary/', {'barangay': OUTSIDE, 'crop_name': 'Corn (Mais)', 'season': 'Wet', 'year': 2026}),
            ('post', f"barangay-crop-summary/{self.inside['summary'].id}/link-records/", {'monitoring_record_ids': [planting.id]}),
            ('post', 'planting/', {'farm_parcel': x['parcel'].id, 'season': 'Wet', 'year': 2026, 'crop_name': 'X', 'area_planted_hectares': '0.5', 'date_planted': '2026-06-01'}),
            ('post', 'remarks/', {'crop_type': crop_type.id, 'monitoring_record': planting.id, 'remark_text': 'x'}),
        ]
        from production.models import CropActivityLog, CropRemark, DamageReport, HarvestRecord, PlantingRecord, BarangayCropSummary
        models = (CropMonitoringRecord, CropActivityLog, CropDisasterReport, CropRemark, DamageReport, HarvestRecord, PlantingRecord, BarangayCropSummary)
        before = [m.objects.count() for m in models]
        status_before = CropMonitoringRecord.objects.get(pk=planting.pk).status
        for method, url, body in calls:
            with self.subTest(f'{method} {url}'):
                response = getattr(self.client, method)(P + url, body, format='json')
                self.assertIn(response.status_code, (403, 404), response.content[:200])
        self.assertEqual([m.objects.count() for m in models], before)
        planting.refresh_from_db()
        self.assertEqual(CropMonitoringRecord.objects.get(pk=mine.pk).farmer_id, self.inside['farmer'].id)
        self.assertEqual(planting.status, status_before)
        self.assertFalse(x['summary'].causal_damage_report_id)

    def test_the_duplicate_crop_check_cannot_be_used_to_read_an_outside_farmers_crop(self):
        x = self.add_outside()
        url = f"{P}monitoring/check-duplicate/?farmer={x['farmer'].id}&crop_type={x['planting'].crop_type_id}&variety={x['planting'].variety_used}&barangay={OUTSIDE}"
        r = self.client.get(url)
        self.assertEqual(r.status_code, 403, r.content)
        mine = self.inside
        r = self.client.get(f"{P}monitoring/check-duplicate/?farmer={mine['farmer'].id}&crop_type={mine['planting'].crop_type_id}")
        self.assertEqual(r.status_code, 200, r.content)
