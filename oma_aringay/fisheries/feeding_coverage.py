"""Which species still need their Feeding Guide configured: for each species and culture system the Admin works with, whether growth-stage rules (kg per 1,000
fish per day) exist, which days of the culture period they cover, and which of the species' feed types have no rate. Read only: nothing is created or assumed.
A species with no stage rule is marked "Needs configuration" - the Feeding Log then says so instead of showing a figure."""
from .models import FeedType, FeedingGuide, SpeciesOption

SYSTEMS = ('Fishpond', 'Fishcage')
NEEDS, PARTLY, DONE = 'Needs configuration', 'Partly configured', 'Configured'


def _merge(ranges):
    """Sorted [start, end] ranges (end None = onward) joined where they touch."""
    merged = []
    for start, end in sorted(ranges, key=lambda r: r[0]):
        if merged and (merged[-1][1] is None or start <= merged[-1][1] + 1):
            if merged[-1][1] is not None:
                merged[-1][1] = None if end is None else max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def _gaps(merged, last_day):
    """The days from 1 to last_day that no rule covers, as [start, end] ranges ([] when last_day is not known)."""
    if not last_day:
        return []
    gaps, next_day = [], 1
    for start, end in merged:
        if start > next_day:
            gaps.append([next_day, min(start - 1, last_day)])
        if end is None:
            return [g for g in gaps if g[0] <= last_day]
        next_day = max(next_day, end + 1)
    if next_day <= last_day:
        gaps.append([next_day, last_day])
    return [g for g in gaps if g[0] <= last_day]


def coverage():
    species_list = list(SpeciesOption.objects.order_by('species_name'))
    rules = list(FeedingGuide.objects.filter(method=FeedingGuide.Method.STAGE))
    biomass = list(FeedingGuide.objects.filter(method=FeedingGuide.Method.BIOMASS))
    feeds = {s.id: [] for s in species_list}
    for feed in FeedType.objects.prefetch_related('species_options').order_by('name'):
        for s in feed.species_options.all():
            if s.id in feeds:
                feeds[s.id].append(feed.name)
    rows, tally = [], {NEEDS: 0, PARTLY: 0, DONE: 0}
    for species in species_list:
        systems = []
        for system in SYSTEMS:
            mine = [g for g in rules if g.species_id == species.id and g.culture_system in ('', system)]
            if not mine:
                status, merged, gaps, missing = NEEDS, [], [], []
            else:
                merged = _merge([[g.stage_start_day, g.stage_end_day] for g in mine])
                gaps = _gaps(merged, species.culture_duration_days)
                any_feed = any(not g.feed_type for g in mine)
                have = {g.feed_type.strip().lower() for g in mine if g.feed_type}
                missing = [] if any_feed else [name for name in feeds[species.id] if name.strip().lower() not in have]
                status = DONE if not gaps and not missing else PARTLY
            tally[status] += 1
            systems.append({
                'culture_system': system, 'status': status, 'stage_rules': len(mine), 'covered': merged, 'gaps': gaps, 'feed_types_missing': missing,
                'body_weight_rows': sum(1 for g in biomass if g.species_id == species.id and g.culture_system in ('', system)),
            })
        rows.append({'species': species.id, 'species_name': species.species_name, 'culture_duration_days': species.culture_duration_days, 'systems': systems})
    return {'rows': rows, 'summary': {'needs_configuration': tally[NEEDS], 'partly_configured': tally[PARTLY], 'configured': tally[DONE]}}
