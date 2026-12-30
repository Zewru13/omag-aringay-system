// What differs between Crop Forecasting and Fisheries Forecasting: the addresses, the filter names and the words. Everything else is the one
// workspace (ForecastWorkspace.jsx) both pages show, so they cannot drift apart. No screen and no network here.
import { dateRangeParams } from '../../utils/dateRange.js'
import { todayISO } from '../../utils/localDate.js'
import { monthRange } from './forecastOutlook.js'

export const FORECAST_KINDS = {
  crop: {
    title: 'Crop Forecasting',
    subtitle: 'Expected harvest dates and yields for crops still growing, and how past harvests compared with their estimates.',
    listUrl: '/production/monitoring/', outlookUrl: '/production/forecast-outlook/', groupedUrl: '/reports/farmer-crop-history/',
    yieldUrl: '/production/yield-analysis/', reportUrl: '/reports/yield-analysis/', reportFile: 'yield_analysis_report',
    groupsUrl: '/production/crop-types/', groupsParams: { is_active: 'true' }, groupName: 'name',
    groupParam: 'crop_type', groupLabel: 'Crop type', allGroups: 'All crops', groupBy: 'Group by farmer', dateLabel: 'Date Planted', dates: ['planted_from', 'planted_to'],
    growing: 'Planted,Near Harvest', statuses: ['Planted', 'Near Harvest', 'Late', 'Harvested'], season: true,
    search: 'Search by farmer, RSBSA, crop, or organization...', yieldSearch: 'Search by crop, farmer, or barangay...',
    disclaimer: 'This analysis is descriptive. Yield is affected by many factors including weather, pests, and soil; missed activities are shown as possible contributing factors, not proven causes.',
  },
  fish: {
    title: 'Fisheries Forecasting',
    subtitle: 'Expected harvest dates and yields for stocks still growing, and how past harvests compared with their estimates.',
    listUrl: '/fisheries/stocking/', outlookUrl: '/fisheries/forecast-outlook/', groupedUrl: '/fisheries/stocking/history/',
    yieldUrl: '/fisheries/yield-analysis/', reportUrl: '/reports/fisheries-yield-analysis/', reportFile: 'fisheries_yield_analysis_report',
    groupsUrl: '/fisheries/species/', groupsParams: {}, groupName: 'species_name',
    groupParam: 'species', groupLabel: 'Species', allGroups: 'All species', groupBy: 'Group by fisherfolk', dateLabel: 'Date Stocked', dates: ['stocked_from', 'stocked_to'],
    growing: 'Stocked,Near Harvest', statuses: ['Stocked', 'Near Harvest', 'Late', 'Harvested'], season: false,
    search: 'Search by fisherfolk, RSBSA, species, or barangay...', yieldSearch: 'Search by species, fisherfolk, or barangay...',
    disclaimer: 'This analysis is descriptive. Harvest yield is affected by many factors including water quality, disease, and weather; missed activities are shown as possible contributing factors, not proven causes.',
  },
}

const mean = (values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null)

export const NO_FILTERS = { group: '', barangay: '', season: '', from: '', to: '' }

// The filters every request of a page shares (`filters` is NO_FILTERS with some of them set).
export function sharedParams(kind, filters, search = '') {
  const { groupParam, dates } = FORECAST_KINDS[kind]
  return {
    ...(filters.group ? { [groupParam]: filters.group } : {}),
    ...(filters.barangay ? { barangay: filters.barangay } : {}),
    ...(filters.season ? { season: filters.season } : {}),
    ...dateRangeParams(filters.from, filters.to, dates[0], dates[1]),
    ...(search ? { search } : {}),
  }
}

// The list: growing ones first (soonest harvest first), then the harvested. A chosen month is about what is still growing.
export function listParams(kind, filters, search, { status = '', month = '' } = {}, today = todayISO()) {
  const { growing } = FORECAST_KINDS[kind]
  const scope = month ? growing : `${growing},Harvested`
  return {
    ...sharedParams(kind, filters, search), ordering: 'forecast', ...monthRange(month, today),
    ...(kind === 'crop' ? { status: scope, ...(status ? { forecast_status: status } : {}) } : { status: status || scope }),
  }
}

export function groupedParams(kind, filters, search, { status = '', month = '' } = {}, today = todayISO()) {
  return {
    ...sharedParams(kind, filters, search), ...monthRange(month, today),
    ...(kind === 'crop' ? { format: 'json', ...(status ? { forecast_status: status } : {}) } : status || month ? { status: status || FORECAST_KINDS.fish.growing } : {}),
  }
}

