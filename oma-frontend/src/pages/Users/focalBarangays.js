// What a Focal Person monitors (barangays and sector), as User Management handles it. A barangay has at most one Farmers and one Fisherfolk
// Focal Person; the server holds the rule, this is what the screen shows of it. No screen and no network here.
import { ARINGAY_BARANGAYS } from '../../constants/barangays.js'

// Tick or untick one, keeping the list's own order (so "nothing changed" really compares equal).
export function toggleBarangay(chosen, name) {
  const next = new Set(chosen || [])
  if (next.has(name)) next.delete(name)
  else next.add(name)
  return ARINGAY_BARANGAYS.filter((barangay) => next.has(barangay))
}

export const SECTOR_OPTIONS = [
  { value: 'FARMERS', label: 'Farmers' },
  { value: 'FISHERFOLK', label: 'Fisherfolk' },
  { value: 'BOTH', label: 'Both Farmers and Fisherfolk' },
]

// The places each choice takes: the keys of one row of GET /accounts/focal-assignments/.
const PLACES = { FARMERS: ['farmers'], FISHERFOLK: ['fisherfolk'], BOTH: ['farmers', 'fisherfolk'] }

const rowOf = (rows, barangay) => (rows || []).find((row) => row.name === barangay)

// Who already holds this barangay for the chosen sector ('' when it is free, or no sector is chosen yet).
export function takenBy(rows, barangay, sector) {
  const row = rowOf(rows, barangay)
  if (!row) return ''
  return [...new Set((PLACES[sector] || []).map((place) => row[place]).filter(Boolean))].join(', ')
}

// People holding it whose sector the Admin has not chosen yet: shown as a note, they do not block it.
export const unsetHolders = (rows, barangay) => rowOf(rows, barangay)?.unset || []

// Every typed word somewhere in the name, in any order.
export function matchingBarangays(names, search) {
  const words = String(search || '').toLowerCase().split(/\s+/).filter(Boolean)
  return names.filter((name) => words.every((word) => name.toLowerCase().includes(word)))
}

export const assignmentToSave = (role, chosen, sector) => (
  role === 'EVALUATOR' ? { barangays: chosen || [], monitoring_sector: sector || '' } : { barangays: [], monitoring_sector: '' }
)

const SECTOR_SHORT = { FARMERS: 'Farmers', FISHERFOLK: 'Fisherfolk', BOTH: 'Farmers and Fisherfolk' }

// Under a Focal Person's name in User Management; nothing for other accounts.
export function barangaysText(user) {
  if (user.role !== 'EVALUATOR') return ''
  const barangays = user.barangays?.length ? user.barangays.join(', ') : 'No barangay assigned'
  return `${SECTOR_SHORT[user.monitoring_sector] || 'Sector not set'} · ${barangays}`
}
