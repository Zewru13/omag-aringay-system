"""The status filter of Forecasting (Forecast tab): a growing crop's status the way every crop table shows it (production/display_status.py).

"Planted", "Near Harvest" and "Late" are the displayed statuses of a growing crop. "Harvested" is a crop whose harvest was recorded, forced or
not (the Forecast table lists those with their actual harvest too). Any other value is ignored (no filtering)."""
from .display_status import LATE, crop_display_status_q

FORECAST_STATUSES = ('Planted', 'Near Harvest', LATE, 'Harvested')


def filter_forecast_status(queryset, value, today=None):
    if value not in FORECAST_STATUSES:
        return queryset
    if value == 'Harvested':
        return queryset.filter(status='Harvested')
    return queryset.filter(crop_display_status_q([value], today))
