// Part 1 of the Focal Person barangay limit: the Admin ticks a Focal Person's barangays in User Management. The small rules and the wiring.
// No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { barangaysText, barangaysToSave, toggleBarangay } = await import(here('src/pages/Users/focalBarangays.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(toggleBarangay(['Dulao'], 'Alaska'), ['Alaska', 'Dulao'], 'ticking keeps the list\'s order')
eq(toggleBarangay(['Alaska', 'Dulao'], 'Alaska'), ['Dulao'], 'unticking removes it')
eq(toggleBarangay(undefined, 'Samara'), ['Samara'], 'an older draft with none')
eq(barangaysToSave('EVALUATOR', ['Samara']), ['Samara'], 'a Focal Person keeps theirs')
eq(barangaysToSave('ADMIN', ['Samara']), [], 'an Admin has none')
eq(barangaysText({ role: 'EVALUATOR', barangays: ['Alaska', 'Dulao'] }), 'Alaska, Dulao', 'shown under the name')
eq(barangaysText({ role: 'EVALUATOR', barangays: [] }), 'No barangay assigned', 'a Focal Person with none says so')
eq([barangaysText({ role: 'ADMIN', barangays: [] }), barangaysText({ role: 'CITIZEN' })], ['', ''], 'nothing for other accounts')

const form = read('src/pages/Users/UserFormSections.jsx')
ok(form.includes("values.role === 'EVALUATOR'") && form.includes('ARINGAY_BARANGAYS') && form.includes('toggleBarangay'), 'the form offers the barangays to a Focal Person')
for (const file of ['src/pages/Users/CreateUserModal.jsx', 'src/pages/Users/EditUserModal.jsx']) {
  ok(read(file).includes('barangaysToSave('), `${file} sends them`)
}
ok(read('src/pages/Users/UserManagementPage.jsx').includes('barangaysText('), 'User Management shows them')

console.log(`focalBarangays: ${n} checks passed`)
