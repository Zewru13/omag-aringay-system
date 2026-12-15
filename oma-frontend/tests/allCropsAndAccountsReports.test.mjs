// The All Crops report and the Registered Accounts report of the Reports page: the report list, the filters each takes and how they are counted.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const here = (p) => new URL(p, import.meta.url)
const read = (p) => fs.readFileSync(here(p), 'utf8')

const { REPORT_TYPES, reportType, reportTypeFromParam } = await import(here('../src/pages/Reports/reportPaper.js').href)
const crops = await import(here('../src/pages/Reports/allCropsReport.js').href)
const accounts = await import(here('../src/pages/Reports/registeredAccountsReport.js').href)

// ── both are in the Report type dropdown, with a label and a description, and a link opens them
for (const id of ['all_crops', 'registered_accounts']) {
  assert.ok(REPORT_TYPES.some((r) => r.id === id), `${id} is a report type`); n++
  assert.ok(reportType(id).label && reportType(id).description, `${id} has a label and a description`); n++
  eq(reportTypeFromParam(id), id, `?tab=${id} opens it`)
}
eq(reportType('all_crops').label, 'All Crops', 'the crops report is called All Crops')

// ── All Crops
eq(crops.ALL_CROPS_PATH, '/reports/all-crops/', 'its address')
eq(Object.keys(crops.NO_ALL_CROPS_FILTERS), ['barangay', 'crop', 'status', 'planted_from', 'planted_to', 'search'], 'the filters it takes')
eq(crops.activeAllCropsFilterCount(crops.NO_ALL_CROPS_FILTERS), 0, 'no filter set')
eq(crops.activeAllCropsFilterCount({ ...crops.NO_ALL_CROPS_FILTERS, barangay: 'Samara', status: 'Harvested', search: 'ana' }), 2, 'the search is not counted')
eq(crops.CROP_STATUS_OPTIONS, ['Planted', 'Near Harvest', 'Late', 'Harvested', 'Forced Harvested', 'Total Loss'], 'every status can be asked for, Total Loss too')
eq(crops.cropTypesOf([{ id: 1 }]), [{ id: 1 }], 'a plain list of crop types')
eq(crops.cropTypesOf({ results: [{ id: 2 }] }), [{ id: 2 }], 'a page of crop types')
eq(crops.cropTypesOf(null), [], 'nothing is an empty list')

// ── Registered Accounts
eq(accounts.ACCOUNTS_PATH, '/reports/accounts/', 'its address')
eq(Object.keys(accounts.NO_ACCOUNT_FILTERS), ['who', 'account', 'barangay', 'search'], 'the filters it takes')
eq(accounts.activeAccountFilterCount({ who: 'farmers', account: 'not_activated', barangay: '', search: 'x' }), 2, 'the search is not counted')
eq(accounts.ACCOUNT_WHO.map((o) => o.value), ['', 'farmers', 'fisherfolk'], 'who')
eq(accounts.ACCOUNT_STATES.map((o) => o.value), ['', 'activated', 'not_activated'], 'the account states')

// ── the Reports page shows each with its own tab, and a farmers-only Focal Person is not offered... only the crops one is a farmers report
const page = read('../src/pages/Reports/ReportsPage.jsx')
for (const piece of ["activeTab === 'all_crops'", 'AllCropsReportTab', "activeTab === 'registered_accounts'", 'RegisteredAccountsReportTab', "all_crops: 'FARMERS'"]) {
  assert.ok(page.includes(piece), `the Reports page has ${piece}`); n++
}
assert.ok(!/registered_accounts: '/.test(page), 'the accounts report serves both sectors'); n++

console.log(`${n} checks passed`)
