"""The endpoints of the stocking and feeding guidance: the Admin's Stocking References and Feeding Guides, the Start Production Cycle stocking check, the Feeding
Log's recommendation, the optional cage depth / fingerling weight / sampled weight, and the warnings about feeding already saved above the guide's rate.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from accounts.models import UserLinkedRecord
from fisheries.models import FeedingGuide, StockingReference
from monitoring.models import AquacultureFeedingLog, AquacultureFeedingLogUnit, AquacultureProductionCycle, AquacultureProductionUnit
from monitoring.tests import ProductionCycleBase

REFS = '/api/fisheries/stocking-references/'
GUIDES = '/api/fisheries/feeding-guides/'
CHECK = '/api/monitoring/aquaculture-cycles/stocking-check/'


class GuidanceEndpointBase(ProductionCycleBase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        User = get_user_model()
        cls.focal = User.objects.create_user(username='gd-focal', password='pw', role='EVALUATOR', email='gdf@x.test')
        cls.owner = User.objects.create_user(username='gd-owner', password='pw', role='CITIZEN', email='gdo@x.test')
        UserLinkedRecord.objects.create(user=cls.owner, record_type=User.LinkedRecordType.FISHERFOLK, record_id=cls.ff_a.id, is_active=True)
        cls.stranger = User.objects.create_user(username='gd-stranger', password='pw', role='CITIZEN', email='gds@x.test')
        UserLinkedRecord.objects.create(user=cls.stranger, record_type=User.LinkedRecordType.FISHERFOLK, record_id=cls.ff_b.id, is_active=True)

    def as_(self, account):
        self.client.force_authenticate(account)

    def ref(self, **over):
        data = {'species': self.species.id, 'culture_system': 'Fishpond', 'intensity': '', 'unit': 'per_m2', 'min_density': '1', 'max_density': '4', 'source': 'test'}
        data.update(over)
        return data

    def guide(self, **over):
        data = {'species': self.species.id, 'culture_system': '', 'min_weight_g': '0', 'max_weight_g': '20', 'rate_min_pct': '6', 'rate_max_pct': '6',
                'feed_type': 'Starter', 'feedings_per_day': 4, 'source': 'test'}
        data.update(over)
        return data


class SettingsTests(GuidanceEndpointBase):
    def test_only_the_admin_changes_the_references_and_guides_everyone_signed_in_reads_them(self):
        made = self.client.post(REFS, self.ref(), format='json')
        self.assertEqual(made.status_code, 201, made.content)
        self.assertEqual(self.client.post(GUIDES, self.guide(), format='json').status_code, 201)
        for account in (self.focal, self.owner):
            self.as_(account)
            for url in (REFS, GUIDES):
                self.assertEqual(self.client.get(url).status_code, 200, account.username)
            self.assertEqual(self.client.post(REFS, self.ref(), format='json').status_code, 403)
            self.assertEqual(self.client.post(GUIDES, self.guide(min_weight_g='50', max_weight_g='80'), format='json').status_code, 403)
            self.assertEqual(self.client.patch(f"{REFS}{made.json()['id']}/", {'max_density': '9'}, format='json').status_code, 403)
            self.assertEqual(self.client.delete(f"{REFS}{made.json()['id']}/").status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(REFS).status_code, 401)

    def test_a_reference_is_checked(self):
        bad = {
            'a maximum below the minimum': self.ref(min_density='5', max_density='2'),
            'a negative minimum': self.ref(min_density='-1'),
            'a cage counted by area': self.ref(culture_system='Fishcage', unit='per_m2'),
            'a pond counted by volume': self.ref(culture_system='Fishpond', unit='per_m3'),
            'an unknown system': self.ref(culture_system='Aquarium'),
            'an unknown intensity': self.ref(intensity='Extreme'),
        }
        for label, body in bad.items():
            self.assertEqual(self.client.post(REFS, body, format='json').status_code, 400, label)
        self.assertEqual(StockingReference.objects.count(), 0)
        ok = self.client.post(REFS, self.ref(culture_system='Fishcage', unit='per_m3', min_density='10', max_density='35', intensity='Intensive'), format='json')
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(ok.json()['species_name'], 'Tilapia')
        listed = self.client.get(REFS, {'species': self.species.id}).json()
        self.assertEqual(len(listed), 1)

    def test_a_guide_is_checked_and_two_rows_may_not_cover_the_same_weight(self):
        self.assertEqual(self.client.post(GUIDES, self.guide(), format='json').status_code, 201)
        self.assertEqual(self.client.post(GUIDES, self.guide(min_weight_g='20', max_weight_g='100', rate_min_pct='3', rate_max_pct='4'), format='json').status_code, 201)
        self.assertEqual(self.client.post(GUIDES, self.guide(min_weight_g='100', max_weight_g='', rate_min_pct='2', rate_max_pct='3'), format='json').status_code, 201)
        overlap = self.client.post(GUIDES, self.guide(min_weight_g='10', max_weight_g='30'), format='json')
        self.assertEqual(overlap.status_code, 400)
        self.assertIn('overlaps', str(overlap.json()))
        # another system of the same species may use the same weights
        self.assertEqual(self.client.post(GUIDES, self.guide(culture_system='Fishcage'), format='json').status_code, 201)
        for label, body in {'a rate of zero': self.guide(min_weight_g='500', max_weight_g='600', rate_min_pct='0', rate_max_pct='0'),
                            'a maximum rate below the minimum': self.guide(min_weight_g='500', max_weight_g='600', rate_min_pct='5', rate_max_pct='2'),
                            'a maximum weight not above the minimum': self.guide(min_weight_g='500', max_weight_g='500'),
                            'a rate over 100': self.guide(min_weight_g='500', max_weight_g='600', rate_min_pct='5', rate_max_pct='120'),
                            '25 feedings a day': self.guide(min_weight_g='500', max_weight_g='600', feedings_per_day=25)}.items():
            self.assertEqual(self.client.post(GUIDES, body, format='json').status_code, 400, label)
        first = FeedingGuide.objects.get(culture_system='', min_weight_g=0)
        self.assertEqual(self.client.patch(f'{GUIDES}{first.id}/', {'rate_min_pct': '5', 'rate_max_pct': '7'}, format='json').status_code, 200)
        self.assertEqual(self.client.patch(f'{GUIDES}{first.id}/', {'max_weight_g': '60'}, format='json').status_code, 400)   # now overlaps the 20-100 row

    def test_an_existing_feed_type_and_its_order_still_work(self):
        r = self.client.post('/api/fisheries/feed-types/', {'name': 'Guidance Feed', 'duration_days': 30, 'stage_order': 9}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()['duration_days'], r.json()['stage_order']), (30, 9))


class StockingCheckTests(GuidanceEndpointBase):
    def setUp(self):
        super().setUp()
        StockingReference.objects.create(species=self.species, culture_system='Fishpond', unit='per_m2', min_density=1, max_density=4, source='test')
        StockingReference.objects.create(species=self.species, culture_system='Fishcage', unit='per_m3', min_density=10, max_density=35, source='test')

    def check(self, **over):
        body = {'species': self.species.id, 'culture_system': 'Fishpond', 'fingerling_weight_g': 5, 'units': [{'length_m': 10, 'width_m': 20, 'fingerlings': 600}]}
        body.update(over)
        return self.client.post(CHECK, body, format='json')

    def test_each_pond_gets_its_density_range_and_verdict(self):
        r = self.check(units=[{'length_m': 10, 'width_m': 20, 'fingerlings': 600}, {'length_m': 10, 'width_m': 20, 'fingerlings': 1000},
                              {'length_m': 10, 'width_m': 20, 'fingerlings': 100}])
        self.assertEqual(r.status_code, 200, r.content)
        data = r.json()
        self.assertEqual([u['status'] for u in data['units']], ['Within Recommended', 'Above Recommended', 'Below Recommended'])
        self.assertEqual(data['units'][0]['actual_density'], 3.0)
        self.assertEqual(data['units'][0]['fingerling_range'], {'min': 200, 'max': 800})
        self.assertEqual(data['summary'], 'Above Recommended')
        self.assertTrue(any('overcrowding' in w for w in data['units'][1]['warnings']))

    def test_a_cage_needs_its_depth_and_is_counted_by_volume(self):
        no_depth = self.check(culture_system='Fishcage', units=[{'length_m': 10, 'width_m': 10, 'fingerlings': 3000}]).json()['units'][0]
        self.assertIsNone(no_depth['status'])
        self.assertTrue(any('depth' in m for m in no_depth['missing']))
        deep = self.check(culture_system='Fishcage', units=[{'length_m': 10, 'width_m': 10, 'depth_m': 3, 'fingerlings': 3000}]).json()['units'][0]
        self.assertEqual((deep['actual_density'], deep['basis'], deep['status']), (10.0, 'per_m3', 'Within Recommended'))

    def test_a_species_without_a_reference_gets_no_verdict(self):
        data = self.check(species='Not a fish').json()
        self.assertEqual(data['summary'], None)
        self.assertEqual(data['units'][0]['missing'][0], 'species')

    def test_bad_input_is_refused_and_a_fisherfolk_may_ask_but_a_stranger_signed_out_may_not(self):
        self.assertEqual(self.check(units='nope').status_code, 400)
        self.assertEqual(self.check(units=[{'length_m': 'x', 'width_m': 2, 'fingerlings': 5}]).status_code, 400)
        self.as_(self.owner)
        self.assertEqual(self.check().status_code, 200)
        self.client.force_authenticate(None)
        self.assertEqual(self.check().status_code, 401)

    def test_the_new_fields_are_saved_and_a_cycle_without_them_is_as_before(self):
        r = self.post(avg_fingerling_weight_g='5.5', culture_system='Fishcage',
                      units=[{'length_m': 4, 'width_m': 2, 'depth_m': 3, 'fingerling_count': 800}])    # 24 m3 x 35 per m3 = 840 at most
        self.assertEqual(r.status_code, 201, r.content)
        cycle = AquacultureProductionCycle.objects.get(pk=r.json()['id'])
        unit = cycle.units.get()
        self.assertEqual((str(cycle.avg_fingerling_weight_g), str(unit.depth_m)), ('5.50', '3.00'))
        self.assertEqual(r.json()['units'][0]['depth_m'], '3.00')
        self.assertEqual(self.post(avg_fingerling_weight_g='0').status_code, 400)
        self.assertEqual(self.post(units=[{'length_m': 4, 'width_m': 2, 'depth_m': 500, 'fingerling_count': 5}]).status_code, 400)
        # nothing asked for: a cycle without them is as before
        plain = self.post()
        self.assertEqual(plain.status_code, 201, plain.content)
        self.assertIsNone(AquacultureProductionCycle.objects.get(pk=plain.json()['id']).avg_fingerling_weight_g)

    def test_a_cage_saved_without_depth_can_get_one_later(self):
        unit = AquacultureProductionCycle.objects.get(pk=self.post(culture_system='Fishcage', units=[{'length_m': 4, 'width_m': 2, 'fingerling_count': 50}]).json()['id']).units.get()
        self.assertIsNone(unit.depth_m)
        r = self.client.patch(f'/api/monitoring/aquaculture-units/{unit.id}/', {'depth_m': '2.5'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        unit.refresh_from_db()
        self.assertEqual(str(unit.depth_m), '2.50')


class FeedingRecommendationEndpointTests(GuidanceEndpointBase):
    def setUp(self):
        super().setUp()
        FeedingGuide.objects.create(species=self.species, min_weight_g=0, max_weight_g=None, rate_min_pct=6, rate_max_pct=6, feed_type='Starter', feedings_per_day=4)
        r = self.post(avg_fingerling_weight_g='5', stocking_date=str(date.today()))
        self.assertEqual(r.status_code, 201, r.content)
        self.cycle = AquacultureProductionCycle.objects.get(pk=r.json()['id'])      # 20 + 30 fingerlings, 5 g

    def url(self, cycle=None):
        return f'{self.CYCLES}{(cycle or self.cycle).id}/feeding-recommendation/'

    def test_the_recommendation_is_per_pond_and_in_total(self):
        r = self.client.get(self.url(), {'date': str(date.today())})
        self.assertEqual(r.status_code, 200, r.content)
        data = r.json()
        self.assertEqual([u['label'] for u in data['units']], ['Pond 1', 'Pond 2'])
        self.assertEqual((data['units'][0]['alive'], data['units'][0]['weight_g'], data['units'][0]['biomass_kg']), (20, 5.0, 0.1))
        self.assertEqual(data['units'][0]['daily_max_kg'], 0.01)                 # 20 x 5 g x 6% / 100 / 1000
        self.assertEqual((data['total']['alive'], data['total']['daily_max_kg']), (50, 0.02))   # 0.006 + 0.009 kg
        self.assertTrue(data['estimated'])
        self.assertEqual(data['warnings'], [])

    def test_a_cycle_with_nothing_to_go_on_says_what_is_missing(self):
        FeedingGuide.objects.all().delete()
        data = self.client.get(self.url()).json()
        self.assertEqual((data['units'], data['total']), ([], None))
        self.assertTrue(any('feeding guide' in m for m in data['missing']))

    def test_only_the_owner_and_the_office_see_it(self):
        self.as_(self.owner)
        self.assertEqual(self.client.get(self.url()).status_code, 200)
        self.as_(self.stranger)
        self.assertEqual(self.client.get(self.url()).status_code, 404)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url()).status_code, 401)
        self.as_(self.user)
        self.assertEqual(self.client.get(self.url(), {'date': 'yesterday'}).status_code, 400)

    def test_an_overfed_feeding_is_refused_and_an_old_one_over_the_limit_still_warns(self):
        units = list(self.cycle.units.order_by('unit_number'))
        r = self.feeding(self.cycle.id, unit_quantities=[{'production_unit': units[0].id, 'quantity_kg': '2'}])
        self.assertEqual(r.status_code, 400, r.content)                       # 20 fish x 5 g x 6% is far below 2 kg (see test_guidance_limits)
        self.assertEqual(AquacultureFeedingLog.objects.filter(production_cycle=self.cycle).count(), 0)
        # a log saved before the limit existed stays, and the recommendation still warns about it
        old = AquacultureFeedingLog.objects.create(production_cycle=self.cycle, feeding_date=date.today(), feed_type='Pellets', quantity_kg=2)
        AquacultureFeedingLogUnit.objects.create(feeding_log=old, production_unit=units[0], quantity_kg=2)
        warnings = self.client.get(self.url(), {'date': str(date.today())}).json()['warnings']
        self.assertEqual([w['code'] for w in warnings], ['over'])
        self.assertIn('Pond 1', warnings[0]['message'])

    def test_a_sampled_weight_is_optional_and_checked_and_changes_the_next_recommendation(self):
        r = self.feeding(self.cycle.id, quantity_kg='0.02', sampled_weight_g='40')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()['sampled_weight_g'], '40.00')
        self.assertEqual(self.feeding(self.cycle.id, quantity_kg='0.02', sampled_weight_g='0').status_code, 400)
        data = self.client.get(self.url(), {'date': str(date.today())}).json()
        self.assertEqual((data['units'][0]['weight_g'], data['units'][0]['weight_basis']), (40.0, 'sampled'))
        self.assertEqual(self.feeding(self.cycle.id, quantity_kg='0.02').json()['sampled_weight_g'], None)     # none is as before

    def test_an_older_cycle_and_its_logs_still_work(self):
        legacy = AquacultureProductionCycle.objects.get(pk=self.legacy_cycle_without_units()['id'])
        self.assertEqual(self.feeding(legacy.id, quantity_kg='3').status_code, 201)
        data = self.client.get(self.url(legacy)).json()
        self.assertEqual(data['units'], [])
        self.assertTrue(data['missing'])
