// What Home of an organization account shows about its members and itself: the banner's line, the members' crops (or pond and cage stocks) by
// state, the next harvests, and the organization in figures. The records are GET /organizations/member-records/, the totals
// /organizations/member-totals/. What failed to load is null: unknown, never zero. No screen and no network here.
import { todayISO } from '../../utils/localDate.js'
import { isDue, isGrowing } from './memberForecast.js'

// One record is in one state only, so the states add up to all of them.
const STATES = [
  { key: 'growing', label: 'Growing' },
  { key: 'due', label: 'Due for harvest' },
  { key: 'harvested', label: 'Harvested' },
  { key: 'lost', label: 'Total loss' },
]
function stateOf(record, today) {
  if (record.status === 'Harvested') return 'harvested'
  if (record.status === 'Total Loss') return 'lost'
  return isDue(record, today) ? 'due' : 'growing'
}

export function recordStates(records, today = todayISO()) {
  if (!records) return null
  return STATES.map((state) => ({ ...state, count: records.filter((r) => stateOf(r, today) === state.key).length }))
}

// The same, for each crop or species: the one with the most records first.
export function cropGroups(records, today = todayISO()) {
  const groups = [...new Set((records || []).map((r) => r.group))]
  return groups.map((group) => {
    const rows = records.filter((r) => r.group === group)
    return { group, count: rows.length, states: recordStates(rows, today) }
  }).sort((a, b) => b.count - a.count || a.group.localeCompare(b.group))
}

const DAY = 24 * 60 * 60 * 1000
export function whenText(date, today = todayISO()) {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / DAY)
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} past`
  if (days === 0) return 'Today'
  return days === 1 ? 'Tomorrow' : `In ${days} days`
}

// What is still to be harvested and has a date, the earliest (so what is late) first.
export function nextHarvests(records, today = todayISO(), limit = 5) {
  const rows = (records || []).filter((r) => isGrowing(r) && r.expected).sort((a, b) => a.expected.localeCompare(b.expected) || a.id - b.id)
  return {
    shown: rows.slice(0, limit).map((r) => ({ ...r, when: whenText(r.expected, today), late: r.expected < today })),
    more: Math.max(0, rows.length - limit),
  }
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

export function seasonLine(kind, records) {
  if (!records) return null
  const fish = kind === 'orgFish'
  const open = records.filter(isGrowing)
  const place = fish ? 'in the water' : 'in the field'
  if (!open.length) return `No ${fish ? 'fish stocks' : 'crops'} ${place} right now.`
  const what = fish ? count(open.length, 'fish stock', 'fish stocks') : count(open.length, 'crop', 'crops')
  return `${what} ${place} for ${count(new Set(open.map((r) => r.member_id)).size, 'member', 'members')}.`
}

const ON_LOAN = ['BORROWED', 'RETURN_PENDING']

// `isActive(member)` is the organization domain's own rule for an active member. Each figure opens the page it is about.
export function orgFacts(kind, { members, loans, totals }, { isActive = (member) => member.is_active !== false } = {}) {
  const onLoan = (loans || []).filter((loan) => ON_LOAN.includes(loan.status)).length
  const total = (key) => (totals ? totals[key] : null)
  return [
    { icon: 'members', label: 'Active members', value: members ? members.filter(isActive).length : null, note: null, to: '/my-organization' },
    { icon: 'assistance', label: 'Assistance received', value: total('assistance'), note: null, to: kind === 'orgFish' ? '/fisheries-assistance' : '/crop-assistance' },
    { icon: 'equipment', label: 'Equipment units', value: total('equipment_units'), note: onLoan ? `${onLoan} on loan` : null, to: '/my-organization?tab=equipment' },
    { icon: 'disaster', label: 'Disasters recorded', value: total('disasters'), note: null, to: '/disaster' },
  ]
}
