// Crop harvests that come in early or late: how early, and the reason that is saved with the harvest. Pure functions (no screen,
// no network) so they can be tested on their own. The Harvest Report itself is made by the server (utils/harvestReportUrl.js).

// A harvest more than this many days away from the expected date needs a reason. Mirrors HarvestRecordSerializer on the
// server, which is what actually enforces it.
export const TOLERANCE_DAYS = 7
export const OTHER_REASON = 'Other'

// A harvest more than TOLERANCE_DAYS early is a FORCED HARVEST: the reason is one of these (the values the server saves in
// force_harvest_reason), and the saved sentence reads "Forced harvest due to early harvest: <reason>".
export const FORCED_OTHER = 'other'
export const FORCED_REASONS = [
  { value: 'upcoming_typhoon', label: 'Upcoming Typhoon' },
  { value: 'super_typhoon', label: 'Super Typhoon' },
  { value: 'el_nino', label: 'El Niño' },
  { value: 'drought', label: 'Drought' },
  { value: 'possible_flooding', label: 'Possible Flooding' },
  { value: 'pest_or_disease', label: 'Pest or Disease Spreading' },
  { value: FORCED_OTHER, label: 'Other' },
]
export const forcedReasonLabel = (code) => FORCED_REASONS.find((r) => r.value === code)?.label || ''
const FORCED_PREFIX = 'Forced harvest due to early harvest'
export const LATE_REASONS = ['Delayed field visit', 'Weather', 'Labor unavailable', OTHER_REASON]

const MAX_REASON_LENGTH = 255   // the size of the saved reason field

const dayNumber = (iso) => (iso ? Date.parse(`${iso}T00:00:00Z`) / 86400000 : NaN)

// Days from the expected date (negative = early, positive = late) and how much of the expected growing time had passed.
export function harvestTiming(plantedISO, expectedISO, harvestISO) {
  const planted = dayNumber(plantedISO)
  const expected = dayNumber(expectedISO)
  const harvest = dayNumber(harvestISO)
  if (Number.isNaN(expected) || Number.isNaN(harvest)) return { varianceDays: null, isEarly: false, isLate: false, percentGrown: null }
  const varianceDays = Math.round(harvest - expected)
  const total = expected - planted
  const percentGrown = !Number.isNaN(planted) && total > 0 ? Math.round(((harvest - planted) / total) * 100) : null
  return { varianceDays, isEarly: varianceDays < -TOLERANCE_DAYS, isLate: varianceDays > TOLERANCE_DAYS, percentGrown }
}

const isoOf = (day) => new Date(day * 86400000).toISOString().slice(0, 10)

// The first day Record Harvest is open for a crop: half of its growing time (date planted to expected harvest date, rounded up to a whole day)
// after it was planted. '' when either date is missing or the expected date is not after planting (nothing to measure).
export function harvestOpensOn(plantedISO, expectedISO) {
  const planted = dayNumber(plantedISO)
  const expected = dayNumber(expectedISO)
  if (Number.isNaN(planted) || Number.isNaN(expected) || expected <= planted) return ''
  return isoOf(planted + Math.ceil((expected - planted) / 2))
}

// Is Record Harvest closed on `onISO` (the harvest date)? Before half the growing time the crop is harvested with Force Harvest instead.
// Mirrors the server's rule (production serializers), which is the real check.
export function harvestGate(plantedISO, expectedISO, onISO) {
  const opensOn = harvestOpensOn(plantedISO, expectedISO)
  if (!opensOn || !onISO || onISO >= opensOn) return { gated: false, message: null, opensOn }
  return {
    gated: true,
    opensOn,
    message: `Harvest can only be recorded once at least half of the growing time has passed (from ${opensOn}). To harvest the crop earlier, use Force Harvest.`,
  }
}

// What is saved in the record's reason field: the chosen reason, plus an optional detail. "Other" is only its detail.
export function composeReason(choice, detail) {
  const text = String(detail ?? '').trim()
  if (!choice) return ''
  let reason
  if (choice === OTHER_REASON) {
    if (!text) return ''
    reason = `Other: ${text}`
  } else {
    reason = text ? `${choice} (${text})` : choice
  }
  return reason.slice(0, MAX_REASON_LENGTH)
}

// The sentence the server saves for a forced harvest (kept the same as production/forced_reasons.py).
export function composeForcedReason(code, detail) {
  const text = String(detail ?? '').trim()
  if (!code) return ''
  const reason = code === FORCED_OTHER ? `${FORCED_PREFIX}: Other: ${text}` : `${FORCED_PREFIX}: ${forcedReasonLabel(code) || code}${text ? ` (${text})` : ''}`
  return reason.slice(0, MAX_REASON_LENGTH)
}

export function forcedProblem(code, detail) {
  if (!FORCED_REASONS.some((r) => r.value === code)) return 'Choose why the crop is being harvested early.'
  if (code === FORCED_OTHER && !String(detail ?? '').trim()) return 'Describe the reason.'
  return ''
}

export function reasonProblem(choice, detail) {
  if (!choice) return 'Choose a reason.'
  if (choice === OTHER_REASON && !String(detail ?? '').trim()) return 'Describe the reason.'
  return ''
}
