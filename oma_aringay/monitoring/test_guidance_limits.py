"""The enforced limits: a feeding may not take a pond or cage past the Feeding Guide's upper rate for the day, and a pond or cage may not be stocked with more
fingerlings than the highest Stocking Reference density allows. Both hold for new cycles and for cycles that already have records, count what the Feeding
Log already holds, and refuse nothing when the information for a limit is missing (no limit is invented).

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta
from decimal import Decimal

from fisheries.models import FeedingGuide, SpeciesCategory, SpeciesOption, StockingReference
from monitoring.models import AquacultureFeedingLog, AquacultureFeedingLogUnit, AquacultureHealthLog, AquacultureProductionCycle
from monitoring.test_guidance_endpoints import GuidanceEndpointBase

STOCKING = '/api/fisheries/stocking/'
BULK_FEEDING = '/api/monitoring/aquaculture-cycles/bulk-feeding/'


class FeedLimitBase(GuidanceEndpointBase):
    """Two ponds of 1,000 m2 with 4,000 and 6,000 fingerlings of 5 g, a flat 6% guide: the day's most is 1.2 kg and 1.8 kg (3 kg in all)."""

    def setUp(self):
        super().setUp()
        StockingReference.objects.create(species=self.species, culture_system='Fishpond', unit='per_m2', min_density=1, max_density=10, source='test')
        FeedingGuide.objects.create(species=self.species, min_weight_g=0, max_weight_g=None, rate_min_pct=3, rate_max_pct=6, feed_type='Starter', feedings_per_day=4)
        self.cycle = self.make_cycle()
        self.u1, self.u2 = self.cycle.units.order_by('unit_number')

    def make_cycle(self, **over):
        body = {'avg_fingerling_weight_g': '5', 'stocking_date': str(date.today()),
                'units': [{'length_m': 100, 'width_m': 10, 'fingerling_count': 4000}, {'length_m': 100, 'width_m': 10, 'fingerling_count': 6000}]}
        body.update(over)
        r = self.post(**body)
        self.assertEqual(r.status_code, 201, r.content)
        return AquacultureProductionCycle.objects.get(pk=r.json()['id'])

    def feed(self, cycle=None, u1=None, u2=None, **extra):
        rows = [{'production_unit': unit.id, 'quantity_kg': str(kg)} for unit, kg in ((self.u1, u1), (self.u2, u2)) if kg is not None]
        return self.feeding((cycle or self.cycle).id, unit_quantities=rows, **extra)

    def logs(self, cycle=None):
        return AquacultureFeedingLog.objects.filter(production_cycle=cycle or self.cycle).count()


