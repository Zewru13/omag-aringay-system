// The harvest outlook on every forecast page: what is ready, what comes in the next 30 days and one bar a month, counted the same way for crops and
// for ponds and cages, for the office, a farmer, a fisherfolk and an organization.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inMonth, monthChoice, monthRange, outlook, outlookFigures, outlookRows } from '../src/pages/Forecasting/forecastOutlook.js'
import { forecastShape } from '../src/pages/Forecasting/forecastRecord.js'

let n = 0
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n += 1 }
const ok = (v, msg) => { assert.ok(v, msg); n += 1 }
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

const TODAY = '2026-12-30'
const row = (expected, count, kg, missing = 0, group = 'Rice') => ({ expected, group, count, estimated_kg: kg, missing })
const rows = [
  row('2026-12-20', 1, 100), row('2026-12-31', 2, 300, 1), row('2027-01-05', 1, 50, 0, 'Corn'), row('2027-01-29', 1, 400), row('2027-03-01', 2, 1000),
  row(null, 1, null, 1),
]
const o = outlook(rows, TODAY)
eq([o.growing, o.late, o.ready, o.next30, o.kg, o.missing], [8, 1, 4, { count: 4, kg: 750 }, 1850, 2], 'ready = within 7 days or past; the next 30 days leave the late out')
eq(o.months.map((m) => [m.key, m.count, m.kg]), [['late', 1, 100], ['2026-12', 2, 300], ['2027-01', 2, 450], ['2027-02', 0, 0], ['2027-03', 2, 1000]],
  'past their date first, then every month without a hole')
eq(o.months.map((m) => m.label), ['Past date', 'December 2026', 'January 2027', 'February 2027', 'March 2027'])
eq(o.groups.map((g) => [g.group, g.count, g.kg]), [['Rice', 7, 1800], ['Corn', 1, 50]], 'the largest first')
eq([o.undated, o.measure], [1, 'kg'])
eq(outlook([row('2027-01-05', 3, null, 3)], TODAY).measure, 'count', 'with no estimate at all the bars count records')
eq(outlook([row('2027-01-05', 3, null, 3)], TODAY).kg, null, 'no estimate is unknown, never zero')
eq(outlook([], TODAY).months, [], 'nothing growing')
// a far harvest (a tree crop) does not stretch the axis
const far = outlook([row('2027-01-05', 1, 10), row('2030-06-01', 2, 70)], TODAY).months
eq([far.length, far.at(-1).key, far.at(-1).label, far.at(-1).count], [13, 'later', 'Later', 2], 'twelve months, then Later')

// choosing a bar: the dates the list is asked for
eq(monthRange('2027-01', TODAY), { expected_from: '2027-01-01', expected_to: '2027-01-31' })
eq(monthRange('2026-12', TODAY), { expected_from: '2026-12-30', expected_to: '2026-12-31' }, 'the days already past are under Past date')
eq(monthRange('late', TODAY), { expected_to: '2026-12-29' })
eq(monthRange('later', TODAY), { expected_from: '2027-12-01' })
eq(monthRange('', TODAY), {})
eq([inMonth('2027-01-31', '2027-01', TODAY), inMonth('2027-02-01', '2027-01', TODAY), inMonth('2026-12-29', 'late', TODAY), inMonth(null, 'late', TODAY), inMonth(null, '', TODAY)],
  [true, false, true, false, true], 'the same dates for a list already on the screen')
eq(monthChoice('late'), 'Past the harvest date')
eq(monthChoice('2027-01'), 'Harvests in January 2027')

// the figures: unknown shows a dash, and what has no estimate is said
const figures = outlookFigures(o, 'crop')
eq(figures.map((f) => [f.label, f.value, f.note]), [
  ['Growing crops', '8', '1 without a date'], ['Ready to harvest', '4', '1 past the date'], ['Next 30 days', '750 kg', '4 crops'],
  ['Estimated harvest in all', '1,850 kg', '2 without an estimate']])
eq(outlookFigures(null, 'fish').map((f) => f.value), [null, null, null, null], 'not loaded is a dash, never zero')
eq(outlookFigures(outlook([row('2027-06-05', 1, 5)], TODAY), 'fish').map((f) => [f.label, f.value, f.note]), [
  ['Growing stocks', '1', undefined], ['Ready to harvest', '0', undefined], ['Next 30 days', '0', 'stocks'], ['Estimated harvest in all', '5 kg', undefined]])

// ── one shape for a crop and a stocking
const crop = forecastShape({ id: 1, crop_type_name: 'Rice', farmer_name: 'Ana', farmer_barangay: 'Poblacion', status: 'Planted', display_status: 'Planted',
  expected_harvest_date: '2027-01-05', estimated_yield_kg: '1000', actual_yield_kg: null, date_planted: '2026-09-01', area_planted_ha: '1.5' }, 'crop')
eq([crop.name, crop.person, crop.size, crop.started, crop.growing, crop.actual_yield_kg], ['Rice', 'Ana', '1.50 ha', '2026-09-01', true, null])
const fish = forecastShape({ id: 2, species_name: 'Tilapia', fisherfolk_name: 'Ben', pond_location_barangay: 'Alaska', status: 'Harvested', display_status: 'Harvested',
  expected_harvest_date: '2026-10-05', estimated_harvest_kg: '200', total_harvested_kg: '150', harvest_count: 2, actual_harvest_date: '2026-10-01',
  actual_harvest_timing: 'early', actual_harvest_timing_days: -4, date_stocked: '2026-06-01', number_of_fingerlings: 2000, culture_type: 'Pond' }, 'fish')
eq([fish.name, fish.person, fish.place, fish.size, fish.growing, fish.actual_yield_kg, fish.latest_harvest_date], ['Tilapia', 'Ben', 'Alaska', '2,000 fingerlings', false, '150', '2026-10-01'])
eq(forecastShape({ harvest_count: 0, total_harvested_kg: '0.00' }, 'fish').actual_yield_kg, null, 'nothing harvested yet is not 0 kg')
eq(outlookRows([crop, { ...crop, estimated_yield_kg: null }, fish]), [
  { expected: '2027-01-05', group: 'Rice', count: 1, estimated_kg: 1000, missing: 0 }, { expected: '2027-01-05', group: 'Rice', count: 1, estimated_kg: null, missing: 1 }],
'a member\'s own records, the growing ones only')

// ── every forecast page has it, and both office pages share their parts
for (const page of ['Forecasting/ForecastTab.jsx', 'Account/MemberOwnForecast.jsx', 'Account/MemberForecastPage.jsx']) ok(read(`pages/${page}`).includes('<ForecastOutlook'), `${page} opens with the outlook`)
for (const [page, kind] of [['Forecasting/ForecastingPage.jsx', 'crop'], ['Monitoring/FisheriesForecastingTab.jsx', 'fish']]) {
  ok(read(`pages/${page}`).includes(`<ForecastWorkspace kind="${kind}" />`) && read(`pages/${page}`).split('\n').length < 12, `${page} is the shared page and nothing else`)
}
for (const [page, kind] of [['MyForecastPage', 'crop'], ['MyFisheriesForecastPage', 'fish']]) {
  const source = read(`pages/Account/${page}.jsx`)
  ok(source.includes('<MemberOwnForecast') && source.includes(`kind="${kind}"`), `${page} is the shared member page`)
}

// ── the remarks are the office's
ok(read('pages/Forecasting/ForecastDetails.jsx').includes('!isFarmer && !isFisherfolk && !isOrg && <Remarks'), 'a member never sees the office remarks')
console.log(`forecastOutlook: ${n} checks passed`)
