"""The growth-stage Feeding Guide: daily feed = (stocked fish / 1,000) x the Admin's kg per 1,000 fish per day for the stage the cycle's age puts it in. Needs no fish
weight, works for cycles that already exist, and is held as the most a pond or cage may be fed that day. The older percent-of-body-weight guide stays for cycles with an
actual sampled weight; one method is used for a recommendation, never two added together.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta
from decimal import Decimal

from fisheries.models import FeedType, FeedingGuide, SpeciesOption
from monitoring.models import AquacultureFeedingLog, AquacultureFeedingLogUnit, AquacultureProductionCycle
from monitoring.test_guidance_endpoints import GUIDES, GuidanceEndpointBase

COVERAGE = '/api/fisheries/feeding-guides/coverage/'


def stage(species, start, end, kg, feed='', system='Fishpond', label='', per_day=None, schedule='', source='test'):
    return FeedingGuide.objects.create(species=species, culture_system=system, method='per_1000_fish', stage_start_day=start, stage_end_day=end, kg_per_1000_fish=kg,
                                       feed_type=feed, stage_label=label, feedings_per_day=per_day, schedule=schedule, source=source)


class StageBase(GuidanceEndpointBase):
    """Two ponds with 2,000 and 1,000 fingerlings, stocked 70 days ago (day 71, the third month). No fingerling weight anywhere."""
    AGE = 70

    def setUp(self):
        super().setUp()
        stage(self.species, 1, 30, '5', label='Fingerling', per_day=4, schedule='6:00 AM, 10:00 AM, 2:00 PM, 5:00 PM')
        stage(self.species, 31, 90, '6', label='Grower', per_day=3)
        stage(self.species, 91, None, '4', label='Finisher')
        self.cycle = self.make_cycle(self.AGE)
        self.u1, self.u2 = self.cycle.units.order_by('unit_number')

    def make_cycle(self, age, **over):
        body = {'stocking_date': str(date.today() - timedelta(days=age)), 'units': [{'length_m': 100, 'width_m': 10, 'fingerling_count': 2000},
                                                                                  {'length_m': 100, 'width_m': 10, 'fingerling_count': 1000}]}
        body.update(over)
        r = self.post(**body)
        self.assertEqual(r.status_code, 201, r.content)
        cycle = AquacultureProductionCycle.objects.get(pk=r.json()['id'])
        self.assertIsNone(cycle.avg_fingerling_weight_g)
        return cycle

    def rec(self, cycle=None, on=None, **params):
        return self.client.get(f'{self.CYCLES}{(cycle or self.cycle).id}/feeding-recommendation/', {'date': str(on or date.today()), **params}).json()

    def feed(self, cycle=None, u1=None, u2=None, **extra):
        cycle = cycle or self.cycle
        units = list(cycle.units.order_by('unit_number'))
        rows = [{'production_unit': unit.id, 'quantity_kg': str(kg)} for unit, kg in zip(units, (u1, u2)) if kg is not None]
        return self.feeding(cycle.id, unit_quantities=rows, **extra)


class StageCalculationTests(StageBase):
    def test_the_example_2000_fish_in_the_third_month_at_6_kg_is_12_kg(self):
        data = self.rec()
        self.assertEqual(data['method'], 'stage')
        self.assertEqual((data['age_day'], data['stage']), (71, 'Grower (Day 31–90)'))
        first, second = data['units']
        self.assertEqual((first['stocked'], first['rate_kg_per_1000'], first['daily_max_kg'], first['max_allowed_kg'], first['remaining_kg']), (2000, 6.0, 12.0, 12.0, 12.0))
        self.assertEqual((second['daily_max_kg'], second['remaining_kg']), (6.0, 6.0))
        self.assertEqual((data['total']['max_allowed_kg'], data['total']['stocked']), (18.0, 3000))
        self.assertEqual((first['per_feeding_max_kg'], first['feedings_per_day']), (4.0, 3))
        self.assertEqual(data['missing'], [])
        self.assertFalse(data['estimated'])

    def test_the_stage_follows_the_cycles_age_and_changes_at_each_boundary(self):
        expected = {1: (5, 'Fingerling'), 30: (5, 'Fingerling'), 31: (6, 'Grower'), 90: (6, 'Grower'), 91: (4, 'Finisher'), 400: (4, 'Finisher')}
        for age_day, (rate, name) in expected.items():
            cycle = self.make_cycle(age_day - 1)
            data = self.rec(cycle)
            self.assertEqual((data['age_day'], data['units'][0]['rate_kg_per_1000'], data['units'][0]['daily_max_kg']), (age_day, float(rate), 2 * rate), age_day)
            self.assertIn(name, data['stage'])
        data = self.rec(self.cycle, on=date.today() + timedelta(days=20))          # the same cycle 20 days on: day 91
        self.assertEqual((data['age_day'], data['units'][0]['daily_max_kg']), (91, 8.0))
        self.assertEqual(self.rec(self.cycle, on=date.today() - timedelta(days=80))['units'], [])    # before it was stocked

    def test_no_weight_is_needed_and_no_zero_is_shown_when_nothing_applies(self):
        FeedingGuide.objects.filter(method='per_1000_fish').exclude(stage_start_day=1).delete()      # only days 1-30 are left: this cycle is on day 71
        data = self.rec()
        self.assertEqual((data['units'], data['total'], data['method']), ([], None, None))
        self.assertTrue(data['needs_configuration'])
        self.assertTrue(any('covers day 71' in m for m in data['missing']), data['missing'])
        FeedingGuide.objects.all().delete()
        again = self.rec()
        self.assertTrue(any('Feeding Guide' in m for m in again['missing']) and again['total'] is None)
        self.assertNotIn('weight', ' '.join(again['missing']))                      # a fish weight is never asked for

    def test_a_cycle_without_stocked_fish_says_so(self):
        legacy = AquacultureProductionCycle.objects.get(pk=self.legacy_cycle_without_units()['id'])
        AquacultureProductionCycle.objects.filter(pk=legacy.pk).update(stocking_count=None, culture_system='Fishpond')
        data = self.rec(legacy)
        self.assertEqual(data['total'], None)
        self.assertTrue(any('number of stocked fish' in m for m in data['missing']))

    def test_a_cycle_made_before_ponds_were_recorded_uses_its_stocking_count(self):
        legacy = AquacultureProductionCycle.objects.get(pk=self.legacy_cycle_without_units()['id'])      # a Fishpen cycle, 100 fish, no ponds
        AquacultureProductionCycle.objects.filter(pk=legacy.pk).update(culture_system='Fishpond', stocking_count=3000, stocking_date=date.today() - timedelta(days=self.AGE))
        data = self.rec(legacy)
        self.assertEqual((data['units'], data['total']['max_allowed_kg'], data['total']['remaining_kg']), ([], 18.0, 18.0))
        self.assertEqual(self.feeding(legacy.id, quantity_kg='18.01').status_code, 400)
        self.assertEqual(self.feeding(legacy.id, quantity_kg='18').status_code, 201)
        self.assertEqual(self.feeding(legacy.id, quantity_kg='0.01').status_code, 400)

    def test_a_rule_for_this_very_system_outranks_one_for_any_system(self):
        stage(self.species, 31, 90, '9', system='')              # any system
        stage(self.species, 31, 90, '7', system='Fishcage')      # another system: never used for a pond
        self.assertEqual(self.rec()['units'][0]['rate_kg_per_1000'], 6.0)
        FeedingGuide.objects.filter(culture_system='Fishpond', stage_start_day=31).delete()
        self.assertEqual(self.rec()['units'][0]['rate_kg_per_1000'], 9.0)

    def test_the_rate_is_per_feed_when_the_guide_gives_one_per_feed(self):
        FeedingGuide.objects.all().delete()
        stage(self.species, 1, None, '5', feed='Starter Feed')
        stage(self.species, 1, None, '8', feed='Grower Feed')
        self.assertEqual(self.rec(feed_type='Grower Feed')['units'][0]['daily_max_kg'], 16.0)
        self.assertEqual(self.rec(feed_type='starter feed')['units'][0]['daily_max_kg'], 10.0)
        none = self.rec()
        self.assertEqual(none['units'], [])
        self.assertTrue(any('feed type' in m for m in none['missing']))
        other = self.rec(feed_type='Rice Bran')
        self.assertTrue(other['needs_configuration'] and any('Rice Bran' in m for m in other['missing']))
        stage(self.species, 1, None, '3')                          # a rate for any feed: used for a feed that has none of its own
        self.assertEqual(self.rec(feed_type='Rice Bran')['units'][0]['daily_max_kg'], 6.0)
        self.assertEqual(self.rec(feed_type='Grower Feed')['units'][0]['daily_max_kg'], 16.0)


class StageMethodChoiceTests(StageBase):
    """One method for a recommendation: the body-weight guide with an actual sampled weight, the stage rule otherwise."""

    def setUp(self):
        super().setUp()
        FeedingGuide.objects.create(species=self.species, min_weight_g=0, max_weight_g=None, rate_min_pct=3, rate_max_pct=3, feed_type='Starter', feedings_per_day=3, source='test')

    def test_without_a_sampled_weight_the_stage_rule_is_used(self):
        data = self.rec()
        self.assertEqual((data['method'], data['units'][0]['daily_max_kg']), ('stage', 12.0))

    def test_with_a_sampled_weight_the_body_weight_guide_is_used_and_nothing_is_added_to_it(self):
        AquacultureFeedingLog.objects.create(production_cycle=self.cycle, feeding_date=date.today() - timedelta(days=2), feed_type='Pellets', quantity_kg=Decimal('1'),
                                             sampled_weight_g=Decimal('100'))
        data = self.rec()
        self.assertEqual(data['method'], 'biomass')
        unit = data['units'][0]
        self.assertEqual(unit['weight_basis'], 'sampled')
        self.assertAlmostEqual(unit['max_allowed_kg'], unit['alive'] * unit['weight_g'] / 1000 * 0.03, delta=0.02)
        self.assertNotIn('rate_kg_per_1000', unit)

    def test_a_weighing_typed_in_the_same_feeding_switches_the_limit_to_the_body_weight_guide(self):
        stage_limit = self.rec()['units'][0]['max_allowed_kg']
        preview = self.rec(sampled_weight_g='100')
        self.assertEqual(preview['method'], 'biomass')
        self.assertNotEqual(preview['units'][0]['max_allowed_kg'], stage_limit)

    def test_a_sampled_weight_with_no_body_weight_row_for_it_leaves_the_stage_rule(self):
        FeedingGuide.objects.filter(method='biomass_pct').update(min_weight_g=500)      # nothing for a 100 g fish
        AquacultureFeedingLog.objects.create(production_cycle=self.cycle, feeding_date=date.today(), feed_type='Pellets', quantity_kg=Decimal('1'), sampled_weight_g=Decimal('100'))
        self.assertEqual(self.rec()['method'], 'stage')

    def test_a_cycle_with_only_a_fingerling_weight_and_no_stage_rule_still_works_as_before(self):
        FeedingGuide.objects.filter(method='per_1000_fish').delete()
        AquacultureProductionCycle.objects.filter(pk=self.cycle.pk).update(avg_fingerling_weight_g=Decimal('5'))
        data = self.rec()
        self.assertEqual(data['method'], 'biomass')
        self.assertTrue(data['estimated'])


class StageEnforcementTests(StageBase):
    def test_exactly_the_daily_amount_is_saved_and_one_hundredth_more_is_refused(self):
        refused = self.feed(u1='12.01')
        self.assertEqual(refused.status_code, 400, refused.content)
        self.assertEqual(AquacultureFeedingLog.objects.filter(production_cycle=self.cycle).count(), 0)
        message = refused.json()['unit_quantities'][0]
        self.assertIn('Pond 1: 12.01 kg is more than the most it may be fed', message)
        self.assertIn('12 kg', message)
        self.assertIn('2,000 stocked fish ÷ 1,000 × 6 kg per 1,000 fish per day', message)
        self.assertEqual(self.feed(u1='12', u2='6').status_code, 201)

    def test_a_lower_amount_is_accepted_and_what_was_logged_is_taken_off_the_rest_of_the_day(self):
        self.assertEqual(self.feed(u1='4').status_code, 201)
        data = self.rec()
        self.assertEqual([(u['fed_kg'], u['remaining_kg']) for u in data['units']], [(4.0, 8.0), (0.0, 6.0)])
        self.assertEqual(data['total']['remaining_kg'], 14.0)
        over = self.feed(u1='8.01')
        self.assertEqual(over.status_code, 400)
        self.assertIn('4 kg is already logged', over.json()['unit_quantities'][0])
        self.assertEqual(self.feed(u1='8').status_code, 201)
        self.assertEqual(self.feed(u1='0.01').status_code, 400)
        self.assertEqual(self.feed(u2='6').status_code, 201)            # the other pond has its own allowance

    def test_another_day_has_its_own_allowance(self):
        self.assertEqual(self.feed(u1='12').status_code, 201)
        yesterday = str(date.today() - timedelta(days=1))
        self.assertEqual(self.feed(u1='12', feeding_date=yesterday).status_code, 201)

    def test_the_limit_changes_when_the_cycle_enters_the_next_stage(self):
        old = self.make_cycle(29)                                          # day 30: 5 kg per 1,000 fish
        self.assertEqual(self.feed(old, u1='10.01').status_code, 400)
        self.assertEqual(self.feed(old, u1='10').status_code, 201)
        later = str(date.today() + timedelta(days=1))                      # day 31: 6 kg per 1,000 fish
        self.assertEqual(self.feed(old, u1='12', feeding_date=later).status_code, 201)

    def test_the_chosen_feed_decides_the_rate(self):
        FeedingGuide.objects.all().delete()
        stage(self.species, 1, None, '5', feed='Starter Feed')
        stage(self.species, 1, None, '8', feed='Grower Feed')
        self.assertEqual(self.feed(u1='11', feed_type='Starter Feed').status_code, 400)       # 2,000 x 5 = 10
        self.assertEqual(self.feed(u1='16', feed_type='Grower Feed').status_code, 201)         # 2,000 x 8 = 16

    def test_a_feeding_without_a_breakdown_is_held_to_the_cycles_total(self):
        self.assertEqual(self.feeding(self.cycle.id, quantity_kg='18.01').status_code, 400)
        self.assertEqual(self.feeding(self.cycle.id, quantity_kg='18').status_code, 201)

    def test_no_rule_means_nothing_is_refused(self):
        FeedingGuide.objects.all().delete()
        self.assertEqual(self.feed(u1='500').status_code, 201)

    def test_the_owner_uses_the_same_guide_and_the_same_limit(self):
        self.as_(self.owner)
        self.assertEqual(self.rec()['units'][0]['max_allowed_kg'], 12.0)
        self.assertEqual(self.feed(u1='12.5').status_code, 400)
        self.assertEqual(self.feed(u1='12').status_code, 201)
        self.as_(self.stranger)
        self.assertEqual(self.client.get(f'{self.CYCLES}{self.cycle.id}/feeding-recommendation/').status_code, 404)

    def test_changing_a_rule_never_changes_a_saved_feeding(self):
        self.assertEqual(self.feed(u1='12', u2='6').status_code, 201)
        rule = FeedingGuide.objects.get(stage_start_day=31)
        r = self.client.patch(f'{GUIDES}{rule.id}/', {'kg_per_1000_fish': '2'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(sorted(AquacultureFeedingLogUnit.objects.values_list('quantity_kg', flat=True)), [Decimal('6.00'), Decimal('12.00')])
        self.assertEqual(AquacultureFeedingLog.objects.get().quantity_kg, Decimal('18.00'))
        self.assertEqual(self.rec()['units'][0]['remaining_kg'], 0.0)          # 4 kg is the new allowance and 12 kg is already logged: nothing is left, nothing is undone
        self.assertEqual(self.feed(u1='0.01').status_code, 400)


class StageSettingsTests(GuidanceEndpointBase):
    def body(self, **over):
        data = {'species': self.species.id, 'culture_system': 'Fishpond', 'method': 'per_1000_fish', 'stage_label': 'Grower', 'stage_start_day': 31, 'stage_end_day': 90,
                'kg_per_1000_fish': '6', 'feed_type': 'Grower Feed', 'feedings_per_day': 3, 'schedule': '6:00 AM, 12:00 NN, 5:00 PM', 'source': 'Feed company chart (test)'}
        data.update(over)
        return data

    def test_the_admin_adds_edits_and_removes_a_stage_rule(self):
        r = self.client.post(GUIDES, self.body(), format='json')
        self.assertEqual(r.status_code, 201, r.content)
        row = r.json()
        self.assertEqual((row['method'], row['method_label'], row['kg_per_1000_fish'], row['min_weight_g'], row['rate_min_pct']), ('per_1000_fish', 'kg per 1,000 fish per day', '6.000', None, None))
        self.assertEqual(row['schedule'], '6:00 AM, 12:00 NN, 5:00 PM')
        edit = self.client.patch(f'{GUIDES}{row["id"]}/', {'kg_per_1000_fish': '7.5', 'stage_end_day': 100}, format='json')
        self.assertEqual((edit.status_code, edit.json()['kg_per_1000_fish'], edit.json()['stage_end_day']), (200, '7.500', 100))
        self.assertEqual(self.client.delete(f'{GUIDES}{row["id"]}/').status_code, 204)

    def test_only_the_admin_changes_it_and_others_may_read_it(self):
        row = self.client.post(GUIDES, self.body(), format='json').json()
        for account in (self.focal, self.owner):
            self.as_(account)
            self.assertEqual(self.client.get(GUIDES).status_code, 200)
            self.assertEqual(self.client.post(GUIDES, self.body(stage_start_day=100, stage_end_day=None), format='json').status_code, 403)
            self.assertEqual(self.client.patch(f'{GUIDES}{row["id"]}/', {'kg_per_1000_fish': '1'}, format='json').status_code, 403)
            self.assertEqual(self.client.delete(f'{GUIDES}{row["id"]}/').status_code, 403)
            self.assertEqual(self.client.get(COVERAGE).status_code, 403)

    def test_a_stage_rule_is_checked(self):
        for bad, field in ((dict(kg_per_1000_fish=None), 'kg_per_1000_fish'), (dict(kg_per_1000_fish='0'), 'kg_per_1000_fish'), (dict(kg_per_1000_fish='900'), 'kg_per_1000_fish'),
                           (dict(stage_start_day=None), 'stage_start_day'), (dict(stage_start_day=0), 'stage_start_day'), (dict(stage_end_day=10), 'stage_end_day'),
                           (dict(culture_system='Pool'), 'culture_system'), (dict(feedings_per_day=30), 'feedings_per_day')):
            r = self.client.post(GUIDES, self.body(**bad), format='json')
            self.assertEqual(r.status_code, 400, bad)
            self.assertIn(field, r.json(), bad)

    def test_stages_of_the_same_species_system_and_feed_cannot_overlap(self):
        self.assertEqual(self.client.post(GUIDES, self.body(), format='json').status_code, 201)
        self.assertEqual(self.client.post(GUIDES, self.body(stage_start_day=80, stage_end_day=120), format='json').status_code, 400)
        self.assertEqual(self.client.post(GUIDES, self.body(stage_start_day=1, stage_end_day=31), format='json').status_code, 400)
        self.assertEqual(self.client.post(GUIDES, self.body(stage_start_day=91, stage_end_day=None), format='json').status_code, 201)     # next to it is fine
        self.assertEqual(self.client.post(GUIDES, self.body(stage_start_day=1, stage_end_day=30, feed_type='Starter Feed'), format='json').status_code, 201)
        self.assertEqual(self.client.post(GUIDES, self.body(feed_type='Starter Feed'), format='json').status_code, 201)       # another feed may use the same days
        self.assertEqual(self.client.post(GUIDES, self.body(culture_system='Fishcage'), format='json').status_code, 201)     # another system too

    def test_the_body_weight_guide_is_still_managed_and_checked(self):
        old = {'species': self.species.id, 'culture_system': '', 'min_weight_g': '0', 'max_weight_g': '20', 'rate_min_pct': '6', 'rate_max_pct': '6', 'feed_type': 'Starter'}
        r = self.client.post(GUIDES, old, format='json')
        self.assertEqual((r.status_code, r.json()['method']), (201, 'biomass_pct'))
        self.assertEqual(self.client.post(GUIDES, {**old, 'min_weight_g': '10', 'max_weight_g': '30'}, format='json').status_code, 400)       # overlaps by weight
        self.assertEqual(self.client.post(GUIDES, {**old, 'min_weight_g': '20', 'max_weight_g': None, 'rate_min_pct': None}, format='json').status_code, 400)
        mixed = self.client.post(GUIDES, {**old, 'min_weight_g': '20', 'max_weight_g': None, 'stage_start_day': 5, 'kg_per_1000_fish': '3'}, format='json')
        self.assertEqual(mixed.status_code, 201)
        self.assertEqual((mixed.json()['stage_start_day'], mixed.json()['kg_per_1000_fish']), (None, None))     # a body-weight row carries no stage figures
        self.assertEqual(self.client.post(GUIDES, self.body(), format='json').status_code, 201)                # and the two kinds sit side by side

    def test_the_coverage_says_which_species_still_need_their_guide(self):
        data = self.client.get(COVERAGE).json()
        row = next(r for r in data['rows'] if r['species'] == self.species.id)
        self.assertEqual([s['status'] for s in row['systems']], ['Needs configuration', 'Needs configuration'])
        self.assertGreaterEqual(data['summary']['needs_configuration'], 2)
        self.client.post(GUIDES, self.body(stage_start_day=1, stage_end_day=30, feed_type=''), format='json')
        pond = next(r for r in self.client.get(COVERAGE).json()['rows'] if r['species'] == self.species.id)['systems'][0]
        self.assertEqual((pond['status'], pond['covered'], pond['gaps']), ('Partly configured', [[1, 30]], [[31, 120]]))      # culture_duration_days is 120
        self.client.post(GUIDES, self.body(stage_start_day=31, stage_end_day=None, feed_type=''), format='json')
        pond = next(r for r in self.client.get(COVERAGE).json()['rows'] if r['species'] == self.species.id)['systems'][0]
        self.assertEqual((pond['status'], pond['gaps']), ('Configured', []))
        cage = next(r for r in self.client.get(COVERAGE).json()['rows'] if r['species'] == self.species.id)['systems'][1]
        self.assertEqual(cage['status'], 'Needs configuration')                      # the rules above are for ponds: the cage still needs its own

    def test_a_feed_type_with_no_rate_is_listed(self):
        feed = FeedType.objects.create(name='Coverage Feed')
        feed.species_options.add(self.species)
        self.client.post(GUIDES, self.body(stage_start_day=1, stage_end_day=None, feed_type='Some Other Feed'), format='json')
        pond = next(r for r in self.client.get(COVERAGE).json()['rows'] if r['species'] == self.species.id)['systems'][0]
        self.assertEqual(pond['status'], 'Partly configured')
        self.assertIn('Coverage Feed', pond['feed_types_missing'])
