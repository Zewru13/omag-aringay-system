// The Focal Person Dashboard: the area line, the four counts and where they lead, and the ongoing disasters, for each sector. No screen and
// no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { sectorsOf, areaLine, focalTiles, ongoingDisasters } = await import(here('src/pages/Dashboard/focalDashboard.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(sectorsOf('FARMERS'), ['crop'], 'farmers')
eq(sectorsOf('FISHERFOLK'), ['fisheries'], 'fisherfolk')
eq(sectorsOf(null), ['crop', 'fisheries'], 'both, or not set')

eq(areaLine({ barangays: ['Basca', 'Manga'], monitoring_sector: 'FARMERS' }), 'Basca, Manga · Farmers', 'barangays and sector')
eq(areaLine({ barangays: ['Basca'], monitoring_sector: 'BOTH' }), 'Basca · Farmers and Fisherfolk', 'both')
eq(areaLine({ barangays: [], monitoring_sector: '' }), 'No barangay assigned yet · Sector not set', 'nothing set yet')

const board = {
  crop: { overdue: 3, due_today: 1, harvest_soon: 2, active_disasters: 1 },
  fisheries: { overdue: 4, due_today: 0, harvest_soon: 1, active_disasters: 2 },
  active_disasters: [
    { id: 1, domain: 'crop', record_id: 10, disaster_type: 'Typhoon', subject: 'Ana', date_of_occurrence: '2026-07-02' },
    { id: 2, domain: 'fisheries', record_id: 20, disaster_type: 'Flood', subject: 'Ben', date_of_occurrence: '2026-07-01' },
  ],
}
const farm = focalTiles(board, 'FARMERS')
eq(farm.map((t) => [t.key, t.value]), [['overdue', 3], ['due_today', 1], ['harvest_soon', 2], ['disasters', 1]], 'one sector: its own counts')
eq(farm.map((t) => t.links.map((l) => l.to)), [['/crop-monitoring'], ['/crop-monitoring'], ['/crop-monitoring?filter=for_harvest'], ['/disaster?tab=farmer']], 'its own pages')
eq(focalTiles(board, 'FISHERFOLK').map((t) => t.links[0].to),
  ['/fisheries-monitoring?tab=stocking', '/fisheries-monitoring?tab=stocking', '/fisheries-monitoring?tab=stocking', '/disaster?tab=fisheries'], 'fisherfolk pages')
const both = focalTiles(board, null)
eq(both.map((t) => t.value), [7, 1, 3, 3], 'both: the two sectors added')
eq(both[0].links.map((l) => l.label), ['Crop', 'Fisheries'], 'both: a link for each')
eq(focalTiles(null, 'FARMERS').map((t) => t.value), [null, null, null, null], 'not loaded: unknown, not zero')

eq(ongoingDisasters(board, 'FARMERS').map((d) => [d.id, d.to]), [[1, '/crop-monitoring?record=10']], 'only their sector, opening the crop')
eq(ongoingDisasters(board, 'FISHERFOLK').map((d) => d.to), ['/disaster?report=2'], 'a fisheries log opens itself')
eq(ongoingDisasters(board, null).length, 2, 'both')
eq(ongoingDisasters({ active_disasters: Array.from({ length: 9 }, (_, i) => ({ id: i, domain: 'crop' })) }, null).length, 5, 'at most five')

const page = read('src/pages/Dashboard/DashboardPage.jsx')
ok(page.includes('FocalDashboard') && page.includes("'EVALUATOR'"), 'a Focal Person gets the short Dashboard')
const focal = read('src/pages/Dashboard/FocalDashboard.jsx')
for (const piece of ['focalTiles', 'ongoingDisasters', 'areaLine', 'BarangayActivityPanel', '/forecasting']) ok(focal.includes(piece), `it has ${piece}`)
for (const chart of ['DisasterTrendsCard', 'YieldVarianceCard', 'HarvestComparisonCard']) ok(!focal.includes(chart), `no ${chart}`)
ok(read('src/pages/Dashboard/StaffDashboard.jsx').includes('BarangayActivityPanel'), 'the Admin Dashboard shares the same table')

console.log(`focalDashboard: ${n} checks passed`)