class FeedLimitTests(FeedLimitBase):
    def test_the_recommendation_carries_the_most_a_pond_may_be_fed_and_what_is_left(self):
        data = self.client.get(f'{self.CYCLES}{self.cycle.id}/feeding-recommendation/', {'date': str(date.today())}).json()
        self.assertEqual([(u['max_allowed_kg'], u['remaining_kg']) for u in data['units']], [(1.2, 1.2), (1.8, 1.8)])
        self.assertEqual((data['total']['max_allowed_kg'], data['total']['remaining_kg']), (3.0, 3.0))
        self.feed(u1='0.5')
        data = self.client.get(f'{self.CYCLES}{self.cycle.id}/feeding-recommendation/', {'date': str(date.today())}).json()
        self.assertEqual([u['remaining_kg'] for u in data['units']], [0.7, 1.8])
        self.assertEqual(data['total']['remaining_kg'], 2.5)

    def test_exactly_the_limit_is_saved_and_one_hundredth_more_is_refused(self):
        self.assertEqual(self.feed(u1='1.2', u2='1.8').status_code, 201)
        other = self.make_cycle()
        self.u1, self.u2 = other.units.order_by('unit_number')
        r = self.feed(other, u1='1.21')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(self.logs(other), 0)
        message = r.json()['unit_quantities'][0]
        self.assertIn('Pond 1', message)
        self.assertIn('1.21 kg is more than the most it may be fed', message)
        self.assertIn('1.2 kg', message)                       # the limit is named, with how it was worked out
        self.assertIn('4000 estimated fish', message)
        self.assertIn('Sampled Weight', message)

    def test_what_the_feeding_log_already_holds_for_the_day_counts(self):
        self.assertEqual(self.feed(u1='1.0').status_code, 201)
        r = self.feed(u1='0.3')                                # 1.0 + 0.3 is over 1.2
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('1 kg is already logged', r.json()['unit_quantities'][0])
        self.assertIn('0.2 kg is left', r.json()['unit_quantities'][0])
        self.assertEqual(self.feed(u1='0.2').status_code, 201)
        self.assertEqual(self.feed(u1='0.01').status_code, 400)  # nothing left on this pond today
        self.assertEqual(self.feed(u2='0.01').status_code, 201)  # the other pond has its own limit
        self.assertEqual(self.logs(), 3)

    def test_another_day_has_its_own_limit(self):
        self.assertEqual(self.feed(u1='1.2').status_code, 201)
        later = str(date.today() + timedelta(days=1))                    # the fish have grown by then: about 7.04 g, so 1.68 kg for the pond
        self.assertEqual(self.feed(u1='1.69', feeding_date=later).status_code, 400)
        self.assertEqual(self.feed(u1='1.68', feeding_date=later).status_code, 201)

    def test_an_old_log_over_the_limit_is_kept_as_it_is_and_still_counts(self):
        old = AquacultureFeedingLog.objects.create(production_cycle=self.cycle, feeding_date=date.today(), feed_type='Pellets', quantity_kg=Decimal('5'))
        AquacultureFeedingLogUnit.objects.create(feeding_log=old, production_unit=self.u1, quantity_kg=Decimal('5'))
        self.assertEqual(self.feed(u1='0.01').status_code, 400)        # today is already over for this pond
        self.assertEqual(self.feed(u2='0.5').status_code, 201)
        old.refresh_from_db()
        self.assertEqual(old.quantity_kg, Decimal('5.00'))              # never changed
        self.assertEqual(self.logs(), 2)                                 # the old record and the accepted one

    def test_a_sampled_weight_in_the_same_entry_raises_the_limit(self):
        self.assertEqual(self.feed(u1='2.0').status_code, 400)           # 4,000 x 5 g x 6% = 1.2 kg
        r = self.feed(u1='2.0', sampled_weight_g='10')                   # weighed 10 g: 2.4 kg
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self.feed(u1='0.5').status_code, 400)           # the weighing now counts for the day: 2.0 of 2.4 kg is used... 0.4 left
        self.assertEqual(self.feed(u1='0.4').status_code, 201)

    def test_recorded_deaths_lower_the_limit(self):
        AquacultureHealthLog.objects.create(production_cycle=self.cycle, production_unit=self.u1, log_date=date.today(), observation='Fish Mortality', mortality_count=1000)
        data = self.client.get(f'{self.CYCLES}{self.cycle.id}/feeding-recommendation/', {'date': str(date.today())}).json()
        self.assertEqual((data['units'][0]['alive'], data['units'][0]['alive_basis'], data['units'][0]['max_allowed_kg']), (3000, 'recorded', 0.9))
        self.assertEqual(self.feed(u1='1.0').status_code, 400)
        self.assertEqual(self.feed(u1='0.9').status_code, 201)

    def test_a_feeding_without_a_breakdown_is_held_to_the_cycles_total(self):
        r = self.feeding(self.cycle.id, quantity_kg='3.01')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('quantity_kg', r.json())
        self.assertIn('3 kg', r.json()['quantity_kg'][0])
        self.assertEqual(self.feeding(self.cycle.id, quantity_kg='3').status_code, 201)

    def test_the_feeding_on_many_cycles_at_once_is_held_to_the_same_limit(self):
        self.as_(self.owner)                                              # the bulk screen is for a fisherfolk or their cooperative
        r = self.client.post(BULK_FEEDING, {'feeding_date': str(date.today()), 'feed_type': 'Pellets',
                                            'cycles': [{'cycle': self.cycle.id, 'unit_quantities': [{'production_unit': self.u1.id, 'quantity_kg': '1.3'}]}]}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('more than the most it may be fed', r.json()['detail'])
        self.assertEqual(self.logs(), 0)
        ok = self.client.post(BULK_FEEDING, {'feeding_date': str(date.today()), 'feed_type': 'Pellets',
                                             'cycles': [{'cycle': self.cycle.id, 'unit_quantities': [{'production_unit': self.u1.id, 'quantity_kg': '1.2'}]}]}, format='json')
        self.assertEqual(ok.status_code, 201, ok.content)

    def test_the_fisherfolk_who_owns_the_cycle_is_held_to_it_too(self):
        self.as_(self.owner)
        self.assertEqual(self.feed(u1='1.3').status_code, 400)
        self.assertEqual(self.feed(u1='1.2').status_code, 201)


class MissingInformationTests(FeedLimitBase):
    """A cycle saved before fingerling weight and cage depth were asked has no limit until they are added: it is never refused for a limit that cannot be worked out."""

    def test_a_cycle_without_a_fingerling_weight_has_no_limit_until_one_is_added(self):
        AquacultureProductionCycle.objects.filter(pk=self.cycle.pk).update(avg_fingerling_weight_g=None)
        data = self.client.get(f'{self.CYCLES}{self.cycle.id}/feeding-recommendation/', {'date': str(date.today())}).json()
        self.assertTrue(any('growth-stage rule' in m for m in data['missing']))        # nothing to go on: the Admin's stage rule is what is missing
        self.assertEqual(data['units'], [])
        self.assertEqual(self.feed(u1='50').status_code, 201)             # nothing to compare with: saved, as before
        r = self.client.patch(f'{self.CYCLES}{self.cycle.id}/', {'avg_fingerling_weight_g': '5'}, format='json')    # a weight, if the office has one, still works
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.feed(u2='2.0').status_code, 400)            # now the limit applies to the same cycle, with no new cycle made
        self.assertEqual(AquacultureFeedingLog.objects.get(quantity_kg=Decimal('50')).quantity_kg, Decimal('50.00'))   # the old record is untouched

    def test_a_sampled_weight_stands_in_for_a_missing_fingerling_weight(self):
        AquacultureProductionCycle.objects.filter(pk=self.cycle.pk).update(avg_fingerling_weight_g=None)
        self.assertEqual(self.feed(u1='1.3', sampled_weight_g='5').status_code, 400)
        self.assertEqual(self.feed(u1='1.2', sampled_weight_g='5').status_code, 201)

    def test_a_species_without_a_feeding_guide_has_no_limit(self):
        FeedingGuide.objects.all().delete()
        self.assertEqual(self.feed(u1='500').status_code, 201)

    def test_a_cycle_without_ponds_or_cages_has_no_limit(self):
        legacy = AquacultureProductionCycle.objects.get(pk=self.legacy_cycle_without_units()['id'])
        self.assertEqual(self.feeding(legacy.id, quantity_kg='500').status_code, 201)

    def test_a_feeding_before_the_stocking_date_has_no_limit_to_compare_with(self):
        early = str(date.today() - timedelta(days=5))
        self.assertEqual(self.feed(u1='9', feeding_date=early).status_code, 201)

    def test_the_guide_for_the_weight_is_needed_not_only_the_species(self):
        FeedingGuide.objects.all().delete()
        FeedingGuide.objects.create(species=self.species, min_weight_g=50, max_weight_g=None, rate_min_pct=2, rate_max_pct=3, feed_type='Grower')   # nothing for 5 g
        self.assertEqual(self.feed(u1='500').status_code, 201)


