// A Focal Person's assigned barangays, as User Management handles them. No screen and no network.
import { ARINGAY_BARANGAYS } from '../../constants/barangays.js'

// Tick or untick one, keeping the list's own order (so "nothing changed" really compares equal).
export function toggleBarangay(chosen, name) {
  const next = new Set(chosen || [])
  if (next.has(name)) next.delete(name)
  else next.add(name)
  return ARINGAY_BARANGAYS.filter((barangay) => next.has(barangay))
}

export const barangaysToSave = (role, chosen) => (role === 'EVALUATOR' ? chosen || [] : [])

// Under a Focal Person's name in User Management; nothing for other accounts.
export function barangaysText(user) {
  if (user.role !== 'EVALUATOR') return ''
  return user.barangays?.length ? user.barangays.join(', ') : 'No barangay assigned'
}
