// Home of a farmer or fisherfolk account: the banner's line and buttons, each crop or cycle with how far it has grown, and the figures.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { growthCards, harvestText, personActions, personFacts, personLine } = await import(here('src/pages/Account/personHome.js').href)
const { farmerTodos, fisherfolkTodos } = await import(here('src/pages/Account/todoRules.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }
const TODAY = '2026-12-30'

const crops = [
  { id: 1, status: 'Planted', crop_type_name: 'Rice', variety_used: 'Rc222', farm_location_barangay: 'Samara', area_planted_ha: '1.50', date_planted: '2026-12-20', expected_harvest_date: '2027-01-09' },
  { id: 2, status: 'Planted', crop_type_name: 'Corn', area_planted_ha: '0.25', date_planted: '2026-08-01', expected_harvest_date: '2026-12-18' },
  { id: 3, status: 'Near Harvest', crop_type_name: 'Ginger', date_planted: null, expected_harvest_date: null },
  { id: 4, status: 'Harvested', crop_type_name: 'Rice', area_planted_ha: '9', date_planted: '2026-01-01', expected_harvest_date: '2026-04-01' },
]
const cycles = [
  { id: 11, production_cycle: 6, production_cycle_no: 4, status: 'Stocked', species_name: 'Tilapia', culture_type: 'Pond', pond_location_barangay: 'Samara', number_of_units: null, harvest_units: [{}, {}], number_of_fingerlings: 1500, date_stocked: '2026-12-01', expected_harvest_date: '2027-03-01' },
  { id: 12, production_cycle: 5, status: 'Late', species_name: 'Bangus', number_of_units: 3, number_of_fingerlings: 500, date_stocked: '2026-06-01', expected_harvest_date: '2026-10-01' },
  { id: 13, status: 'Harvested', species_name: 'Tilapia', number_of_units: 7, number_of_fingerlings: 900 },
]

eq(personLine('farmer', { crops }), '3 crops in the field.', 'the banner line')
eq(personLine('fisherfolk', { cycles: [cycles[0]] }), '1 fish production cycle in the water.', 'one cycle')
eq(personLine('farmer', { crops: [] }), 'No crops in the field right now.', 'none')
eq([personLine('farmer', { crops: null }), personLine('fisherfolk', {})], [null, null], 'unknown says nothing')

const to = (kind, data) => personActions(kind, data).map((a) => a.to)
eq(to('farmer', { crops }), ['/crop-monitoring?open=log', '/disaster?report=1'], 'a farmer')
eq(to('fisherfolk', { cycles }), ['/fisheries-monitoring?open=log', '/disaster?report=1', '/fisheries-monitoring?open=start'], 'a fisherfolk can also start a cycle')
eq([to('farmer', { crops: [crops[3]] }), to('fisherfolk', { cycles: [] })], [[], ['/fisheries-monitoring?open=start']], 'nothing growing: nothing to log or report')
eq(to('farmer', { crops: null }).length, 2, 'unknown crops keep the buttons')

eq(['2026-12-30', '2026-12-31', '2027-01-09', '2026-12-29', '2026-12-18'].map((d) => harvestText(d, TODAY)), ['Harvest today', 'Harvest tomorrow', 'Harvest in 10 days', '1 day past harvest date', '12 days past harvest date'], 'the harvest in words')
eq(harvestText(null, TODAY), 'No harvest date yet', 'no date')

const cards = growthCards('farmer', { crops }, TODAY)
eq(cards.shown.map((c) => [c.id, c.name, c.meta, c.percent, c.growth, c.due]), [
  [2, 'Corn', '0.25 ha', 100, null, true],
  [1, 'Rice', 'Rc222 · Samara · 1.5 ha', 50, 'Day 10 of 20', false],
  [3, 'Ginger', '', null, null, true],
], 'the soonest harvest first, no date last; harvested ones are not here')
eq(cards.shown[1].to, '/crop-monitoring?record=1', 'a card opens its crop')
const fish = growthCards('fisherfolk', { cycles }, TODAY).shown
eq(fish.map((c) => [c.name, c.meta, c.to]), [['Bangus', '3 ponds or cages', '/fisheries-monitoring?cycle=5'], ['Tilapia, Cycle #4', 'Samara · 2 ponds', '/fisheries-monitoring?cycle=6']], 'cycles')
eq(growthCards('farmer', { crops: Array.from({ length: 9 }, (_, i) => ({ ...crops[0], id: i })) }, TODAY).more, 3, 'six cards, the rest counted')
eq(growthCards('farmer', { crops: null }, TODAY), { shown: [], more: 0 }, 'nothing loaded')

const assistance = [{ status: 'CONFIRMED' }, { status: 'PENDING' }, { status: 'CONFIRMED' }]
const facts = (kind, data) => personFacts(kind, data).map((f) => [f.label, f.value])
eq(facts('farmer', { crops, parcels: [{}, {}], assistance }), [['Area planted now', '1.75 ha'], ['Farm parcels', 2], ['Crops harvested', 1], ['Assistance received', 2]], 'a farmer')
eq(facts('fisherfolk', { cycles, assistance }), [['Ponds and cages in use', 5], ['Fingerlings stocked', '2,000'], ['Cycles harvested', 1], ['Assistance received', 2]], 'a fisherfolk; ponds come from the cycle when the old count is blank')
eq(personFacts('fisherfolk', { cycles: null, assistance: null }).map((f) => f.value), [null, null, null, null], 'failed parts are unknown, never zero')

// what is past its harvest date is something to do today
eq(farmerTodos({ crops }, { today: TODAY }).map((t) => t.title), ['Corn is ready to harvest', 'Ginger is ready to harvest'], 'a late crop and a near one')
eq(farmerTodos({ crops: [crops[1]] }, { today: TODAY })[0].detail, 'Its harvest date was Dec 18, 2026.', 'how late it is')
eq(farmerTodos({ crops: [crops[0]] }, { today: TODAY }), [], 'not yet')
eq(fisherfolkTodos({ cycles }, { today: TODAY }).map((t) => t.title), ['Bangus is ready to harvest'], 'a late cycle')

const crop = read('src/pages/Account/MyCropsPage.jsx')
const cycle = read('src/pages/Account/MyCyclesPage.jsx')
ok(crop.includes("searchParams.get('open') === 'log'"), 'My crops opens the log from Home')
ok(cycle.includes("searchParams.get('open')"), 'My cycles opens the log or a new cycle from Home')
for (const page of ['MyDisastersPage', 'MyFisheriesDisastersPage']) ok(read(`src/pages/Account/${page}.jsx`).includes("searchParams.get('report')"), `${page} opens the report from Home`)
const screen = read('src/pages/Account/PersonHome.jsx') + read('src/pages/Account/HomeParts.jsx')
ok(!/text-\[(9|10|11|12)(\.\d+)?px\]/.test(screen), 'no text is under 13px')
ok(screen.includes("item.value === null ? '—'"), 'an unknown figure is a dash')
console.log(`personHome: ${n} checks passed`)
