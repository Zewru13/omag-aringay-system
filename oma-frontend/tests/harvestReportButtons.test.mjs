// Every harvest ends with Download report and Print report before its window is closed, and a saved harvest can be reported again from
// where it is viewed. Both buttons give the one PDF the server lays out from the saved harvest.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { harvestReportName, harvestReportUrl } from '../src/utils/harvestReportUrl.js'

let n = 0
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n += 1 }
const ok = (value, msg) => { assert.ok(value, msg); n += 1 }
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

eq(harvestReportUrl('crop', [12]), '/reports/harvest-record/?kind=crop&ids=12')
eq(harvestReportUrl('fish', [3, 4]), '/reports/harvest-record/?kind=fish&ids=3,4')
eq(harvestReportName('crop', [12, 13]), 'harvest_report_HR-000012.pdf')
eq(harvestReportName('fish', [3]), 'harvest_report_FHR-000003.pdf')

const buttons = read('components/Harvest/HarvestReportButtons.jsx')
ok(buttons.includes('Download report') && buttons.includes('Print report'), 'both buttons')
ok(buttons.includes('downloadFile(') && buttons.includes('printPdf('), 'the same PDF is downloaded and printed')
ok(read('components/Harvest/HarvestSavedWindow.jsx').includes('<HarvestReportButtons'), 'the saved window carries the buttons')

// the four ways a harvest is recorded
const cropMonitoring = read('pages/Monitoring/CropMonitoringPage.jsx')
const stocking = read('pages/FisheriesRecords/StockingMonitoringModals.jsx')
const fishForce = read('pages/FisheriesRecords/ForceHarvestModal.jsx')
const cropForce = read('pages/CropInformation/ForceHarvestCropsModal.jsx')
for (const [name, source, kind] of [
  ['crop harvest', cropMonitoring, 'crop'], ['fish harvest', stocking, 'fish'],
  ['fish force harvest', fishForce, 'fish'], ['crop force harvest', cropForce, 'crop'],
]) {
  ok(source.includes('<HarvestSavedWindow') && source.includes(`kind="${kind}"`), `${name} ends on the report window`)
}

// refreshing the page behind must not close that window
ok(!/setHarvestRec\(null\);\s*fetchRecords/.test(read('pages/FisheriesRecords/FisheriesRecordsPage.jsx')), 'staff fish harvest stays open')
ok(!/onRecorded=\{\(harvests\) => \{\s*setForceRec\(null\)/.test(read('pages/FisheriesRecords/FisheriesRecordsPage.jsx')), 'staff fish force harvest stays open')
ok(!/onDone=\{\(\) => \{\s*setForcingParcel\(null\)/.test(read('pages/CropInformation/CropInformationPage.jsx')), 'parcel force harvest stays open')
ok(!/onDone=\{\(\) => \{ setForceRecord\(null\)/.test(cropMonitoring), 'monitoring force harvest stays open')
ok(!/onDone=\{\(\) => \{ close\(\); reload\(\) \}\}\s*\/>\s*\)\}\s*<\/AccountPage>/.test(read('pages/Account/MyCropsPage.jsx')), 'member crop force harvest stays open')
ok(/kind: 'harvest'[\s\S]*onSuccess=\{reload\}/.test(read('pages/Account/MyCyclesPage.jsx'))
  || read('pages/Account/MyCyclesPage.jsx').includes('<RecordStockingHarvestModal record={rec} onClose={close} onSuccess={reload} />'), 'member fish harvest stays open')
ok(read('pages/Account/HomeWindows.jsx').includes('<RecordStockingHarvestModal record={record} onClose={onClose} onSuccess={onDone} />'), 'home fish harvest stays open')

// a harvest already saved can be reported from where it is looked at
for (const path of [
  'pages/Monitoring/CropDetailsModal.jsx', 'pages/Farmers/FarmCropDetailsModal.jsx', 'pages/Monitoring/CropForcedHarvestDetails.jsx',
  'pages/FisheriesRecords/ForcedHarvestDetails.jsx', 'pages/FisheriesRecords/FisheriesRecordsPage.jsx',
]) {
  ok(read(path).includes('<HarvestReportButtons'), `${path} can report a saved harvest`)
}

console.log(`ok - ${n} assertions`)
