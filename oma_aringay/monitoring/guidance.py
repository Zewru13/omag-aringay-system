"""Stocking and feeding guidance for aquaculture cycles.

Two read-only calculations, both against reference rows the Admin keeps (fisheries.StockingReference, fisheries.FeedingGuide). Nothing is assumed
for a species, culture system or fish weight that has no row: the answer then says what is missing and gives no figure.

stocking_check(): the density a stocking works out to (fish per m2 for a pond or pen, per m3 for a cage), the reference range for the species and
culture system, the fingerling quantity that range allows, and whether the stocking is below, within or above it. A range is a reference, not a
guaranteed safe limit: water quality, aeration, water exchange and culture intensity decide what a pond or cage can carry.

feeding_recommendation(): for each pond or cage, the estimated fish alive, their estimated weight, the biomass, the guide's feeding rate, and the
daily feed and feed per feeding that follow:

    daily feed (kg) = fish alive x average body weight (g) x feeding rate (%) / 100 / 1000

Fish alive is the number stocked less the deaths in the Health Log (recorded); with none recorded it is the species' default survival, spread over the
culture period (estimated). The weight is the latest weighed sample when there is one, otherwise a straight line from the fingerling weight to the
species' harvest weight over the culture period (estimated). feeding_warnings() sets what was actually fed against the guide's upper rate.

The two limits are enforced: feed_limit_problems() (a feeding may not take a pond or cage past the guide's upper rate for the day, counting what the
Feeding Log already holds for that day) and fingerling_limit_problems() (a pond or cage may not be stocked with more fingerlings than the highest
reference density allows). Both say nothing, and block nothing, when the information for a limit is missing: no limit is invented."""
from datetime import timedelta
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal
from math import ceil, floor

from django.db.models import Sum

from fisheries.models import FeedingGuide, SpeciesOption, StockingReference

ZERO = Decimal('0')
M2_PER_HA = Decimal('10000')
BELOW, WITHIN, ABOVE = 'Below Recommended', 'Within Recommended', 'Above Recommended'
CAGE = 'Fishcage'
# A day counts as overfed when more than the guide's upper rate was given; this many such days in the last week is "repeated".
REPEAT_DAYS, REPEAT_WINDOW = 3, 7
CAUTION = ('A recommended range is a reference, not a guaranteed safe limit: water quality, aeration, water exchange and the culture intensity '
           'decide what a pond or cage can carry.')


def _num(value):
    return None if value is None else Decimal(str(value))


def _out(value, places=2):
    """A figure for the screens, rounded half up (0.075 is 0.08, not 0.07)."""
    if value is None:
        return None
    return float(Decimal(str(value)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP))


def _down(value, places=2):
    """A limit for the screens and for enforcement, rounded DOWN (never above what the calculation allows) and never below 0."""
    return float(max(ZERO, Decimal(str(value)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_DOWN)))


def species_of(species):
    """A SpeciesOption from an id, an instance or a name (None when there is none)."""
    if isinstance(species, SpeciesOption) or species is None:
        return species
    if str(species).isdigit():
        return SpeciesOption.objects.filter(pk=int(species)).first()
    return SpeciesOption.objects.filter(species_name__iexact=str(species).strip()).first()


# ── Stocking ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

def _basis(culture_system, area_sqm, depth_m):
    """('per_m3', volume) for a cage, ('per_m2', area) for a pond or pen; the size is None when it cannot be worked out."""
    if culture_system == CAGE:
        if area_sqm and depth_m:
            return 'per_m3', area_sqm * depth_m
        return 'per_m3', None
    return 'per_m2', area_sqm or None


def _in_basis(reference, basis):
    """The reference's range in fish per m2 / per m3, or None when it is counted the other way (a per-m3 figure says nothing about a pond)."""
    low, high = reference.min_density, reference.max_density
    if reference.unit == StockingReference.Unit.PER_HA and basis == 'per_m2':
        return low / M2_PER_HA, high / M2_PER_HA
    if reference.unit == basis:
        return low, high
    return None


