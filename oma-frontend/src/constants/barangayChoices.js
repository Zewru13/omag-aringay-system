// Which barangays a screen offers. `limit` is the signed-in account's `barangay_limit`: null (or missing) when it is not limited, otherwise the
// only barangays it works with (a Focal Person's own). The server refuses anything else; this keeps the dropdowns from offering it.
import { ARINGAY_BARANGAYS } from './barangays.js'

// `current` is the value already in the field: it stays selectable, so an older record never shows up blank.
export function barangayChoices(limit, current = '') {
  if (!limit) return ARINGAY_BARANGAYS
  return ARINGAY_BARANGAYS.filter((barangay) => limit.includes(barangay) || barangay === current)
}

export const hasNoBarangay = (user) => Array.isArray(user?.barangay_limit) && user.barangay_limit.length === 0
