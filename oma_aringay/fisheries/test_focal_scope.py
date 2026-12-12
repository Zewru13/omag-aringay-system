"""Part 4 of the Focal Person barangay limit (switched on here): fisheries and monitoring.

The strongest check for lists and totals: ask for everything as the Focal Person with only their own data, then add another barangay's data and
ask again. Every answer must be exactly the same.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import json

from django.test import override_settings
from rest_framework.test import APITestCase

from core.test_support_scope import INSIDE, OUTSIDE_MARK, OUTSIDE, fish_side, side, user
from fisheries.models import FisheriesActivityLog, FishingTripLog, StockingRecord
from monitoring.models import AquacultureFeedingLog, AquacultureProductionCycle, FarmVisit

LISTS = (
    'fisheries/stocking/', 'fisheries/stocking/?status=Stocked,Near+Harvest,Late,Harvested', 'fisheries/stocking/history/',
    'fisheries/stocking/filter-options/', 'fisheries/yield-analysis/', 'fisheries/yield-analysis/?page=1', 'fisheries/yield-analysis/summary/',
    'fisheries/yield-analysis/summary/?group_by=species', 'fisheries/disaster-reports/', 'fisheries/disaster-reports/?page=1',
    'fisheries/disaster-reports/targets/', 'fisheries/fishing-trips/', 'fisheries/fishing-trips/summary/', 'fisheries/fishing-trips/history/',
    'fisheries/fishing-trips/barangay-summary/?season=Dry&year=2026', 'monitoring/aquaculture-cycles/', 'monitoring/farm-visits/',
    'monitoring/fisherfolk-disasters/', 'production/dashboard/', 'production/dashboard/agri/?year=2026', 'production/dashboard/activity-status/',
    'production/dashboard/disaster-trends/', 'production/dashboard/extended/',
)


@override_settings(FOCAL_SCOPE_ENABLED=True)
class FisheriesScopeTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal = user('fs-focal', 'EVALUATOR', [INSIDE])
        cls.admin = user('fs-admin', 'ADMIN')
        cls.inside = side(INSIDE, 'Inside')
        cls.inside.update(fish_side(cls.inside, 'Inside', INSIDE))

    def setUp(self):
        self.client.force_authenticate(self.focal)

    def add_outside(self):
        outside = side(OUTSIDE, OUTSIDE_MARK)
        outside.update(fish_side(outside, OUTSIDE_MARK, OUTSIDE))
        return outside

    def answers(self):
        found = {}
        for url in LISTS:
            response = self.client.get('/api/' + url)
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
                self.assertEqual(before[url][0], 200, before[url][1][:300])
                self.assertEqual(after[url][0], 200)
                self.assertEqual(after[url][1], before[url][1])

    def test_the_admin_still_sees_both(self):
        self.add_outside()
        self.client.force_authenticate(self.admin)
        for url in ('fisheries/stocking/', 'monitoring/aquaculture-cycles/', 'monitoring/farm-visits/', 'fisheries/fishing-trips/'):
            with self.subTest(url):
                self.assertIn(OUTSIDE_MARK, self.client.get('/api/' + url).content.decode())

    def ids(self, x):
        stocking, cycle = x['stocking'].id, x['cycle'].id
        return [
            f'fisheries/stocking/{stocking}/', f'fisheries/stocking/{stocking}/logs/', f'fisheries/stocking/{stocking}/harvests/',
            f'fisheries/stocking/{stocking}/disasters/', f'fisheries/stocking/{stocking}/suggestions/', f'fisheries/stocking/{stocking}/production-units/',
            f"fisheries/stocking/{x['harvested_stocking'].id}/variance-details/", f"fisheries/stocking/logs/{x['activity'].id}/detail/",
            f"fisheries/stocking/harvests/{x['harvest'].id}/detail/", f"fisheries/disaster-reports/{x['disaster'].id}/",
            f"fisheries/disaster-reports/{x['disaster'].id}/pdf/", f"fisheries/force-harvest/{x['forced'].id}/", f"fisheries/fishing-trips/{x['trip'].id}/",
            f"fisheries/fishing-trips/{x['trip'].id}/species/", f'monitoring/aquaculture-cycles/{cycle}/', f'monitoring/aquaculture-cycles/{cycle}/feeding/',
            f'monitoring/aquaculture-cycles/{cycle}/health/', f'monitoring/aquaculture-cycles/{cycle}/inputs/', f"monitoring/aquaculture-units/{x['unit'].id}/",
            f"monitoring/farm-visits/{x['visit'].id}/", f"monitoring/fisherfolk-disasters/{x['general_disaster'].id}/",
        ]

    def test_an_inside_record_opens_and_an_outside_one_is_not_found(self):
        outside = self.add_outside()
        for url in self.ids(self.inside):
            with self.subTest(inside=url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 200)
        for url in self.ids(outside):
            with self.subTest(outside=url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 404)

    def test_changing_or_deleting_an_outside_record_is_not_found(self):
        x = self.add_outside()
        stocking, cycle = x['stocking'].id, x['cycle'].id
        calls = [
            ('patch', f'fisheries/stocking/{stocking}/', {'remarks': 'hacked'}), ('post', f'fisheries/stocking/{stocking}/logs/', {}),
            ('post', f'fisheries/stocking/{stocking}/harvests/', {}), ('post', f'fisheries/stocking/{stocking}/disasters/', {}),
            ('delete', f"fisheries/stocking/logs/{x['activity'].id}/", None), ('post', f"fisheries/disasters/{x['disaster'].id}/resolve/", {}),
            ('delete', f"fisheries/fishing-trips/{x['trip'].id}/", None), ('delete', f"fisheries/fishing-trips/species/{x['entry'].id}/", None),
            ('patch', f'monitoring/aquaculture-cycles/{cycle}/', {'cycle_name': 'hacked'}), ('post', f'monitoring/aquaculture-cycles/{cycle}/feeding/', {}),
            ('delete', f"monitoring/aquaculture-cycles/feeding/{x['feeding'].id}/", None),
            ('delete', f"monitoring/aquaculture-cycles/health/{x['health'].id}/", None), ('delete', f"monitoring/aquaculture-inputs/{x['input'].id}/", None),
            ('patch', f"monitoring/aquaculture-units/{x['unit'].id}/", {'fingerling_count': 1}),
            ('delete', f"monitoring/farm-visits/{x['visit'].id}/", None),
            ('patch', f"monitoring/fisherfolk-disasters/{x['general_disaster'].id}/", {'estimated_damage': 'hacked'}),
        ]
        for method, url, body in calls:
            with self.subTest(f'{method} {url}'):
                response = getattr(self.client, method)('/api/' + url, body, format='json')
                self.assertEqual(response.status_code, 404, response.content[:200])
        self.assertTrue(FisheriesActivityLog.objects.filter(pk=x['activity'].pk).exists())
        self.assertTrue(FishingTripLog.objects.filter(pk=x['trip'].pk).exists())
        self.assertTrue(AquacultureFeedingLog.objects.filter(pk=x['feeding'].pk).exists())
        self.assertTrue(FarmVisit.objects.filter(pk=x['visit'].pk).exists())

    def test_nothing_can_be_written_for_an_outside_fisherfolk_farmer_or_stock(self):
        x = self.add_outside()
        mine = self.inside
        fisher, farmer, stocking = x['fisher'].id, x['farmer'].id, x['stocking'].id
        counts = lambda: (StockingRecord.objects.count(), AquacultureProductionCycle.objects.count(), FarmVisit.objects.count(),
                          FishingTripLog.objects.count())
        before = counts()
        calls = [
            ('post', 'monitoring/aquaculture-cycles/', {'fisherfolk': fisher}),
            ('post', 'monitoring/aquaculture-cycles/bulk-start/', {'cycles': [{'fisherfolk': mine['fisher'].id}, {'fisherfolk': fisher}]}),
            ('patch', f"monitoring/aquaculture-cycles/{mine['cycle'].id}/", {'fisherfolk': fisher}),
            ('post', 'monitoring/farm-visits/', {'farmer': farmer, 'visit_date': '2026-05-05', 'purpose': 'hacked'}),
            ('patch', f"monitoring/farm-visits/{mine['visit'].id}/", {'farmer': farmer}),
            ('post', 'monitoring/fisherfolk-disasters/', {'fisherfolk': fisher}),
            ('patch', f"monitoring/fisherfolk-disasters/{mine['general_disaster'].id}/", {'fisherfolk': fisher}),
            ('post', 'fisheries/disaster-reports/multi/', {'fisherfolk_groups': [{'fisherfolk': fisher}]}),
            ('post', 'fisheries/disaster-reports/stocks/', {'fisherfolk': fisher}),
            ('post', 'fisheries/force-harvest/', {'cycles': [{'stocking_record': stocking}]}),
            ('post', 'fisheries/fishing-trips/', {'fisherfolk': fisher, 'trip_date': '2026-05-05', 'fishing_ground': 'x', 'gear_used': 'Net'}),
            ('patch', f"fisheries/fishing-trips/{mine['trip'].id}/", {'fisherfolk': fisher}),
            ('patch', f"fisheries/stocking/{mine['stocking'].id}/", {'fisherfolk': fisher}),
            ('patch', f"fisheries/stocking/{mine['stocking'].id}/pcic-form/", {'fisherfolk': fisher}),
        ]
        for method, url, body in calls:
            with self.subTest(f'{method} {url}'):
                response = getattr(self.client, method)('/api/' + url, body, format='json')
                self.assertEqual(response.status_code, 403, response.content[:200])
        self.assertEqual(counts(), before)
        self.assertEqual(StockingRecord.objects.get(pk=mine['stocking'].pk).fisherfolk_id, mine['fisher'].id)

    def test_a_lookup_by_an_outside_record_is_refused_and_an_inside_one_answers(self):
        x = self.add_outside()
        for name, url in (('stocking', 'fisheries/force-harvest/eligible/?stocking_record={}'), ('fisher', 'fisheries/force-harvest/eligible/?fisherfolk={}'),
                          ('cycle', 'fisheries/force-harvest/?production_cycle={}'), ('fisher', 'monitoring/fisherfolk-disasters/eligibility/?fisherfolk={}')):
            with self.subTest(url):
                self.assertEqual(self.client.get('/api/' + url.format(self.inside[name].id)).status_code, 200)
                self.assertEqual(self.client.get('/api/' + url.format(x[name].id)).status_code, 403)