def stocking_check(species, culture_system, fingerlings, area_sqm=None, depth_m=None, fingerling_weight_g=None):
    species, fingerlings = species_of(species), int(fingerlings or 0)
    area_sqm, depth_m, weight = _num(area_sqm), _num(depth_m), _num(fingerling_weight_g)
    basis, size = _basis(culture_system, area_sqm, depth_m)
    result = {
        'basis': basis, 'size': _out(size), 'size_unit': 'm³' if basis == 'per_m3' else 'm²', 'fingerlings': fingerlings,
        'actual_density': None, 'references': [], 'recommended': None, 'fingerling_range': None, 'status': None, 'band': None,
        'warnings': [], 'missing': [], 'estimated': False, 'caution': CAUTION,
    }
    missing = result['missing']
    if species is None:
        missing.append('species')
    if fingerlings < 1:
        missing.append('number of fingerlings')
    if size is None:
        missing.append('cage depth (to work out the volume)' if culture_system == CAGE and area_sqm else
                       ('cage size' if culture_system == CAGE else 'pond area'))
    if weight is None:
        missing.append('average fingerling weight (needed later for feeding)')
        result['estimated'] = True
    if size is not None and fingerlings >= 1:
        result['actual_density'] = _out(Decimal(fingerlings) / size, 2)

    if species is None:
        return result
    rows = list(StockingReference.objects.filter(species=species))
    rows = [r for r in rows if r.culture_system in ('', culture_system)]
    if any(r.culture_system == culture_system for r in rows):
        rows = [r for r in rows if r.culture_system == culture_system]      # a row for this very system outranks a general one
    usable = [(r, _in_basis(r, basis)) for r in rows]
    usable = [(r, rng) for r, rng in usable if rng is not None]
    if not usable:
        missing.append(f'stocking reference for {species.species_name} in a {"cage" if culture_system == CAGE else "pond"} (ask the Admin to add one)')
        return result
    result['references'] = [{'intensity': r.intensity, 'unit': r.unit, 'min': _out(r.min_density), 'max': _out(r.max_density), 'source': r.source}
                            for r, _ in usable]
    low, high = min(rng[0] for _, rng in usable), max(rng[1] for _, rng in usable)
    result['recommended'] = {'unit': basis, 'min': _out(low, 4), 'max': _out(high, 4)}
    if size is not None:
        result['fingerling_range'] = {'min': ceil(low * size), 'max': floor(high * size)}
    density = result['actual_density']
    if density is None:
        return result
    density = Decimal(str(density))
    if density < low:
        result['status'] = BELOW
    elif density > high:
        result['status'] = ABOVE
        result['warnings'].append('More fish than the reference range allows: possible overcrowding, slow growth, low oxygen and disease.')
    else:
        result['status'] = WITHIN
    band = next((r for r, rng in sorted(usable, key=lambda item: item[1][1] - item[1][0]) if rng[0] <= density <= rng[1] and r.intensity), None)
    if band is not None:
        result['band'] = band.intensity
        if band.intensity.lower() == 'intensive':
            result['warnings'].append('This is intensive culture: it needs aeration, good water exchange and complete feed.')
    if result['status'] == BELOW and len(usable) > 1:
        result['warnings'].append('Below the range: the pond or cage can carry more fish.')
    return result


# ── Feeding ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

def _guide_for(guides, culture_system, weight):
    """The guide row for this weight: one for the very culture system first, then one for any system."""
    fits = [g for g in guides if g.min_weight_g <= weight and (g.max_weight_g is None or weight < g.max_weight_g)]
    own = [g for g in fits if g.culture_system == culture_system]
    pool = own or [g for g in fits if g.culture_system == '']
    return max(pool, key=lambda g: g.min_weight_g) if pool else None


