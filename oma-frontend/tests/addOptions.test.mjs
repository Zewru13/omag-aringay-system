// The "+ Add ..." choice at the end of the crop, variety, assistance type and machinery lists: who gets it, what the small windows
// send, and what stops them.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ADD_NEW, canAddOptions, cropPayload, cropProblem, equipmentPayload, lastChoice, nameProblem, varietyPayload,
} from '../src/utils/addOptions.js'

let n = 0
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n += 1 }

eq(canAddOptions('ADMIN'), true)
eq(canAddOptions('EVALUATOR'), true)
eq(canAddOptions('CITIZEN'), false, 'farmer, fisherfolk and cooperative accounts only pick')

// The list ends with Add when the box can add, and with Other (type it yourself) when it cannot.
eq(lastChoice({ onAdd: () => {}, addLabel: '+ Add variety', otherLabel: 'Other' }), { value: ADD_NEW, label: '+ Add variety' })
eq(lastChoice({ onAdd: null, addLabel: '+ Add variety', otherLabel: 'Other' }), { value: 'Other', label: 'Other' })

eq(nameProblem('  ', [], 'variety'), 'Enter the variety name.')
eq(nameProblem('nsic  rc222', ['NSIC Rc222'], 'variety'), "A variety named 'NSIC Rc222' already exists. Pick it from the list.")
eq(nameProblem('x'.repeat(101), [], 'machinery'), 'The name can be at most 100 characters.')
eq(nameProblem('Rc 480', ['NSIC Rc222'], 'variety'), '')

const crop = { name: '  Ube  ', days_to_harvest: '240', planting_type: 'Seed', yield_per_ha_kg: '' }
eq(cropProblem(crop, []), '')
eq(cropProblem({ ...crop, name: '' }, []), 'Enter the crop name.')
eq(cropProblem({ ...crop, days_to_harvest: '' }, []), 'Enter the days to harvest, at least 1.')
eq(cropProblem({ ...crop, days_to_harvest: '0' }, []), 'Enter the days to harvest, at least 1.')
eq(cropProblem(crop, ['ube']), "A crop named 'ube' already exists. Pick it from the list.")
eq(cropPayload(crop), {
  name: 'Ube', days_to_harvest: 240, yield_per_ha_kg: null, category: null, subcategory: null, planting_type: 'Seed', is_active: true,
})
eq(cropPayload({ ...crop, yield_per_ha_kg: '4500' }).yield_per_ha_kg, '4500')

eq(varietyPayload({ name: ' Rc  480 ', days_to_harvest: '' }, '7'), { name: 'Rc 480', crop_type: 7, is_active: true, days_to_harvest: null })
eq(varietyPayload({ name: 'Rc 480', days_to_harvest: '110' }, 7).days_to_harvest, 110)

eq(equipmentPayload('crop', '  Rice   Thresher '), { domain: 'crop', kind: 'equipment', name: 'Rice Thresher' })

// Every crop, variety, assistance type, machinery and species box of the forms offers the add window.
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
for (const [file, label] of [
  ['pages/Monitoring/CropRecordsTable.jsx', '+ Add crop'],
  ['pages/Monitoring/CropRecordsTable.jsx', '+ Add variety'],
  ['pages/CropInformation/CropInformationPage.jsx', '+ Add variety'],
  ['pages/AssistanceManagement/AssistanceDetailsFields.jsx', '+ Add assistance type'],
  ['pages/AssistanceManagement/AssistanceEditSections.jsx', '+ Add assistance type'],
  ['pages/Farmers/MachineryEditor.jsx', '+ Add machinery type'],
  ['pages/Organizations/EquipmentLinesEditor.jsx', '+ Add equipment type'],
  ['pages/Organizations/OrganizationDetailPage.jsx', '+ Add equipment type'],
  ['pages/FisheriesRecords/EditStockingModal.jsx', '+ Add Species'],
]) {
  assert.ok(src(file).includes(label), `${file} offers ${label}`)
  assert.ok(src(file).includes('canAddOptions'), `${file} offers it to Admin and Focal Person only`)
  n += 2
}

console.log(`ok - ${n} assertions`)
