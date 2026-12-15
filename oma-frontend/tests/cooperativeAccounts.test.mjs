// Cooperatives > Cooperative Accounts: which cooperatives already have an activated account. The small rules, the menu, the address and the
// wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { cooperativePath } = await import(here('src/pages/Users/cooperativeAccounts.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq([cooperativePath({ record_type: 'FARMERS_ORG', record_id: 3 }), cooperativePath({ record_type: 'FISHERFOLK_ORG', record_id: 5 })],
  ['/organizations/farmers/3', '/organizations/fisherfolk/5'], 'a row opens the organization')

const page = read('src/pages/Users/CooperativeAccountsPage.jsx')
for (const piece of ['/accounts/cooperative-accounts/?', 'Organization Accounts', 'Farmers', 'Fisherfolk', 'Registration no.', 'Barangay', 'Sign-in email', 'useBarangayChoices', 'NumberedPages', 'cooperativePath', 'statusOf', 'whenText']) {
  ok(page.includes(piece), `the page has ${piece}`)
}
const app = read('src/App.jsx')
ok(/path="\/cooperative-accounts"[\s\S]{0,200}allowedRoles=\{\["ADMIN", "EVALUATOR"\]\}/.test(app), 'the address is for the Admin and the Focal Person')
ok(/key: "organization-management",[\s\S]{0,600}to: "\/cooperative-accounts"[\s\S]{0,80}label: "Organization Accounts"/.test(read('src/components/Layout/Sidebar.jsx')),
  'it is under Organizations (the phone menu is built from the same groups)')

console.log(`cooperativeAccounts: ${n} checks passed`)