def estimate_weight_g(stocking_date, on_date, fingerling_weight_g, harvest_weight_g, duration_days, sample=None):
    """(weight in g, 'sampled' | 'estimated') on `on_date`; weight is None when the start or end weight is not known.
    sample is (date, weight) of the latest weighing on or before on_date."""
    if sample is not None:
        start_day, start_weight, source = sample[0], _num(sample[1]), 'sampled'
    else:
        start_day, start_weight, source = stocking_date, _num(fingerling_weight_g), 'estimated'
    if start_weight is None:
        return None, source
    end_weight = _num(harvest_weight_g)
    if end_weight is None or not duration_days:
        return None, source
    end_day = stocking_date + timedelta(days=int(duration_days))
    span = (end_day - start_day).days
    if span <= 0 or end_weight <= start_weight:
        return start_weight, source
    fraction = Decimal(max(0, min((on_date - start_day).days, span))) / Decimal(span)
    return start_weight + (end_weight - start_weight) * fraction, source


def survival_on(stocked, deaths, recorded, default_survival_pct, stocking_date, on_date, duration_days):
    """(fish alive, 'recorded' | 'estimated'): the Health Log's deaths when there are any, else the species' default survival spread over the period."""
    if recorded:
        return max(0, stocked - deaths), 'recorded'
    if not duration_days:
        return stocked, 'estimated'
    fraction = Decimal(max(0, min((on_date - stocking_date).days, int(duration_days)))) / Decimal(int(duration_days))
    loss = (Decimal('1') - _num(default_survival_pct) / Decimal('100')) * fraction
    return float(Decimal(stocked) * (Decimal('1') - loss)), 'estimated'


class _Facts:
    """Everything a cycle's recommendation reads, loaded once so several days can be worked out cheaply."""

    def __init__(self, cycle, exclude_log_id=None, extra_sample=None):
        """exclude_log_id: a feeding log being edited (its own old amount must not count against itself). extra_sample: (date, weight in g) weighed in the
        entry being checked, which counts like a saved sample."""
        from monitoring.models import AquacultureFeedingLog, AquacultureFeedingLogUnit, AquacultureHealthLog
        self.cycle = cycle
        self.species = species_of(cycle.species_farmed)
        self.units = list(cycle.units.all())
        self.guides = list(FeedingGuide.objects.filter(species=self.species)) if self.species else []
        self.biomass_guides = [g for g in self.guides if g.method == FeedingGuide.Method.BIOMASS]
        self.stage_rules = [g for g in self.guides if g.method == FeedingGuide.Method.STAGE]
        self.deaths = list(AquacultureHealthLog.objects.filter(production_cycle=cycle, mortality_count__gt=0).values_list('log_date', 'production_unit_id', 'mortality_count'))
        own_logs = AquacultureFeedingLog.objects.filter(production_cycle=cycle)
        if exclude_log_id:
            own_logs = own_logs.exclude(pk=exclude_log_id)
        self.samples = list(own_logs.filter(sampled_weight_g__isnull=False).order_by('feeding_date', 'id').values_list('feeding_date', 'sampled_weight_g'))
        if extra_sample is not None:
            self.samples = sorted([*self.samples, (extra_sample[0], _num(extra_sample[1]))], key=lambda item: item[0])
        self.logs = list(own_logs.values_list('id', 'feeding_date', 'quantity_kg'))
        self.by_unit = list(AquacultureFeedingLogUnit.objects.filter(feeding_log__production_cycle=cycle).exclude(feeding_log_id=exclude_log_id or 0)
                            .values_list('feeding_log__feeding_date', 'production_unit_id', 'quantity_kg'))

    def fed(self, day, unit_id=None):
        if unit_id is None:
            return sum((q for _, d, q in self.logs if d == day), ZERO)
        return sum((q for d, u, q in self.by_unit if d == day and u == unit_id), ZERO)


