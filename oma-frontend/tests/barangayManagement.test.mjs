// Barangay Management (a Focal Person's menu entry in place of Registration and Cooperatives): which counts each barangay shows for the
// person's sectors, where each opens, the menu change, and the lists starting on the barangay they were opened for. No screen, no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { columnsFor, listLinks, barangayFromAddress } = await import(here('src/pages/Barangays/barangayManagement.js').href)
const { staffGroups } = await import(here('src/utils/staffMenu.js').href)
const { buildPhoneTabs } = await import(here('src/components/Layout/staffPhoneNav.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(columnsFor(['FARMERS']).map((c) => c.key), ['farmers', 'farmers_cooperatives', 'farmer_accounts', 'farmers_cooperative_accounts'], 'farmers')
eq(columnsFor(['FISHERFOLK']).map((c) => c.key), ['fisherfolk', 'fisherfolk_cooperatives', 'fisherfolk_accounts', 'fisherfolk_cooperative_accounts'], 'fisherfolk')
eq(columnsFor(['FARMERS', 'FISHERFOLK']).length, 8, 'both')
const where = Object.fromEntries(columnsFor(['FARMERS', 'FISHERFOLK']).map((c) => [c.key, c.to('San Juan East')]))
eq(where, {
  farmers: '/farmers?tab=registry&barangay=San+Juan+East',
  farmers_cooperatives: '/farmers?tab=organizations&barangay=San+Juan+East',
  farmer_accounts: '/citizen-accounts?barangay=San+Juan+East',
  farmers_cooperative_accounts: '/cooperative-accounts?barangay=San+Juan+East',
  fisherfolk: '/fisherfolk?tab=registry&barangay=San+Juan+East',
  fisherfolk_cooperatives: '/fisherfolk?tab=organizations&barangay=San+Juan+East',
  fisherfolk_accounts: '/citizen-accounts?tab=fisherfolk&barangay=San+Juan+East',
  fisherfolk_cooperative_accounts: '/cooperative-accounts?tab=fisherfolk&barangay=San+Juan+East',
}, 'each count opens its list on that barangay')
eq(listLinks(['FISHERFOLK']).map((l) => l.to), ['/fisherfolk?tab=registry', '/fisherfolk?tab=organizations', '/citizen-accounts?tab=fisherfolk', '/cooperative-accounts?tab=fisherfolk'],
  'the whole lists of their sector')

eq(barangayFromAddress('?tab=registry&barangay=San+Juan+East'), 'San Juan East', 'a list starts on the barangay it was opened for')
eq(barangayFromAddress('?tab=registry'), '', 'or on all')

const groups = [{ key: 'registration', items: [] }, { key: 'organization-management', items: [] }, { key: 'crop-management', items: [{ to: '/crop-records' }] }]
const barangays = { key: 'registration', label: 'Barangay Management', items: [{ to: '/barangays' }], single: true }
eq(staffGroups(groups, { isFocal: true, barangays }).map((g) => g.label || g.key), ['Barangay Management', 'crop-management'], 'a Focal Person: Barangay Management instead')
eq(staffGroups(groups, { isFocal: false, barangays }), groups, 'the Admin: unchanged')
const tabs = buildPhoneTabs({ dashboard: {}, groups: staffGroups(groups, { isFocal: true, barangays }), disaster: { items: [] }, reports: {}, admin: {}, isAdmin: false })
eq(tabs.find((t) => t.key === 'registry').groups.map((g) => g.label), ['Barangay Management'], 'the phone menu too')
eq(tabs.find((t) => t.key === 'registry').label, 'Barangays', 'with a fitting name')

for (const file of ['src/pages/Farmers/FarmersPage.jsx', 'src/pages/Fisherfolk/FisherfolkPage.jsx', 'src/pages/Organizations/OrganizationsPage.jsx',
  'src/pages/Fisherfolk/FisherfolkOrganizationsPage.jsx', 'src/pages/Users/CitizenAccountsPage.jsx', 'src/pages/Users/CooperativeAccountsPage.jsx']) {
  ok(read(file).includes('barangayFromAddress('), `${file} starts on the barangay in the address`)
}
const page = read('src/pages/Barangays/BarangayManagementPage.jsx')
for (const piece of ['/accounts/my-barangays/', 'columnsFor', 'listLinks']) ok(page.includes(piece), `the page has ${piece}`)
ok(/path="\/barangays"[\s\S]{0,160}allowedRoles=\{\["ADMIN", "EVALUATOR"\]\}/.test(read('src/App.jsx')), 'staff only')
for (const file of ['src/components/Layout/Sidebar.jsx', 'src/components/Layout/StaffPhoneShell.jsx']) ok(read(file).includes('staffGroups('), `${file} uses it`)

console.log(`barangayManagement: ${n} checks passed`)
