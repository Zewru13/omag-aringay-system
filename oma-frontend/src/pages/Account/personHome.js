// What Home of a farmer or fisherfolk account shows besides the to-do list: the banner's line and buttons, each crop or cycle still growing
// with how far it is, and the figures. What failed to load is null: unknown, never zero. No screen and no network here.
import { todayISO } from '../../utils/localDate.js'
import { homeActive } from './homeData.js'
import { isDue } from './memberForecast.js'
import { whenText } from './orgHome.js'

const SOURCE = { farmer: 'crops', fisherfolk: 'cycles' }
const PAGE = { farmer: '/crop-monitoring', fisherfolk: '/fisheries-monitoring' }
const sum = (rows, valueOf) => rows.reduce((total, row) => total + (Number(valueOf(row)) || 0), 0)
export const hectares = (value) => `${Math.round(value * 100) / 100} ha`
// Newer cycles keep their ponds and cages one by one; the single count is only on the older records.
const unitsOf = (cycle) => cycle.number_of_units ?? cycle.harvest_units?.length ?? 0

// "2 ponds", "1 cage"; the culture type itself when the record does not say how many.
export function unitsText(cycle) {
  const units = unitsOf(cycle)
  if (!units) return cycle.culture_type || null
  const [one, many] = /cage/i.test(cycle.culture_type || '') ? ['cage', 'cages'] : /pond/i.test(cycle.culture_type || '') ? ['pond', 'ponds'] : ['pond or cage', 'ponds or cages']
  return `${units} ${units === 1 ? one : many}`
}

export function personLine(kind, data) {
  if (!data[SOURCE[kind]]) return null
  const count = homeActive(kind, data).length
  if (kind === 'fisherfolk') return count ? `${count} fish production ${count === 1 ? 'cycle' : 'cycles'} in the water.` : 'No fish in the water right now.'
  return count ? `${count} ${count === 1 ? 'crop' : 'crops'} in the field.` : 'No crops in the field right now.'
}

// The banner's buttons. With nothing growing there is nothing to log or report; only a fisherfolk starts their own cycle.
export function personActions(kind, data) {
  const growing = !data[SOURCE[kind]] || homeActive(kind, data).length > 0
  return [
    growing && { icon: 'log', label: 'Log activity', to: `${PAGE[kind]}?open=log` },
    growing && { icon: 'disaster', label: 'Report disaster', to: '/disaster?report=1' },
    kind === 'fisherfolk' && { icon: 'cycle', label: 'Start a cycle', to: '/fisheries-monitoring?open=start' },
  ].filter(Boolean)
}

export function harvestText(date, today = todayISO()) {
  if (!date) return 'No harvest date yet'
  const when = whenText(date, today)
  return when.endsWith('past') ? `${when} harvest date` : `Harvest ${when.toLowerCase()}`
}

const DAY = 24 * 60 * 60 * 1000
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)
// How much of the time from planting (or stocking) to harvest has passed; unknown without both dates.
export function growthOf(start, end, today) {
  const total = start && end ? daysBetween(start, end) : 0
  if (total <= 0) return { percent: null, aside: null }
  const passed = Math.max(0, daysBetween(start, today))
  return { percent: Math.min(100, Math.round((passed / total) * 100)), aside: passed < total ? `Day ${passed} of ${total}` : null }
}

function cardOf(kind, r, today) {
  const crop = kind === 'farmer'
  const expected = r.expected_harvest_date || null
  return {
    id: r.id,
    name: crop ? r.crop_type_name || 'Crop' : [r.species_name || 'Fish', r.production_cycle_no ? `Cycle #${r.production_cycle_no}` : null].filter(Boolean).join(', '),
    meta: (crop
      ? [r.variety_used, r.farm_location_barangay, r.area_planted_ha != null ? hectares(Number(r.area_planted_ha)) : null]
      : [r.pond_location_barangay, unitsText(r)]
    ).filter(Boolean).join(' · '),
    tile: expected,
    line: harvestText(expected, today),
    late: Boolean(r.force_harvest || r.is_near_harvest || isDue({ status: r.status, expected }, today)),
    ...growthOf(crop ? r.date_planted : r.date_stocked, expected, today),
    to: crop ? `${PAGE.farmer}?record=${r.id}` : `${PAGE.fisherfolk}?cycle=${r.production_cycle}`,
  }
}

// What is still growing, the soonest harvest first (so what is late), the ones with no date last.
export function growthCards(kind, data, today = todayISO(), limit = 6) {
  const cards = homeActive(kind, data).map((r) => cardOf(kind, r, today))
    .sort((a, b) => (a.tile || '9999').localeCompare(b.tile || '9999') || a.id - b.id)
  return { shown: cards.slice(0, limit), more: Math.max(0, cards.length - limit) }
}

// `source` is the loaded list or null. A figure with `to` opens the page it is about.
const figure = (icon, label, source, work, to = null) => ({ icon, label, value: source ? work(source) : null, note: null, to })
const received = (rows) => rows.filter((r) => r.status === 'CONFIRMED').length
const harvested = (rows) => rows.filter((r) => r.status === 'Harvested').length

export function personFacts(kind, data) {
  const active = data[SOURCE[kind]] ? homeActive(kind, data) : null
  if (kind === 'farmer') {
    return [
      figure('crop', 'Area planted now', active, (rows) => hectares(sum(rows, (r) => r.area_planted_ha)), PAGE.farmer),
      figure('parcel', 'Farm parcels', data.parcels, (rows) => rows.length),
      figure('harvest', 'Crops harvested', data.crops, harvested, PAGE.farmer),
      figure('assistance', 'Assistance received', data.assistance, received, '/crop-assistance'),
    ]
  }
  return [
    figure('cycle', 'Ponds and cages in use', active, (rows) => sum(rows, unitsOf), PAGE.fisherfolk),
    figure('fish', 'Fingerlings stocked', active, (rows) => sum(rows, (r) => r.number_of_fingerlings).toLocaleString('en-US'), PAGE.fisherfolk),
    figure('harvest', 'Cycles harvested', data.cycles, harvested, PAGE.fisherfolk),
    figure('assistance', 'Assistance received', data.assistance, received, '/fisheries-assistance'),
  ]
}
