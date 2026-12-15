// Part 2 of the remembered Other lists: the plain dropdown with a name box (OtherSelect) in the cycle forms, and the equipment named in a disaster.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const { withAddedEquipment } = await import(new URL('../src/pages/Monitoring/fisheriesDisasterConstants.js', import.meta.url).href)

// ── remembered equipment is a group of its own before "Other", and never repeats a name already on the checklist
const groups = [{ label: 'Pond', options: ['Fish Cage', 'Water Pump'] }, { label: null, options: ['Other'] }]
eq(withAddedEquipment(groups, []), groups, 'nothing remembered')
eq(withAddedEquipment(groups, null), groups, 'not loaded yet')
eq(withAddedEquipment(groups, ['Hand Net', ' fish cage ', 'hand net']), [groups[0], { label: 'Added by staff', options: ['Hand Net'] }, groups[1]], 'one new name, before Other')
eq(withAddedEquipment([groups[0]], ['Hand Net']), [groups[0], { label: 'Added by staff', options: ['Hand Net'] }], 'no Other group: added at the end')

// ── OtherSelect: the same value/otherValue contract as ComboboxWithOther, remembered names first, picking one sends Other with the name
const select = read('src/components/UI/OtherSelect.jsx')
ok(select.includes('useRememberedChoices(kind)') && select.includes('addedChoices(base, remembered)'), 'it lists the remembered names')
ok(/else if \(added\) \{\s*setTyping\(false\)\s*onChange\(OTHER\)\s*onOtherChange\?\.\(added\.value\)/.test(select), 'picking one sends Other and the name')
ok(select.includes('const showBox = value === OTHER && !picked'), 'a saved remembered name shows selected, not as a box')

// ── each cycle form names its lists, and the checklist asks for the equipment
for (const file of ['src/pages/Monitoring/StartProductionCycleModal.jsx', 'src/pages/FisheriesRecords/EditStockingModal.jsx']) {
  const code = read(file)
  for (const kind of ['culture_phase', 'water_source', 'pond_location']) ok(code.includes(`<OtherSelect kind="${kind}"`) || code.includes(`kind="${kind}"`), `${file} remembers ${kind}`)
}
ok(read('src/pages/Monitoring/fisheriesDisasterShared.jsx').includes("useRememberedChoices('disaster_equipment')"), 'the checklist asks for the remembered equipment')

// ── an Admin manages them in Fisheries Settings
const fish = read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx')
for (const kind of ['culture_phase', 'water_source', 'pond_location', 'disaster_equipment']) ok(fish.includes(`kind="${kind}"`), `Fisheries Settings manages ${kind}`)

console.log(`${n} checks passed`)
