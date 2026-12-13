// "Recent imports" on the parcel import windows: who imported, what was added, and the report. The other imports keep "Undo a recent
// import". The small rules and the wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { bannerText, farmersText, goneText, importReportAddress, uploadedByText } =
  await import(here('src/utils/recentImports.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

eq(bannerText('farm_parcels').button, 'Recent imports', 'parcel imports')
eq(bannerText('crop_assistance').button, 'Undo a recent import', 'every other import')
eq(farmersText([]), '', 'no farmers left')
eq(farmersText(['A B', 'C D']), 'A B, C D', 'a few farmers')
eq(farmersText(['A', 'B', 'C', 'D', 'E']), 'A, B, C and 2 more', 'a long file is shortened')
eq(farmersText(undefined), '', 'an import of another kind')
eq(goneText(0), '', 'nothing removed')
eq(goneText(1), '1 record from this import has since been removed.', 'one removed')
eq(goneText(3), '3 records from this import have since been removed.', 'several removed')
eq(uploadedByText({ uploaded_by: 'Ada Admin', role: 'Admin' }), 'Ada Admin (Admin)', 'person and role')
eq(uploadedByText({ uploaded_by: '', role: '' }), 'Not recorded', 'the person is gone')
eq(importReportAddress('abc'), '/farmers/parcel-imports/abc/report/?format=pdf', 'report address')

const panel = read('src/components/ImportUndoPanel.jsx')
ok(panel.includes('<ParcelImportDetail'), 'the panel opens the import detail')
ok(panel.includes('farmersText(b.farmers)'), 'each import names its farmers')
ok(panel.includes('bannerText(type)'), 'the banner follows the import type')
ok(read('src/components/ImportFileModal.jsx').includes('<ImportUndoBanner type={undoType}'), 'the banner is told the type')
const view = read('src/components/ParcelImportDetail.jsx')
ok(view.includes('/farmers/parcel-imports/${batchId}/'), 'the detail is loaded from the server')
ok(view.includes('importReportAddress(batchId)'), 'and can be downloaded')

console.log(`recentImports: ${n} checks passed`)
