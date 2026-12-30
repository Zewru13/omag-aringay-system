// A cooperative's Forecast page: the coming harvests by month and crop or species, and what was harvested against the estimate. The records are GET /organizations/member-records/. No screen and no network here.
import { todayISO } from '../../utils/localDate.js'
import { yieldDifference } from './myForecast.js'

// Crop statuses (Planted, Near Harvest) and pond/cage statuses as shown to the member (Stocked, Near Harvest, Late).
const GROWING = ['Planted', 'Near Harvest', 'Stocked', 'Late']
export const isGrowing = (r) => GROWING.includes(r.status)
export const isDue = (r, today) => isGrowing(r) && (r.status === 'Near Harvest' || r.status === 'Late' || (!!r.expected && r.expected <= today))

const LATE = 'late'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthLabel = (when) => {
  if (when === LATE) return 'Past the harvest date'
  if (!when) return 'No harvest date yet'
  const [year, month] = when.split('-')
  return `${MONTHS[Number(month) - 1]} ${year}`
}
// Late first, then month by month, the ones with no date last.
const whenOrder = (when) => (when === LATE ? '0' : when ? `1${when}` : '2')

const known = (value) => value !== null && value !== undefined && value !== ''
// The sum of the figures that are known; unknown (null) when none is.
const total = (rows, key) => {
  const figures = rows.filter((r) => known(r[key]))
  return figures.length ? Math.round(figures.reduce((sum, r) => sum + Number(r[key]), 0) * 100) / 100 : null
}

function groupBy(records, keyOf) {
  const groups = new Map()
  for (const record of records) {
    const key = keyOf(record)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(record)
  }
  return groups
}

// The records still growing as rows of the harvest outlook (Forecasting/forecastOutlook.js).
export const comingRows = (records) => (records || []).filter(isGrowing).map((r) => ({
  expected: r.expected || null, group: r.group, count: 1, estimated_kg: known(r.estimated_kg) ? Number(r.estimated_kg) : null, missing: known(r.estimated_kg) ? 0 : 1,
}))

// One row for each month and crop (or species) still to be harvested.
export function comingGroups(records, today = todayISO()) {
  const whenOf = (r) => (!r.expected ? '' : r.expected < today ? LATE : r.expected.slice(0, 7))
  const groups = groupBy((records || []).filter(isGrowing), (r) => `${whenOf(r)}|${r.group}`)
  return [...groups].map(([id, rows]) => ({
    id,
    when: whenOf(rows[0]),
    group: rows[0].group,
    records: [...rows].sort((a, b) => (a.expected || '').localeCompare(b.expected || '')),
    count: rows.length,
    members: new Set(rows.map((r) => r.member_id)).size,
    estimatedKg: total(rows, 'estimated_kg'),
    missing: rows.filter((r) => !known(r.estimated_kg)).length,
  })).sort((a, b) => whenOrder(a.when).localeCompare(whenOrder(b.when)) || a.group.localeCompare(b.group))
}

// The month headings over those rows (RecordList's `sections`).
export function comingSections(groups) {
  return [...new Set(groups.map((g) => g.when))].map((when) => ({ key: when || 'none', label: monthLabel(when), match: (g) => g.when === when }))
}

// One row for each crop (or species) already harvested. The difference compares only the records that have both figures.
export function harvestedGroups(records) {
  const groups = groupBy((records || []).filter((r) => r.status === 'Harvested'), (r) => r.group)
  return [...groups].map(([group, rows]) => {
    const both = rows.filter((r) => known(r.estimated_kg) && known(r.actual_kg))
    return {
      id: group,
      group,
      records: [...rows].sort((a, b) => (b.harvested_on || '').localeCompare(a.harvested_on || '')),
      count: rows.length,
      estimatedKg: total(rows, 'estimated_kg'),
      actualKg: total(rows, 'actual_kg'),
      difference: yieldDifference(total(both, 'estimated_kg'), total(both, 'actual_kg')),
    }
  }).sort((a, b) => a.group.localeCompare(b.group))
}
