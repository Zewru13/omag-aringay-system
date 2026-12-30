import { daysUntil } from './forecastDates.js'

// "Ready to harvest", for crops and fish alike: the expected harvest date is within a week, or has passed (the Near Harvest and Late badges).
// The server works the same way (production/display_status.py and fisheries stocking_display_status) and refuses a Force Harvest of a ready
// record; here it switches the Force Harvest buttons off and says why.
const GROWING = ['Planted', 'Stocked', 'Near Harvest']
const READY_DAYS = 7

export const READY_REASON = 'Ready to harvest. Use Record Harvest.'

export function readyToHarvest(record) {
  if (!record || !GROWING.includes(record.status)) return false
  if (record.display_status) return ['Near Harvest', 'Late'].includes(record.display_status)
  const days = daysUntil(record.expected_harvest_date)
  return days === null ? record.status === 'Near Harvest' : days <= READY_DAYS
}

// Why Force Harvest is off for this record ('' when it is not).
export const forceHarvestOff = (record) => (readyToHarvest(record) ? READY_REASON : '')
