// "Other" in the distribution form: an assistance type typed by hand and a type of item typed by hand (equipment, seed, fertilizer, training,
// feed, fishing gear, fingerlings) are sent as the typed names, flagged so the server accepts and later saves them to Assistance Settings.
// No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { OTHER_ITEM, buildTypeConditionalPayload, itemKeyFor, itemValue } = await import(here('src/pages/AssistanceManagement/assistanceFieldHelpers.js').href)
const flow = await import(here('src/pages/AssistanceManagement/distributeFlow.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }
const today = '2030-01-01'
const filled = (over) => ({ ...flow.makeAssistanceForm(today), source_agencies: ['DA'], distribution_time: '09:00', distribution_place: 'Hall', quantity_amount: '2', quantity_unit: 'kg', ...over })

// ── which field each assistance type fills
eq([itemKeyFor('Equipment'), itemKeyFor('Seeds'), itemKeyFor('Fertilizer'), itemKeyFor('Training')], ['equipment_type', 'seed_type', 'fertilizer_type', 'training_type'], 'crop types')
eq([itemKeyFor('Feed'), itemKeyFor('Fishing Gear'), itemKeyFor('Fingerlings/Seeds'), itemKeyFor('Cash Assistance')], ['item_type', 'item_type', 'item_type', ''], 'fisheries types, and one that asks for none')

// ── a type of item typed under Other is sent as that name
const other = filled({ assistance_type: 'Equipment', equipment_type: OTHER_ITEM, item_other: '  Zed Tractor ' })
eq(itemValue(other, 'equipment_type'), 'Zed Tractor', 'the typed name, tidied')
eq(buildTypeConditionalPayload('Equipment', other).equipment_type, 'Zed Tractor', 'it goes out in the type of equipment')
eq(buildTypeConditionalPayload('Equipment', { ...other, equipment_type: 'Dryer' }).equipment_type, 'Dryer', 'a listed one goes out as it is')
eq(buildTypeConditionalPayload('Seeds', other).equipment_type, '', 'and nothing stale for another type')
eq(flow.peopleRequest(filled({ assistance_type: 'Fishing Gear', item_type: OTHER_ITEM, item_other: 'Gill Net' }), { idsKey: 'fisherfolk_ids', ids: [1], allowSeedFertilizer: false }).item_type, 'Gill Net', 'fisheries: the fishing gear typed')

// ── what is asked before review
eq(flow.assistanceFormProblem(other, { today }), '', 'a typed name is fine')
eq(flow.assistanceFormProblem({ ...other, item_other: '  ' }, { today }), 'Type the type of equipment, or choose one from the list.', 'Other with nothing typed is asked for')
eq(flow.assistanceFormProblem(filled({ assistance_type: 'Training', training_duration_days: '2', training_type: OTHER_ITEM, item_other: '' }), { today }), 'Type the type of training, or choose one from the list.', 'also for training')
eq(flow.assistanceFormProblem(filled({ assistance_type: 'Training', training_duration_days: '2', training_type: OTHER_ITEM, item_other: 'Organic' }), { today }), '', 'training typed by hand is fine')

// ── a new type of assistance
const type = filled({ assistance_type: 'Other', assistance_type_other: 'Pesticide Spray' })
eq(flow.assistanceFormProblem(type, { today }), '', 'a typed type is fine')
eq(flow.assistanceFormProblem({ ...type, assistance_type_other: 'X'.repeat(31) }, { today }), 'The assistance type can be at most 30 characters.', 'at most 30 characters, as a record holds')
const body = flow.peopleRequest(type, { idsKey: 'farmer_ids', ids: [1] })
eq([body.assistance_type, body.new_assistance_type], ['Pesticide Spray', true], 'a typed type is sent flagged as new')
eq('new_assistance_type' in flow.peopleRequest(filled({ assistance_type: 'Seeds' }), { idsKey: 'farmer_ids', ids: [1] }), false, 'a listed type carries no flag')
eq(flow.organizationRequest(type).new_assistance_type, true, 'the organization request too')
// changing the type clears what belonged to the old one
const changed = flow.withAssistanceType({ ...other, item_type: 'x', item_other: 'Zed' }, 'Feed')
eq([changed.equipment_type, changed.item_type, changed.item_other], ['', '', ''], 'nothing stale is kept')

// ── the screens
const fields = read('src/pages/AssistanceManagement/sharedAssistanceFields.jsx')
ok(fields.includes('addLabelOf(thing)') && fields.includes('OTHER_ITEM'), 'the item dropdowns end with + Add')
ok(read('src/pages/AssistanceManagement/AssistanceDetailsFields.jsx').includes('allowOther'), 'the distribution form asks for it')
ok(!read('src/pages/AssistanceManagement/AssistanceEditSections.jsx').includes('allowOther'), 'the edit windows keep their plain lists')
ok(read('src/pages/AssistanceManagement/DistributeAssistanceModal.jsx').includes('refreshAssistanceChoices()'), 'the lists are loaded again after a save')

console.log(`assistanceOther: ${n} checks passed`)
