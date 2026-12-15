// The small rules of the cooperative's list of members' crops or ponds. No screen and no network.
import { searchRows } from './accountSearch.js'
import { cropStatusLabel } from './myCrops.js'
import { cycleStatusLabel } from './myCycles.js'

const DONE = ['Harvested', 'Total Loss']

// Where a member's screens are; with a record, straight to it (a crop opens its details, a stock its production cycle).
export function workspacePath(memberId, { kind, record, disasters } = {}) {
  const base = `/member-records/${memberId}`
  if (disasters) return `${base}/disasters`
  if (!record) return base
  return kind === 'FISHERFOLK' ? `${base}?cycle=${record.cycle}` : `${base}?record=${record.id}`
}

// Searched by member, name and place; what is still growing first, then finished work.
export function memberRows(rows, search) {
  const found = searchRows(rows, search, (r) => `${r.member_name} ${r.name} ${r.place}`)
  return [...found.filter((r) => !DONE.includes(r.status)), ...found.filter((r) => DONE.includes(r.status))]
}

export const membersWithNothing = (members) => (members || []).filter((m) => !m.records)

// The same words as on the member's own Crops or Cycles page.
export const memberStatusText = (row, kind) => (kind === 'FISHERFOLK' ? cycleStatusLabel({ display_status: row.status }) : cropStatusLabel(row))

// Monitoring: only the work still running, the nearest harvest first (a record with no harvest date last).
export function monitoringRows(rows, search) {
  const open = searchRows(rows, search, (r) => `${r.member_name} ${r.name} ${r.place}`).filter((r) => !DONE.includes(r.status))
  const day = (r) => (r.expected ? Date.parse(r.expected) : Infinity)
  return [...open].sort((a, b) => day(a) - day(b))
}

// Farm Parcels: the organization's own members' parcels, searched by member, parcel number, barangay, ownership and crop (words in any order),
// and narrowed by member, barangay and ownership.
export function parcelRows(parcels, { search = '', member = '', barangay = '', ownership = '' } = {}) {
  const found = searchRows(parcels || [], search, (p) => `${p.member_name} ${p.parcel_number} ${p.barangay} ${p.ownership} ${(p.crops || []).join(' ')}`)
  return found.filter((p) => (!member || String(p.member_id) === String(member)) && (!barangay || p.barangay === barangay) && (!ownership || p.ownership === ownership))
}

// The choices of the barangay and ownership filters: only what the member parcels hold.
export function parcelFilters(parcels) {
  const sorted = (key) => [...new Set((parcels || []).map((p) => p[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  return { barangays: sorted('barangay'), ownerships: sorted('ownership') }
}
