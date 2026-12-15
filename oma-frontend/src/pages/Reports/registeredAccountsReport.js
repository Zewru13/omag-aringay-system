// The Registered Accounts report of the Reports page: the registered farmers and fisherfolk who have an activated account, and those who do
// not, read from GET /reports/accounts/. No screen and no network here, so the rules can be tested on their own.

export const ACCOUNTS_PATH = '/reports/accounts/'

// Every filter the report takes (the names are the backend's), empty by default; an empty one means "all" (farmers and fisherfolk, both account states).
export const NO_ACCOUNT_FILTERS = { who: '', account: '', barangay: '', search: '' }

// The Filters badge: the filters set, not the search bar (it has its own place).
export const activeAccountFilterCount = (filters) => Object.keys(NO_ACCOUNT_FILTERS).filter((k) => k !== 'search' && filters[k]).length

// [value the backend takes, what the dropdown says]
export const ACCOUNT_WHO = [
  { value: '', label: 'Farmers and fisherfolk' },
  { value: 'farmers', label: 'Farmers only' },
  { value: 'fisherfolk', label: 'Fisherfolk only' },
]
export const ACCOUNT_STATES = [
  { value: '', label: 'Activated and not activated' },
  { value: 'activated', label: 'Activated accounts only' },
  { value: 'not_activated', label: 'Not activated only' },
]
