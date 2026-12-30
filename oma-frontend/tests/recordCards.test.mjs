import assert from 'node:assert/strict'
import fs from 'node:fs'

// The cards of the farmer's and the fisherfolk's pages: what each says, in the same words and with the same growth bar as Home.
const url = (p) => new URL(`../src/pages/Account/${p}`, import.meta.url)
const c = await import(url('recordCards.js').href)
const { CROP_SECTIONS, cropMainAction, cropStatusLabel } = await import(url('myCrops.js').href)
let n = 0
const eq = (a, e, label) => { assert.deepEqual(a, e, `${label}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(e)}`); n++ }
const ok = (v, label) => { assert.ok(v, label); n++ }
const TODAY = '2026-12-30'

// ── a crop past its harvest date is ready to harvest everywhere, as Home says
const late = { status: 'Planted', date_planted: '2026-08-01', expected_harvest_date: '2026-12-20' }
eq(CROP_SECTIONS.filter((s) => s.match(late, TODAY)).map((s) => s.label), ['Ready to harvest'], 'its section')
eq(cropStatusLabel(late, TODAY), 'Ready to harvest', 'its status')
eq(cropMainAction(late, { gated: false }, TODAY), 'harvest', 'its button')
eq(cropMainAction(late, { gated: true }, TODAY), 'activity', 'not while the harvest is not allowed')

// ── crops
const growing = { id: 1, crop_type_name: 'Rice', variety_used: 'Rc 222', farm_location_barangay: 'Alaska', area_planted_ha: '1.50', status: 'Planted', date_planted: '2026-12-10', expected_harvest_date: '2027-01-29' }
eq(c.cropCard(growing, TODAY), {
  tile: '2027-01-29', late: false, name: 'Rice', meta: 'Rc 222 · Alaska · 1.5 ha', dates: 'Planted Dec 10, 2026',
  percent: 40, line: 'Harvest in 30 days', aside: 'Day 20 of 50', facts: [],
}, 'a growing crop')
eq([c.cropCard({ ...growing, ...late }, TODAY).late, c.cropCard({ ...growing, ...late }, TODAY).line], [true, '10 days past harvest date'], 'one past its date')
const done = c.cropCard({ ...growing, status: 'Harvested', actual_harvest_date: '2026-12-28', actual_yield_kg: '2400' }, TODAY)
eq([done.tile, done.percent, done.line, done.aside], ['2026-12-28', null, '2,400 kg harvested', null], 'a harvested crop: when and how much')
eq(c.cropCard({ ...growing, status: 'Total Loss' }, TODAY).tile, null, 'a lost crop has no harvest date to show')

// ── cycles: newer ones keep their ponds one by one
const cycle = { id: 2, species_name: 'Tilapia', production_cycle_no: 3, culture_type: 'Pond', pond_location_barangay: 'Samara', harvest_units: [{}, {}], status: 'Stocked', date_stocked: '2026-12-10', expected_harvest_date: '2027-01-29' }
eq([c.cycleCard(cycle, TODAY).name, c.cycleCard(cycle, TODAY).meta, c.cycleCard(cycle, TODAY).dates], ['Tilapia, Cycle #3', '2 ponds · Samara', 'Stocked Dec 10, 2026'], 'a cycle counts its ponds')
eq(c.cycleCard({ ...cycle, status: 'Harvested', actual_harvest_date: '2026-12-01', total_harvested_kg: 90 }, TODAY).line, '90 kg harvested', 'a harvested cycle')

// ── forecast
eq(c.cropForecastCard({ ...growing, estimated_yield_kg: 3000 }, TODAY).facts, [['Estimated harvest', '3,000 kg']], 'growing: only the estimate')
eq(c.cropForecastCard({ ...growing, estimated_yield_kg: 3000, actual_yield_kg: 200 }, TODAY).facts, [['Estimated harvest', '3,000 kg'], ['Harvested so far', '200 kg']], 'part of it already harvested')
const past = c.cropForecastCard({ ...growing, status: 'Harvested', actual_harvest_date: '2026-12-28', estimated_yield_kg: 1000, actual_yield_kg: 920 }, TODAY)
eq([past.line, past.facts], ['8% below the estimate', [['Estimated harvest', '1,000 kg'], ['Actual harvest', '920 kg']]], 'harvested: compared in words')
eq([c.compareText(1000, 1120), c.compareText(1000, 1000), c.compareText(null, 5)], ['12% above the estimate', 'Same as the estimate', null], 'more, the same, unknown')
eq(c.cycleForecastCard({ ...cycle, estimated_harvest_kg: 500 }, TODAY).facts, [['Estimated harvest', '500 kg']], 'a cycle')

// ── assistance
const aid = { id: 7, assistance_type: 'Seeds', seed_type: 'Hybrid rice', quantity: '2 sacks', source_agencies: ['DA Region 1'], date_given: '2027-01-15', distribution_time: '09:00', distribution_place: 'Barangay Hall', status: 'PENDING', attributed_organization_name: 'Demo Coop', remarks: '' }
eq(c.assistanceCard(aid, TODAY), {
  tile: '2027-01-15', late: false, name: 'Seeds', meta: 'Hybrid rice · 2 sacks', percent: null, line: 'Claim in 16 days', aside: null,
  facts: [['Time and place', '9:00 AM, Barangay Hall'], ['From', 'DA Region 1'], ['Through', 'Demo Coop']],
}, 'scheduled: when and where to claim it')
eq(c.assistanceCard({ ...aid, status: 'CONFIRMED', remarks: 'Bring ID' }, TODAY).line, null, 'received: nothing left to claim')
ok(c.assistanceCard({ ...aid, remarks: 'Bring ID' }, TODAY).facts.some(([k, v]) => k === 'Remarks' && v === 'Bring ID'), 'remarks when there are any')

// ── disasters: only what the report has
eq(c.cropDisasterCard({ disaster_type_label: 'Typhoon', crop: 'Rice', location: 'Samara', date_of_occurrence: '2026-03-02', area_affected_ha: 0.5, report_number: 'CDR-1' }), {
  tile: '2026-03-02', late: false, name: 'Typhoon', meta: 'Rice · Samara', percent: null, line: null, aside: null, facts: [['Area affected', '0.5 ha'], ['Report no.', 'CDR-1']],
}, 'a crop disaster')
eq(c.fishDisasterCard({ disaster_type_label: 'Flood', affected_stock: 'Tilapia', date_of_occurrence: '2026-03-02', volume_lost_kg: null, report_number: 'FDR-1' }).facts, [['Report no.', 'FDR-1']], 'no volume: no line about it')

// ── every page draws its records as these cards; the list still says loading, failed and empty itself
const read = (p) => fs.readFileSync(url(p), 'utf8')
for (const [page, card] of [['MyCropsPage.jsx', 'cropCard'], ['MyCyclesPage.jsx', 'cycleCard'], ['MyAssistancePage.jsx', 'assistanceCard'], ['MyDisastersPage.jsx', 'cropDisasterCard'],
  ['MyFisheriesDisastersPage.jsx', 'fishDisasterCard'], ['MyForecastPage.jsx', 'cropForecastCard'], ['MyFisheriesForecastPage.jsx', 'cycleForecastCard']]) {
  ok(read(page).includes(card) && !read(page).includes('const COLUMNS'), `${page} is cards`)
}
ok(read('RecordList.jsx').includes('<RecordCards') && read('PersonHome.jsx').includes('RecordCard'), 'one card for Home and the pages')
console.log(`recordCards: ${n} checks passed`)