def _biomass_plan(facts, on_date):
    """The percent-of-body-weight calculation (see the module notes), for a cycle that has a weight to go on."""
    cycle, species = facts.cycle, facts.species
    out = {'date': on_date.isoformat(), 'species': species.species_name if species else cycle.species_farmed, 'units': [], 'total': None,
           'missing': [], 'estimated': False, 'caution': CAUTION, 'method': 'biomass', 'age_day': (on_date - cycle.stocking_date).days + 1}
    if species is None:
        out['missing'].append('species (it is not in the species list)')
        return out
    if cycle.avg_fingerling_weight_g is None and not any(d <= on_date for d, _ in facts.samples):
        out['missing'].append('a fish weight (an average fingerling weight or a sampled weight)')
    if not facts.biomass_guides:
        out['missing'].append(f'percent-of-body-weight feeding guide for {species.species_name} (ask the Admin to add one)')
    if not facts.units:
        out['missing'].append('ponds or cages for this cycle')
    if on_date < cycle.stocking_date:
        out['missing'].append('a date after the stocking date')
    if out['missing']:
        return out
    duration = species.culture_duration_days
    harvest_g = species.default_avg_body_weight_kg * 1000 if species.default_avg_body_weight_kg is not None else None
    samples = [(d, w) for d, w in facts.samples if d <= on_date]
    sample = samples[-1] if samples else None
    weight, weight_source = estimate_weight_g(cycle.stocking_date, on_date, cycle.avg_fingerling_weight_g, harvest_g, duration, sample)
    if weight is None:
        out['missing'].append('the species\' harvest weight and culture duration')
        return out
    total_stocked = sum(u.fingerling_count for u in facts.units)
    recorded_any = any(d <= on_date for d, _, _ in facts.deaths)
    unassigned = sum(c for d, u, c in facts.deaths if d <= on_date and u is None)
    sums = {'alive': 0.0, 'biomass': 0.0, 'min': ZERO, 'max': ZERO}
    guide_missing = False
    for unit in facts.units:
        own = sum(c for d, u, c in facts.deaths if d <= on_date and u == unit.id)
        share = round(unassigned * unit.fingerling_count / total_stocked) if total_stocked else 0   # deaths saved with no pond/cage, shared by size
        alive, alive_source = survival_on(unit.fingerling_count, own + share, recorded_any, species.default_survival_rate_pct,
                                          cycle.stocking_date, on_date, duration)
        biomass = Decimal(str(alive)) * weight / Decimal('1000')
        guide = _guide_for(facts.biomass_guides, cycle.culture_system, weight)
        row = {
            'unit': unit.id, 'label': f'{unit.get_unit_type_display()} {unit.unit_number}', 'stocked': unit.fingerling_count,
            'recorded_deaths': own + share, 'alive': _out(alive, 0), 'alive_basis': alive_source,
            'weight_g': _out(weight), 'weight_basis': weight_source, 'biomass_kg': _out(biomass),
            'rate_min_pct': None, 'rate_max_pct': None, 'daily_min_kg': None, 'daily_max_kg': None, 'per_feeding_min_kg': None,
            'per_feeding_max_kg': None, 'feedings_per_day': None, 'feed_type': '', 'guide_source': '',
            'fed_kg': _out(facts.fed(on_date, unit.id)), 'max_allowed_kg': None, 'remaining_kg': None, 'schedule': '',
            'basis_text': f'{_out(alive, 0):g} {alive_source} fish × {_out(weight):g} g {weight_source} × rate',
        }
        fed_here = facts.fed(on_date, unit.id)
        if guide is None:
            guide_missing = True
        else:
            low, high = biomass * guide.rate_min_pct / Decimal('100'), biomass * guide.rate_max_pct / Decimal('100')
            row.update({
                'rate_min_pct': _out(guide.rate_min_pct), 'rate_max_pct': _out(guide.rate_max_pct), 'daily_min_kg': _out(low), 'daily_max_kg': _out(high),
                'feedings_per_day': guide.feedings_per_day, 'feed_type': guide.feed_type, 'guide_source': guide.source, 'schedule': guide.schedule,
            })
            row['max_allowed_kg'], row['remaining_kg'] = _down(high), _down(high - fed_here)
            row['basis_text'] = f"{_out(alive, 0):g} {alive_source} fish × {_out(weight):g} g {weight_source} × {_out(guide.rate_max_pct):g}%"
            if guide.feedings_per_day:
                row['per_feeding_min_kg'], row['per_feeding_max_kg'] = _out(low / guide.feedings_per_day, 3), _out(high / guide.feedings_per_day, 3)   # small amounts: grams matter
            sums['min'] += low
            sums['max'] += high
        sums['alive'] += alive
        sums['biomass'] += float(biomass)
        out['units'].append(row)
    if guide_missing:
        out['missing'].append(f'feeding guide for {species.species_name} at {_out(weight)} g in a {cycle.culture_system or "this system"} '
                              '(ask the Admin to add one)')
    out['estimated'] = weight_source == 'estimated' or any(r['alive_basis'] == 'estimated' for r in out['units'])
    out['total'] = {
        'alive': _out(sums['alive'], 0), 'biomass_kg': _out(sums['biomass']), 'weight_g': _out(weight), 'weight_basis': weight_source,
        'daily_min_kg': None if guide_missing else _out(sums['min']), 'daily_max_kg': None if guide_missing else _out(sums['max']),
        'fed_kg': _out(facts.fed(on_date)),
        'max_allowed_kg': None if guide_missing else _down(sums['max']),
        'remaining_kg': None if guide_missing else _down(sums['max'] - facts.fed(on_date)),
        'basis_text': 'fish alive × weight × rate, all ponds and cages',
    }
    return out


