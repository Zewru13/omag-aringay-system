// Part 1 of the Focal Person barangay limit: the Admin ticks a Focal Person's barangays in User Management. The small rules and the wiring.
// No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { barangaysText, toggleBarangay } = await import(here('src/pages/Users/focalBarangays.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(toggleBarangay(['Dulao'], 'Alaska'), ['Alaska', 'Dulao'], 'ticking keeps the list\'s order')
eq(toggleBarangay(['Alaska', 'Dulao'], 'Alaska'), ['Dulao'], 'unticking removes it')
eq(toggleBarangay(undefined, 'Samara'), ['Samara'], 'an older draft with none')
eq(barangaysText({ role: 'EVALUATOR', barangays: ['Alaska', 'Dulao'] }), 'Sector not set · Alaska, Dulao', 'shown under the name')
eq(barangaysText({ role: 'EVALUATOR', barangays: [] }), 'Sector not set · No barangay assigned', 'a Focal Person with none says so')
eq([barangaysText({ role: 'ADMIN', barangays: [] }), barangaysText({ role: 'CITIZEN' })], ['', ''], 'nothing for other accounts')

const picker = read('src/pages/Users/BarangayPicker.jsx')
ok(read('src/pages/Users/UserFormSections.jsx').includes("values.role === 'EVALUATOR'") && picker.includes('ARINGAY_BARANGAYS') && picker.includes('toggleBarangay'),
  'the form offers the barangays to a Focal Person')
ok(read('src/pages/Users/UserManagementPage.jsx').includes('barangaysText('), 'User Management shows them')

console.log(`focalBarangays: ${n} checks passed`)
