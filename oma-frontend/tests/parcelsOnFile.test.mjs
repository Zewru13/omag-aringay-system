// "Parcels on file" in Add Farm Parcels: the number only, and a window with the farmer's parcels, crops, assistance and reports.
// The small rules and the wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { onFileText, registeredText, reportAddress } = await import(here('src/pages/CropInformation/parcelsOnFile.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq([null, [], [{}], [{ parcel_number: 'a' }, { parcel_number: 'b' }]].map(onFileText), ['…', 'None yet', '1', '2'], 'the number of parcels only')
eq(registeredText({ date_registered: '2026-12-01', registered_by: 'Ada Admin' }), 'Dec 1, 2026 by Ada Admin', 'date and person')
eq(registeredText({ date_registered: '2026-12-01', registered_by: '' }), 'Dec 1, 2026', 'date without a person')
eq(registeredText({ date_registered: null, registered_by: '' }), 'Not recorded', 'an old parcel')
eq([reportAddress(7), reportAddress(7, 12)], ['/farmers/7/parcels/overview/report/?format=pdf', '/farmers/7/parcels/overview/report/?format=pdf&parcel=12'], 'the report for all parcels or one')

const step = read('src/pages/CropInformation/ParcelDetailsStep.jsx')
ok(!/existingList\.map\(\(p\) => p\.parcel_number/.test(step), 'parcel numbers are no longer listed beside the count')
ok(step.includes('onFileText(existingList)') && step.includes('onOpenParcels'), 'the count opens the parcels')
ok(read('src/pages/CropInformation/AddFarmParcelsWindow.jsx').includes('<ParcelsOnFileWindow'), 'the window is opened over the form')
const windowFile = read('src/pages/CropInformation/ParcelsOnFileWindow.jsx')
for (const piece of ['/parcels/overview/', 'Download report', 'downloadFile', 'Assistance received by', 'registeredText', 'Try again', 'No farm parcels on record']) {
  ok(windowFile.includes(piece), `the window has ${piece}`)
}

console.log(`parcelsOnFile: ${n} checks passed`)
