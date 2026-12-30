// What the card of each record on a farmer's or fisherfolk's pages says (RecordCard.jsx draws it, Home uses the same one):
//   { tile: the date of the tile or null, late, name, meta, dates, percent: the growth bar or null, line, aside, facts: [[label, value]] }
// Only what the record has: a figure that is missing is left out, never shown as a dash. No screen and no network here.
import { formatDate } from '../../utils/dateFormat.js'
import { todayISO } from '../../utils/localDate.js'
import { formatAssistanceQuantity } from '../AssistanceManagement/assistanceFieldHelpers.js'
import { timeText } from '../AssistanceManagement/assistanceStatus.js'
import { cropHarvestDate, cropStatusLabel } from './myCrops.js'
import { CYCLE_SECTIONS, cycleHarvestDate, cycleTitle } from './myCycles.js'
import { countdown, kg, yieldDifference } from './myForecast.js'
import { growthOf, harvestText, hectares, unitsText } from './personHome.js'

const join = (parts) => parts.filter(Boolean).join(' · ')
const facts = (pairs) => pairs.filter(([, value]) => value)
const GROWING = ['growing', 'ready']

// `state` is growing, ready, harvested or lost.
function grownCard({ state, name, meta, dates, start, expected, harvestedOn, harvestedKg }, today) {
  const growing = GROWING.includes(state)
  const lines = {
    harvested: harvestedKg ? `${harvestedKg} harvested` : 'Harvested',
    lost: 'Lost',
  }
  return {
    tile: state === 'lost' ? null : (state === 'harvested' ? harvestedOn : expected) || null,
    late: state === 'ready',
    name, meta, dates,
    ...(growing ? growthOf(start, expected, today) : { percent: null, aside: null }),
    line: growing ? harvestText(expected, today) : lines[state],
    facts: [],
  }
}

const CROP_STATE = { 'Ready to harvest': 'ready', Harvested: 'harvested', Lost: 'lost' }
export function cropCard(r, today = todayISO()) {
  return grownCard({
    state: CROP_STATE[cropStatusLabel(r, today)] || 'growing',
    name: r.crop_type_name || 'Crop',
    meta: join([r.variety_used, r.farm_location_barangay, r.area_planted_ha != null && hectares(Number(r.area_planted_ha))]),
    dates: r.date_planted ? `Planted ${formatDate(r.date_planted)}` : null,
    start: r.date_planted, expected: r.expected_harvest_date, harvestedOn: cropHarvestDate(r), harvestedKg: Number(r.actual_yield_kg) > 0 && kg(r.actual_yield_kg),
  }, today)
}

const cycleState = (r) => CYCLE_SECTIONS.find((section) => section.match(r)).key
export function cycleCard(r, today = todayISO()) {
  return grownCard({
    state: cycleState(r),
    name: cycleTitle(r),
    meta: join([unitsText(r), r.pond_location_barangay]),
    dates: r.date_stocked ? `Stocked ${formatDate(r.date_stocked)}` : null,
    start: r.date_stocked, expected: r.expected_harvest_date, harvestedOn: cycleHarvestDate(r), harvestedKg: Number(r.total_harvested_kg) > 0 && kg(r.total_harvested_kg),
  }, today)
}

// "8% below the estimate"; nothing when either figure is missing.
export function compareText(estimate, actual) {
  const difference = yieldDifference(estimate, actual)
  if (!difference) return null
  if (difference.tone === 'grey') return 'Same as the estimate'
  return `${difference.text.replace(/^[+-]/, '')} ${difference.tone === 'green' ? 'above' : 'below'} the estimate`
}

function forecastCard(card, harvested, estimate, actual) {
  const got = Number(actual) > 0 ? kg(actual) : null
  return {
    ...card,
    line: harvested ? compareText(estimate, actual) || 'Harvested' : card.line,
    facts: facts([['Estimated harvest', kg(estimate)], [harvested ? 'Actual harvest' : 'Harvested so far', harvested ? kg(actual) : got]]),
  }
}
export const cropForecastCard = (r, today = todayISO()) => forecastCard(cropCard(r, today), r.status === 'Harvested', r.estimated_yield_kg, r.actual_yield_kg)
export const cycleForecastCard = (r, today = todayISO()) => forecastCard(cycleCard(r, today), cycleState(r) === 'harvested', r.estimated_harvest_kg, r.total_harvested_kg)

const plain = { late: false, percent: null, line: null, aside: null }

export function assistanceCard(r, today = todayISO()) {
  const when = r.status === 'PENDING' ? countdown(r.date_given, today) : ''
  return {
    ...plain,
    tile: r.date_given || null,
    name: r.assistance_type || 'Assistance',
    meta: join([r.item_type || r.seed_type || r.fertilizer_type || r.equipment_type || r.training_type, formatAssistanceQuantity(r.assistance_type, r.quantity)]),
    line: when && !when.endsWith('late') ? `Claim ${when}` : null,
    facts: facts([
      ['Time and place', [timeText(r.distribution_time), r.distribution_place].filter(Boolean).join(', ')],
      ['From', (r.source_agencies || []).join(', ')],
      ['Through', r.attributed_organization_name],
      ['Remarks', r.remarks],
    ]),
  }
}

const disasterCard = (r, meta, damage) => ({
  ...plain, tile: r.date_of_occurrence || null, name: r.disaster_type_label || 'Disaster', meta, facts: facts([damage, ['Report no.', r.report_number]]),
})
export const cropDisasterCard = (r) => disasterCard(r, join([r.crop, r.location]), ['Area affected', r.area_affected_ha != null && hectares(Number(r.area_affected_ha))])
export const fishDisasterCard = (r) => disasterCard(r, r.affected_stock || 'Not linked to a stock', ['Volume lost', r.volume_lost_kg != null && kg(r.volume_lost_kg)])