# ── Growth-stage rule: kg per 1,000 stocked fish per day ─────────────────────────────────────────────────────────────────────────────

def _stage_name(rule):
    end = '' if rule.stage_end_day == rule.stage_start_day else (f'–{rule.stage_end_day}' if rule.stage_end_day else ' onward')
    days = f'Day {rule.stage_start_day}{end}'
    return f'{rule.stage_label} ({days})' if rule.stage_label else days


def _pick_stage_rule(facts, age_day, feed_type):
    """(rule, why not): the growth-stage rule for the cycle's species, system, age and feed. why not is one of 'none' (the species has no stage rule for this
    system), 'stage' (none covers this age), 'feed' (rules cover this age but not for the feed chosen), 'choose_feed' (several feeds, none chosen)."""
    system = facts.cycle.culture_system
    mine = [g for g in facts.stage_rules if g.culture_system in ('', system)]
    if not mine:
        return None, 'none'
    covering = [g for g in mine if g.stage_start_day <= age_day and (g.stage_end_day is None or age_day <= g.stage_end_day)]
    if not covering:
        return None, 'stage'
    if any(g.culture_system == system for g in covering):
        covering = [g for g in covering if g.culture_system == system]      # a rule for this very system outranks one for any system
    feed = (feed_type or '').strip().lower()
    if feed:
        pool = [g for g in covering if g.feed_type.strip().lower() == feed] or [g for g in covering if not g.feed_type]
        return (max(pool, key=lambda g: g.stage_start_day), None) if pool else (None, 'feed')
    pool = [g for g in covering if not g.feed_type]
    if not pool and len({g.feed_type.strip().lower() for g in covering}) == 1:
        pool = covering
    return (max(pool, key=lambda g: g.stage_start_day), None) if pool else (None, 'choose_feed')


