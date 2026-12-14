import assert from 'node:assert/strict'

const {
  GROUP_OPTIONS, DEFAULT_GROUP, DEFAULT_STATUS, STATUS_FILTER_OPTIONS, cropDisplayStatus, farmerCropParams, monitoringParams, groupChildParams, groupSummary, PARCEL_GROUP_COLUMNS, parcelGroupFacts,
} = await import(new URL('../src/pages/Monitoring/monitoringGroups.js', import.meta.url).href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

// ── the choices
eq(GROUP_OPTIONS.map((o) => o.value), ['crop', 'farmer', 'parcel', 'none'], 'group-by choices')
eq(DEFAULT_GROUP, 'none', 'default is no grouping')

// ── the filters sent to the list and to the groups (identical)
const base = { statusFilter: 'Planted', season: '', year: '', barangay: '', cropType: '', search: '' }
eq(monitoringParams(base), { display_status: 'Planted' }, 'default filters')
eq(monitoringParams({ ...base, statusFilter: 'all' }), {}, 'all statuses sends no status')
eq(monitoringParams({ ...base, statusFilter: 'all', plantedFrom: '2026-05-01', plantedTo: '2026-06-30' }), { planted_from: '2026-05-01', planted_to: '2026-06-30' }, 'the Date Planted range is sent')
eq(monitoringParams({ ...base, statusFilter: 'all', plantedFrom: '2026-07-01', plantedTo: '2026-06-01' }), {}, 'a reversed range is not sent')
eq(monitoringParams({ ...base, pcic: 'insured' }), { display_status: 'Planted', pcic: 'insured' }, 'the PCIC filter is sent')
eq(monitoringParams({ ...base, pcic: 'not_insured' }).pcic, 'not_insured', 'not insured')
eq(monitoringParams({ ...base, pcic: '' }), { display_status: 'Planted' }, 'all PCIC sends nothing')
eq(monitoringParams({ ...base, statusFilter: 'Harvested', season: 'Wet', year: '2026', barangay: 'Alaska', cropType: '3', search: 'ana' }),
  { display_status: 'Harvested', season: 'Wet', year: '2026', barangay: 'Alaska', crop_type: '3', search: 'ana' }, 'every filter')
for (const label of ['Near Harvest', 'Late', 'Forced Harvested', 'Total Loss']) {
  eq(monitoringParams({ ...base, statusFilter: label }), { display_status: label }, `${label} is asked for as the rows say it`)
}

// ── opening a group: the list scoped to it
eq(groupChildParams('crop', { key: 'c7', id: 7 }), { crop_type: 7 }, 'a crop group')
eq(groupChildParams('farmer', { key: 'f12', id: 12 }), { farmer: 12 }, 'a farmer group')
eq(groupChildParams('farmer', { key: 'o5', id: 5 }), { farmers_organization: 5 }, "an organization's group")
eq(groupChildParams('parcel', { key: 'p9', id: 9 }), { farm_parcel: 9 }, 'a parcel group')
eq(groupChildParams('parcel', { key: 'none', id: null }), { farm_parcel: 'none' }, 'the crops with no parcel')
eq(groupChildParams('farmer', { key: 'none', id: null }), null, 'a group with nothing to open onto')

// ── the group line
eq(groupSummary({ count: 3, area_planted_ha: 4.5, near_harvest: 1 }), '3 records · 4.5 ha · 1 near harvest', 'summary')
eq(groupSummary({ count: 1, area_planted_ha: 2, near_harvest: 0 }), '1 record · 2 ha', 'singular, no near-harvest part')
eq(groupSummary({ count: 2, area_planted_ha: 0, near_harvest: 0 }), '2 records', 'no area recorded')
eq(groupSummary({ count: 2, area_planted_ha: 1.23456, near_harvest: 2 }), '2 records · 1.23 ha · 2 near harvest', 'area rounded to 2 places')

// ── "Group by Farm Parcel" as columns
eq(PARCEL_GROUP_COLUMNS, ['Farm parcel', 'Farmer', 'Barangay', 'Area (ha)', 'Ownership', 'Records'], 'parcel group columns')
eq(
  parcelGroupFacts({ id: 7, count: 2, area_planted_ha: 1.5, near_harvest: 1, farmer_name: 'Ana Cruz', rsbsa_number: '01-033-02-019-700001', barangay: 'Alaska', parcel_area_hectares: 2.5, land_ownership: 'Owner' }),
  { farmer: 'Ana Cruz', rsbsa: '01-033-02-019-700001', barangay: 'Alaska', area: '2.50', ownership: 'Owner', records: '2 records · 1.5 ha · 1 near harvest' },
  'a parcel group row',
)
eq(parcelGroupFacts({ id: null, count: 3, area_planted_ha: 0, near_harvest: 0 }), { farmer: '', rsbsa: '', barangay: '', area: '', ownership: '', records: '3 records' }, 'a group with no parcel has only its records')
eq(parcelGroupFacts({ id: 8, count: 1, area_planted_ha: 0, near_harvest: 0 }).area, '', 'a missing area is left blank')

// ── the stage choices of a crop list
eq(DEFAULT_STATUS, 'Planted', 'a crop list opens on Planted')
eq(STATUS_FILTER_OPTIONS.map((o) => o.value), ['Planted', 'Near Harvest', 'Late', 'Harvested', 'Forced Harvested', 'Total Loss', 'all'], 'stage choices, Planted first and All Status last')

// ── a farmer's own crop list: the same filters, for that farmer
const EVERY = 'Planted,Near Harvest,Harvested,Total Loss'
eq(farmerCropParams(5, 'Planted'), { farmer: 5, status: EVERY, display_status: 'Planted' }, 'the crops of a farmer that say Planted')
eq(farmerCropParams(5, 'Late'), { farmer: 5, status: EVERY, display_status: 'Late' }, 'the late crops of a farmer')
eq(farmerCropParams(5, 'all'), { farmer: 5, status: EVERY }, 'All Status lists every status including Total Loss')

// ── the word on a record's pill: the server's displayed status
eq(cropDisplayStatus({ status: 'Near Harvest', display_status: 'Late' }), 'Late', 'what the server says')
eq(cropDisplayStatus({ status: 'Harvested', display_status: 'Forced Harvested' }), 'Forced Harvested', 'a forced harvest')
eq(cropDisplayStatus({ status: 'Planted' }), 'Planted', 'the stored status when the server sent no other')

// ── the farmer profile's Crop Monitoring Records filter: opens on All Status
const { PROFILE_DEFAULT_STATUS, PROFILE_STATUS_OPTIONS } = await import(new URL('../src/pages/Monitoring/monitoringGroups.js', import.meta.url).href)
eq(PROFILE_DEFAULT_STATUS, 'all', 'the profile opens on All Status')
eq(PROFILE_STATUS_OPTIONS.map((o) => o.value), ['all', 'Planted', 'Near Harvest', 'Late', 'Harvested', 'Forced Harvested', 'Total Loss'], 'All Status first')
eq(PROFILE_STATUS_OPTIONS.map((o) => o.label), ['All Status', 'Planted', 'Near Harvest', 'Late', 'Harvested', 'Forced Harvested', 'Total Loss'], 'their labels')
eq(farmerCropParams(5, PROFILE_DEFAULT_STATUS), { farmer: 5, status: 'Planted,Near Harvest,Harvested,Total Loss' }, 'so every crop of the farmer is listed first')
const fs = await import('node:fs')
const profile = fs.readFileSync(new URL('../src/pages/Farmers/FarmerDetailPage.jsx', import.meta.url), 'utf8')
eq(profile.includes('useState(PROFILE_DEFAULT_STATUS)') && profile.includes('PROFILE_STATUS_OPTIONS.map('), true, 'the profile uses them')
eq(/useState\(DEFAULT_STATUS\)|[^_]STATUS_FILTER_OPTIONS/.test(profile), false, 'and no longer the general list or the Planted default')

console.log(`monitoringGroups: ${n} checks passed`)
