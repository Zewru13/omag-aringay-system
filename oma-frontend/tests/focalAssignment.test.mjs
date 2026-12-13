// What a Focal Person monitors: the barangay picker's rules (who already holds what, per sector), what the form asks for and sends, and the
// wiring of the windows. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { SECTOR_OPTIONS, takenBy, unsetHolders, assignmentToSave, matchingBarangays, barangaysText } = await import(here('src/pages/Users/focalBarangays.js').href)
const { validateUserForm } = await import(here('src/pages/Users/userForm.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(SECTOR_OPTIONS.map((o) => [o.value, o.label]), [['FARMERS', 'Farmers'], ['FISHERFOLK', 'Fisherfolk'], ['BOTH', 'Both Farmers and Fisherfolk']], 'the three choices')

const rows = [
  { name: 'Samara', farmers: 'Diana', fisherfolk: 'Grace', unset: [] },
  { name: 'Santa Lucia', farmers: 'Diana', fisherfolk: null, unset: ['Old'] },
  { name: 'Alaska', farmers: null, fisherfolk: null, unset: [] },
  { name: 'Basca', farmers: 'Eva', fisherfolk: 'Eva', unset: [] },
]
eq(takenBy(rows, 'Samara', 'FARMERS'), 'Diana', 'taken for farmers')
eq(takenBy(rows, 'Samara', 'FISHERFOLK'), 'Grace', 'taken for fisherfolk')
eq(takenBy(rows, 'Samara', 'BOTH'), 'Diana, Grace', 'both needs both places')
eq(takenBy(rows, 'Santa Lucia', 'FISHERFOLK'), '', 'the other sector is free')
eq(takenBy(rows, 'Santa Lucia', 'BOTH'), 'Diana', 'both is blocked by one')
eq(takenBy(rows, 'Basca', 'BOTH'), 'Eva', 'named once')
eq(takenBy(rows, 'Alaska', 'BOTH'), '', 'free')
eq(takenBy(rows, 'Samara', ''), '', 'nothing is taken before a sector is chosen')
eq(takenBy(null, 'Samara', 'FARMERS'), '', 'not loaded yet')
eq(unsetHolders(rows, 'Santa Lucia'), ['Old'], 'held by someone with no sector: a note, not a block')
eq(unsetHolders(null, 'Santa Lucia'), [], 'not loaded yet')

eq(matchingBarangays(['San Antonio', 'San Juan East', 'Santa Lucia'], 'juan san'), ['San Juan East'], 'search matches words in any order')
eq(matchingBarangays(['Alaska', 'Basca'], ''), ['Alaska', 'Basca'], 'nothing typed lists all, in order')

eq(assignmentToSave('EVALUATOR', ['Samara'], 'FARMERS'), { barangays: ['Samara'], monitoring_sector: 'FARMERS' }, 'a Focal Person')
eq(assignmentToSave('ADMIN', ['Samara'], 'FARMERS'), { barangays: [], monitoring_sector: '' }, 'an Admin has none')
eq(assignmentToSave('EVALUATOR', undefined, undefined), { barangays: [], monitoring_sector: '' }, 'an older draft')

eq(barangaysText({ role: 'EVALUATOR', monitoring_sector: 'FARMERS', barangays: ['Alaska', 'Dulao'] }), 'Farmers · Alaska, Dulao', 'the sector is shown')
eq(barangaysText({ role: 'EVALUATOR', monitoring_sector: 'BOTH', barangays: ['Alaska'] }), 'Farmers and Fisherfolk · Alaska', 'both, short')
eq(barangaysText({ role: 'EVALUATOR', monitoring_sector: '', barangays: ['Alaska'] }), 'Sector not set · Alaska', 'an older account')
eq(barangaysText({ role: 'ADMIN' }), '', 'nothing for an Admin')

const good = { role: 'EVALUATOR', lastName: 'Cruz', firstName: 'Ana', email: 'ana@example.com', contact: '', barangays: ['Alaska'], sector: 'FARMERS' }
eq(validateUserForm(good), {}, 'complete')
eq(validateUserForm({ ...good, barangays: [], sector: '' }), { barangays: 'Choose at least one barangay.', sector: 'Choose Farmers, Fisherfolk or Both.' }, 'both are required')
eq(validateUserForm({ ...good, barangays: undefined, sector: undefined }).sector, 'Choose Farmers, Fisherfolk or Both.', 'an older draft')
eq(validateUserForm({ ...good, barangays: [], sector: '', isActive: false }), {}, 'deactivating asks for nothing')
eq(validateUserForm({ ...good, role: 'ADMIN', barangays: [], sector: '' }), {}, 'an Admin needs neither')

const picker = read('src/pages/Users/BarangayPicker.jsx')
for (const piece of ['/accounts/focal-assignments/', 'takenBy', 'unsetHolders', 'matchingBarangays', 'Assigned to', 'sector not set', 'aria-expanded']) {
  ok(picker.includes(piece), `the picker has ${piece}`)
}
ok(/const toggleOpen[\s\S]{0,200}load\(\)/.test(picker), 'who holds what is asked again each time the list is opened')
const form = read('src/pages/Users/UserFormSections.jsx')
ok(form.includes('Monitoring Assignment') && form.includes('SECTOR_OPTIONS') && form.includes('<BarangayPicker'), 'the form asks for the sector and the barangays')
ok(form.indexOf('Monitoring Assignment') < form.indexOf('<BarangayPicker'), 'the sector comes first')
for (const file of ['CreateUserModal.jsx', 'EditUserModal.jsx']) {
  ok(read(`src/pages/Users/${file}`).includes('assignmentToSave('), `${file} sends them`)
}
const edit = read('src/pages/Users/EditUserModal.jsx')
ok(edit.includes('is_waiting') && edit.includes('email_sent'), 'Edit handles an account still waiting to activate')
const page = read('src/pages/Users/UserManagementPage.jsx')
ok(page.includes('u.is_waiting') && page.includes('u.is_switched_off') && page.includes('without_sector') && page.includes('shared') && page.includes('toSettle.waiting'), 'the list offers Edit for waiting accounts and says what to settle')

console.log(`focalAssignment: ${n} checks passed`)
