// Parcel Records: a parcel's menu (View Parcel, Add Crops, Log Activity, Report Disaster, Force Harvest), the crops Report Disaster and Log
// Activity start with, the View Parcel window's buttons, and the Log Activity button of an opened parcel. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { parcelMenu, growingCropsOf } = await import(here('src/pages/CropInformation/parcelRecords.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const menu = parcelMenu({ crop_count: 3 })
eq(menu.map((m) => [m.key, m.label]), [['view', 'View Parcel'], ['add-crops', 'Add Crops'], ['log-activity', 'Log Activity'],
  ['report-disaster', 'Report Disaster'], ['force-harvest', 'Force Harvest']], 'the menu, in order and in Title Case')
ok(menu.every((m) => !m.disabled), 'all open on a parcel with crops')
const empty = parcelMenu({ crop_count: 0 })
eq(empty.filter((m) => m.disabled).map((m) => m.key), ['log-activity', 'report-disaster', 'force-harvest'], 'nothing to do on a parcel with no crops')
ok(empty.every((m) => !m.disabled || m.reason), 'and each says why')

const crops = [
  { id: 1, status: 'Planted', crop_type_name: 'Rice', variety_used: 'NSIC 222', area_planted_ha: '1.00' },
  { id: 2, status: 'Near Harvest', crop_type_name: 'Corn' },
  { id: 3, status: 'Harvested', crop_type_name: 'Rice' },
  { id: 4, status: 'Total Loss', crop_type_name: 'Rice' },
]
eq(growingCropsOf(crops).map((c) => [c.id, c.label]), [[1, 'Rice (NSIC 222)'], [2, 'Corn']], 'only the growing crops, named')

const page = read('src/pages/CropInformation/CropInformationPage.jsx')
ok(page.includes('parcelMenu(') && !/label: "Print report"/.test(page) && !/label: "Edit parcel"/.test(page), 'the menu comes from parcelMenu; Print and Edit left it')
ok(page.includes('MultiCropDisasterModal') && page.includes('LogActivityManyCropsModal') && page.includes('ParcelViewModal'), 'it opens the existing windows')
ok(page.includes('parcel-log-activity') && (page.match(/<ParcelLogButton /g) || []).length >= 2, 'an opened parcel has a Log Activity button (computer and phone)')
const view = read('src/pages/Monitoring/ParcelViewModal.jsx')
for (const label of ['Edit Parcel', 'Print Report', 'Download Report']) ok(view.includes(label), `View Parcel has ${label}`)
ok(read('src/pages/Monitoring/LogActivityManyCropsModal.jsx').includes('farm_parcel: parcel.id'), 'Log Activity can start on one parcel')
ok(read('src/components/Layout/Sidebar.jsx').includes('label: "Parcel Records"'), 'the menu says Parcel Records')

console.log(`parcelMenu: ${n} checks passed`)
