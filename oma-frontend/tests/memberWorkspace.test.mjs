// A cooperative working on a member's crops or ponds: the list of members' records, the member's own screens under "Working for <name>", and the
// header that says whom the requests are for. The small rules and the wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { actingMember, actingMemberFrom } = await import(here('src/api/actingMember.js').href)
const { memberRows, memberStatusText, membersWithNothing, workspacePath } = await import(here('src/pages/Account/memberRecords.js').href)
const { accountNav, activeNavKey } = await import(here('src/pages/Account/accountNav.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq([actingMemberFrom('/member-records/7'), actingMemberFrom('/member-records/7/disasters')], [7, 7], 'on a member\'s screens: that member')
eq(['/member-records', '/member-records/x', '/my-organization', '/crop-monitoring', ''].map(actingMemberFrom), [null, null, null, null, null], 'anywhere else: nobody')
eq(actingMember(), null, 'no page at all: nobody')

eq(workspacePath(5), '/member-records/5', 'a member\'s screens')
eq(workspacePath(5, { kind: 'FARMER', record: { id: 9 } }), '/member-records/5?record=9', 'opening a crop')
eq(workspacePath(5, { kind: 'FISHERFOLK', record: { id: 9, cycle: 3 } }), '/member-records/5?cycle=3', 'opening a cycle')
eq(workspacePath(5, { disasters: true }), '/member-records/5/disasters', 'their disasters')

const rows = [
  { id: 1, member_id: 2, member_name: 'Ana Cruz', name: 'Rice (R1)', place: 'Samara', status: 'Planted' },
  { id: 2, member_id: 3, member_name: 'Ben Reyes', name: 'Corn', place: 'Dulao', status: 'Harvested' },
]
eq(memberRows(rows, '').map((r) => r.id), [1, 2], 'growing first, then finished')
eq(memberRows(rows, 'reyes corn').map((r) => r.id), [2], 'found by member and crop, words in any order')
eq(memberRows(rows, 'samara').map((r) => r.id), [1], 'found by place')
eq(membersWithNothing([{ id: 2, records: 1 }, { id: 4, records: 0, name: 'Cora' }]).map((m) => m.id), [4], 'members with nothing yet are still reachable')
eq(['Planted', 'Near Harvest', 'Total Loss'].map((status) => memberStatusText({ status }, 'FARMER')), ['Growing', 'Ready to harvest', 'Lost'], 'a crop is worded as on the farmer\'s Crops page')
eq(['Stocked', 'Late', 'Near Harvest'].map((status) => memberStatusText({ status }, 'FISHERFOLK')), ['Growing', 'Late', 'Ready to harvest'], 'a stock as on the cycles page')

const farm = accountNav('orgFarm'), fish = accountNav('orgFish')
eq(farm.main.map((e) => e.label), ['Home', 'Members', 'Records', 'Assistance', 'More'], 'farmers organization menu')
eq(fish.main.map((e) => e.label), ['Home', 'Members', 'Records', 'Assistance', 'More'], 'fisherfolk organization menu')
ok(farm.more.some((e) => e.to === '/my-organization?tab=equipment'), 'equipment moved under More')
eq(activeNavKey(farm, '/member-records/5/disasters'), 'records', 'a member\'s screens light Crops')
eq(activeNavKey(farm, '/my-organization', '?tab=equipment'), 'more', 'equipment lights More')

const app = read('src/App.jsx')
for (const path of ['/member-records', '/member-records/:memberId', '/member-records/:memberId/disasters']) ok(app.includes(`path="${path}"`), `${path} exists`)
ok(/X-Acting-Member/.test(read('src/api/axiosInstance.js')), 'requests say whom they are for')
const auth = read('src/context/AuthContext.jsx')
ok(/export function ActingAsMember/.test(auth) && /export function useAccountAuth/.test(auth), 'member screens get the member, the frame keeps the account')
for (const file of ['src/components/Layout/PageLayout.jsx', 'src/components/Layout/Sidebar.jsx', 'src/components/Layout/Navbar.jsx',
  'src/components/Layout/NotificationBell.jsx', 'src/pages/Citizen/CitizenPhoneShell.jsx']) {
  ok(/useAccountAuth\(\)/.test(read(file)) && !/useAuth\(\)/.test(read(file)), `${file} keeps the organization's own menu`)
}
const workspace = read('src/pages/Account/MemberWorkspace.jsx')
for (const piece of ['<Suspense', 'ActingAsMember', 'MyCropsPage', 'MyCyclesPage', 'MyDisastersPage', 'MyFisheriesDisastersPage', '/organizations/member-records/']) {
  ok(workspace.includes(piece), `the workspace has ${piece}`)
}
ok(/Working for/.test(read('src/pages/Account/AccountPage.jsx')), 'the bar says whom the organization works for')
ok(/Open records/.test(read('src/pages/Account/MyMembersPage.jsx')) && /workspacePath\(m\[domain\.personField\]\)/.test(read('src/pages/Account/MyMembersPage.jsx')), 'a current member\'s records open from the Members list')

console.log(`memberWorkspace: ${n} checks passed`)
