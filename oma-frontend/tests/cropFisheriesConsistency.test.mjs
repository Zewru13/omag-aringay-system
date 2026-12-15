// Crops and fisheries look the same: one set of status words and colours, a clickable "Forced Harvested" status instead of a red
// label, the same menu names in the same order, the same column order on both monitoring tables, page numbers, no Reset Filters.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const ok = (value, label) => { assert.ok(value, label); n++ }
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll(String.fromCharCode(13), '')
const exists = (path) => fs.existsSync(new URL(path, import.meta.url))

// ── one colour for each status word
const { STATUS_TONES, statusTone } = await import(new URL('../src/utils/statusTones.js', import.meta.url).href)
eq(STATUS_TONES, {
  Planted: 'green', Stocked: 'green', 'In Progress': 'green', 'Near Harvest': 'amber', Late: 'rose', Harvested: 'blue', 'Forced Harvested': 'rose', 'Total Loss': 'rose',
}, 'the status colours')
eq(statusTone('Late'), 'rose', 'a status')
eq(statusTone('something else'), 'slate', 'an unknown word')

const SRC = '../src/pages/'
for (const file of ['Monitoring/CropMonitoringPage.jsx', 'Monitoring/CropDetailsModal.jsx', 'CropInformation/CropInformationPage.jsx', 'Farmers/FarmerDetailPage.jsx',
  'Farmers/FarmCropDetailsModal.jsx', 'Forecasting/ForecastingPage.jsx']) {
  const source = read(SRC + file)
  ok(source.includes('CropStatus'), `${file}: crop statuses come from the shared CropStatus`)
  ok(!/const (STATUS_TONES|TONES|MONITORING_STATUS_TONES) = \{/.test(source), `${file}: no colour list of its own`)
}
for (const file of ['FisheriesRecords/FisheriesRecordsPage.jsx', 'Monitoring/FisheriesForecastingTab.jsx', 'Fisheries/FisherfolkDetailPage.jsx']) {
  ok(/utils\/statusTones\.js/.test(read(SRC + file)), `${file}: the shared colours`)
}

// ── the forced harvest is a status, not a second red label
ok(!exists('../src/pages/Monitoring/ForcedHarvestPill.jsx'), 'the red FORCED HARVEST label is gone')
const status = read(SRC + 'Monitoring/CropStatus.jsx')
ok(status.includes('data-testid="forced-harvested-status"') && status.includes('CropForcedHarvestDetails'), 'clicking Forced Harvested opens the saved details')

// ── menu names and order
const labelsIn = (source, from, to) => {
  const block = source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)))
  return [...block.matchAll(/label: '([A-Z][A-Za-z /]+)'/g)].map((m) => m[1])
}
const crop = read(SRC + 'Monitoring/CropMonitoringPage.jsx')
eq(labelsIn(crop, '<RowActions', '/>'), ['View Details', 'Log Activity', 'Report Disaster', 'Force Harvest'], 'the crop row menu')
const fish = read(SRC + 'FisheriesRecords/FisheriesRecordsPage.jsx')
eq(labelsIn(fish, 'function StockingRowActions', '<RowActions').filter((l) => !/Lock|Unlock/.test(l)),
  ['View Details', 'Log Activity', 'Report Disaster', 'Force Harvest', 'Edit', 'Print Report'], 'the pond row menu')

// ── the same column order on both monitoring tables
const columns = (source) => [...source.slice(source.indexOf('const COLUMNS = ['), source.indexOf('\n]', source.indexOf('const COLUMNS = ['))).matchAll(/label: '([^']+)'/g)].map((m) => m[1])
eq(columns(crop), ['CROP', 'VARIETY', 'FARMER', 'BARANGAY', 'ORGANIZATION', 'DATE PLANTED', 'EXPECTED HARVEST', 'LOGS', 'PCIC INSURED', 'STATUS', 'ACTIONS'], 'crop columns')
eq(columns(fish), ['SPECIES', 'FISHERFOLK', 'BARANGAY', 'ORGANIZATION', 'OWNERSHIP', 'CULTURE TYPE', 'CYCLE', 'DATE STOCKED', 'EXPECTED HARVEST', 'PCIC INSURED', 'STATUS', 'ACTIONS'], 'pond columns')

// ── page numbers instead of Show more on Parcel Records
for (const file of ['CropInformation/CropInformationPage.jsx', 'CropInformation/GroupedParcelsTable.jsx']) {
  ok(!read(SRC + file).includes('Show more'), `${file}: no Show more`)
  ok(read(SRC + file).includes('<PaginationBar'), `${file}: page numbers`)
}

// ── Reset Filters is gone everywhere
for (const file of ['../src/components/UI/FilterPanel.jsx', SRC + 'Admin/AuditActivityTab.jsx', SRC + 'CropInformation/CropInformationPage.jsx',
  SRC + 'FisheriesRecords/AquacultureRecordsPage.jsx', SRC + 'FisheriesRecords/FisheriesRecordsPage.jsx', SRC + 'Monitoring/CropMonitoringPage.jsx',
  SRC + 'Monitoring/FisheriesDisasterTargetsTable.jsx', SRC + 'Monitoring/LogCropDisasterScreen.jsx', SRC + 'Users/CitizenAccountsPage.jsx',
  SRC + 'Users/CooperativeAccountsPage.jsx', SRC + 'Help/helpContent.js', SRC + 'Manual/manualScreens.js']) {
  ok(!/onReset|Reset Filters/.test(read(file)), `${file}: no Reset Filters`)
}

console.log(`cropFisheriesConsistency: ${n} checks passed`)
