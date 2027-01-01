import assert from 'node:assert/strict'
import fs from 'node:fs'

// The phone header (seal and system name), the back button, and pages that are as you left them when you come back.
let n = 0
const ok = (v, label) => { assert.ok(v, label); n++ }
const eq = (got, want, label) => { assert.deepEqual(got, want, `${label}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); n++ }
const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const { backTarget, isSameAddress, needsBack } = await import('../src/utils/backTarget.js')
const { accountNav } = await import('../src/pages/Account/accountNav.js')
const { clearKept, cameByLink, keep, keptValue, rememberArrival, scrollMove } = await import('../src/utils/pageMemory.js')

// ─── Where Back goes ────────────────────────────────────────────────────────
eq(backTarget({ step: 3, pathname: '/farmers/12' }), -1, 'came from inside the system: the page before, wherever that was')
eq(backTarget({ step: 1, pathname: '/crop-monitoring' }), -1, 'the second page goes back to the first')
// Opened from outside (a bookmark, a link in an email): the page it belongs under.
eq(backTarget({ step: 0, pathname: '/farmers/12' }), '/farmers', 'a farmer belongs to Farmers')
eq(backTarget({ step: 0, pathname: '/fisheries/7' }), '/fisherfolk', 'a fisherfolk belongs to Fisherfolk')
eq(backTarget({ step: 0, pathname: '/organizations/farmers/3' }), '/farmers?tab=organizations', 'a farmers organization')
eq(backTarget({ step: 0, pathname: '/organizations/fisherfolk/3' }), '/fisherfolk?tab=organizations', 'a fisherfolk organization')
eq(backTarget({ step: 0, pathname: '/reports' }), '/dashboard', 'any other office page: the dashboard')
const farmer = accountNav('farmer', { isMember: true })
const coop = accountNav('orgFarm')
eq(backTarget({ step: 0, pathname: '/forecasting', nav: farmer }), '/more', 'a page listed on More goes back to More')
eq(backTarget({ step: 0, pathname: '/more', nav: farmer }), '/my-account', 'More goes Home')
eq(backTarget({ step: 0, pathname: '/crop-monitoring', nav: farmer }), '/my-account', 'a main page goes Home')
eq(backTarget({ step: 0, pathname: '/member-records/5/disasters', nav: coop }), '/member-records', 'one member belongs to the members\' records')
eq(backTarget({ step: 0, pathname: '/my-organization', search: '?tab=officers', nav: coop }), '/more', 'Officers is on More')
eq(backTarget({ step: 0, pathname: '/my-organization', search: '', nav: coop }), '/my-account', 'Members is a main page')
eq(backTarget({ step: undefined, pathname: '/help', nav: farmer }), '/more', 'an unknown step counts as opened from outside')

// The button is only where it is needed: a page that a button or link of another page opened, and the page of one record.
ok(needsBack({ pathname: '/crop-monitoring', linked: true }), 'opened by a button on another page')
ok(!needsBack({ pathname: '/crop-monitoring', linked: false }), 'opened from the menu: none')
for (const page of ['/farmers', '/crop-monitoring', '/more', '/disaster', '/reports']) ok(!needsBack({ pathname: page, linked: false }), `${page} from the menu has none`)
for (const page of ['/farmers/1', '/fisheries/2', '/organizations/farmers/3', '/member-records/4', '/member-records/4/disasters']) ok(needsBack({ pathname: page, linked: false }), `${page} always has one`)
for (const home of ['/dashboard', '/my-account']) ok(!needsBack({ pathname: home, linked: true }), `${home} never has one`)

// How a page was reached is known while it opens, and remembered when it changes its own address (?tab=…) or is come back to.
ok(cameByLink({ step: 1, arriving: 'PUSH', state: null }), 'a button or link')
ok(!cameByLink({ step: 1, arriving: 'PUSH', state: { fromMenu: true } }), 'the menu')
rememberArrival(1, true)
rememberArrival(2, false)
ok(cameByLink({ step: 1, arriving: 'REPLACE', state: null }) && cameByLink({ step: 1, arriving: 'POP', state: null }), 'still by a link after changing tab, and on coming back')
ok(!cameByLink({ step: 2, arriving: 'REPLACE', state: null }), 'still from the menu after changing tab')
rememberArrival(1, false)
ok(!cameByLink({ step: 1, arriving: 'POP', state: null }), 'another page opened at that step from the menu')
ok(!cameByLink({ step: 0, arriving: 'POP', state: null }), 'the first page of the tab')

// Pressing the menu entry of the page you are on adds no step, or Back would seem to do nothing.
ok(isSameAddress({ pathname: '/farmers', search: '?tab=organizations' }, '/farmers?tab=organizations'), 'the same address')
ok(!isSameAddress({ pathname: '/farmers', search: '' }, '/farmers?tab=organizations'), 'another tab is another address')

// ─── What a page remembers ──────────────────────────────────────────────────
const at = { step: 2, pathname: '/farmers', name: 'farmers.search' }
keep(at, 'dela cruz')
eq(keptValue({ ...at, arriving: 'POP' }, ''), 'dela cruz', 'coming back shows what was typed')
eq(keptValue({ ...at, arriving: 'PUSH' }, ''), '', 'opening the page anew starts clean')
eq(keptValue({ ...at, step: 4, arriving: 'POP' }, ''), '', 'another visit of the same page has its own')
eq(keptValue({ ...at, pathname: '/fisherfolk', arriving: 'POP' }, ''), '', 'another page has its own')
eq(keptValue({ ...at, name: 'farmers.page', arriving: 'POP' }, () => 1), 1, 'a first value may be worked out')
keep({ ...at, name: 'farmers.senior' }, false)
eq(keptValue({ ...at, name: 'farmers.senior', arriving: 'POP' }, true), false, 'an "off" is remembered too')
clearKept()
eq(keptValue({ ...at, arriving: 'POP' }, ''), '', 'signing out forgets it')

// The scroll position comes back once the list has loaded.
eq(scrollMove({ now: 0, target: 257, furthest: 0, held: false }), 'wait', 'the list is still loading: the page is too short')
eq(scrollMove({ now: 0, target: 257, furthest: 900, held: false }), 'go', 'loaded: back to the place')
eq(scrollMove({ now: 257, target: 257, furthest: 900, held: true }), 'stay', 'there')
eq(scrollMove({ now: 40, target: 257, furthest: 40, held: true }), 'wait', 'the page got shorter under it while loading: not the person')
eq(scrollMove({ now: 600, target: 257, furthest: 900, held: true }), 'stop', 'the person scrolled on: leave it')

// ─── The screens ────────────────────────────────────────────────────────────
const staff = read('components/Layout/StaffPhoneShell.jsx')
const member = read('pages/Citizen/FarmerChrome.jsx')
const memberHeader = member.slice(member.indexOf('export function FarmerHeader'), member.indexOf('export function FarmerTabBar'))
ok(staff.includes('{SYSTEM_NAME}'), 'the system name is in the staff phone header')
ok(memberHeader.includes('{SYSTEM_NAME}'), 'and in the farmer, fisherfolk and organization header')
const staffHeader = staff.slice(staff.indexOf('<header'), staff.indexOf('</header>'))
ok(!staffHeader.includes('{title}') && /<h1 className="sr-only">\{title\}<\/h1>/.test(staff), 'no page title on a phone; screen readers still hear it')
const citizen = read('pages/Citizen/CitizenPhoneShell.jsx')
ok(staff.includes('<BackButton />') && citizen.includes('<BackButton />') && !read('pages/Account/AccountPage.jsx').includes('BackButton'), 'the two phone layouts hold the back button, nothing else does')
ok(read('pages/Account/AccountPage.jsx').includes('max-md:sr-only'), 'a farmer, fisherfolk or organization page has no title row on a phone either')
ok(staff.includes('fromMenu: true') && citizen.includes('fromMenu: true'), 'the bottom menu says so when it opens a page')
ok(staff.includes('isSameAddress(') && read('pages/Citizen/CitizenPhoneShell.jsx').includes('isSameAddress('), 'the phone menus add no second step')
const button = read('components/Layout/BackButton.jsx')
ok(button.includes('needsBack(') && button.includes('aria-label="Go back"') && button.includes('rounded-full') && button.includes('border-border'), 'round and plain, named, and only where needed')
ok(read('App.jsx').includes('<PageMemory />'), 'the scroll position is remembered for every page')
ok(read('pages/Admin/AuditLogPage.jsx').includes("{ tab: id }, { replace: true }"), 'the Audit Log tabs are not steps of their own')

// The lists that lead to another page are as you left them.
const KEPT = {
  'pages/Farmers/FarmersPage.jsx': ['search', 'page', 'barangay'], 'pages/Fisherfolk/FisherfolkPage.jsx': ['search', 'page', 'barangay'],
  'pages/Organizations/OrganizationsPage.jsx': ['search', 'page'], 'pages/Fisherfolk/FisherfolkOrganizationsPage.jsx': ['search', 'page'],
  'pages/Users/CitizenAccountsPage.jsx': ['search', 'page'], 'pages/Users/CooperativeAccountsPage.jsx': ['search', 'page'],
  'pages/CropInformation/CropInformationPage.jsx': ['search', 'page'], 'pages/FisheriesRecords/AquacultureRecordsPage.jsx': ['search', 'page'],
  'pages/FisheriesRecords/FisheriesRecordsPage.jsx': ['search', 'page'], 'pages/Monitoring/CropMonitoringPage.jsx': ['search', 'page'],
  'pages/Monitoring/AdminDisasterPage.jsx': ['search', 'page'], 'pages/Admin/AuditActivityTab.jsx': ['search', 'page'],
  'pages/Forecasting/ForecastWorkspace.jsx': ['tab'], 'pages/Forecasting/ForecastTab.jsx': ['search', 'month', 'page'], 'pages/Forecasting/YieldTab.jsx': ['search'],
  'pages/Organizations/OrganizationDetailPage.jsx': ['tab'],
  'pages/Account/MemberForecastPage.jsx': ['tab', 'month'], 'pages/Account/MemberOwnForecast.jsx': ['tab', 'search'], 'pages/Account/MemberReportsPage.jsx': ['tab'],
  'pages/Account/MemberRecordsPage.jsx': ['search'], 'pages/Account/MemberParcelsPage.jsx': ['search'], 'pages/Account/MyMembersPage.jsx': ['search'],
  'pages/Account/MyCropsPage.jsx': ['search', 'year'], 'pages/Account/MyCyclesPage.jsx': ['search', 'year'], 'pages/Account/MyAssistancePage.jsx': ['search', 'year'],
}
for (const [file, names] of Object.entries(KEPT)) {
  const code = read(file)
  for (const name of names) ok(new RegExp(`useKeptState\\(\\s*'[\\w-]+\\.${name}'`).test(code), `${file} remembers its ${name}`)
}
// Filters put the list back on page 1 only when they change, not when the page is opened again.
for (const file of ['pages/Farmers/FarmersPage.jsx', 'pages/Fisherfolk/FisherfolkPage.jsx', 'pages/Organizations/OrganizationsPage.jsx',
  'pages/Fisherfolk/FisherfolkOrganizationsPage.jsx', 'pages/Monitoring/CropMonitoringPage.jsx', 'pages/FisheriesRecords/FisheriesRecordsPage.jsx']) {
  ok(!/useEffect\(\(\) => \{\s*setPage\(1\)/.test(read(file)) && read(file).includes('useOnChange('), `${file} keeps its page number`)
}
console.log(`ok - ${n} assertions`)