def _stage_plan(facts, on_date, rule, age_day):
    """Daily feed = (stocked fish / 1,000) x the rule's kg per 1,000 fish per day, for each pond or cage (and for the whole cycle). The stocked count is the
    count saved with the cycle: nothing here needs a fish weight."""
    cycle, species = facts.cycle, facts.species
    rate = rule.kg_per_1000_fish
    out = {'date': on_date.isoformat(), 'species': species.species_name, 'units': [], 'total': None, 'missing': [], 'estimated': False, 'caution': CAUTION,
           'method': 'stage', 'age_day': age_day, 'stage': _stage_name(rule), 'rate_kg_per_1000': _out(rate, 3), 'feed_type': rule.feed_type,
           'feedings_per_day': rule.feedings_per_day, 'schedule': rule.schedule, 'guide_source': rule.source}
    stocked_total = ZERO
    for unit in facts.units:
        stocked = Decimal(unit.fingerling_count)
        daily = stocked / Decimal('1000') * rate
        fed_here = facts.fed(on_date, unit.id)
        row = {
            'unit': unit.id, 'label': f'{unit.get_unit_type_display()} {unit.unit_number}', 'stocked': unit.fingerling_count, 'rate_kg_per_1000': _out(rate, 3),
            'daily_min_kg': _out(daily), 'daily_max_kg': _out(daily), 'max_allowed_kg': _down(daily), 'remaining_kg': _down(daily - fed_here),
            'fed_kg': _out(fed_here), 'feedings_per_day': rule.feedings_per_day, 'feed_type': rule.feed_type, 'schedule': rule.schedule, 'guide_source': rule.source,
            'per_feeding_min_kg': None, 'per_feeding_max_kg': None,
            'basis_text': f'{unit.fingerling_count:,} stocked fish ÷ 1,000 × {_out(rate, 3):g} kg per 1,000 fish per day ({_stage_name(rule)})',
        }
        if rule.feedings_per_day:
            row['per_feeding_min_kg'] = row['per_feeding_max_kg'] = _out(daily / rule.feedings_per_day, 3)
        out['units'].append(row)
        stocked_total += stocked
    if not facts.units:
        stocked_total = Decimal(cycle.stocking_count or 0)        # a cycle made before ponds and cages were recorded: one figure for the whole cycle
    daily_total = stocked_total / Decimal('1000') * rate
    out['total'] = {
        'alive': _out(stocked_total, 0), 'stocked': _out(stocked_total, 0), 'biomass_kg': None, 'weight_g': None, 'weight_basis': None,
        'daily_min_kg': _out(daily_total), 'daily_max_kg': _out(daily_total), 'max_allowed_kg': _down(daily_total),
        'remaining_kg': _down(daily_total - facts.fed(on_date)), 'fed_kg': _out(facts.fed(on_date)),
        'basis_text': f'{_out(stocked_total, 0):,.0f} stocked fish ÷ 1,000 × {_out(rate, 3):g} kg per 1,000 fish per day ({_stage_name(rule)})',
    }
    return out


def _nothing_to_go_on(facts, on_date, age_day, why, feed_type):
    """The answer when no rule applies: what the Admin has to configure or what is missing from the cycle. No figure, and never a 0.00 kg."""
    cycle, species = facts.cycle, facts.species
    system = {'Fishpond': 'pond', 'Fishcage': 'cage'}.get(cycle.culture_system, cycle.culture_system or 'this system')
    out = {'date': on_date.isoformat(), 'species': species.species_name if species else cycle.species_farmed, 'units': [], 'total': None, 'missing': [],
           'estimated': False, 'caution': CAUTION, 'method': None, 'age_day': age_day, 'needs_configuration': False}
    missing = out['missing']
    if species is None:
        missing.append('the species (it is not in the species list)')
        return out
    if not any(u.fingerling_count for u in facts.units) and not cycle.stocking_count:
        missing.append('the number of stocked fish')
    if why == 'none':
        out['needs_configuration'] = True
        missing.append(f'a feeding guide for {species.species_name} in a {system}: the Admin adds a growth-stage rule (kg per 1,000 fish per day) in Fisheries Settings → Feeding Guide')
    elif why == 'stage':
        out['needs_configuration'] = True
        missing.append(f'a growth-stage rule for {species.species_name} in a {system} that covers day {age_day} of the cycle (Fisheries Settings → Feeding Guide)')
    elif why == 'feed':
        out['needs_configuration'] = True
        missing.append(f'a growth-stage rule for {feed_type} at day {age_day} for {species.species_name} in a {system} (Fisheries Settings → Feeding Guide)')
    elif why == 'choose_feed':
        missing.append('the feed type: the guide has a different rate for each feed at this stage')
    return out


