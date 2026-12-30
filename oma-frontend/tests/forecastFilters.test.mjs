import assert from 'node:assert/strict'
import fs from 'node:fs'

// Forecasting (crop and fisheries): what each filter of the one shared toolbar asks the server for, and the figures of the Yield analysis.
let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const read = (path) => fs.readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const { FORECAST_KINDS, NO_FILTERS, sharedParams, listParams, groupedParams, groupedRecord, stillGrowing, forecastColumns, yieldRecord, overallOf, yieldFigures } = await import(new URL('../src/pages/Forecasting/forecastKinds.js', import.meta.url).href)
const today = '2026-12-30'

// ── the filters travel under each page's own names, and an unset one is not sent
eq(sharedParams('crop', NO_FILTERS), {}, 'nothing chosen, nothing sent')
eq(sharedParams('crop', { ...NO_FILTERS, group: 3, barangay: 'Samara', season: 'Wet', from: '2026-01-01', to: '2026-02-01' }, 'ana'),
  { crop_type: 3, barangay: 'Samara', season: 'Wet', planted_from: '2026-01-01', planted_to: '2026-02-01', search: 'ana' }, 'crops')
eq(sharedParams('fish', { ...NO_FILTERS, group: 3, from: '2026-01-01' }), { species: 3, stocked_from: '2026-01-01' }, 'stocks')

// ── the list: growing first; a status narrows it; a month asks for what is still growing
eq(listParams('crop', NO_FILTERS, '', {}, today), { ordering: 'forecast', status: 'Planted,Near Harvest,Harvested' }, 'crop list')
eq(listParams('fish', NO_FILTERS, '', {}, today), { ordering: 'forecast', status: 'Stocked,Near Harvest,Harvested' }, 'fish list')
eq(listParams('crop', NO_FILTERS, '', { status: 'Late' }, today).forecast_status, 'Late', 'crop status')
eq(listParams('fish', NO_FILTERS, '', { status: 'Late' }, today).status, 'Late', 'fish status')
eq(listParams('crop', NO_FILTERS, '', { month: '2027-02' }, today), { ordering: 'forecast', expected_from: '2027-02-01', expected_to: '2027-02-28', status: 'Planted,Near Harvest' }, 'crop month')
eq(listParams('fish', NO_FILTERS, '', { month: '2027-02' }, today).status, 'Stocked,Near Harvest', 'fish month')
eq(listParams('crop', NO_FILTERS, '', { month: 'late' }, today).expected_to, '2026-12-29', 'past their date: until yesterday')

// ── the records of each person
eq(groupedParams('crop', NO_FILTERS, 'ana', { status: 'Planted' }, today), { search: 'ana', format: 'json', forecast_status: 'Planted' }, 'by farmer')
eq(groupedParams('fish', NO_FILTERS, '', {}, today), {}, 'by fisherfolk: every cycle')
const cycle = groupedRecord('fish', { id: 1, fisherfolk_name: 'Fay', species_name: 'Tilapia', status: 'Harvested', display_status: 'Harvested', estimated_harvest_kg: '200', total_harvested_kg: '150' })
eq([cycle.person, cycle.commodity, cycle.variancePct, stillGrowing(cycle)], ['Fay', 'Tilapia', -25, false], 'a harvested cycle')
eq(groupedRecord('fish', { status: 'Stocked', estimated_harvest_kg: '200', total_harvested_kg: '0' }).variancePct, null, 'a growing cycle has no difference yet')
eq(stillGrowing(groupedRecord('crop', { status: 'Planted', display_status: 'Late' })), true, 'late is still growing')

// harvested is the status, not whether there is a difference: a crop partly harvested still grows, and a harvest without an estimate is a harvest
const people = await import(new URL('../src/pages/Forecasting/forecastKinds.js', import.meta.url).href)
const sums = people.harvestTotals([{ status: 'Late', variancePct: -10 }, { status: 'Harvested', variancePct: -20 }, { status: 'Forced Harvested', variancePct: null }, { status: 'Total Loss', isTotalLoss: true, variancePct: -100 }])
eq(sums, { harvested: 2, average: -20 }, 'two harvested, the average of the one that has an estimate')
eq(people.harvestTotals([{ status: 'Planted' }]), { harvested: 0, average: null }, 'nothing harvested')
eq([{ status: 'Late', variancePct: -10 }, { status: 'Harvested', variancePct: null }, { status: 'Total Loss', isTotalLoss: true, variancePct: -100 }, { status: 'Harvested', variancePct: -20 }].map(people.differenceLabel),
  ['In progress', 'No estimate', 'Total Loss', undefined], 'what the difference says when it is not a number')

// ── the same columns on both pages
eq(forecastColumns('crop').slice(3).map((c) => c.label), forecastColumns('fish').slice(3).map((c) => c.label), 'same words, same order')
eq(FORECAST_KINDS.crop.statuses, ['Planted', 'Near Harvest', 'Late', 'Harvested'], 'crop statuses')
eq(FORECAST_KINDS.fish.statuses, ['Stocked', 'Near Harvest', 'Late', 'Harvested'], 'fish statuses')

// ── yield analysis
eq([yieldRecord('fish', { species: 'Tilapia', fisherfolk: 'Fay', production_cycle_no: 2 })].map((r) => [r.name, r.person, r.cycle]), [['Tilapia', 'Fay', 'Cycle #2']], 'a fish record')
const own = overallOf([
  { estimated_kg: 100, variance_pct: -10, activities_total_count: 4, activities_completed_count: 2 },
  { estimated_kg: 300, variance_pct: -100, is_total_loss: true, activities_total_count: 0, activities_completed_count: 0 },
  { estimated_kg: null, variance_pct: null, activities_total_count: 2, activities_completed_count: 2 }])
eq(own, { harvested_crop_count: 3, total_loss_count: 1, avg_estimated_kg: 200, avg_variance_pct: -10, avg_activity_completion_pct: 75 }, 'a farmer\'s own averages')
eq(yieldFigures(own, 'crop').map((f) => f.value), ['3', '200 kg', '-10.0%', '75.0%'], 'as figures')
eq(yieldFigures(null, 'fish').map((f) => f.value), [null, null, null, null], 'unknown is never 0')
eq(yieldFigures(overallOf([]), 'crop').map((f) => f.value), ['0', null, null, null], 'nothing harvested')

// ── one toolbar, used by both tabs of both pages
const toolbar = read('pages/Forecasting/ForecastFilters.jsx')
for (const piece of ['label="Group by"', 'label="Status"', 'label="Barangay"', 'label="Season"', '<DateRangeFields']) eq(toolbar.includes(piece), true, `the toolbar has ${piece}`)
for (const tab of ['ForecastTab', 'YieldTab']) eq(read(`pages/Forecasting/${tab}.jsx`).includes('<ForecastFilters'), true, `${tab} uses it`)

console.log(`ok - ${n} assertions`)
