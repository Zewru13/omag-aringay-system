// "Other" in the Reports Signatories window's Saved signer dropdown: picking it empties the line for a signer typed by hand; when the window is
// closed, that signer is saved to the list (once per line) and appears in the dropdown next time. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { OTHER_SIGNER, isOtherSigner, newSignersToSave, pickSavedSigner, signerKey, signerRows } = await import(here('src/utils/signatories.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const LIST = [
  { id: 1, name: 'Ana Cruz', position: 'Municipal Agriculturist', role: 'noted', is_active: true },
  { id: 2, name: 'Ben Reyes', position: 'Agricultural Technologist', role: 'checked', is_active: true },
]
const USER = { full_name: 'Pat Admin', role: 'ADMIN' }

// ── picking Other
eq(OTHER_SIGNER, 'other', 'the value of the choice')
const picked = pickSavedSigner({}, 'noted', LIST, OTHER_SIGNER)
eq(picked, { noted: { name: '', position: '', other: true } }, 'Other empties the line and marks it as typed by hand')
ok(isOtherSigner(picked, 'noted') && !isOtherSigner(picked, 'checked') && !isOtherSigner({}, 'noted'), 'only that line is Other')
eq(signerRows(USER, picked).noted, { name: '', position: '' }, 'the boxes are empty, ready to type')
// typing keeps the mark
const typed = { noted: { ...picked.noted, name: 'Dina Lopez', position: 'Barangay Captain' } }
ok(isOtherSigner(typed, 'noted'), 'typing keeps the line Other')
eq(signerRows(USER, typed).noted, { name: 'Dina Lopez', position: 'Barangay Captain' }, 'and the boxes hold what was typed')
// choosing a saved signer, or none, ends Other
ok(!isOtherSigner(pickSavedSigner(typed, 'noted', LIST, '1'), 'noted'), 'a saved signer ends Other')
ok(!isOtherSigner(pickSavedSigner(typed, 'noted', LIST, ''), 'noted'), 'None ends Other')

// ── what is saved
eq(signerKey('  Dina   LOPEZ. '), signerKey('dina lopez'), 'capitals, spaces and punctuation do not make a new name')
eq(newSignersToSave(typed, signerRows(USER, typed), LIST), [{ role: 'noted', name: 'Dina Lopez', position: 'Barangay Captain' }], 'a typed Other signer is saved under its line')
eq(newSignersToSave(picked, signerRows(USER, picked), LIST), [], 'an empty Other line saves nothing')
eq(newSignersToSave({}, signerRows(USER, {}), LIST), [], 'a line that is not Other saves nothing, even with Prepared by filled in')
const repeat = { noted: { name: ' ana  CRUZ', position: 'Mayor', other: true } }
eq(newSignersToSave(repeat, signerRows(USER, repeat), LIST), [], 'a name already saved on that line is not saved twice')
const otherLine = { checked: { name: 'Ana Cruz', position: '', other: true } }
eq(newSignersToSave(otherLine, signerRows(USER, otherLine), LIST), [{ role: 'checked', name: 'Ana Cruz', position: '' }], 'the same person may sign on another line')
const two = { prepared: { name: 'Eli Tan', position: 'Aide', other: true }, approved: { name: 'Fe Go', position: '', other: true } }
eq(newSignersToSave(two, signerRows(USER, two), LIST).map((s) => s.role), ['prepared', 'approved'], 'several lines at once, in signing order')

// ── the screens
const hook = read('src/pages/Reports/useSignatories.js')
ok(hook.includes("api.post('/reports/signatories/'") && hook.includes('newSignersToSave('), 'the hook saves the typed Other signers')
const parts = read('src/pages/Reports/ReportParts.jsx')
ok(parts.includes('OTHER_SIGNER') && parts.includes('+ Add signer'), 'the dropdown ends with + Add signer')
ok(parts.includes('commitOthers') && parts.includes('saved for next time') , 'closing the window saves them and says so')

const help = read('src/pages/Help/helpContent.js')
ok(help.includes('choose + Add signer and type the name') && help.includes('saved for that line when you press Done'), 'Help explains Other and that it is saved')
ok(read('src/pages/Manual/manualScreens.js').includes('choose + Add signer and type the name and Position'), 'the manual explains Other')

console.log(`signatoriesOther: ${n} checks passed`)