class FingerlingLimitTests(GuidanceEndpointBase):
    def setUp(self):
        super().setUp()
        StockingReference.objects.create(species=self.species, culture_system='Fishpond', unit='per_m2', min_density=1, max_density=4, source='test')
        StockingReference.objects.create(species=self.species, culture_system='Fishcage', unit='per_m3', min_density=10, max_density=35, source='test')

    def pond(self, count, length=10, width=20, **over):
        return self.post(units=[{'length_m': length, 'width_m': width, 'fingerling_count': count}], **over)

    def test_a_pond_may_hold_up_to_the_highest_density_and_not_one_fingerling_more(self):
        self.assertEqual(self.pond(800).status_code, 201)                       # 200 m2 x 4 per m2
        r = self.pond(801)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('units', r.json())
        message = r.json()['units'][0]
        self.assertIn('Pond 1', message)
        self.assertIn('801 fingerlings is more than the 800', message)
        self.assertIn('4 fish per m²', message)
        self.assertEqual(AquacultureProductionCycle.objects.count(), 1)           # nothing saved for the refused one

    def test_a_cage_is_counted_by_volume(self):
        cage = lambda count, **o: self.post(culture_system='Fishcage', units=[{'length_m': 5, 'width_m': 5, 'depth_m': 3, 'fingerling_count': count}], **o)
        self.assertEqual(cage(2625).status_code, 201)                            # 75 m3 x 35 per m3
        r = cage(2626)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('2,626 fingerlings is more than the 2,625', r.json()['units'][0])
        self.assertIn('m³', r.json()['units'][0])

    def test_a_cage_without_a_depth_has_no_limit_and_is_not_refused(self):
        r = self.post(culture_system='Fishcage', units=[{'length_m': 5, 'width_m': 5, 'fingerling_count': 90000}])
        self.assertEqual(r.status_code, 201, r.content)

    def test_a_species_without_a_reference_has_no_limit(self):
        other = SpeciesOption.objects.create(species_name='No Reference Fish', category=SpeciesCategory.objects.get(name='Fish'), culture_environment='Freshwater',
                                             culture_duration_days=100, default_survival_rate_pct=70, default_avg_body_weight_kg=0.3)
        r = self.pond(99999, species_farmed=other.species_name, species_option=other.id)
        self.assertEqual(r.status_code, 201, r.content)

    def test_the_example_of_500_fingerlings(self):
        bangus = SpeciesOption.objects.create(species_name='Limit Bangus', category=SpeciesCategory.objects.get(name='Fish'), culture_environment='Brackish',
                                              culture_duration_days=150, default_survival_rate_pct=85, default_avg_body_weight_kg=0.35)
        StockingReference.objects.create(species=bangus, culture_system='Fishpond', unit='per_ha', min_density=3000, max_density=5000, source='test')
        body = dict(species_farmed=bangus.species_name, species_option=bangus.id)
        self.assertEqual(self.pond(500, length=100, width=10, **body).status_code, 201)     # 1,000 m2 = 0.1 ha x 5,000
        r = self.pond(501, length=100, width=10, **body)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('more than the 500', r.json()['units'][0])

    def test_the_second_pond_is_named_when_it_is_the_one_over(self):
        r = self.post(units=[{'length_m': 10, 'width_m': 20, 'fingerling_count': 100}, {'length_m': 10, 'width_m': 20, 'fingerling_count': 900}])
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('Pond 2', r.json()['units'][0])

    def test_the_stocking_check_names_the_same_limit(self):
        r = self.client.post('/api/monitoring/aquaculture-cycles/stocking-check/', {'species': self.species.id, 'culture_system': 'Fishpond',
                             'units': [{'length_m': 10, 'width_m': 20, 'fingerlings': 801}]}, format='json')
        self.assertEqual(r.json()['units'][0]['fingerling_range']['max'], 800)

    def test_a_cycle_made_without_ponds_is_held_to_the_limit_when_its_count_is_edited(self):
        r = self.post()
        cycle = AquacultureProductionCycle.objects.get(pk=r.json()['id'])
        cycle.units.all().delete()
        AquacultureProductionCycle.objects.filter(pk=cycle.pk).update(area_sqm=Decimal('200'))
        record = cycle.stocking_records.get()
        self.assertEqual(self.client.patch(f'{STOCKING}{record.id}/', {'number_of_fingerlings': 801}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(f'{STOCKING}{record.id}/', {'number_of_fingerlings': 800}, format='json').status_code, 200)
        cycle.refresh_from_db()
        self.assertEqual(cycle.stocking_count, 800)
        # a cycle whose area was never recorded has no limit
        AquacultureProductionCycle.objects.filter(pk=cycle.pk).update(area_sqm=None)
        record.refresh_from_db()
        type(record).objects.filter(pk=record.pk).update(area_hectares=None)
        self.assertEqual(self.client.patch(f'{STOCKING}{record.id}/', {'number_of_fingerlings': 99999}, format='json').status_code, 200)
