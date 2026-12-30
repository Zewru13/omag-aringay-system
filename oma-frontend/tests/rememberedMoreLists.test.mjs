// More dropdowns remember what is typed under Other: the shared dropdown offers the remembered names, and each form names its list.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const { addedChoices } = await import(new URL('../src/utils/rememberedChoices.js', import.meta.url).href)

// ── the remembered names follow the built-in ones, once, and are marked so the dropdown sends Other with the name
const built = [{ value: 'Owner', label: 'Owner' }, { value: 'Tenant', label: 'Tenant' }]
eq(addedChoices(built, []), built, 'nothing added')
eq(addedChoices(built, null), built, 'nothing loaded yet')
eq(addedChoices(built, ['Usufruct', ' tenant ', 'usufruct']), [...built, { value: 'Usufruct', label: 'Usufruct', added: true }], 'a built-in name or a repeat is not offered again')
eq(addedChoices([{ value: 'a', label: 'Shown A' }], ['shown a']), [{ value: 'a', label: 'Shown A' }], 'a name equal to a label is not offered again')

// ── the shared dropdown asks for a list only when told which, and picking a remembered name sends Other with that name
const combo = read('src/components/UI/ComboboxWithOther.jsx')
ok(combo.includes('kind = null') && combo.includes('useRememberedChoices(kind)'), 'it takes a kind')
ok(combo.includes('addedChoices(options.map(normalizeOption), remembered)'), 'it lists the remembered names before Other')
ok(/opt\.added\)\s*\{\s*takeName\(opt\.value\)/.test(combo) && /onChange\(OTHER\)\s*onOtherChange\?\.\(name\)/.test(combo), 'picking one sends Other and the name')
ok(read('src/hooks/useRememberedChoices.js').includes('if (!kind) return'), 'no kind, no request')

// ── each form names its list
const forms = {
  'src/pages/CropInformation/CropInformationPage.jsx': ['land_status'],
  'src/pages/FisheriesRecords/EditStockingModal.jsx': ['land_status'],
  'src/pages/Monitoring/LogCatchModal.jsx': ['fishing_ground', 'fishing_gear', 'catch_species'],
  'src/pages/Monitoring/AquacultureCycleDetailModal.jsx': ['health_observation'],
  'src/pages/Organizations/OrganizationDetailPage.jsx': ['end_term_reason'],
}
for (const [file, kinds] of Object.entries(forms)) for (const kind of kinds) ok(read(file).includes(`kind="${kind}"`), `${file} remembers ${kind}`)

// ── an Admin manages the added names in Crop Settings and Fisheries Settings
const crop = read('src/pages/CropSettings/CropSettingsHub.jsx')
for (const kind of ['land_status', 'end_term_reason']) ok(crop.includes(`kind="${kind}"`), `Crop Settings manages ${kind}`)
const fish = read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx')
for (const kind of ['fisheries_disaster', 'land_status', 'fishing_ground', 'fishing_gear', 'catch_species', 'health_observation']) ok(fish.includes(`kind="${kind}"`), `Fisheries Settings manages ${kind}`)

console.log(`${n} checks passed`)
