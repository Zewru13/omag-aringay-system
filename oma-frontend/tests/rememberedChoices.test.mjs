// "Other" that is remembered: farm type, registration agency and disaster types offer the names added so far, and Settings can rename
// or delete them. The small rules and the wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { OTHER, disasterFields, pickerState, withAdded } = await import(here('src/utils/rememberedChoices.js').href)
const { buildRequest } = await import(here('src/pages/Monitoring/multiCropDisaster.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(withAdded(['Flood', 'Typhoon'], ['Hailstorm', 'flood']), ['Flood', 'Typhoon', 'Hailstorm'], 'added names follow the built-in ones, once')
eq(withAdded(['Flood', 'Other'], ['Hailstorm']), ['Flood', 'Hailstorm', 'Other'], 'Other stays last')

const BUILT_IN = ['Flood', 'Typhoon']
eq(disasterFields('Flood', '', BUILT_IN), { disaster_type: 'Flood', disaster_type_other_specify: '' }, 'a built-in type')
eq(disasterFields('Hailstorm', 'left over', BUILT_IN), { disaster_type: OTHER, disaster_type_other_specify: 'Hailstorm' }, 'an added type is sent as Other with its name')
eq(disasterFields(OTHER, '  Landslide ', BUILT_IN), { disaster_type: OTHER, disaster_type_other_specify: 'Landslide' }, 'a typed type')
eq(disasterFields('', '', BUILT_IN), { disaster_type: '', disaster_type_other_specify: '' }, 'nothing chosen yet')

// A select with "Other": what is shown for a stored value.
const OPTIONS = [{ value: 'Irrigated', label: 'Irrigated' }]
eq(pickerState('', OPTIONS, false), { selected: '', options: OPTIONS }, 'nothing chosen')
eq(pickerState('Salt Bed', OPTIONS, true), { selected: OTHER, options: OPTIONS }, 'while typing, the select says Other')
eq(pickerState('Salt Bed', OPTIONS, false), { selected: 'Salt Bed', options: [...OPTIONS, { value: 'Salt Bed', label: 'Salt Bed' }] },
  'a saved name no longer listed stays selectable')

const sent = buildRequest({ disasterType: 'Hailstorm', other: '', date: '2026-12-01', damage: '', loss: '' }, [])
eq(sent.fields.disaster_type, OTHER, 'the crop disaster form sends an added type as Other')
eq(sent.fields.disaster_type_other_specify, 'Hailstorm', 'with its name')

for (const file of ['src/pages/CropInformation/ParcelDetailsStep.jsx', 'src/pages/Farmers/EditParcelModal.jsx']) {
  ok(read(file).includes("useRememberedChoices('farm_type')") || read(file).includes('farmTypes'), `${file} offers the added farm types`)
  ok(read(file).includes('<SelectWithOther'), `${file} has Other`)
}
ok(read('src/pages/Organizations/OrganizationFormSections.jsx').includes("useRememberedChoices('registration_agency')"), 'agencies')
ok(read('src/pages/Organizations/OrganizationFormSections.jsx').includes('<SelectWithOther'), 'agency has Other')
for (const file of ['LogCropDisasterScreen', 'MultiCropDisaster']) {
  ok(read(`src/pages/Monitoring/${file}.jsx`).includes("useRememberedChoices('crop_disaster')"), `${file} offers the added crop disasters`)
}
for (const file of ['FisherfolkStockDisasterModal', 'MultiFisherfolkDisasterModal']) {
  const code = read(`src/pages/Monitoring/${file}.jsx`)
  ok(code.includes("useRememberedChoices('fisheries_disaster')"), `${file} offers the added fisheries disasters`)
  ok(code.includes('disasterFields('), `${file} sends an added type as Other`)
}
const crop = read('src/pages/CropSettings/CropSettingsHub.jsx')
for (const kind of ['farm_type', 'crop_disaster', 'registration_agency']) ok(crop.includes(`kind="${kind}"`), `Crop Settings manages ${kind}`)
ok(read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx').includes('kind="fisheries_disaster"'), 'Fisheries Settings manages its disaster types')

console.log(`rememberedChoices: ${n} checks passed`)
