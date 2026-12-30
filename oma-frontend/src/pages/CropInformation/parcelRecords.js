// Parcel Records is a table of farm parcels; opening a parcel lists the crop records on it. Pure helpers for that page and
// for the Add Crop page it links to, with no screen and no network, so they can be tested on their own.

export const parcelLabel = (parcel) => parcel.parcel_number || `Parcel #${parcel.id}`

export function cropCountLabel(count) {
  const n = Number(count) || 0
  if (n === 0) return 'No crops yet'
  return n === 1 ? '1 crop' : `${n} crops`
}

const typed = (value) => (typeof value === 'string' ? value.trim() : value)

// How the parcels can be grouped. The parcels come in the server's own order (farmer A-Z). There is no grouping by barangay: the Barangay
// filter does that job.
export const GROUP_OPTIONS = [
  { value: 'none', label: 'No grouping' },
  { value: 'farmer', label: 'Farmer' },
  { value: 'ownership', label: 'Land ownership' },
]
export const DEFAULT_GROUP = 'none'

// The parcel list's request: only what is typed or chosen is sent.
// `planted` is the Date Planted range already as request params ({ planted_from, planted_to }, see utils/dateRange.js).
export function directoryParams({ search, barangay, pcic, planted, page } = {}) {
  const params = { page: page || 1 }
  if (typed(search)) params.search = typed(search)
  if (barangay) params.barangay = barangay
  if (pcic) params.pcic = pcic
  Object.assign(params, planted)
  return params
}

// The same filters and sort, without the page: what the groups are asked with (plus group_by) and what an opened group adds to.
export function groupFilterParams(filters) {
  const params = directoryParams(filters)
  delete params.page
  return params
}

// What to add to the filters to get one group's parcels; null when the group has nothing to open onto.
export function groupChildParams(groupBy, group) {
  if (groupBy === 'farmer') return group.id ? { farmer: group.id } : null
  if (groupBy === 'ownership') return group.id ? { land_ownership: group.id } : null
  return null
}

// The crops with no parcel on file (older records, organization crops). A parcel filter does not apply to them.
export function noParcelParams({ search, barangay, pcic, planted } = {}) {
  const params = { farm_parcel: 'none' }
  if (typed(search)) params.search = typed(search)
  if (barangay) params.barangay = barangay
  if (pcic) params.pcic = pcic
  Object.assign(params, planted)
  return params
}

// "Add crop records" on a parcel: the Add Crop page starts with this farmer and parcel already chosen.
export const addCropState = (parcel) => ({
  prefill: {
    farmerId: parcel.farmer,
    rsbsa: parcel.rsbsa_number,
    parcel: { id: parcel.id, barangay: parcel.barangay, landOwnership: parcel.land_ownership },
  },
})

// What a crop's row menu offers: view, edit (not once harvested) and remarks. Records are never deleted from this page.
export function recordActionKeys(record) {
  return ['view', ...(record.status === 'Harvested' ? [] : ['edit']), 'remarks']
}

// A farmer with exactly one parcel does not have to pick it: a row with no parcel gets it, with the parcel's barangay when that is
// still blank. A parcel already chosen, or several to choose from, is left alone. (The crop's status is its parcel's land ownership.)
export function ownerParcelFill(parcels, row) {
  if (parcels.length !== 1 || row.farm_parcel) {
    return { farm_parcel: row.farm_parcel, farm_location_barangay: row.farm_location_barangay }
  }
  const [parcel] = parcels
  return {
    farm_parcel: String(parcel.id),
    farm_location_barangay: row.farm_location_barangay || parcel.barangay || '',
  }
}

// Why the Add Crop form cannot be saved yet, as one sentence ('' when it can). Every crop sits on one of the farmer's parcels.
export function parcelProblem({ farmerId, ready, parcels, rows }) {
  if (!farmerId || !ready) return ''
  if (parcels.length === 0) return 'This farmer has no farm parcel yet. Add a farm parcel first, then add the crop.'
  const index = rows.findIndex((row) => !row.farm_parcel)
  return index === -1 ? '' : `Row ${index + 1}: choose the farm parcel this crop is grown on.`
}

// "Add crops" in a parcel's ⋮ menu: the Add Crop Records page locked to this parcel, so its farmer and parcel cannot be changed there
// and every row is recorded on it.
export const addCropsLockedState = (parcel) => {
  const { prefill } = addCropState(parcel)
  return { prefill: { ...prefill, lockParcel: true, parcelLabel: parcelLabel(parcel), parcelAreaHa: parcel.area_hectares, farmerName: parcel.farmer_name } }
}

// A parcel's ⋮ menu on Parcel Records, in order. Edit Parcel, Print Report and Download Report are inside View Parcel. A parcel with no
// crop records has nothing to log, report or harvest: those items stay in the menu, off, saying why.
const NO_CROPS = 'This parcel has no crop records yet.'
const NONE_TO_FORCE = 'The crops on this parcel are ready to harvest or already harvested. Use Record Harvest.'
export function parcelMenu(parcel) {
  const empty = !(parcel.crop_count > 0)
  // `forceable_count`: its crops that are still more than a week from their expected harvest date (counted by the server).
  const noForce = empty ? NO_CROPS : parcel.forceable_count === 0 ? NONE_TO_FORCE : ''
  return [
    { key: 'view', label: 'View Parcel' },
    { key: 'add-crops', label: 'Add Crops' },
    { key: 'log-activity', label: 'Log Activity', disabled: empty, reason: empty ? NO_CROPS : '' },
    { key: 'report-disaster', label: 'Report Disaster', disabled: empty, reason: empty ? NO_CROPS : '', tone: 'rose' },
    { key: 'force-harvest', label: 'Force Harvest', disabled: Boolean(noForce), reason: noForce, tone: 'rose' },
  ]
}

// The crops of a parcel that are still growing (Report Disaster and Log Activity start with them), each with its name.
export const growingCropsOf = (crops) => (crops || [])
  .filter((c) => c.status === 'Planted' || c.status === 'Near Harvest')
  .map((c) => ({ ...c, label: `${c.crop_type_name || 'Crop'}${c.variety_used ? ` (${c.variety_used})` : ''}` }))
