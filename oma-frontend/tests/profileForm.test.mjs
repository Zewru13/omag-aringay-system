// The Edit Profile window is a table form like every other window; the profile page's details are one plain table.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replaceAll(String.fromCharCode(13), '')
let n = 0
const ok = (value, label) => { assert.ok(value, label); n++ }

const src = read('src/pages/Profile/ProfilePage.jsx')
ok(src.includes('FormTable.jsx'), 'uses the shared table form')
ok(/<FormSection/.test(src), 'the edit window is made of titled sections')
ok(/<dl/.test(src), 'the account details are one plain table')
ok(!src.includes('FormLabel'), 'no stacked labels')
ok(!/<button\s+type="submit"/.test(src), 'the save button is the shared Button')
ok(!src.includes('const CARD'), 'no hand-made card styles')
ok(src.includes("from '../../utils/dateFormat.js'") || src.includes('from "../../utils/dateFormat.js"'), 'dates use the shared format')
ok(!src.includes('Intl.DateTimeFormat'), 'no private date format')
for (const label of ['Full Name', 'Email Address', 'Username', 'New Password', 'Confirm New Password', 'Current Password']) ok(src.includes(label), `${label} is still asked for`)

// The Edit Profile window holds everything the profile shows. A Focal Person reads their barangays there but cannot change them.
const edit = src.split('{isEditOpen')[1] || ''
for (const label of ['Contact Number', 'Role', 'Assigned Barangays', 'Date Joined']) ok(edit.includes(`label="${label}"`), `${label} is in the edit window`)
ok(/<PhoneInput/.test(edit), 'the contact number can be changed')
ok(src.includes('changedFields.contact_number = form.contact_number'), 'a new contact number is saved')
ok(src.includes('data?.contact_number?.[0]'), 'and a refused one says why')
ok(!/type="checkbox"/.test(edit) && !/changedFields\.barangays|barangays: form/.test(src), 'barangays are only shown: the Admin assigns them')
ok(edit.includes('Only the Admin can change these.'), 'and the window says so')

console.log(`profileForm: ${n} checks passed`)
