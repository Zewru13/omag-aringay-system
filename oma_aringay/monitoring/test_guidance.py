"""The stocking check and the feeding recommendation (monitoring.guidance): species-specific reference rows, pond area against cage volume, fish alive
from the Health Log, the weight from the fingerling to the harvest, the daily feed range, and the overfeeding warnings. Nothing is assumed where a
reference or a guide is missing.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase

from fisheries.models import FeedingGuide, Fisherfolk, SpeciesCategory, SpeciesOption, StockingReference
from monitoring import guidance
from monitoring.models import AquacultureFeedingLog, AquacultureFeedingLogUnit, AquacultureHealthLog, AquacultureProductionCycle, AquacultureProductionUnit


def species(name, harvest_kg='0.250', days=120, survival='80.00', environment='Freshwater'):
    category, _ = SpeciesCategory.objects.get_or_create(name='Guidance Fish')
    return SpeciesOption.objects.create(species_name=name, category=category, culture_environment=environment, culture_duration_days=days,
                                        default_survival_rate_pct=survival, default_avg_body_weight_kg=harvest_kg)


def reference(sp, unit, low, high, system='', intensity='', source='test'):
    return StockingReference.objects.create(species=sp, culture_system=system, intensity=intensity, unit=unit, min_density=low, max_density=high, source=source)


def guide(sp, low_g, high_g, rate_low, rate_high, system='', feed='Starter Feed', times=4):
    return FeedingGuide.objects.create(species=sp, culture_system=system, min_weight_g=low_g, max_weight_g=high_g, rate_min_pct=rate_low,
                                       rate_max_pct=rate_high, feed_type=feed, feedings_per_day=times, source='test')


class StockingCheckTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tilapia = species('GT Tilapia')
        cls.milkfish = species('GT Milkfish', harvest_kg='0.440', days=135, environment='Brackishwater')
        cls.untouched = species('GT Crab', environment='Marine')
        reference(cls.tilapia, 'per_m2', 1, 4, 'Fishpond', source='OMAg')
        reference(cls.tilapia, 'per_m3', 10, 35, 'Fishcage', source='OMAg')
        reference(cls.milkfish, 'per_ha', 3000, 5000, 'Fishpond', source='OMAg')
        reference(cls.milkfish, 'per_m3', 10, 30, 'Fishcage', source='OMAg')

    def test_a_tilapia_pond_is_counted_by_area_against_its_range(self):
        within = guidance.stocking_check(self.tilapia, 'Fishpond', 600, area_sqm=200, fingerling_weight_g=5)      # 3 fish/m2
        self.assertEqual((within['status'], within['actual_density'], within['basis']), ('Within Recommended', 3.0, 'per_m2'))
        self.assertEqual(within['fingerling_range'], {'min': 200, 'max': 800})
        self.assertEqual(guidance.stocking_check(self.tilapia, 'Fishpond', 100, area_sqm=200)['status'], 'Below Recommended')
        above = guidance.stocking_check(self.tilapia, 'Fishpond', 1000, area_sqm=200)                             # 5 fish/m2
        self.assertEqual(above['status'], 'Above Recommended')
        self.assertTrue(any('overcrowding' in w for w in above['warnings']))

    def test_a_cage_is_counted_by_volume_never_by_area(self):
        cage = guidance.stocking_check(self.tilapia, 'Fishcage', 3000, area_sqm=100, depth_m=3)                   # 300 m3 -> 10 fish/m3
        self.assertEqual((cage['basis'], cage['size'], cage['actual_density'], cage['status']), ('per_m3', 300.0, 10.0, 'Within Recommended'))
        self.assertEqual(cage['fingerling_range'], {'min': 3000, 'max': 10500})
        self.assertEqual(guidance.stocking_check(self.tilapia, 'Fishcage', 12000, area_sqm=100, depth_m=3)['status'], 'Above Recommended')
        # the same count by area alone would look fine in a pond: with no depth a cage gives no verdict, and says why
        nodepth = guidance.stocking_check(self.tilapia, 'Fishcage', 3000, area_sqm=100)
        self.assertEqual((nodepth['status'], nodepth['actual_density']), (None, None))
        self.assertTrue(any('depth' in m for m in nodepth['missing']))

    def test_a_per_hectare_reference_is_read_per_square_metre(self):
        pond = guidance.stocking_check(self.milkfish, 'Fishpond', 4000, area_sqm=10000)                           # 1 ha, 4,000 fish
        self.assertEqual((pond['status'], pond['recommended']['unit'], pond['recommended']['min'], pond['recommended']['max']), ('Within Recommended', 'per_m2', 0.3, 0.5))
        self.assertEqual(pond['fingerling_range'], {'min': 3000, 'max': 5000})
        self.assertEqual(guidance.stocking_check(self.milkfish, 'Fishpond', 6000, area_sqm=10000)['status'], 'Above Recommended')
        self.assertEqual(guidance.stocking_check(self.milkfish, 'Fishpond', 2000, area_sqm=10000)['status'], 'Below Recommended')

    def test_each_species_and_system_has_its_own_range(self):
        # a 300 m3 cage: 20 fish/m3 suits both; 35 fish/m3 is the top of the tilapia range but above the milkfish range (10-30); 40 is above both
        for name, count, expected in (('tilapia', 6000, 'Within Recommended'), ('milkfish', 6000, 'Within Recommended'), ('tilapia', 10500, 'Within Recommended'),
                                      ('milkfish', 10500, 'Above Recommended'), ('tilapia', 12000, 'Above Recommended'), ('milkfish', 12000, 'Above Recommended')):
            check = guidance.stocking_check(getattr(self, name), 'Fishcage', count, area_sqm=100, depth_m=3)
            self.assertEqual(check['status'], expected, f'{name} {count}')

    def test_a_species_or_system_with_no_reference_gets_no_verdict_and_nothing_is_assumed(self):
        crab = guidance.stocking_check(self.untouched, 'Fishpond', 500, area_sqm=200)
        self.assertEqual((crab['status'], crab['recommended'], crab['fingerling_range']), (None, None, None))
        self.assertTrue(any('stocking reference' in m for m in crab['missing']))
        pen = guidance.stocking_check(self.tilapia, 'Fishpen', 500, area_sqm=200)           # tilapia has a pond row but none for a pen
        self.assertEqual(pen['status'], None)
        self.assertEqual(guidance.stocking_check('Nobody', 'Fishpond', 500, area_sqm=200)['missing'][0], 'species')

    def test_the_intensity_bands_are_named_and_intensive_culture_is_cautioned(self):
        sp = species('GT Banded')
        reference(sp, 'per_m2', 1, 2, 'Fishpond', 'Extensive')
        reference(sp, 'per_m2', 3, 4, 'Fishpond', 'Semi-intensive')
        reference(sp, 'per_m2', 5, 10, 'Fishpond', 'Intensive')
        semi = guidance.stocking_check(sp, 'Fishpond', 700, area_sqm=200)                   # 3.5 fish/m2
        self.assertEqual((semi['status'], semi['band']), ('Within Recommended', 'Semi-intensive'))
        self.assertEqual(len(semi['references']), 3)
        intensive = guidance.stocking_check(sp, 'Fishpond', 1600, area_sqm=200)             # 8 fish/m2
        self.assertEqual((intensive['status'], intensive['band']), ('Within Recommended', 'Intensive'))
        self.assertTrue(any('aeration' in w for w in intensive['warnings']))
        self.assertEqual(guidance.stocking_check(sp, 'Fishpond', 3000, area_sqm=200)['status'], 'Above Recommended')

    def test_missing_information_is_shown_not_filled_in(self):
        nothing = guidance.stocking_check(self.tilapia, 'Fishpond', 0)
        self.assertIn('number of fingerlings', nothing['missing'])
        self.assertIn('pond area', nothing['missing'])
        self.assertTrue(nothing['estimated'])
        sized = guidance.stocking_check(self.tilapia, 'Fishpond', 600, area_sqm=200, fingerling_weight_g=5)
        self.assertFalse(sized['estimated'])
        self.assertEqual(sized['missing'], [])
        self.assertIn('not a guaranteed safe limit', sized['caution'])


class FeedingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tilapia = species('GF Tilapia', harvest_kg='0.250', days=120, survival='80.00')
        guide(cls.tilapia, 0, 20, 6, 6, feed='Starter', times=4)
        guide(cls.tilapia, 20, 100, 3, 4, feed='Grower', times=3)
        guide(cls.tilapia, 100, None, 2, 3, feed='Finisher', times=2)
        cls.start = date(2026, 6, 1)
        cls.fisher = Fisherfolk.objects.create(first_name='Guide', last_name='Fisher', gender='Male', birthdate=date(1990, 1, 1), barangay='Poblacion',
                                               fisherfolk_type='Aquaculture', rsbsa_number='01-033-02-019-961001')

    def cycle(self, sp=None, system='Fishpond', fingerlings=(1000,), weight_g='5', species_name=None):
        cycle = AquacultureProductionCycle.objects.create(
            fisherfolk=self.fisher, cycle_name='GF Cycle', species_farmed=species_name or (sp or self.tilapia).species_name, culture_system=system,
            stocking_date=self.start, avg_fingerling_weight_g=weight_g)
        for number, count in enumerate(fingerlings, start=1):
            AquacultureProductionUnit.objects.create(production_cycle=cycle, unit_type='cage' if system == 'Fishcage' else 'pond', unit_number=number,
                                                     size_sqm=100, fingerling_count=count)
        return cycle

    def test_the_daily_feed_is_fish_alive_times_weight_times_rate(self):
        cycle = self.cycle()
        rec = guidance.feeding_recommendation(cycle, self.start)                    # day 0: 1,000 fish of 5 g, 6%
        unit = rec['units'][0]
        self.assertEqual((unit['alive'], unit['weight_g'], unit['biomass_kg']), (1000, 5.0, 5.0))
        self.assertEqual((unit['rate_min_pct'], unit['rate_max_pct']), (6.0, 6.0))
        self.assertEqual((unit['daily_min_kg'], unit['daily_max_kg']), (0.3, 0.3))   # 1000 x 5 g x 6% / 100 / 1000
        self.assertEqual((unit['feedings_per_day'], unit['per_feeding_max_kg'], unit['feed_type']), (4, 0.075, 'Starter'))
        self.assertEqual((rec['total']['daily_max_kg'], rec['total']['biomass_kg']), (0.3, 5.0))

    def test_the_weight_grows_towards_the_harvest_weight_and_the_guide_follows_it(self):
        cycle = self.cycle()
        mid = guidance.feeding_recommendation(cycle, self.start + timedelta(days=60))['units'][0]          # halfway: (5 + 250) / 2 = 127.5 g
        self.assertEqual((mid['weight_g'], mid['weight_basis'], mid['feed_type']), (127.5, 'estimated', 'Finisher'))
        quarter = guidance.feeding_recommendation(cycle, self.start + timedelta(days=30))['units'][0]      # 66.25 g, the 20-100 g row
        self.assertEqual((quarter['weight_g'], quarter['feed_type'], quarter['rate_min_pct'], quarter['rate_max_pct']), (66.25, 'Grower', 3.0, 4.0))
        self.assertGreater(quarter['biomass_kg'], 0)
        # a range keeps both ends: the recommendation is a range, not one invented figure
        self.assertLess(quarter['daily_min_kg'], quarter['daily_max_kg'])

    def test_recorded_deaths_replace_the_estimated_survival(self):
        cycle = self.cycle(fingerlings=(1000, 500))
        before = guidance.feeding_recommendation(cycle, self.start + timedelta(days=60))
        self.assertTrue(all(u['alive_basis'] == 'estimated' for u in before['units']))
        self.assertEqual(before['units'][0]['alive'], 900)          # 80% survival spread over 120 days: 1,000 x (1 - 0.2 x 0.5)
        unit = cycle.units.first()
        AquacultureHealthLog.objects.create(production_cycle=cycle, production_unit=unit, log_date=self.start + timedelta(days=10), observation='Fish Mortality', mortality_count=100)
        after = guidance.feeding_recommendation(cycle, self.start + timedelta(days=60))
        self.assertEqual([(u['alive'], u['alive_basis']) for u in after['units']], [(900, 'recorded'), (500, 'recorded')])
        self.assertEqual(after['units'][0]['recorded_deaths'], 100)
        # deaths that happened after the day asked about do not count yet
        early = guidance.feeding_recommendation(cycle, self.start + timedelta(days=5))
        self.assertEqual(early['units'][0]['alive_basis'], 'estimated')

    def test_a_sampled_weight_replaces_the_estimate(self):
        cycle = self.cycle()
        AquacultureFeedingLog.objects.create(production_cycle=cycle, feeding_date=self.start + timedelta(days=30), feed_type='Starter', quantity_kg=1, sampled_weight_g=90)
        unit = guidance.feeding_recommendation(cycle, self.start + timedelta(days=30))['units'][0]
        self.assertEqual((unit['weight_g'], unit['weight_basis']), (90.0, 'sampled'))
        later = guidance.feeding_recommendation(cycle, self.start + timedelta(days=75))['units'][0]       # grows on from the sample to the harvest weight
        self.assertEqual(later['weight_basis'], 'sampled')
        self.assertGreater(later['weight_g'], 90)
        self.assertLess(later['weight_g'], 250)

    def test_nothing_is_invented_when_a_guide_or_an_input_is_missing(self):
        other = species('GF Hito', harvest_kg='0.300', days=105)
        no_guide = guidance.feeding_recommendation(self.cycle(other), self.start)
        self.assertEqual(no_guide['units'], [])
        self.assertTrue(any('feeding guide' in m for m in no_guide['missing']))
        no_weight = guidance.feeding_recommendation(self.cycle(weight_g=None), self.start)
        self.assertEqual(no_weight['units'], [])
        self.assertTrue(any('growth-stage rule' in m for m in no_weight['missing']))      # no weight needed: the Admin's stage rule is what is missing
        self.assertTrue(no_weight['needs_configuration'])
        gap = species('GF Gap')
        guide(gap, 0, 10, 5, 5)                                                      # a guide that stops at 10 g
        covered = guidance.feeding_recommendation(self.cycle(gap), self.start)
        self.assertEqual(covered['units'][0]['daily_max_kg'], 0.25)
        beyond = guidance.feeding_recommendation(self.cycle(gap), self.start + timedelta(days=100))
        self.assertIsNone(beyond['units'][0]['daily_max_kg'])
        self.assertTrue(any('feeding guide' in m for m in beyond['missing']))
        self.assertEqual(guidance.feeding_recommendation(self.cycle(species_name='Not in the list'), self.start)['units'], [])

    def test_a_system_specific_guide_outranks_a_general_one(self):
        sp = species('GF Specific')
        guide(sp, 0, None, 2, 2, system='', feed='General')
        guide(sp, 0, None, 5, 5, system='Fishcage', feed='Cage feed')
        self.assertEqual(guidance.feeding_recommendation(self.cycle(sp, system='Fishcage'), self.start)['units'][0]['feed_type'], 'Cage feed')
        self.assertEqual(guidance.feeding_recommendation(self.cycle(sp, system='Fishpond'), self.start)['units'][0]['feed_type'], 'General')

    def test_pond_area_alone_does_not_set_the_feed(self):
        small, big = self.cycle(fingerlings=(1000,)), self.cycle(fingerlings=(1000,))
        AquacultureProductionUnit.objects.filter(production_cycle=big).update(size_sqm=5000)      # a far bigger pond, the same fish
        a, b = (guidance.feeding_recommendation(c, self.start)['units'][0]['daily_max_kg'] for c in (small, big))
        self.assertEqual(a, b)

    def test_overfeeding_is_warned_never_refused(self):
        cycle = self.cycle()
        unit = cycle.units.first()
        log = AquacultureFeedingLog.objects.create(production_cycle=cycle, feeding_date=self.start, feed_type='Starter', quantity_kg='0.5')
        AquacultureFeedingLogUnit.objects.create(feeding_log=log, production_unit=unit, quantity_kg='0.5')
        warnings = guidance.feeding_warnings(cycle, self.start)
        self.assertEqual([w['code'] for w in warnings], ['over'])
        self.assertIn('above the recommended maximum of 0.3 kg', warnings[0]['message'])
        ok = self.cycle()
        log = AquacultureFeedingLog.objects.create(production_cycle=ok, feeding_date=self.start, feed_type='Starter', quantity_kg='0.25')
        AquacultureFeedingLogUnit.objects.create(feeding_log=log, production_unit=ok.units.first(), quantity_kg='0.25')
        self.assertEqual(guidance.feeding_warnings(ok, self.start), [])

    def test_repeated_overfeeding_is_its_own_warning(self):
        cycle = self.cycle()
        unit = cycle.units.first()
        for back in range(3):
            day = self.start + timedelta(days=4 - back)
            log = AquacultureFeedingLog.objects.create(production_cycle=cycle, feeding_date=day, feed_type='Starter', quantity_kg='1.5')
            AquacultureFeedingLogUnit.objects.create(feeding_log=log, production_unit=unit, quantity_kg='1.5')
        codes = [w['code'] for w in guidance.feeding_warnings(cycle, self.start + timedelta(days=4))]
        self.assertEqual(codes, ['over', 'repeated'])
        # two over days are not "repeated"
        AquacultureFeedingLog.objects.filter(feeding_date=self.start + timedelta(days=2)).delete()
        self.assertEqual([w['code'] for w in guidance.feeding_warnings(cycle, self.start + timedelta(days=4))], ['over'])

    def test_a_cage_cycle_and_several_units_are_summed(self):
        cycle = self.cycle(system='Fishcage', fingerlings=(1000, 2000, 500))
        rec = guidance.feeding_recommendation(cycle, self.start)
        self.assertEqual([u['label'] for u in rec['units']], ['Cage 1', 'Cage 2', 'Cage 3'])
        self.assertEqual(rec['total']['alive'], 3500)
        self.assertEqual(rec['total']['daily_max_kg'], round(0.3 + 0.6 + 0.15, 2))
        self.assertTrue(rec['estimated'])               # the weight and the survival are estimated
        self.assertIn('not a guaranteed safe limit', rec['caution'])
