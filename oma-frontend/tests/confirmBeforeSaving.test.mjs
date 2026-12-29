// Saving a record asks "are you sure?" first. One small gate shows the question and waits for the answer; every screen that saves a log,
// a disaster, a registration, a parcel, a pond, a cycle, assistance or an organization record goes through it (or has its own review step).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createConfirmGate, summaryLines } from '../src/utils/confirmGate.js'

let n = 0
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n += 1 }
const ok = (value, msg) => { assert.ok(value, msg); n += 1 }
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

// ── the gate
const shown = []
const gate = createConfirmGate((request) => shown.push(request))
const first = gate.ask({ title: 'Save this log?' })
eq(shown.at(-1), { title: 'Save this log?' }, 'the question is shown')
eq(await gate.ask({ title: 'Again?' }), false, 'a second question while one is open is answered no, so nothing saves twice')
eq(shown.length, 1, 'and does not replace the first')
gate.answer(true)
eq(await first, true)
eq(shown.at(-1), null, 'the window closes once answered')
const second = gate.ask({ title: 'Next' })
gate.answer(false)
eq(await second, false)
gate.answer(true)   // nothing is open: ignored

eq(summaryLines([['Date', 'Dec 1'], ['Notes', ''], ['Count', 0], ['Pond', undefined], ['Type', null]]), ['Date: Dec 1', 'Count: 0'])

const hook = read('components/UI/useConfirm.jsx')
ok(hook.includes('createPortal(') && hook.includes('stopPropagation'), 'the window is drawn over everything and its clicks stay in it')

