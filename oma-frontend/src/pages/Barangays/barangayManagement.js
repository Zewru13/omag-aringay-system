// Barangay Management: for each barangay a Focal Person looks after, the counts of their sector and the list each opens, already showing
// that barangay. The counts are GET /accounts/my-barangays/. No screen and no network here.

const at = (path, barangay) => {
  const [base, query] = path.split('?')
  const params = new URLSearchParams(query || '')
  if (barangay) params.set('barangay', barangay)
  const text = params.toString()
  return text ? `${base}?${text}` : base
}

const COLUMNS = {
  FARMERS: [
    { key: 'farmers', label: 'Farmers', path: '/farmers?tab=registry' },
    { key: 'farmers_cooperatives', label: 'Farmers Organizations', path: '/farmers?tab=organizations' },
    { key: 'farmer_accounts', label: 'Farmer Accounts', path: '/citizen-accounts' },
    { key: 'farmers_cooperative_accounts', label: 'Organization Accounts', path: '/cooperative-accounts' },
  ],
  FISHERFOLK: [
    { key: 'fisherfolk', label: 'Fisherfolk', path: '/fisherfolk?tab=registry' },
    { key: 'fisherfolk_cooperatives', label: 'Fisherfolk Organizations', path: '/fisherfolk?tab=organizations' },
    { key: 'fisherfolk_accounts', label: 'Fisherfolk Accounts', path: '/citizen-accounts?tab=fisherfolk' },
    { key: 'fisherfolk_cooperative_accounts', label: 'Organization Accounts', path: '/cooperative-accounts?tab=fisherfolk' },
  ],
}

// The count columns of the sectors (['FARMERS'], ['FISHERFOLK'] or both), each with `to(barangay)`: its list on that barangay.
export const columnsFor = (sectors) => sectors.flatMap((sector) => COLUMNS[sector] || [])
  .map(({ key, label, path }) => ({ key, label, to: (barangay) => at(path, barangay) }))

// The whole lists of their sectors, every barangay at once.
export const listLinks = (sectors) => sectors.flatMap((sector) => COLUMNS[sector] || []).map(({ key, label, path }) => ({ key, label, to: path }))

// The barangay a list was opened for (?barangay=), or '' for all.
export const barangayFromAddress = (search) => new URLSearchParams(search || '').get('barangay') || ''
