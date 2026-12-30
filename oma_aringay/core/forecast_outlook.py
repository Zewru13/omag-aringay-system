"""The harvest outlook of the forecasting pages: records still growing, by expected harvest date and crop / species. The screen turns the rows into
"ready", "next 30 days" and one bar a month (oma-frontend/src/pages/Forecasting/forecastOutlook.js), so crops and fish are counted the same way."""
from django.db.models import Count, Sum

# The filters of the forecast list the outlook leaves out: it is always about what is still growing, and it is where a month is chosen.
NOT_FOLLOWED = ('status', 'forecast_status', 'display_status', 'expected_from', 'expected_to', 'date_from', 'date_to', 'ordering')


def outlook_params(query_params, status):
    """The list's own filters as a plain dict, for the growing records only."""
    return {**{k: v for k, v in query_params.items() if k not in NOT_FOLLOWED}, 'status': status}


def outlook_rows(queryset, group_field, kg_field):
    """[{expected, group, count, estimated_kg, missing}], the soonest first and no date last. `estimated_kg` is null when none has an estimate, and
    `missing` says how many have none."""
    rows = queryset.select_related(None).prefetch_related(None).order_by().values('expected_harvest_date', group_field).annotate(
        n=Count('pk'), kg=Sum(kg_field), known=Count(kg_field))
    shaped = [{
        'expected': row['expected_harvest_date'].isoformat() if row['expected_harvest_date'] else None,
        'group': row[group_field] or '—',
        'count': row['n'],
        'estimated_kg': None if row['kg'] is None else round(float(row['kg']), 2),
        'missing': row['n'] - row['known'],
    } for row in rows]
    return sorted(shaped, key=lambda r: (r['expected'] is None, r['expected'] or '', r['group']))
