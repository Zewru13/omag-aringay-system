"""Single authoritative Wet/Dry season rule (aquaculture stocking and crop records: season follows the date stocked / planted).

Philippine (Aringay) convention already used across the project:
    Wet season: May 1 - October 31    (months 5-10)
    Dry season: November 1 - April 30 (months 11, 12, 1-4)

The frontend mirror is `seasonOf` in
oma-frontend/src/utils/season.js - keep both in sync.
"""

WET_MONTHS = frozenset({5, 6, 7, 8, 9, 10})


def season_for_date(d):
    """Return 'Wet' or 'Dry' (the StockingRecord / CropMonitoringRecord season values) for a date, or None if no date."""
    if d is None:
        return None
    return 'Wet' if d.month in WET_MONTHS else 'Dry'
