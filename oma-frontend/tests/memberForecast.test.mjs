// A cooperative's Forecast page and the figures of its members on Home: the coming harvests by month and crop or species, what was harvested
// against the estimate, and the counts. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { comingGroups, comingSections, harvestedGroups, memberFigures } = await import(here('src/pages/Account/memberForecast.js').href)
const { accountNav, activeNavKey } = await import(here('src/pages/Account/accountNav.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const TODAY = '2026-12-13'
const record = (id, over) => ({ id, member_id: 1, member_name: 'Ana Cruz', group: 'Rice', status: 'Planted', expected: '2027-01-20', estimated_kg: '1000.00', actual_kg: null, harvested_on: null, ...over })
const records = [
  record(1),
  record(2, { member_id: 2, member_name: 'Ben Reyes', expected: '2027-01-05', estimated_kg: '500.50' }),
  record(3, { group: 'Corn', expected: '2026-12-28', estimated_kg: null, status: 'Near Harvest' }),
  record(4, { expected: '2026-12-01' }),                                  // past its date
  record(5, { expected: null, estimated_kg: null }),
  record(6, { status: 'Harvested', expected: '2026-10-01', estimated_kg: '1000.00', actual_kg: '900.00', harvested_on: '2026-10-03' }),
  record(7, { status: 'Harvested', estimated_kg: null, actual_kg: '50.00', harvested_on: '2026-11-03' }),
  record(8, { status: 'Total Loss' }),
]

const coming = comingGroups(records, TODAY)
eq(coming.map((g) => [g.when, g.group, g.count]), [['late', 'Rice', 1], ['2026-12', 'Corn', 1], ['2027-01', 'Rice', 2], ['', 'Rice', 1]],
  'growing records only: past their date first, then month by month, no date last')
eq([coming[2].members, coming[2].estimatedKg, coming[2].missing], [2, 1500.5, 0], 'the month\'s members and estimated kilos')
eq(coming[2].records.map((r) => r.id), [2, 1], 'the soonest first')
eq([coming[1].estimatedKg, coming[1].missing], [null, 1], 'no estimate is unknown, never zero')
eq(comingSections(coming).map((s) => s.label), ['Past the harvest date', 'December 2026', 'January 2027', 'No harvest date yet'], 'a heading for each')
ok(comingSections(coming)[2].match(coming[2]) && !comingSections(coming)[2].match(coming[1]), 'a heading takes its own rows')
eq(comingGroups([record(9, { status: 'Stocked' }), record(10, { status: 'Late', expected: '2026-12-01' })], TODAY).map((g) => g.when), ['late', '2027-01'], 'ponds and cages too')

const done = harvestedGroups(records)
eq(done.map((g) => [g.group, g.count, g.estimatedKg, g.actualKg]), [['Rice', 2, 1000, 950]], 'harvested records by crop')
eq(done[0].difference, { text: '-10%', tone: 'red' }, 'compared only where both figures are known')
eq(done[0].records.map((r) => r.id), [7, 6], 'the latest harvest first')
eq(harvestedGroups([record(11, { status: 'Harvested', estimated_kg: null, actual_kg: null })])[0].difference, null, 'nothing to compare')

eq(memberFigures('orgFarm', { records, totals: { disasters: 3 } }, TODAY), [
  { label: 'Crops planted', value: 8 }, { label: 'Growing', value: 5 }, { label: 'Due for harvest', value: 2 },
  { label: 'Harvested', value: 2 }, { label: 'Total losses', value: 1 }, { label: 'Disasters recorded', value: 3 },
], 'a farmers organization')
eq(memberFigures('orgFish', { records: null, totals: null }, TODAY).map((f) => [f.label, f.value]),
  [['Stocked', null], ['Growing', null], ['Due for harvest', null], ['Harvested', null], ['Total losses', null], ['Disasters recorded', null]],
  'what could not be loaded is unknown, not zero')

for (const kind of ['orgFarm', 'orgFish']) {
  const nav = accountNav(kind)
  const label = kind === 'orgFish' ? 'Fisheries Forecasting' : 'Crop Forecasting'
  ok(nav.side.some((e) => e.label === label && e.to === '/member-forecast'), `${kind}: ${label} is in the sidebar`)
  ok(nav.more.some((e) => e.label === label && e.to === '/member-forecast'), `${kind}: and on the phone's More`)
  eq(activeNavKey(nav, '/member-forecast'), 'more', `${kind}: which lights More on a phone`)
}
const app = read('src/App.jsx')
ok(/path="\/member-forecast"[\s\S]{0,200}allowOrg=\{\["FARMERS_ORG", "FISHERFOLK_ORG"\]\}/.test(app), 'the page is for organizations only')
const page = read('src/pages/Account/MemberForecastPage.jsx')
for (const piece of ['/organizations/member-records/', 'comingGroups', 'harvestedGroups', 'RecordList', 'workspacePath', 'ModalShell']) ok(page.includes(piece), `the page has ${piece}`)
const home = read('src/pages/Account/AccountHome.jsx')
for (const piece of ['/organizations/member-records/', '/organizations/member-totals/', 'memberFigures', '/member-forecast']) ok(home.includes(piece), `Home has ${piece}`)

console.log(`memberForecast: ${n} checks passed`)
