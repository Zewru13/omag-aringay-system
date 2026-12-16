"""Starting stocking references and feeding guides, taken only from sources that could be read, each row naming its source. Nothing else is seeded: a
species, culture system or fish weight with no row stays empty until the Admin adds one (Fisheries Settings), and the screens then say so.

    python manage.py seed_aquaculture_guidance [--dry-run]

Safe to run again: a row that exists (same species, system, intensity or weight range) is left as it is, so an Admin's edits are never overwritten.
Species are matched by name ("Tilapia", "Bangus" or "Milkfish"); a species the database does not have is skipped and reported.

Sources
- SEAFDEC/AQD, "Grow-out production of Nile tilapia" (flyer, 2009): pond stocking by intensity, and daily feed of 2-3% of the fish biomass in
  semi-intensive ponds.
- FAO Nile tilapia feeding tables, Table 26b (Orachunwong et al. 2001): intensive ponds and cages in Southeast Asia, feeding rate by fish size.
  Each band starts at the fish size the table lists and runs to the next listed size.
- SEAFDEC/AQD, "Farming Milkfish": feeding rate by fish weight for cage culture, and the cage stocking example (30 pcs/m3).
- OMAg: the cage and pond ranges the office gave (marked "supplied by OMAg": no BFAR or SEAFDEC document for them could be read, so the source is to
  be confirmed by the Admin)."""
from decimal import Decimal as D

from django.core.management.base import BaseCommand
from django.db import transaction

from fisheries.models import FeedingGuide, SpeciesOption, StockingReference

SEAFDEC_TILAPIA = 'SEAFDEC/AQD, Grow-out production of Nile tilapia (2009 flyer)'
FAO_26B = 'FAO Nile tilapia feeding table 26b (Orachunwong et al. 2001), intensive ponds and cages in Southeast Asia; band starts at the listed fish size'
SEAFDEC_MILKFISH = 'SEAFDEC/AQD, Farming Milkfish: cage feeding rates by fish weight'
OMAG = 'Supplied by OMAg; BFAR/SEAFDEC source to be confirmed by the Admin'

# (species words, culture system, intensity, unit, min, max, source)
STOCKING = [
    (('tilapia',), 'Fishpond', 'Extensive', 'per_m2', 1, 2, SEAFDEC_TILAPIA),
    (('tilapia',), 'Fishpond', 'Semi-intensive', 'per_m2', 3, 4, SEAFDEC_TILAPIA),
    (('tilapia',), 'Fishcage', '', 'per_m3', 10, 35, OMAG),
    (('bangus', 'milkfish'), 'Fishpond', '', 'per_ha', 3000, 5000, OMAG),
    (('bangus', 'milkfish'), 'Fishcage', '', 'per_m3', 10, 30, OMAG + '. SEAFDEC/AQD Farming Milkfish uses 30 pcs/m3 in a 10 x 10 x 5 m cage'),
]

