// A Focal Person with no Monitoring Assignment ('NONE', from /accounts/me/) works with neither Farmers nor Fisheries until the Admin assigns one:
// no sector page, no menu entry for one, and nothing in the shared pages. Farmers, Fisherfolk and Both keep working as before.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const { NO_SECTOR, sectorAllows, allowedOf, menuFor } = await import(new URL('../src/utils/sectorAccess.js', import.meta.url).href)
const { sectorsOf, focalTiles, recentDisasters } = await import(new URL('../src/pages/Dashboard/focalDashboard.js', import.meta.url).href)

eq(NO_SECTOR, 'NONE', 'the value the server sends')

// ── what a person with no sector may open: only the pages that are no one's sector
const farmerPages = ['/farmers?tab=registry', '/crop-records', '/crop-monitoring', '/forecasting', '/crop-assistance', '/disaster?tab=farmer', '/organizations/farmers/3']
const fisherPages = ['/fisherfolk', '/fisheries/3', '/aquaculture-records', '/fisheries-monitoring?tab=stocking', '/fisheries-forecasting', '/fisheries-assistance', '/disaster?tab=fisheries', '/disaster?report=4']
const sharedPages = ['/barangays', '/reports', '/citizen-accounts', '/cooperative-accounts', '/disaster']
const ownPages = ['/dashboard', '/profile', '/help', '/change-password']
for (const page of [...farmerPages, ...fisherPages, ...sharedPages]) ok(!sectorAllows(NO_SECTOR, page), `no sector: ${page} is closed`)
for (const page of ownPages) ok(sectorAllows(NO_SECTOR, page), `no sector: ${page} is open`)

// ── the others are as they were
for (const page of farmerPages) ok(sectorAllows('FARMERS', page) && !sectorAllows('FISHERFOLK', page), `${page} is the farmers'`)
for (const page of fisherPages) ok(sectorAllows('FISHERFOLK', page) && !sectorAllows('FARMERS', page), `${page} is the fisherfolk's`)
for (const limit of ['FARMERS', 'FISHERFOLK', null]) for (const page of [...sharedPages, ...ownPages]) ok(sectorAllows(limit, page), `${limit}: ${page} is open`)
for (const page of [...farmerPages, ...fisherPages]) ok(sectorAllows(null, page), `Both, the Admin: ${page} is open`)

// ── the menu: nothing but the Dashboard and the account pages is left
const groups = [
  { label: 'Barangay Management', items: [{ to: '/barangays' }] },
  { label: 'Crop Management', items: [{ to: '/crop-records' }, { to: '/crop-monitoring' }] },
  { label: 'Fisheries Management', items: [{ to: '/aquaculture-records' }, { to: '/fisheries-monitoring?tab=capture' }] },
  { label: 'Reports', items: [{ to: '/reports' }] },
]
eq(menuFor(groups, NO_SECTOR), [], 'no sector: no menu group is left')
eq(menuFor(groups, 'FARMERS').map((g) => g.label), ['Barangay Management', 'Crop Management', 'Reports'], 'Farmers keep theirs')
eq(menuFor(groups, 'FISHERFOLK').map((g) => g.label), ['Barangay Management', 'Fisheries Management', 'Reports'], 'Fisherfolk keep theirs')
eq(menuFor(groups, null).length, 4, 'Both keep everything')

// ── choices inside a page (report types, kinds, tabs)
const pick = (item) => item.sector
const kinds = [{ id: 'a', sector: 'FARMERS' }, { id: 'b', sector: 'FISHERFOLK' }, { id: 'c' }]
eq(allowedOf(kinds, NO_SECTOR, pick).map((k) => k.id), ['c'], 'no sector: only a shared choice')

// ── the Dashboard counts and lists nothing for a person with no sector
eq(sectorsOf(NO_SECTOR), [], 'no sector: no sector')
eq(sectorsOf('FARMERS'), ['crop'], 'Farmers: crops')
eq(sectorsOf('FISHERFOLK'), ['fisheries'], 'Fisherfolk: fisheries')
eq(sectorsOf(null), ['crop', 'fisheries'], 'Both: both')
const board = { crop: { overdue: 4, due_today: 1, harvest_soon: 2 }, fisheries: { overdue: 5, due_today: 0, harvest_soon: 1 },
  recent_disasters: [{ domain: 'crop', id: 1 }, { domain: 'fisheries', id: 2 }] }
eq(focalTiles(board, NO_SECTOR).map((t) => [t.value, t.links.length]), [[0, 0], [0, 0], [0, 0]], 'no sector: nothing counted')
eq(recentDisasters(board, NO_SECTOR), [], 'no sector: no disaster listed')

// ── the Dashboard tells the person why it is empty
const dash = read('src/pages/Dashboard/FocalDashboard.jsx')
ok(dash.includes('NO_SECTOR') && dash.includes('Ask the Admin'), 'the Dashboard explains the missing assignment')

console.log(`${n} checks passed`)
