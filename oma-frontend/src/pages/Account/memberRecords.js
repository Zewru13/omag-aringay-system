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