# (species words, culture system, min g, max g or None, rate min %, rate max %, feed type, feedings a day, source)
FEEDING = [
    # Nile tilapia, semi-intensive ponds: one figure for the whole crop (the flyer gives no weight bands)
    (('tilapia',), 'Fishpond', 0, None, 2, 3, 'Tilapia feed', None, SEAFDEC_TILAPIA + ': 2-3% of the total fish biomass daily, semi-intensive systems'),
    # Nile tilapia, intensive cages (Table 26b)
    (('tilapia',), 'Fishcage', 0, 0.5, 20, 20, 'Crumble', 6, FAO_26B),
    (('tilapia',), 'Fishcage', 0.5, 1, 15, 15, 'Crumble', 6, FAO_26B),
    (('tilapia',), 'Fishcage', 1, 2, 11, 11, 'Crumble', 6, FAO_26B),
    (('tilapia',), 'Fishcage', 2, 15, 6.5, 6.5, 'Extruded floating pellet', 5, FAO_26B + ' (the table gives 6.5% at 2 g and at 10 g)'),
    (('tilapia',), 'Fishcage', 15, 30, 4.6, 4.6, 'Extruded floating pellet', 5, FAO_26B),
    (('tilapia',), 'Fishcage', 30, 60, 3.6, 3.6, 'Extruded floating pellet', 4, FAO_26B),
    (('tilapia',), 'Fishcage', 60, 100, 3, 3, 'Extruded floating pellet', 4, FAO_26B),
    (('tilapia',), 'Fishcage', 100, 175, 2.6, 2.6, 'Extruded floating pellet', 4, FAO_26B),
    (('tilapia',), 'Fishcage', 175, 300, 2.2, 2.2, 'Extruded floating pellet', 3, FAO_26B),
    (('tilapia',), 'Fishcage', 300, 400, 1.8, 1.8, 'Extruded floating pellet', 3, FAO_26B),
    (('tilapia',), 'Fishcage', 400, None, 1.5, 1.5, 'Extruded floating pellet', 3, FAO_26B),
    # Milkfish, cage culture (SEAFDEC/AQD); three hand-feedings a day are stated for fingerlings
    (('bangus', 'milkfish'), 'Fishcage', 5, 51, 10, 10, '', 3, SEAFDEC_MILKFISH),
    (('bangus', 'milkfish'), 'Fishcage', 51, 125, 8, 8, '', 3, SEAFDEC_MILKFISH),
    (('bangus', 'milkfish'), 'Fishcage', 125, 200, 6, 6, '', None, SEAFDEC_MILKFISH),
    (('bangus', 'milkfish'), 'Fishcage', 200, 251, 5.5, 5.5, '', None, SEAFDEC_MILKFISH),
    (('bangus', 'milkfish'), 'Fishcage', 251, 300, 5, 5, '', None, SEAFDEC_MILKFISH),
    (('bangus', 'milkfish'), 'Fishcage', 300, 400, 4, 4, '', None, SEAFDEC_MILKFISH),
    (('bangus', 'milkfish'), 'Fishcage', 400, 500, 3, 3.5, '', None, SEAFDEC_MILKFISH + ' (400-500 g: 3.5 to 3%)'),
    (('bangus', 'milkfish'), 'Fishcage', 500, None, 2.5, 2.5, '', None, SEAFDEC_MILKFISH),
]


def find_species(words):
    """The species named exactly ("Tilapia", "Bangus", "Milkfish"); only when none is, one whose name holds the word."""
    for word in words:
        match = SpeciesOption.objects.filter(species_name__iexact=word).first()
        if match:
            return match
    for word in words:
        match = SpeciesOption.objects.filter(species_name__icontains=word).order_by('species_name').first()
        if match:
            return match
    return None


class Command(BaseCommand):
    help = 'Seed the stocking references and feeding guides that come from sources that could be read (see the module text).'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Show what would be added and change nothing.')

    @transaction.atomic
    def handle(self, *args, dry_run=False, **options):
        added, kept, skipped = 0, 0, set()
        for words, system, intensity, unit, low, high, source in STOCKING:
            species = find_species(words)
            if species is None:
                skipped.add(words[0])
                continue
            exists = StockingReference.objects.filter(species=species, culture_system=system, intensity=intensity, unit=unit).exists()
            if exists:
                kept += 1
            elif not dry_run:
                StockingReference.objects.create(species=species, culture_system=system, intensity=intensity, unit=unit, min_density=D(str(low)),
                                                 max_density=D(str(high)), source=source[:300])
                added += 1
            else:
                added += 1
        for words, system, low_g, high_g, rate_low, rate_high, feed, times, source in FEEDING:
            species = find_species(words)
            if species is None:
                skipped.add(words[0])
                continue
            exists = FeedingGuide.objects.filter(species=species, culture_system=system, min_weight_g=D(str(low_g))).exists()
            if exists:
                kept += 1
            elif not dry_run:
                FeedingGuide.objects.create(species=species, culture_system=system, min_weight_g=D(str(low_g)),
                                            max_weight_g=None if high_g is None else D(str(high_g)), rate_min_pct=D(str(rate_low)), rate_max_pct=D(str(rate_high)),
                                            feed_type=feed, feedings_per_day=times, source=source[:300])
                added += 1
            else:
                added += 1
        self.stdout.write(f'{"Would add" if dry_run else "Added"} {added} row(s); {kept} already there.')
        if skipped:
            self.stdout.write(f'Skipped (no such species in the database): {", ".join(sorted(skipped))}.')