def _recommend(facts, on_date, feed_type=''):
    """The recommendation for `on_date`: ONE method, never two added together.
      1. a cycle with an actual sampled weight, and a percent-of-body-weight row for that weight  -> the body-weight plan;
      2. otherwise the growth-stage rule (kg per 1,000 fish per day) for the cycle's age, species, system and feed;
      3. otherwise, as before, the body-weight plan from the fingerling weight when one was saved (estimated);
      4. otherwise what is missing or has to be configured."""
    cycle, species = facts.cycle, facts.species
    age_day = (on_date - cycle.stocking_date).days + 1
    if species is None or on_date < cycle.stocking_date:
        out = _nothing_to_go_on(facts, on_date, age_day, None, feed_type)
        if species is not None:
            out['missing'].append('a date on or after the stocking date')
        return out
    samples = [(d, w) for d, w in facts.samples if d <= on_date]
    if samples and facts.units and facts.biomass_guides:
        weight, _ = estimate_weight_g(cycle.stocking_date, on_date, cycle.avg_fingerling_weight_g, species.default_avg_body_weight_kg * 1000
                                      if species.default_avg_body_weight_kg is not None else None, species.culture_duration_days, samples[-1])
        if weight is not None and _guide_for(facts.biomass_guides, cycle.culture_system, weight) is not None:
            return _biomass_plan(facts, on_date)
    rule, why = _pick_stage_rule(facts, age_day, feed_type)
    if rule is not None and (facts.units or cycle.stocking_count) and sum(u.fingerling_count for u in facts.units) + (cycle.stocking_count or 0) > 0:
        return _stage_plan(facts, on_date, rule, age_day)
    if rule is None and facts.units and facts.biomass_guides and cycle.avg_fingerling_weight_g is not None:
        return _biomass_plan(facts, on_date)
    return _nothing_to_go_on(facts, on_date, age_day, why if rule is None else None, feed_type)


def feeding_recommendation(cycle, on_date, sampled_weight_g=None, feed_type=''):
    """sampled_weight_g: a weighing being typed into the Feeding Log for `on_date`, so the limit shown follows it before it is saved."""
    return _recommend(_Facts(cycle, extra_sample=(on_date, sampled_weight_g) if sampled_weight_g else None), on_date, feed_type)


def feeding_warnings(cycle, on_date, feed_type=''):
    """The overfeeding warnings for `on_date` from what the Feeding Log already holds: each pond or cage fed above the guide's upper rate that day,
    and a repeated warning when 3 or more of the last 7 days were above it. Empty when there is no recommendation to compare with."""
    facts = _Facts(cycle)
    today = _recommend(facts, on_date, feed_type)
    warnings = []
    for row in today['units']:
        if row['daily_max_kg'] is not None and row['fed_kg'] and row['fed_kg'] > row['daily_max_kg']:
            warnings.append({'code': 'over', 'unit': row['unit'], 'message': (
                f"{row['label']}: {row['fed_kg']:g} kg fed, above the recommended maximum of {row['daily_max_kg']:g} kg for the day. "
                'Overfeeding spoils the water and wastes feed.')})
    total = today['total']
    if total and not any(w['code'] == 'over' for w in warnings) and total['daily_max_kg'] is not None and total['fed_kg'] and total['fed_kg'] > total['daily_max_kg']:
        warnings.append({'code': 'over', 'unit': None, 'message': f"{total['fed_kg']:g} kg fed, above the recommended maximum of {total['daily_max_kg']:g} kg for the day."})
    over_days = 0
    for back in range(REPEAT_WINDOW):
        day = on_date - timedelta(days=back)
        rec = _recommend(facts, day, feed_type)['total']
        fed = facts.fed(day)
        if rec and rec['daily_max_kg'] is not None and fed and float(fed) > rec['daily_max_kg']:
            over_days += 1
    if over_days >= REPEAT_DAYS:
        warnings.append({'code': 'repeated', 'unit': None, 'message': (
            f'Feeding was above the recommended maximum on {over_days} of the last {REPEAT_WINDOW} days. Check the fish count, the weight and the '
            'feeding amounts, and the water quality.')})
    return warnings


