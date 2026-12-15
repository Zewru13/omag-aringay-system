// The organization portal's working pages: clear names, the monitoring pages out of More on the computer sidebar, and a Farm Parcels page for a farmers
// organization. Menus, helpers and wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { accountNav, activeNavKey, activeSideKey } = await import(here('src/pages/Account/accountNav.js').href)
const { monitoringRows, parcelRows, parcelFilters } = await import(here('src/pages/Account/memberRecords.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }
const pairs = (list) => list.map((e) => [e.label, e.to])

// ── the computer sidebar: the working pages are in the open, each type has only its own
eq(pairs(accountNav('orgFarm').side), [
  ['Home', '/my-account'], ['Members', '/my-organization'], ['Crop Records', '/member-records'], ['Farm Parcels', '/member-parcels'],
  ['Crop Monitoring', '/member-monitoring'], ['Crop Forecasting', '/member-forecast'], ['Crop Disaster Reports', '/disaster'], ['Assistance', '/crop-assistance'],
], 'farmers organization sidebar')
eq(pairs(accountNav('orgFish').side), [
  ['Home', '/my-account'], ['Members', '/my-organization'], ['Aquaculture Records', '/member-records'], ['Aquaculture Monitoring', '/member-monitoring'],
  ['Fisheries Forecasting', '/member-forecast'], ['Fisheries Disaster Reports', '/disaster'], ['Assistance', '/fisheries-assistance'],
], 'fisherfolk organization sidebar')
for (const kind of ['orgFarm', 'orgFish']) {
  eq(pairs(accountNav(kind).sideMore).map(([label]) => label), ['Equipment', 'Reports', 'Officers', 'Organization profile', 'Help'], `${kind}: what stays under More`)
}
const labels = (kind) => [...accountNav(kind).side, ...accountNav(kind).sideMore, ...accountNav(kind).more].map((e) => e.label).join(' | ')
ok(!/Crop|Farm Parcels/.test(labels('orgFish')), 'a fisherfolk organization is offered nothing of crops')
ok(!/Aquaculture|Fisheries|Capture/.test(labels('orgFarm')), 'a farmers organization is offered nothing of fisheries')
ok(!/Capture/.test(labels('orgFish')), 'no Capture Monitoring for now')
for (const kind of ['orgFarm', 'orgFish']) {
  ok([...accountNav(kind).side, ...accountNav(kind).more].every((e) => e.key && e.icon && e.label && e.to.startsWith('/')), `${kind}: every entry is complete`)
}

// ── the phone keeps its five tabs; the working pages are on its More screen
for (const kind of ['orgFarm', 'orgFish']) {
  const nav = accountNav(kind)
  eq(nav.main.map((e) => e.label), ['Home', 'Members', 'Records', 'Assistance', 'More'], `${kind}: phone tabs`)
  eq(nav.more.map((e) => e.label).slice(0, kind === 'orgFarm' ? 4 : 3), nav.side.slice(3, 3 + (kind === 'orgFarm' ? 4 : 3)).map((e) => e.label), `${kind}: More lists the working pages`)
}
eq(activeNavKey(accountNav('orgFarm'), '/member-monitoring'), 'more', 'on the phone a working page lights More')

// ── the sidebar lights the page it is on
const farm = accountNav('orgFarm')
eq(activeSideKey(farm, '/my-account'), 'home', 'home')
eq(activeSideKey(farm, '/member-records'), 'records', 'records')
eq(activeSideKey(farm, '/member-records/7', '?record=3'), 'records', 'a member\'s screens belong to records')
eq(activeSideKey(farm, '/member-parcels'), 'parcels', 'parcels')
eq(activeSideKey(farm, '/member-monitoring'), 'monitoring', 'monitoring')
eq(activeSideKey(farm, '/member-forecast'), 'forecast', 'forecasting')
eq(activeSideKey(farm, '/disaster'), 'member-disasters', 'disaster reports')
eq(activeSideKey(farm, '/crop-assistance'), 'assistance', 'assistance')
eq(activeSideKey(farm, '/my-organization'), 'members', 'members')
eq(activeSideKey(farm, '/my-organization', '?tab=equipment'), 'more', 'equipment is under More')
eq(activeSideKey(farm, '/member-reports'), 'more', 'reports is under More')
eq(activeSideKey(farm, '/help'), 'more', 'help is under More')
eq(activeSideKey(accountNav('farmer'), '/crop-monitoring'), activeNavKey(accountNav('farmer'), '/crop-monitoring'), 'a farmer\'s menu is unchanged')

// ── Monitoring: what is still running, the nearest harvest first
const rows = [
  { id: 1, member_name: 'Ana Cruz', name: 'Rice', place: 'Samara', status: 'Growing', expected: '2027-02-01' },
  { id: 2, member_name: 'Ben Reyes', name: 'Corn', place: 'Dulao', status: 'Harvested', expected: '2026-04-01' },
  { id: 3, member_name: 'Ana Cruz', name: 'Beans', place: 'Samara', status: 'Planted', expected: '2026-12-20' },
  { id: 4, member_name: 'Cara Diaz', name: 'Okra', place: 'Alaska', status: 'Total Loss', expected: '2026-11-01' },
  { id: 5, member_name: 'Dan Lim', name: 'Kale', place: 'Alaska', status: 'Planted', expected: null },
]
eq(monitoringRows(rows, '').map((r) => r.id), [3, 1, 5], 'only unfinished work, nearest harvest first, none dated last')
eq(monitoringRows(rows, 'ana').map((r) => r.id), [3, 1], 'searched by member')

// ── Farm Parcels: the search and the filters work on the organization's own members' parcels
const parcels = [
  { id: 1, member_id: 2, member_name: 'Ana Cruz', parcel_number: '01-33-02-005-001-02-003', barangay: 'Samara', ownership: 'Owner', crops: ['Rice'] },
  { id: 2, member_id: 2, member_name: 'Ana Cruz', parcel_number: '01-33-02-005-001-02-004', barangay: 'Dulao', ownership: 'Tenant', crops: ['Corn', 'Okra'] },
  { id: 3, member_id: 3, member_name: 'Ben Reyes', parcel_number: '01-33-02-005-002-01-001', barangay: 'Samara', ownership: 'Lessee', crops: [] },
]
eq(parcelRows(parcels, {}).map((p) => p.id), [1, 2, 3], 'no filter')
eq(parcelRows(parcels, { search: 'reyes' }).map((p) => p.id), [3], 'search by member')
eq(parcelRows(parcels, { search: 'okra tenant' }).map((p) => p.id), [2], 'search by crop and ownership, in any order')
eq(parcelRows(parcels, { search: '002-01-001' }).map((p) => p.id), [3], 'search by parcel number')
eq(parcelRows(parcels, { member: '2' }).map((p) => p.id), [1, 2], 'one member')
eq(parcelRows(parcels, { barangay: 'Samara' }).map((p) => p.id), [1, 3], 'one barangay')
eq(parcelRows(parcels, { ownership: 'Tenant' }).map((p) => p.id), [2], 'one ownership')
eq(parcelRows(parcels, { member: '2', barangay: 'Samara' }).map((p) => p.id), [1], 'filters together')
eq(parcelFilters(parcels), { barangays: ['Dulao', 'Samara'], ownerships: ['Lessee', 'Owner', 'Tenant'] }, 'the choices come from the member\'s own parcels')

// ── the wiring: the pages, who may open them, and where they read from
const app = read('src/App.jsx')
ok(/path="\/member-monitoring"[\s\S]{0,200}allowOrg=\{\["FARMERS_ORG", "FISHERFOLK_ORG"\]\}/.test(app), 'monitoring is for both kinds of organization')
ok(/path="\/member-parcels"[\s\S]{0,200}allowOrg=\{\["FARMERS_ORG"\]\}/.test(app), 'parcels are for a farmers organization only')
const page = read('src/pages/Account/MemberParcelsPage.jsx')
ok(page.includes("'/organizations/member-parcels/'"), 'the Farm Parcels page reads the organization\'s member parcels')
ok(page.includes('Farm Parcels'), 'the page is named Farm Parcels')
const side = read('src/components/Layout/Sidebar.jsx')
ok(side.includes('ownNav.side') && side.includes('ownNav.sideMore') && side.includes('activeSideKey'), 'the computer sidebar draws the organization\'s own list')
ok(read('src/pages/Account/MemberDisastersPage.jsx').includes('Crop Disaster Reports') && read('src/pages/Account/MemberDisastersPage.jsx').includes('Fisheries Disaster Reports'), 'the disaster page carries the new names')
ok(read('src/pages/Account/MemberForecastPage.jsx').includes('Crop Forecasting') && read('src/pages/Account/MemberForecastPage.jsx').includes('Fisheries Forecasting'), 'the forecast page carries the new names')

console.log(`ok - ${n} assertions`)
