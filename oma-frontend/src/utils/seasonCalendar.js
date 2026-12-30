// The calendar of one crop or one pond/cage: which day it was planted or stocked, which day it is harvested, and the day number of every day
// between them. The planting day is day 0, as in the activity schedule. No screen and no network.
const pad = (n) => String(n).padStart(2, '0')
const dayIndex = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000
const between = (from, to) => Math.round(dayIndex(to) - dayIndex(from))

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

// Weeks from Sunday; '' for a day outside the month.
export function monthGrid(month) {
  const [y, m] = month.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells = [...Array(lead).fill(''), ...Array.from({ length }, (_, i) => `${month}-${pad(i + 1)}`)]
  while (cells.length % 7) cells.push('')
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

// 'growing' | 'harvested' | 'lost', from the status of a crop or cycle record.
export const stateOf = (status) => ({ Harvested: 'harvested', 'Total Loss': 'lost' }[status] || 'growing')

// null without a start date. `harvest` is the actual date once all of it is harvested, the expected one before; a harvest of only a part is
// `part`. The count stops at the harvest, or goes on to today for one that is past its expected date and still there.
export function seasonOf({ start, expected, actual, state = actual ? 'harvested' : 'growing', today, startWord }) {
  if (!start) return null
  const harvested = state === 'harvested'
  const lost = state === 'lost'
  const harvest = (harvested && actual) || expected || ''
  const part = !harvested && actual ? actual : ''
  const last = harvested || lost ? harvest || part || start : [harvest, today].filter(Boolean).sort().at(-1)
  return { start, harvest, part, harvested, lost, last, startWord, todayDate: today, today: between(start, today), total: harvest ? between(start, harvest) : null }
}

export function dayNumber(season, iso) {
  if (!season || iso < season.start || iso > season.last) return null
  return between(season.start, iso)
}

const harvestWord = (season) => (season.harvested ? 'Harvested' : 'Expected harvest')

export function markOf(season, iso) {
  if (!season) return null
  if (iso === season.harvest) return { kind: 'harvest', label: harvestWord(season) }
  if (iso === season.start) return { kind: 'start', label: season.startWord }
  if (season.part && iso === season.part) return { kind: 'harvest', label: 'Part harvested' }
  return null
}

// The line above the calendar: each entry also jumps to its day.
export function seasonSteps(season) {
  if (!season) return []
  const steps = [{ key: 'start', label: season.startWord, date: season.start }]
  if (season.harvest) steps.push({ key: 'harvest', label: harvestWord(season), date: season.harvest, ...(season.harvested ? { note: `Day ${season.total}` } : {}) })
  if (!season.harvested && !season.lost && season.today >= 0) {
    const over = season.total === null ? 0 : season.today - season.total
    const note = over > 0
      ? `Day ${season.today}, ${over} day${over === 1 ? '' : 's'} past the harvest date`
      : `Day ${season.today}${season.total === null ? '' : ` of ${season.total}`}`
    steps.push({ key: 'today', label: 'Today', date: season.todayDate, note })
  }
  return steps
}
