// Register Farmer / Register Fisherfolk: more than one organization, one of them Main, and "+ Add organization" without leaving the form.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replace(/\r\n/g, '\n')
const { addOrganization, removeOrganization, makeMain, chosenIds } = await import(here('src/pages/Organizations/organizationChoice.js').href)
const { EMPTY_FARMER, changeFarmer, farmerPayload } = await import(here('src/pages/Farmers/farmerForm.js').href)
const { EMPTY_FISHERFOLK, changeFisherfolk, fisherfolkPayload } = await import(here('src/pages/Fisherfolk/fisherfolkForm.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const none = { main: null, others: [] }
eq(addOrganization(none, 4), { main: 4, others: [] }, 'the first organization chosen is the main one')
eq(addOrganization({ main: 4, others: [] }, 7), { main: 4, others: [7] }, 'the next one is added beside it')
eq(addOrganization({ main: 4, others: [7] }, 7), { main: 4, others: [7] }, 'the same one is not added twice')
eq(addOrganization({ main: 4, others: [] }, 4), { main: 4, others: [] }, 'nor is the main one')
eq(addOrganization({ main: null, others: undefined }, 4), { main: 4, others: [] }, 'a draft kept before there were others')
eq(removeOrganization({ main: 4, others: [7, 9] }, 7), { main: 4, others: [9] }, 'removing another one')
eq(removeOrganization({ main: 4, others: [7, 9] }, 4), { main: 7, others: [9] }, 'removing the main one passes Main to the next')
eq(removeOrganization({ main: 4, others: [] }, 4), none, 'removing the only one leaves none')
eq(makeMain({ main: 4, others: [7, 9] }, 9), { main: 9, others: [4, 7] }, 'choosing another main one keeps the rest')
eq(chosenIds({ main: 4, others: [7] }), [4, 7], 'the main one is listed first')
eq(chosenIds(none), [], 'none chosen')

for (const [name, empty, change, payload, key] of [
  ['farmer', EMPTY_FARMER, changeFarmer, farmerPayload, 'farmers_organization'],
  ['fisherfolk', EMPTY_FISHERFOLK, changeFisherfolk, fisherfolkPayload, 'fisherfolk_organization'],
]) {
  eq(empty.other_organizations, [], `${name}: a new form has no other organizations`)
  const next = change(empty, 'organization_choice', { main: 3, others: [5] }).form
  eq([next[key], next.other_organizations], [3, [5]], `${name}: both are set in one change`)
  ok(!('organization_choice' in next), `${name}: the choice is not kept as a field of its own`)
  const sent = payload(next)
  eq([sent[key], sent.other_organizations], [3, [5]], `${name}: registering sends the main one and the others`)
  const edited = payload(next, { isEdit: true })
  ok(!(key in edited) && !('other_organizations' in edited), `${name}: editing sends neither: membership is kept on the organization pages`)
}

const picker = read('src/pages/Organizations/RegistrationOrganizations.jsx')
ok(picker.includes('+ Add organization') && picker.includes('onAction'), 'the list ends with + Add organization')
for (const file of ['src/pages/Farmers/FarmerFormSections.jsx', 'src/pages/Fisherfolk/FisherfolkFormSections.jsx']) {
  ok(read(file).includes('<RegistrationOrganizations'), `${file} uses the shared picker`)
}
for (const [file, kind] of [['src/pages/Farmers/AddFarmerModal.jsx', 'farmers'], ['src/pages/Fisherfolk/AddFisherfolkModal.jsx', 'fisherfolk']]) {
  const code = read(file)
  ok(code.includes(`<CreateOrganizationModal type="${kind}" noImports`), `${file} opens Add organization over the form`)
  // Beside the registration window, not inside its form: a save in the new window must not submit the registration.
  ok(code.indexOf('<CreateOrganizationModal') > code.indexOf('</ModalShell>'), `${file}: the second window is outside the first`)
}
ok(read('src/components/UI/SearchSelect.jsx').includes('actionLabel'), 'the search box can end with an action row')

console.log(`ok - ${n} assertions`)