// One record of the grouped view (GroupedForecast.jsx) from what each address sends.
export function groupedRecord(kind, rec) {
  if (kind === 'crop') {
    return {
      id: rec.id, person: rec.farmer, personRsbsa: rec.farmer_rsbsa, personBarangay: rec.farmer_barangay, personContact: rec.farmer_contact, commodity: rec.crop_type,
      landStatus: rec.land_status, dateField: rec.date_planted, status: rec.display_status || rec.status, harvestDate: rec.actual_harvest_date,
      variancePct: rec.variance_pct, isTotalLoss: rec.is_total_loss,
    }
  }
  const estimate = Number(rec.estimated_harvest_kg)
  return {
    id: rec.id, person: rec.fisherfolk_name, personRsbsa: rec.fisherfolk_rsbsa_number, personBarangay: rec.fisherfolk_barangay, personContact: rec.fisherfolk_contact_number,
    commodity: rec.species_name, landStatus: rec.land_status, dateField: rec.date_stocked, status: rec.display_status || rec.status, harvestDate: rec.final_harvest_date,
    variancePct: rec.status === 'Harvested' && estimate > 0 ? ((Number(rec.total_harvested_kg) - estimate) / estimate) * 100 : null, isTotalLoss: rec.status === 'Total Loss',
  }
}
const DONE = ['Harvested', 'Forced Harvested', 'Total Loss']
export const stillGrowing = (record) => !DONE.includes(record.status)

// What a person's records add up to: a total loss is not a harvest, and only harvests with an estimate have a difference.
export function harvestTotals(records) {
  const harvested = records.filter((r) => !stillGrowing(r) && !r.isTotalLoss)
  return { harvested: harvested.length, average: mean(harvested.filter((r) => r.variancePct != null).map((r) => r.variancePct)) }
}
// In place of the difference where there is none to show.
export const differenceLabel = (r) => (r.isTotalLoss ? 'Total Loss' : stillGrowing(r) ? 'In progress' : r.variancePct == null ? 'No estimate' : undefined)

// The columns of the Forecast table, the same words in the same order on both pages.
export const forecastColumns = (kind) => [
  { key: 'name_cell', label: kind === 'crop' ? 'CROP' : 'SPECIES' },
  { key: 'person_cell', label: kind === 'crop' ? 'FARMER' : 'FISHERFOLK' },
  { key: 'size_cell', label: kind === 'crop' ? 'AREA (HA)' : 'FINGERLINGS' },
  { key: 'yield_cell', label: 'EST. YIELD (KG)' },
  { key: 'actual_yield_cell', label: 'ACT. YIELD (KG)' },
  { key: 'expected_cell', label: 'EXPECTED HARVEST DATE' },
  { key: 'actual_date_cell', label: 'ACTUAL HARVEST DATE' },
  { key: 'status_cell', label: 'STATUS' },
  { key: 'actions', label: 'DETAILS' },
]

// ── Yield analysis
// A harvested record of either analysis under one set of names.
export const yieldRecord = (kind, rec) => ({
  ...rec, name: kind === 'crop' ? rec.crop_type : rec.species, person: kind === 'crop' ? rec.farmer : rec.fisherfolk,
  cycle: kind === 'fish' && rec.production_cycle_no != null ? `Cycle #${rec.production_cycle_no}` : '',
})
export const groupCount = (group) => group.harvested_crop_count ?? group.stocking_count ?? 0

// The averages of a member's own harvests, by the server's rules (a total loss is counted but left out of the average difference).
export function overallOf(records) {
  return {
    harvested_crop_count: records.length,
    total_loss_count: records.filter((r) => r.is_total_loss).length,
    avg_estimated_kg: mean(records.filter((r) => r.estimated_kg != null).map((r) => r.estimated_kg)),
    avg_variance_pct: mean(records.filter((r) => r.variance_pct != null && !r.is_total_loss).map((r) => r.variance_pct)),
    avg_activity_completion_pct: mean(records.filter((r) => r.activities_total_count > 0).map((r) => (r.activities_completed_count / r.activities_total_count) * 100)),
  }
}

export const signedPct = (pct) => (pct == null ? null : `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`)
// The four figures of the analysis (FactsStrip's shape); `overall` is null while it loads.
export function yieldFigures(overall, kind) {
  const has = (value, text) => (overall && value != null ? text(value) : null)
  return [
    { icon: 'harvest', label: kind === 'crop' ? 'Harvested crops' : 'Harvested stocks', value: overall ? groupCount(overall).toLocaleString('en-US') : null, note: overall?.total_loss_count ? `${overall.total_loss_count} total loss` : undefined },
    { icon: 'forecast', label: 'Average estimate', value: has(overall?.avg_estimated_kg, (kg) => `${Math.round(kg).toLocaleString('en-US')} kg`) },
    { icon: 'compare', label: 'Average against the estimate', value: has(overall?.avg_variance_pct, signedPct), note: overall?.total_loss_count ? 'without total losses' : undefined },
    { icon: 'activity', label: 'Average activities done', value: has(overall?.avg_activity_completion_pct, (pct) => `${pct.toFixed(1)}%`) },
  ]
}
