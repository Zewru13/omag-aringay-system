// A cooperative reports disasters for members without an account: it picks the member first, then uses the farmer's or fisherfolk's own
// windows, and has a "Member disasters" page to follow them up. The helpers, the menu and the wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { membersWithRecords, recordsOf, reportedText } = await import(here('src/pages/Account/memberDisasters.js').href)
const { accountNav } = await import(here('src/pages/Account/accountNav.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const records = [{ id: 1, member_id: 7, member_name: 'Ben Cruz' }, { id: 2, member_id: 3, member_name: 'Ana Reyes' }, { id: 3, member_id: 7, member_name: 'Ben Cruz' }]
eq(membersWithRecords(records), [{ id: 3, name: 'Ana Reyes', count: 1 }, { id: 7, name: 'Ben Cruz', count: 2 }], 'each member once, by name, with how many')
eq([membersWithRecords([]), membersWithRecords(null)], [[], []], 'nothing to list')
eq(recordsOf(records, 7).map((r) => r.id), [1, 3], 'one member\'s records')
eq(recordsOf(null, 7), [], 'none yet')
eq([reportedText({ farmer_name: 'Ana', crop: 'Rice', disaster_type_label: 'Flood' }).includes('Ana'), reportedText({ fisherfolk_name: 'Ben', affected_stock: 'Tilapia' }).includes('Ben')], [true, true], 'the search looks at the member\'s name')

// ── the menu
for (const kind of ['orgFarm', 'orgFish']) {
  const label = kind === 'orgFish' ? 'Fisheries Disaster Reports' : 'Crop Disaster Reports'
  ok(accountNav(kind).side.some((e) => e.label === label && e.to === '/disaster'), `${kind}: the sidebar has ${label}`)
  ok(accountNav(kind).more.some((e) => e.label === label && e.to === '/disaster'), `${kind}: the phone's More has ${label}`)
}
ok(!accountNav('farmer').more.some((e) => /Disaster Reports/.test(e.label)), 'a farmer\'s menu is unchanged')

// ── the screens
ok(read('src/pages/Account/MyMembersPage.jsx').includes('Report disaster') && read('src/pages/Account/MyMembersPage.jsx').includes('/disaster?report=1'), 'the Members page has the button')
ok(read('src/pages/Monitoring/DisasterPage.jsx').includes('MemberDisastersPage'), '/disaster shows an organization its page')
ok(/path="\/disaster"[\s\S]{0,260}allowOrg=\{\['FARMERS_ORG', 'FISHERFOLK_ORG'\]\}/.test(read('src/App.jsx')), 'the address lets organizations in')
const page = read('src/pages/Account/MemberDisastersPage.jsx')
for (const piece of ["'/production/monitoring/member-crops/'", "'/fisheries/disaster-reports/member-targets/'", "'/production/disaster-logs/'", "'/fisheries/disaster-reports/'",
  'ChooseMemberWindow', 'ChooseCropsModal', 'MultiCropDisasterModal', 'FisherfolkStockDisasterModal', 'linkedOnly', 'DisasterLogDetailsModal', 'Total loss', 'Report a disaster']) {
  ok(page.includes(piece), `the page uses ${piece}`)
}
const modal = read('src/pages/Monitoring/FisherfolkStockDisasterModal.jsx')
ok(modal.includes('linkedOnly = false') && /\{!linkedOnly && /.test(modal), 'the organization is not offered "Not linked to a stock"')

console.log(`memberDisasters: ${n} checks passed`)
