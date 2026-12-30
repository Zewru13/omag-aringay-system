import assert from 'node:assert/strict'
import fs from 'node:fs'

// One profile for farmer, fisherfolk and organization accounts: one plain table, one Edit for everything they may change, once every 30 days.
const { profileRows, profileHeader, editFields, draftOf, changedDetails, editProblems, nextEditText, serverProblems } = await import(new URL('../src/pages/Account/profileFields.js', import.meta.url).href)
let n = 0
const eq = (a, e, label) => { assert.deepEqual(a, e, `${label}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(e)}`); n++ }
const ok = (v, label) => { assert.ok(v, label); n++ }
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const brief = (rows) => rows.map((r) => [r.label, r.value])

// ── the table
const farmer = {
  first_name: 'Lourdes', middle_name: '', last_name: 'Villanueva', label: 'Lourdes Villanueva', barangay: 'Santa Cecilia', contact_number: '',
  rsbsa_number: 'DEMO-0010', birthdate: '1995-10-10', civil_status: 'Widowed', highest_education: 'Unspecified', is_pwd: true, is_4ps_beneficiary: false,
  organization_names: ['Santa Cecilia Progressive Farmers'],
}
eq(brief(profileRows('farmer', farmer)), [
  ['Barangay', 'Santa Cecilia'], ['Contact number', null], ['RSBSA number', 'DEMO-0010'], ['Date of birth', 'Oct 10, 1995'], ['Civil status', 'Widowed'],
  ['Organization', 'Santa Cecilia Progressive Farmers'], ['Also listed as', 'PWD'],
], 'a farmer: the name is only in the header; "Unspecified" education is left out, a blank contact number stays')
eq(profileRows('farmer', { ...farmer, organization_names: [] }).find((r) => r.label === 'Organization').value, 'Not a member of any organization', 'no organization says so')
const fisher = { ...farmer, fishr_number: 'FR-77', fisherfolk_type: 'Fish farmer', is_pwd: false, is_4ps_beneficiary: true, organization_names: [] }
eq(profileRows('fisherfolk', fisher).map((r) => r.label), ['Barangay', 'Contact number', 'RSBSA number', 'FishR number', 'Type', 'Date of birth', 'Civil status', 'Organization', 'Also listed as'], 'a fisherfolk also sees the FishR number and type')
const org = {
  name: 'Alaska Growers', label: 'Alaska Growers', barangay: 'Alaska', street_address: '', email_address: 'a@b.test', contact_person: 'Ana', contact_number: '09171234567',
  registration_number: 'REG-1', registration_agency: 'CDA', date_organized: '2018-10-13', date_registered: null,
}
eq(brief(profileRows('orgFarm', org)), [
  ['Barangay', 'Alaska'], ['Street address', null], ['Email address', 'a@b.test'], ['Contact person', 'Ana'], ['Contact number', '09171234567'],
  ['Registration number', 'REG-1'], ['Registration agency', 'CDA — Cooperative Development Authority'], ['Date organized', 'Oct 13, 2018'],
], 'an organization: empty registration dates are left out')
eq(profileRows('farmer', null), [], 'no record, no rows')
eq(profileHeader('farmer', farmer), { name: 'Lourdes Villanueva', kind: 'Farmer' }, 'the header of a farmer')
eq(profileHeader('orgFish', org), { name: 'Alaska Growers', kind: 'Fisherfolk organization' }, 'the header of an organization')

// ── what may be edited
eq(editFields('farmer').map((f) => f.field), ['first_name', 'middle_name', 'last_name', 'barangay', 'contact_number'], 'a farmer')
eq(editFields('fisherfolk'), editFields('farmer'), 'a fisherfolk: the same')
eq(editFields('orgFish').map((f) => f.field), ['name', 'barangay', 'street_address', 'email_address', 'contact_person', 'contact_number'], 'an organization')
eq(editFields('orgFarm').filter((f) => !f.required).map((f) => f.field), ['street_address'], 'only the street address of an organization may be empty')
eq(editFields('farmer').filter((f) => !f.required).map((f) => f.field), ['middle_name', 'contact_number'], 'a person: the middle name and the contact number')

