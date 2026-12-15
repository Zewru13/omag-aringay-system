// Add Cooperative is a window with four steps: Details, Equipment, Members, Review and Save. These check its rules, with no screen and no
// network, and how the window is put together.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { CREATE_STEPS, stepProblem, firstStepProblem, serverRefusal, reviewDetails, reviewEquipment, reviewMembers } =
  await import(here('src/pages/Organizations/organizationWizard.js').href)
const { EMPTY_ORGANIZATION } = await import(here('src/pages/Organizations/organizationForm.js').href)
const { makeEquipmentLine } = await import(here('src/pages/Organizations/registrationEquipment.js').href)
const { makeMemberLine } = await import(here('src/pages/Organizations/registrationMembers.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }
const TODAY = '2026-10-31'

const FORM = {
  name: 'Alaska Farmers', barangay: 'Alaska', street_address: '', date_organized: '2010-05-01', date_registered: '2011-02-03',
  registration_number: 'CN201026622', registration_agency: 'CDA', email_address: 'alaska@example.test', contact_person: 'Juan Dela Cruz', contact_number: '09171234567',
}
const tractor = (over = {}) => ({ ...makeEquipmentLine(1), equipment_name: 'Hand Tractor', ...over })
const ana = (over = {}) => ({ ...makeMemberLine({ id: 4, full_name: 'Ana Cruz', rsbsa_number: 'R4' }, 1), ...over })
const work = (over = {}) => ({ form: FORM, equipment: [], members: [], ...over })

// ── the four steps
eq(CREATE_STEPS.map((s) => s.label), ['Details', 'Equipment', 'Members', 'Review and Save'], 'the four steps, in order')
eq(CREATE_STEPS.map((s) => s.key), ['details', 'equipment', 'members', 'review'], 'their keys')

// ── each step stops only its own problem
const blank = stepProblem('details', work({ form: EMPTY_ORGANIZATION }), TODAY)
eq([blank.message, blank.fields.name, blank.fields.email_address], ['Please fill in all required fields.', 'Required', 'Required'], 'an empty form is marked field by field')
eq(stepProblem('details', work(), TODAY), null, 'complete details pass')
eq(stepProblem('details', work({ equipment: [tractor({ equipment_name: '' })] }), TODAY), null, 'equipment does not stop the details')
eq(stepProblem('equipment', work(), TODAY), null, 'no equipment is fine')
eq(stepProblem('equipment', work({ equipment: [tractor({ equipment_name: '' })] }), TODAY), { message: 'Equipment 1: choose the equipment.' }, 'a bad equipment line is named')
eq(stepProblem('members', work(), TODAY), null, 'no members is fine')
eq(stepProblem('members', work({ members: [ana({ date_joined: '2026-11-05' })] }), TODAY), { message: 'Member 1 (Ana Cruz): the date joined cannot be in the future.' }, 'a bad member line is named')
eq(stepProblem('members', { form: FORM, equipment: [] }, TODAY), null, 'a draft with no members list')
eq(stepProblem('review', work(), TODAY), null, 'the review has nothing of its own')

// ── before saving: the first step that still has something to fix
eq(firstStepProblem(work(), TODAY), null, 'nothing to fix')
eq(firstStepProblem(work({ form: { ...FORM, name: '' }, equipment: [tractor({ quantity: '0' })] }), TODAY).step, 'details', 'details come first')
eq(firstStepProblem(work({ equipment: [tractor({ quantity: '0' })], members: [ana({ position: '' })] }), TODAY).step, 'equipment', 'then equipment')
eq(firstStepProblem(work({ members: [ana({ position: '' })] }), TODAY), { step: 'members', message: 'Member 1 (Ana Cruz): choose the position.' }, 'then members')

// ── what the server refused, and where it is fixed
eq(serverRefusal({ name: ['An organization with this name already exists.'] }),
  { step: 'details', message: 'An organization with this name already exists.', fields: { name: 'An organization with this name already exists.' } }, 'a taken name is marked on Details')
eq(serverRefusal({ registration_number: ['Already used.'], date_registered: ['Too early.'] }).fields, { registration_number: 'Already used.', date_registered: 'Too early.' }, 'every refused field is marked')
eq(serverRefusal({ detail: 'You cannot do that.' }), { step: 'details', message: 'You cannot do that.', fields: {} }, 'a plain refusal')
eq(serverRefusal({ new_equipment: [{ quantity: ['Must be at least 1.'] }] }), { step: 'equipment', message: 'Equipment 1: Must be at least 1.', fields: {} }, 'a refused equipment line goes to Equipment')
eq(serverRefusal(undefined), { step: 'details', message: 'Unable to create organization.', fields: {} }, 'nothing said')
eq(serverRefusal('<html>'), { step: 'details', message: 'Unable to create organization.', fields: {} }, 'a page instead of an answer')

// ── the review
const rows = Object.fromEntries(reviewDetails(FORM, [{ value: 'CDA', label: 'CDA - Cooperative Development Authority' }]))
eq([rows['Organization Name'], rows.Barangay, rows['Street Address'], rows['Registration Agency']],
  ['Alaska Farmers', 'Alaska', '—', 'CDA - Cooperative Development Authority'], 'every detail, a blank one as a dash')
eq([rows['Date Organized'], rows['Date Registered'], rows['Contact Number']], ['May 1, 2010', 'Feb 3, 2011', '09171234567'], 'dates read as words')
eq(Object.keys(rows).length, 10, 'all ten fields of the form')
eq(reviewEquipment([tractor({ quantity: '2' }), tractor({ equipment_name: 'Other', equipment_name_other: ' Drone ', acquisition_date: '2026-01-05', remarks: ' new ' })]),
  ['Hand Tractor · Qty 2', 'Drone · Qty 1 · acquired Jan 5, 2026 · new'], 'each piece of equipment on a line')
eq(reviewMembers([ana(), ana({ _uid: 2, position: 'Secretary', date_joined: '2020-02-02' })], '2011-02-03', TODAY),
  [{ key: 1, name: 'Ana Cruz', rsbsa: 'R4', position: 'Member', joined: 'Feb 3, 2011' }, { key: 2, name: 'Ana Cruz', rsbsa: 'R4', position: 'Secretary', joined: 'Feb 2, 2020' }],
  'each member with the date that will be saved')

// ── the window
const create = read('src/pages/Organizations/CreateOrganizationModal.jsx')
for (const piece of ['<StepIndicator', '<CooperativeReviewStep', 'Next: Equipment', 'Next: Members', 'Next: Review and Save', 'firstStepProblem(', 'serverRefusal(']) {
  ok(create.includes(piece), `the window has ${piece}`)
}
ok(!create.includes('ConfirmDialog'), 'the review step is the confirmation')
ok(create.includes('useDraftState(`create-organization:${assocType}`'), 'the draft keeps its name, so an older draft still opens')
for (const key of ['next-details', 'next-equipment', 'next-members']) ok(create.includes(`nextButton('${key}'`), `the ${key} button is its own element`)
ok(create.includes('<Button key={key} type="submit"') && create.includes('<Button key="save"') && create.includes('<Button key="back"'), 'every footer button has its own key')
ok(/step === 'review' &&\s*\(?\s*<Button key="save" type="button"/.test(create), 'saving is a plain button on the review step: Enter in a box can never save')
ok(!read('src/pages/Organizations/EditOrganizationModal.jsx').includes('StepIndicator'), 'Edit Organization is not a wizard')
const review = read('src/pages/Organizations/CooperativeReviewStep.jsx')
ok(['Import Members', 'Import Equipment', 'Officers'].every((w) => review.includes(w)), 'the review says what happens to attached files, and when officers are assigned')

console.log(`organizationWizard: ${n} checks passed`)