// ── every save asks first
const saves = [
  ['pages/Monitoring/CropMonitoringPage.jsx', 'api.post(`/production/monitoring/${record.id}/logs/`'],
  ['pages/Monitoring/CropMonitoringPage.jsx', 'api.patch(`/production/monitoring/logs/${editingLogId}/detail/`'],
  ['pages/Monitoring/CropMonitoringPage.jsx', 'api.patch(`/production/${harvestId}/`'],
  ['pages/Monitoring/LogActivityManyCropsModal.jsx', "api.post('/production/monitoring/bulk-logs/'"],
  ['pages/Monitoring/AquacultureCycleDetailModal.jsx', 'api.post(`/monitoring/aquaculture-cycles/${cycleId}/feeding/`'],
  ['pages/Monitoring/AquacultureCycleDetailModal.jsx', 'api.post(`/monitoring/aquaculture-cycles/${cycleId}/health/`'],
  ['pages/Monitoring/LogOnManyCyclesModal.jsx', 'api.post(url, payload)'],
  ['pages/Monitoring/LogCatchModal.jsx', 'api.patch(`/fisheries/fishing-trips/${record.id}/`'],
  ['pages/Farmers/RecordFarmVisitModal.jsx', 'api.patch(`/monitoring/farm-visits/${visit.id}/`'],
  ['pages/Farmers/AddFarmerModal.jsx', "api.post('/farmers/'"],
  ['pages/Fisherfolk/AddFisherfolkModal.jsx', "api.post('/fisheries/fisherfolk/'"],
  ['pages/Farmers/EditFarmerModal.jsx', 'api.patch(`/farmers/${farmer.id}/`'],
  ['pages/Fisheries/EditFisherfolkModal.jsx', 'api.patch(`/fisheries/fisherfolk/${fisherfolk.id}/`'],
  ['pages/Farmers/EditParcelModal.jsx', 'api.patch(`/farmers/parcels/${parcel.id}/`'],
  ['pages/Farmers/FarmerMachineryCard.jsx', 'api.post(`/farmers/${farmerId}/machinery/`'],
  ['pages/Fisheries/PondModal.jsx', 'api.patch(`/fisheries/ponds/${pond.id}/`'],
  ['pages/Fisheries/BulkPondModal.jsx', 'api.post(`/fisheries/fisherfolk/${fisherfolkId}/ponds/bulk/`'],
  ['pages/Fisheries/FisherfolkDetailPage.jsx', 'api.patch(`/fisheries/ponds/${pond.id}/`'],
  ['pages/Monitoring/StartProductionCycleModal.jsx', "api.post('/monitoring/aquaculture-cycles/'"],
  ['pages/FisheriesRecords/EditStockingModal.jsx', 'api.patch(`/fisheries/stocking/${record.id}/`'],
  ['pages/CropInformation/CropInformationPage.jsx', 'api.patch(`/production/monitoring/${record.id}/`'],
  ['pages/Forecasting/ForecastingPage.jsx', 'api.patch(`/production/monitoring/${record.id}/`'],
  ['pages/Monitoring/FisheriesForecastingTab.jsx', 'api.patch(`/fisheries/stocking/${record.id}/`'],
  ['pages/Monitoring/MultiFisherfolkDisasterModal.jsx', "api.post('/fisheries/disaster-reports/multi/'"],
  ['pages/Monitoring/FisherfolkStockDisasterModal.jsx', 'api.post(url, payload)'],
  ['pages/AssistanceManagement/CropAssistancePage.jsx', 'api.patch(`/interventions/beneficiaries/adhoc/${record.id}/`'],
  ['pages/AssistanceManagement/FisheriesAssistancePage.jsx', 'api.patch(`/interventions/fisherfolk-beneficiaries/adhoc/${record.id}/`'],
  ['pages/Organizations/OrganizationDetailPage.jsx', 'addBatch({ chosen, post'],
  ['pages/Organizations/OrganizationDetailPage.jsx', 'api.post(`/organizations/${type}/${organizationId}/officers/`'],
  ['pages/Organizations/OrganizationDetailPage.jsx', '`/organizations/${type}/${organizationId}/equipment/`,\n        payload'],
  ['pages/Organizations/OrganizationDetailPage.jsx', 'api.post(`/organizations/${type}/${id}/members/${memberId}/set-main/`'],
  ['pages/Organizations/BorrowedPanel.jsx', 'api.post(`/organizations/${type}/equipment-loans/${loan.id}/approve/`'],
  ['pages/Account/MyOrgEquipmentPage.jsx', 'api.post(`/organizations/${domain.type}/equipment-loans/${loan.id}/approve/`'],
  ['pages/Equipment/MyEquipmentPage.jsx', 'api.post(path)'],
  ['components/Layout/NotificationDetailsWindow.jsx', 'api.post(`/staff/change-requests/${request.id}/${choice}/`'],
  ['pages/Account/AccountProfilePage.jsx', "api.patch('/profile/contact-number/'"],
  ['pages/Account/AccountProfilePage.jsx', "api.post('/profile/change-requests/'"],
]
const missing = []
for (const [file, call] of saves) {
  const source = read(file).replace(/\r\n/g, '\n')
  const at = source.indexOf(call)
  if (at < 0) { missing.push(`${file}: cannot find ${call}`); continue }
  if (!/await confirm\(/.test(source.slice(Math.max(0, at - 2200), at))) missing.push(`${file}: saves without asking (${call})`)
}
eq(missing, [], 'every save asks first')

// every component that asks also draws the window
for (const file of new Set(saves.map(([f]) => f))) {
  const source = read(file)
  const hooks = (source.match(/= useConfirm\(\)/g) || []).length
  ok(hooks > 0 && (source.match(/\{confirmDialog\}/g) || []).length >= hooks, `${file} draws each window it asks with`)
}

// the equipment forms share one form window, which asks for them
const equipment = read('pages/Organizations/EquipmentActionDialogs.jsx')
ok(/confirm && !\(await ask\(confirm/.test(equipment), 'the shared action form asks before it saves')
for (const file of ['pages/Organizations/EquipmentActionDialogs.jsx', 'pages/Organizations/LendEquipmentForm.jsx', 'pages/Equipment/MyEquipmentPage.jsx']) {
  const source = read(file)
  eq((source.match(/<ActionForm\b/g) || []).length, (source.match(/\bconfirm=\{/g) || []).length, `${file}: every action form names its question`)
}

console.log(`confirmBeforeSaving: ${n} checks passed`)