// ── what is sent: only what changed
const start = draftOf('farmer', farmer)
eq(start, { first_name: 'Lourdes', middle_name: '', last_name: 'Villanueva', barangay: 'Santa Cecilia', contact_number: '' }, 'the form starts with the record')
eq(changedDetails(start, { ...start, first_name: ' Lourdes ' }), {}, 'spaces around a value are no change')
eq(changedDetails(start, { ...start, middle_name: ' Cruz ', barangay: 'Alaska' }), { middle_name: 'Cruz', barangay: 'Alaska' }, 'only the changed ones, trimmed')
eq(changedDetails(start, { ...start, last_name: '' }), { last_name: '' }, 'clearing is a change')
eq(draftOf('orgFarm', { ...org, name: undefined }).name, 'Alaska Growers', 'an organization known only by its label')

eq(editProblems('farmer', { last_name: '' }, ''), { last_name: 'This cannot be empty.' }, 'a required detail')
eq(editProblems('farmer', { middle_name: '', contact_number: '' }, ''), {}, 'optional ones may be cleared')
ok(editProblems('farmer', { contact_number: '0917' }, '').contact_number, 'a contact number that is not complete')
ok(editProblems('orgFarm', { contact_number: '' }, '').contact_number, 'an organization keeps a contact number')
ok(editProblems('orgFarm', { email_address: 'nope' }, 'pw').email_address, 'a malformed email')
eq(Object.keys(editProblems('orgFarm', { email_address: 'c@d.test' }, '')), ['current_password'], 'the email is how they sign in: it needs the password')
eq(editProblems('orgFarm', { email_address: 'c@d.test' }, 'pw'), {}, 'with the password')
eq(editProblems('orgFarm', { street_address: 'Purok 2' }, ''), {}, 'other details need no password')

// ── once every 30 days
eq(nextEditText({ can_edit: true, next_edit_date: null }), '', 'may edit now')
eq(nextEditText({ can_edit: false, next_edit_date: '2027-01-29' }), 'You can edit again on Jan 29, 2027', 'the next day, in words')
eq(nextEditText(null), '', 'not known yet')
eq(serverProblems({ response: { data: { barangay: ['Choose a barangay of Aringay.'], detail: 'x' } } }), { fields: { barangay: 'Choose a barangay of Aringay.' }, general: 'x' }, "the server's answer, by detail")
ok(serverProblems({}).general.includes('Try again'), 'no answer at all')
eq(serverProblems({ response: { data: '<html>' } }).fields, {}, 'an answer that is not data')
ok(!serverProblems({ response: { data: '<html>' } }).general.includes('<'), 'is never shown')

// ── the screen
const page = read('../src/pages/Account/AccountProfilePage.jsx')
for (const piece of ['/profile/edit/', '/accounts/change-password/', '/accounts/me/', 'PasswordRequirementChecklist', 'Edit profile', 'Log out', 'Change password', 'shared organization account', '30 days', 'min-h-[44px]']) {
  ok(page.includes(piece), `the profile holds ${piece}`)
}
for (const gone of ['change-requests', 'contact-number/', 'Request change', 'Waiting for approval', 'Borrow equipment', 'max-w-3xl space-y']) ok(!page.includes(gone), `no more ${gone}`)
ok(read('../src/pages/Citizen/OwnAccountPages.jsx').includes('<AccountProfilePage />'), '/my-profile shows the one profile for every account')
ok(!/\/profile\/image\//.test(page) && page.includes('avatarKeyForUser(user)'), 'no photo or logo upload: the avatar of the kind of account')
ok(!/request change|approve it|waiting for approval/i.test(read('../src/pages/Account/helpAnswers.js')), 'Help no longer speaks of requests')
console.log(`ok - ${n} assertions`)
