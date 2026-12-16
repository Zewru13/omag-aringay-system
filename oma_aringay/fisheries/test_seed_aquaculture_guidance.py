"""The seeded stocking references and feeding guides: only what could be read from a source, each row naming it, nothing for any other species, and safe to
run again without overwriting what the Admin edited.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from fisheries.models import FeedingGuide, SpeciesCategory, SpeciesOption, StockingReference
from monitoring import guidance


def species(name):
    category, _ = SpeciesCategory.objects.get_or_create(name='Seed Fish')
    sp, _ = SpeciesOption.objects.get_or_create(species_name=name, defaults=dict(category=category, culture_environment='Freshwater', culture_duration_days=120,
                                                                                 default_survival_rate_pct=80, default_avg_body_weight_kg='0.25'))
    return sp


class SeedTests(TestCase):
    def run_command(self, *args):
        out = StringIO()
        call_command('seed_aquaculture_guidance', *args, stdout=out)
        return out.getvalue()

    def test_only_the_species_it_has_sources_for_get_rows_and_every_row_names_its_source(self):
        tilapia, bangus, hito = species('Tilapia'), species('Bangus'), species('Hito')
        StockingReference.objects.all().delete(); FeedingGuide.objects.all().delete()
        self.assertIn('Added', self.run_command())
        self.assertGreater(StockingReference.objects.filter(species=tilapia).count(), 0)
        self.assertGreater(FeedingGuide.objects.filter(species=bangus).count(), 0)
        self.assertEqual((StockingReference.objects.filter(species=hito).count(), FeedingGuide.objects.filter(species=hito).count()), (0, 0))
        self.assertFalse(StockingReference.objects.filter(source='').exists() or FeedingGuide.objects.filter(source='').exists())
        self.assertTrue(StockingReference.objects.filter(source__startswith='Supplied by OMAg').exists())

    def test_the_species_named_exactly_wins_over_one_that_only_contains_the_word(self):
        exact, other = species('Tilapia'), species('A Red Tilapia')       # alphabetically first, but not the species itself
        StockingReference.objects.all().delete(); FeedingGuide.objects.all().delete()
        self.run_command()
        self.assertGreater(StockingReference.objects.filter(species=exact).count(), 0)
        self.assertEqual(StockingReference.objects.filter(species=other).count(), 0)

    def test_running_it_again_changes_nothing_and_keeps_an_admins_edit(self):
        tilapia = species('Tilapia')
        self.run_command()
        count = (StockingReference.objects.count(), FeedingGuide.objects.count())
        row = FeedingGuide.objects.filter(species=tilapia, culture_system='Fishcage', min_weight_g=60).get()
        FeedingGuide.objects.filter(pk=row.pk).update(rate_min_pct='9', rate_max_pct='9')
        self.assertIn('0 row(s)', self.run_command())
        self.assertEqual((StockingReference.objects.count(), FeedingGuide.objects.count()), count)
        self.assertEqual(str(FeedingGuide.objects.get(pk=row.pk).rate_min_pct), '9.00')

    def test_a_missing_species_is_reported_and_a_dry_run_adds_nothing(self):
        SpeciesOption.objects.filter(species_name__in=('Tilapia', 'Bangus')).delete()      # the migrations seed them: take them away for this test
        out = self.run_command()
        self.assertIn('Skipped', out)
        species('Tilapia')
        self.assertIn('Would add', self.run_command('--dry-run'))
        self.assertEqual((StockingReference.objects.count(), FeedingGuide.objects.count()), (0, 0))

    def test_the_seeded_guides_do_not_overlap_and_give_the_figures_of_their_source(self):
        tilapia, bangus = species('Tilapia'), species('Bangus')
        self.run_command()
        for sp in (tilapia, bangus):
            for system in ('Fishpond', 'Fishcage'):
                rows = list(FeedingGuide.objects.filter(species=sp, culture_system=system).order_by('min_weight_g'))
                for before, after in zip(rows, rows[1:]):
                    self.assertIsNotNone(before.max_weight_g)
                    self.assertLessEqual(before.max_weight_g, after.min_weight_g, f'{sp} {system}')
        # figures straight from the sources
        self.assertEqual(guidance._guide_for(list(FeedingGuide.objects.filter(species=bangus)), 'Fishcage', guidance.Decimal('60')).rate_max_pct, 8)
        self.assertEqual(guidance._guide_for(list(FeedingGuide.objects.filter(species=bangus)), 'Fishcage', guidance.Decimal('600')).rate_min_pct, guidance.Decimal('2.5'))
        self.assertEqual(guidance._guide_for(list(FeedingGuide.objects.filter(species=tilapia)), 'Fishcage', guidance.Decimal('120')).rate_min_pct, guidance.Decimal('2.6'))
        # a tilapia pond is counted 1-2, then 3-4 fish per square metre; the stocking check calls 5 per square metre above the range
        pond = guidance.stocking_check(tilapia, 'Fishpond', 1000, area_sqm=200)
        self.assertEqual(pond['status'], 'Above Recommended')
        self.assertEqual(guidance.stocking_check(tilapia, 'Fishpond', 700, area_sqm=200)['status'], 'Within Recommended')
