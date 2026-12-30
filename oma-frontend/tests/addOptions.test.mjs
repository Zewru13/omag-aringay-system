// The "+ Add ..." choice at the end of the crop, variety, assistance type and machinery lists: who gets it, what the small windows
// send, and what stops them.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  addLabelOf, canAddOptions, cropPayload, cropProblem, equipmentPayload, nameProblem, titleOf, varietyPayload,
} from '../src/utils/addOptions.js'

let n = 0
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n += 1 }

eq(canAddOptions('ADMIN'), true)
eq(canAddOptions('EVALUATOR'), true)
eq(canAddOptions('CITIZEN'), false, 'farmer, fisherfolk and cooperative accounts only pick')

// Every list ends with "+ Add <what it holds>".
eq(addLabelOf('fertilizer'), '+ Add fertilizer')
eq(titleOf('water source'), 'Water Source')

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

// No form's dropdown ends with a bare Other any more: each names what it adds, and a name-only one says which list it joins.
for (const [file, thing, list] of [
  ['pages/Monitoring/CatchUpPanel.jsx', 'fertilizer', 'crop_fertilizer'],
  ['pages/Monitoring/CropMonitoringPage.jsx', 'fertilizer', 'crop_fertilizer'],
  ['pages/Monitoring/CropMonitoringPage.jsx', 'activity', 'crop_activity'],
  ['pages/Monitoring/LogActivityManyCropsModal.jsx', 'fertilizer', 'crop_fertilizer'],
  ['pages/Monitoring/LogCropDisasterScreen.jsx', 'disaster type', 'crop_disaster'],
  ['pages/Monitoring/MultiCropDisaster.jsx', 'disaster type', 'crop_disaster'],
  ['pages/Monitoring/FisherfolkStockDisasterModal.jsx', 'disaster type', 'fisheries_disaster'],
  ['pages/Monitoring/MultiFisherfolkDisasterModal.jsx', 'disaster type', 'fisheries_disaster'],
  ['pages/Monitoring/fisheriesDisasterShared.jsx', 'equipment', 'disaster_equipment'],
  ['pages/Monitoring/AquacultureCycleDetailModal.jsx', 'observation', 'health_observation'],
  ['pages/Monitoring/LogOnManyCyclesModal.jsx', 'observation', 'health_observation'],
  ['pages/Monitoring/LogOnManyCyclesModal.jsx', 'feed', 'feed_name'],
  ['pages/Monitoring/LogCatchModal.jsx', 'fishing ground', 'fishing_ground'],
  ['pages/Monitoring/StartProductionCycleModal.jsx', 'water source', 'water_source'],
  ['pages/CropInformation/ParcelDetailsStep.jsx', 'farm type', 'farm_type'],
  ['pages/CropInformation/CropInformationPage.jsx', 'seed source', 'seed_source'],
  ['pages/Organizations/OrganizationFormSections.jsx', 'registration agency', 'registration_agency'],
  ['pages/Organizations/OrganizationDetailPage.jsx', 'reason', 'end_term_reason'],
  ['pages/AssistanceManagement/AssistanceDetailsFields.jsx', 'distribution place', 'distribution_place'],
  ['pages/AssistanceManagement/sharedAssistanceFields.jsx', 'source agency', 'source_agency'],
]) {
  assert.ok(src(file).includes(`thing="${thing}"`) && src(file).includes(`"${list}"`), `${file} adds a ${thing} to ${list}`); n += 1
}
const box = src('components/AddOptions/AddNameModal.jsx')
assert.ok(box.includes('canAddOptions(user?.role)') && box.includes('/remembered-choices/${listKey}/'), 'only an Admin or Focal Person saves to the list'); n += 1

console.log(`ok - ${n} assertions`)
