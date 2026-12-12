// Registration > Citizen Accounts: which farmers and fisherfolk already have an activated account. The small rules, the menu, the address and
// the wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { accountsQuery, profilePath, statusOf, whenText } = await import(here('src/pages/Users/citizenAccounts.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq([profilePath({ record_type: 'FARMER', record_id: 7 }), profilePath({ record_type: 'FISHERFOLK', record_id: 9 })], ['/farmers/7', '/fisheries/9'], 'a row opens the person\'s profile')
eq(statusOf({ status: 'signed_in' }), { label: 'Signed in', tone: 'green' }, 'signed in')
eq(statusOf({ status: 'waiting' }), { label: 'Waiting to sign in', tone: 'amber' }, 'still on the temporary password')
eq(whenText({ status: 'signed_in', last_login: '2026-11-01T03:00:00Z' }), 'Last signed in Nov 1, 2026', 'the last sign-in')
eq(whenText({ status: 'signed_in', last_login: null }), '—', 'none recorded')
eq(whenText({ status: 'waiting', sign_in_by: '2026-11-04T03:00:00Z' }), 'Must sign in by Nov 4, 2026', 'the deadline')
eq(accountsQuery({ type: 'FARMER', search: '', barangay: '', status: '', page: 1 }), 'type=FARMER&page=1', 'only what is set is asked')
eq(accountsQuery({ type: 'FISHERFOLK', search: 'ana cruz', barangay: 'San Juan East', status: 'waiting', page: 3 }),
  'type=FISHERFOLK&page=3&search=ana+cruz&barangay=San+Juan+East&status=waiting', 'everything set')

const page = read('src/pages/Users/CitizenAccountsPage.jsx')
for (const piece of ['/accounts/citizen-accounts/?', 'Citizen Accounts', 'Farmers', 'Fisherfolk', 'RSBSA no.', 'Barangay', 'Sign-in email', 'useBarangayChoices', 'NumberedPages', 'profilePath']) {
  ok(page.includes(piece), `the page has ${piece}`)
}
const app = read('src/App.jsx')
ok(/path="\/citizen-accounts"[\s\S]{0,200}allowedRoles=\{\["ADMIN", "EVALUATOR"\]\}/.test(app), 'the address is for the Admin and the Focal Person')
ok(/key: "registration",[\s\S]{0,600}to: "\/citizen-accounts"[\s\S]{0,80}label: "Citizen Accounts"/.test(read('src/components/Layout/Sidebar.jsx')), 'it is under Registration')

console.log(`citizenAccounts: ${n} checks passed`)
