// Part 6 of the Focal Person barangay limit: the screens offer a limited account only its own barangays. The rule and the wiring.
// No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { barangayChoices, hasNoBarangay } = await import(here('src/constants/barangayChoices.js').href)
const { ARINGAY_BARANGAYS } = await import(here('src/constants/barangays.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(barangayChoices(null), ARINGAY_BARANGAYS, 'no limit: every barangay')
eq(barangayChoices(undefined), ARINGAY_BARANGAYS, 'a signed-in account saved before the limit existed: every barangay')
eq(barangayChoices(['Samara', 'Alaska']), ['Alaska', 'Samara'], 'a limit: only those, in the list\'s order')
eq(barangayChoices(['Samara'], 'Alaska'), ['Alaska', 'Samara'], 'the value already in the form stays selectable')
eq(barangayChoices(['Samara'], ''), ['Samara'], 'an empty value adds nothing')
eq(barangayChoices([]), [], 'no barangay assigned: none to choose')
eq([hasNoBarangay({ barangay_limit: [] }), hasNoBarangay({ barangay_limit: ['Samara'] }), hasNoBarangay({ barangay_limit: null }), hasNoBarangay(null)],
  [true, false, false, false], 'the notice is only for a limited account with nothing assigned')

// Every dropdown that must not offer more than the account's own barangays asks the hook.
const LIMITED = [
  'src/components/UI/BarangaySelect.jsx', 'src/pages/Farmers/FarmerFormSections.jsx', 'src/pages/Fisherfolk/FisherfolkFormSections.jsx',
  'src/pages/Organizations/OrganizationFormSections.jsx', 'src/pages/Users/CitizenAccountsPage.jsx', 'src/pages/CropInformation/CropInformationPage.jsx',
  'src/pages/Forecasting/ForecastingPage.jsx', 'src/pages/Monitoring/FisheriesForecastingTab.jsx',
]
for (const file of LIMITED) ok(read(file).includes('useBarangayChoices('), `${file} asks for the account's barangays`)
ok(!read('src/pages/Forecasting/ForecastingPage.jsx').includes('{BARANGAYS.map('), 'no forecasting filter still lists every barangay')
ok(!read('src/pages/Monitoring/FisheriesForecastingTab.jsx').includes('{BARANGAYS.map('), 'no fisheries forecasting filter still lists every barangay')
ok(read('src/components/Layout/PageLayout.jsx').includes('hasNoBarangay('), 'every page says so when nothing is assigned')
for (const file of ['src/pages/Farmers/AddFarmerModal.jsx', 'src/pages/Fisherfolk/AddFisherfolkModal.jsx']) {
  ok(read(file).includes('d.id ?? '), `${file} can list a match from another barangay, which has no id`)
}

console.log(`barangayChoices: ${n} checks passed`)
