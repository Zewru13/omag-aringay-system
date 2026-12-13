// What a Focal Person of one sector is shown: their own sector's pages, menu entries, report types and account tabs. The server holds the
// limit (core/barangay_scope.py); this only keeps the screens from offering what it would refuse. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { sectorOfAddress, sectorAllows, menuFor, allowedOf, SECTOR_LABEL } = await import(here('src/utils/sectorAccess.js').href)
const { profileRows } = await import(here('src/pages/Profile/staffProfile.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const FARM = ['/farmers', '/farmers?tab=organizations', '/farmers/12', '/farmers/12/add-parcels', '/crop-records', '/crop-records/add', '/crop-monitoring',
  '/forecasting', '/crop-assistance', '/disaster?tab=farmer', '/organizations/farmers/3']
const FISH = ['/fisherfolk', '/fisherfolk?tab=organizations', '/fisheries/7', '/aquaculture-records', '/fisheries-monitoring?tab=capture',
  '/fisheries-forecasting', '/fisheries-assistance', '/disaster?tab=fisheries', '/disaster?report=9', '/organizations/fisherfolk/3']
const SHARED = ['/dashboard', '/reports', '/reports?tab=registered', '/citizen-accounts', '/cooperative-accounts', '/profile', '/help', '/users', '/disaster']
for (const to of FARM) eq(sectorOfAddress(to), 'FARMERS', to)
for (const to of FISH) eq(sectorOfAddress(to), 'FISHERFOLK', to)
for (const to of SHARED) eq(sectorOfAddress(to), null, to)

ok(sectorAllows('FARMERS', '/crop-records') && !sectorAllows('FARMERS', '/fisherfolk'), 'a farmers person')
ok(sectorAllows('FISHERFOLK', '/fisherfolk') && !sectorAllows('FISHERFOLK', '/farmers/2'), 'a fisherfolk person')
ok([...FARM, ...FISH, ...SHARED].every((to) => sectorAllows(null, to)), 'Admin, Both and not set are shown everything')
ok(SHARED.every((to) => sectorAllows('FARMERS', to) && sectorAllows('FISHERFOLK', to)), 'shared pages stay')

const groups = [
  { key: 'registration', items: [{ to: '/farmers?tab=registry' }, { to: '/fisherfolk?tab=registry' }, { to: '/citizen-accounts' }] },
  { key: 'crop-management', items: [{ to: '/crop-records' }] },
  { key: 'fisheries-management', items: [{ to: '/aquaculture-records' }] },
]
eq(menuFor(groups, 'FARMERS').map((g) => [g.key, g.items.map((i) => i.to)]),
  [['registration', ['/farmers?tab=registry', '/citizen-accounts']], ['crop-management', ['/crop-records']]], 'farmers menu: no empty group')
eq(menuFor(groups, 'FISHERFOLK').map((g) => g.key), ['registration', 'fisheries-management'], 'fisherfolk menu')
eq(menuFor(groups, null), groups, 'an unlimited menu is unchanged')

const reports = [{ id: 'registered' }, { id: 'harvested' }, { id: 'fisheries' }, { id: 'farmers' }, { id: 'fisherfolk' }, { id: 'individual_fisherfolk' }, { id: 'farmers_orgs' }]
const sectorOfId = { harvested: 'FARMERS', fisheries: 'FISHERFOLK', farmers: 'FARMERS', fisherfolk: 'FISHERFOLK', individual_fisherfolk: 'FISHERFOLK', farmers_orgs: 'FARMERS' }
eq(allowedOf(reports, 'FARMERS', (r) => sectorOfId[r.id]).map((r) => r.id), ['registered', 'harvested', 'farmers', 'farmers_orgs'], 'choices of one sector')
eq(allowedOf(reports, null, (r) => sectorOfId[r.id]).length, reports.length, 'all of them when not limited')

eq(SECTOR_LABEL, { FARMERS: 'Farmers', FISHERFOLK: 'Fisherfolk', BOTH: 'Both Farmers and Fisherfolk' }, 'the sector in words')
const focal = { role: 'EVALUATOR', email: 'a@x', username: 'a@x', barangays: ['Alaska'], monitoring_sector: 'FARMERS', date_joined: '2026-01-01' }
ok(profileRows(focal, () => 'then').some((r) => r.label === 'Monitoring' && r.value === 'Farmers'), 'the profile says what they monitor')
ok(profileRows({ ...focal, monitoring_sector: '' }, () => 'then').some((r) => r.label === 'Monitoring' && r.value === 'Not set yet. Ask the Admin to set it.'), 'or that it is not set')
ok(!profileRows({ ...focal, role: 'ADMIN' }, () => 'then').some((r) => r.label === 'Monitoring'), 'nothing for an Admin')

for (const [file, pieces] of [
  ['src/components/ProtectedRoute.jsx', ['sector_limit', 'sectorAllows', '/dashboard']],
  ['src/components/Layout/Sidebar.jsx', ['menuFor(', 'sector_limit']],
  ['src/components/Layout/StaffPhoneShell.jsx', ['menuFor(', 'sector_limit']],
  ['src/pages/Dashboard/StaffDashboard.jsx', ['sector_limit', 'showsCrop', 'showsFisheries']],
  ['src/pages/Dashboard/YieldVarianceCard.jsx', ['only']],
  ['src/pages/Monitoring/AdminDisasterPage.jsx', ['sector_limit']],
  ['src/pages/Reports/ReportsPage.jsx', ['allowedOf(']],
  ['src/pages/Reports/RegisteredReportTab.jsx', ['allowedOf(']],
  ['src/pages/Reports/OrganizationAssistanceReportTab.jsx', ['allowedOf(']],
  ['src/pages/Users/CitizenAccountsPage.jsx', ['allowedOf(']],
  ['src/pages/Users/CooperativeAccountsPage.jsx', ['allowedOf(']],
]) {
  const source = read(file)
  for (const piece of pieces) ok(source.includes(piece), `${file} has ${piece}`)
}

console.log(`sectorAccess: ${n} checks passed`)