# ── Enforced limits ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

def _kg(value):
    return f'{Decimal(str(value)).normalize():f}'


def feed_limit_problems(cycle, on_date, by_unit=None, total=None, sampled_weight_g=None, exclude_log_id=None, feed_type=''):
    """The reasons a feeding may not be saved: a pond or cage (or the cycle) being fed more than the guide's upper rate allows for `on_date`, counting what
    the Feeding Log already holds for that day. [] when it is within the limit, and also when there is no limit to compare with (missing species,
    fingerling weight, guide ...): nothing is invented. by_unit: {unit id: kg}; total: kg of the whole feeding; sampled_weight_g: a weighing made in this
    very entry, which counts for the limit."""
    facts = _Facts(cycle, exclude_log_id, (on_date, sampled_weight_g) if sampled_weight_g else None)
    rec = _recommend(facts, on_date, feed_type)
    problems = []
    for row in rec['units']:
        qty = (by_unit or {}).get(row['unit'])
        if qty and row['remaining_kg'] is not None and qty > Decimal(str(row['remaining_kg'])):
            fed = f" {_kg(row['fed_kg'])} kg is already logged for the day, so {_kg(row['remaining_kg'])} kg is left." if row['fed_kg'] else ''
            problems.append(
                f"{row['label']}: {_kg(qty)} kg is more than the most it may be fed on {on_date.strftime('%b %d, %Y').replace(' 0', ' ')}, {_kg(row['max_allowed_kg'])} kg "
                f"({row['basis_text']}).{fed} Enter {_kg(row['remaining_kg'])} kg or less."
                + (' If the fish are bigger, enter a Sampled Weight; if fish died, record it in the Health Log.' if rec['method'] == 'biomass' else ''))
    tot = rec['total']
    if not by_unit and total and tot and tot['remaining_kg'] is not None and total > Decimal(str(tot['remaining_kg'])):
        problems.append(f"{_kg(total)} kg is more than the {_kg(tot['remaining_kg'])} kg this cycle may still be fed on {on_date.strftime('%b %d, %Y').replace(' 0', ' ')} "
                        f"(most for the day {_kg(tot['max_allowed_kg'])} kg, already logged {_kg(tot['fed_kg'])} kg; {tot['basis_text']}).")
    return problems


def fingerling_limit_problems(species, culture_system, units):
    """The ponds or cages stocked with more fingerlings than the highest reference density allows for their size. units: [{'label', 'fingerlings',
    'area_sqm', 'depth_m'}]. A unit with no limit (no reference for the species, no depth for a cage ...) is not listed: nothing is invented."""
    problems = []
    for unit in units:
        check = stocking_check(species, culture_system, unit['fingerlings'], area_sqm=unit.get('area_sqm'), depth_m=unit.get('depth_m'))
        limit = check['fingerling_range']['max'] if check['fingerling_range'] else None
        if limit is None or unit['fingerlings'] <= limit:
            continue
        top = check['recommended']
        per = 'm³' if check['basis'] == 'per_m3' else 'm²'
        problems.append(
            f"{unit['label']}: {unit['fingerlings']:,} fingerlings is more than the {limit:,} it may be stocked with. {check['size']:g} {per} of "
            f"{species.species_name} holds at most {top['max']:g} fish per {per}.")
    return problems
