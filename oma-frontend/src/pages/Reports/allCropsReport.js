// The All Crops report of the Reports page: every crop record on file, whatever its status, as a printable report, read from
// GET /reports/all-crops/. No screen and no network here, so the rules can be tested on their own.

export const ALL_CROPS_PATH = '/reports/all-crops/'
export const CROP_TYPES_PATH = '/production/crop-types/'

// Every filter the report takes (the names are the backend's), empty by default.
export const NO_ALL_CROPS_FILTERS = { barangay: '', crop: '', status: '', planted_from: '', planted_to: '', search: '' }

// The Filters badge: the filters set, not the search bar (it has its own place).
export const activeAllCropsFilterCount = (filters) => Object.keys(NO_ALL_CROPS_FILTERS).filter((k) => k !== 'search' && filters[k]).length

// What the Status column says, which is also what the status filter takes.
export const CROP_STATUS_OPTIONS = ['Planted', 'Near Harvest', 'Late', 'Harvested', 'Forced Harvested', 'Total Loss']

// The crop types as the backend sends them (a list, or a page of one); anything else is an empty list.
export const cropTypesOf = (data) => (Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [])
