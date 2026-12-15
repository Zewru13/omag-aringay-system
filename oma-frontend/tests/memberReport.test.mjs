// A cooperative's Reports page: which reports it offers, what each date filter means, what is asked of the server, and that the page is a
// cooperative's only. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { reportTabs, dateLabel, reportParams, reportStem } = await import(here('src/pages/Account/memberReport.js').href)
const { accountNav, activeNavKey } = await import(here('src/pages/Account/accountNav.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(reportTabs('FARMER').map((t) => [t.id, t.label]), [['members', 'Members'], ['records', 'Crops'], ['harvests', 'Harvests'],
  ['losses', 'Losses and disasters'], ['assistance', 'Assistance'], ['equipment', 'Equipment']], 'a farmers organization')
eq(reportTabs('FISHERFOLK')[1], { id: 'records', label: 'Stocks' }, 'a fisherfolk organization reports stocks')
eq(['members', 'records', 'harvests', 'losses', 'assistance', 'equipment'].map((id) => dateLabel('FARMER', id)),
  ['Joined', 'Planted', 'Harvested', 'Happened', 'Given', 'Borrowed'], 'the dates of each report')
eq(dateLabel('FISHERFOLK', 'records'), 'Stocked', 'a stock is dated when stocked')

eq(reportParams('harvests', '2026-01-01', '2026-02-01'), { report: 'harvests', date_from: '2026-01-01', date_to: '2026-02-01' }, 'the dates asked for')
eq(reportParams('members', '2026-05-02', '2026-05-01'), { report: 'members', date_from: '', date_to: '' }, 'a range typed backwards is not applied')
eq(reportStem('losses'), 'organization_losses_report', 'the file is named as the server names it')

for (const kind of ['orgFarm', 'orgFish']) {
  const nav = accountNav(kind)
  eq(nav.sideMore.map((e) => e.label).slice(0, 3), ['Equipment', 'Reports', 'Officers'], `${kind}: Reports is under More, after Equipment`)
  eq(activeNavKey(nav, '/member-reports'), 'more', `${kind}: and lights More`)
}
ok(!accountNav('farmer').more.some((e) => e.label === 'Reports'), 'a farmer has no organization reports')

const app = read('src/App.jsx')
ok(/path="\/member-reports"[\s\S]{0,200}allowOrg=\{\["FARMERS_ORG", "FISHERFOLK_ORG"\]\}/.test(app), 'the page is for organizations only')
const page = read('src/pages/Account/MemberReportsPage.jsx')
for (const piece of ['/organizations/member-reports/', 'DocumentView', 'ActionButtons', 'DateRangeFields', 'PillTabs', 'printPdf', 'downloadFile']) {
  ok(page.includes(piece), `the page has ${piece}`)
}
ok(read('src/pages/Account/accountIcons.js').includes('reports:'), 'the menu entry has its own icon')
console.log(`ok - ${n} assertions`)
