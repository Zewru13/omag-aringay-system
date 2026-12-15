// The rules of the farmer's Disasters page (MyDisastersPage.jsx draws them): when a report cannot be started, and the order of the list. No screen and no network, so they can be tested on their own.
import { formatDate } from '../../utils/dateFormat.js'

// Why Report a disaster cannot open: a farmer with no crop in the field has nothing to report on. `crops` is the farmer's active
// crops (null while they are still loading, when there is no reason yet).
export const reportBlock = (crops) => (crops && crops.length === 0 ? 'You can only report a disaster on a crop you have on record.' : null)

// Everything the search box may look at (a farmer's report names a crop, a fisherfolk's a stock).
export const disasterText = (row) => [row.disaster_type_label, row.crop, row.affected_stock, row.report_number].filter(Boolean).join(' ')

// The stock a fisherfolk's report was on; a report can also be about no stock at all.
export const stockLabel = (row) => row.affected_stock || 'Not linked to a stock'

// Newest first; a report with no date goes last. A new list; the one given is left as it is.
export function sortDisasters(rows) {
  return [...rows].sort((a, b) => {
    if (!a.date_of_occurrence && !b.date_of_occurrence) return 0
    if (!a.date_of_occurrence) return 1
    if (!b.date_of_occurrence) return -1
    return String(b.date_of_occurrence).localeCompare(String(a.date_of_occurrence))
  })
}

// How a crop reads in the list of crops to choose from: "Ginger · Wet 2026, planted Aug 13, 2026 · Santa Cecilia".
export function cropChoiceLabel(crop) {
  const season = crop.season ? ` · ${crop.season} ${crop.year}` : ''
  const place = crop.farm_location_barangay ? ` · ${crop.farm_location_barangay}` : ''
  return `${crop.crop_type_name || 'Crop'}${season}, planted ${formatDate(crop.date_planted)}${place}`
}
