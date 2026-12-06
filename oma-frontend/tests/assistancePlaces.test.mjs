// Distribution Places: the Distribution Place box of the distribution forms is a dropdown of the Assistance Settings list, ending with Other
// (a place typed by hand joins the list when the distribution is saved), and Assistance Settings has a card to keep the list. No screen, no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const flow = await import(here('src/pages/AssistanceManagement/distributeFlow.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }
const today = '2030-01-01'
const filled = (over) => ({ ...flow.makeAssistanceForm(today), assistance_type: 'Cash Assistance', cash_amount: '500', source_agencies: ['DA'], distribution_time: '09:00', distribution_place: 'Barangay Hall', ...over })

eq(flow.makeAssistanceForm(today).place_other_on, false, 'a new form starts with the dropdown, not Other')
eq(flow.assistanceFormProblem(filled({}), { today }), '', 'a chosen place is fine')
eq(flow.assistanceFormProblem(filled({ distribution_place: '' }), { today }), 'Choose the place of the distribution.', 'nothing chosen')
eq(flow.assistanceFormProblem(filled({ distribution_place: '  ', place_other_on: true }), { today }), 'Type the place of the distribution.', 'Other with nothing typed')
eq(flow.assistanceFormProblem(filled({ distribution_place: 'Market Hall', place_other_on: true }), { today }), '', 'a typed place is fine')
eq(flow.assistanceFormProblem(filled({ distribution_place: 'P'.repeat(201), place_other_on: true }), { today }), 'The place can be at most 200 characters.', 'at most 200 characters, as a record holds')
eq(flow.peopleRequest(filled({ distribution_place: '  Market Hall ', place_other_on: true }), { idsKey: 'farmer_ids', ids: [1] }).distribution_place, 'Market Hall', 'the place goes out as the text')
eq('place_other_on' in flow.peopleRequest(filled({}), { idsKey: 'farmer_ids', ids: [1] }), false, 'the form-only flag is never sent')

const fields = read('src/pages/AssistanceManagement/AssistanceDetailsFields.jsx')
ok(fields.includes('useAssistancePlaces') && fields.includes('place_other_on') && fields.includes('ariaLabel="Distribution Place"'), 'the place is a dropdown of the list')
ok(read('src/pages/AssistanceManagement/DistributeAssistanceModal.jsx').includes('refreshAssistancePlaces()'), 'the list is loaded again after a save')
const hook = read('src/pages/AssistanceManagement/useAssistancePlaces.js')
ok(hook.includes("'/interventions/places/'") && hook.includes('refreshAssistancePlaces'), 'the list comes from the places address')
const card = read('src/pages/AssistanceManagement/AssistancePlacesCard.jsx')
ok(card.includes('Distribution Places') && card.includes('Add Place') && card.includes('api.post(\'/interventions/places/\'') && card.includes('api.delete(`/interventions/places/'), 'the card adds, renames and deletes places')
ok(read('src/pages/AssistanceManagement/AssistanceAgenciesPage.jsx').includes('<AssistancePlacesCard />'), 'the card is on Assistance Settings')
ok(read('src/pages/Help/helpContent.js').includes('Distribution Places'), 'Help explains the list')

console.log(`assistancePlaces: ${n} checks passed`)
