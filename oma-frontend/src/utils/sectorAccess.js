// What a Focal Person of one sector is shown. The server holds the limit (it refuses the other sector's records and addresses); this only
// keeps menus, pages and choices from offering what it would refuse. `limit` is /accounts/me/'s sector_limit: 'FARMERS', 'FISHERFOLK',
// NO_SECTOR for a Focal Person the Admin has not assigned a sector to yet (nothing of either sector, and none of the pages that list
// them), or null for everyone who is not limited by sector (the Admin, "Both", farmers, fisherfolk and cooperatives).
// No screen and no network here.

export const NO_SECTOR = 'NONE'
// Pages that list or report on the records of whichever sector the person works with: no sector's own, but closed to someone with none.
const ASSIGNED_PAGES = ['/barangays', '/reports', '/citizen-accounts', '/cooperative-accounts']

export const SECTOR_LABEL = { FARMERS: 'Farmers', FISHERFOLK: 'Fisherfolk', BOTH: 'Both Farmers and Fisherfolk' }

const FARMERS_PAGES = ['/farmers', '/crop-records', '/crop-monitoring', '/forecasting', '/crop-assistance', '/organizations/farmers']
const FISHERFOLK_PAGES = ['/fisherfolk', '/fisheries', '/aquaculture-records', '/fisheries-monitoring', '/fisheries-forecasting',
  '/fisheries-assistance', '/organizations/fisherfolk']

const under = (path, pages) => pages.some((page) => path === page || path.startsWith(`${page}/`))

// The sector an address belongs to; null for a page both share (Dashboard, Reports, account lists, profile, Help...).
export function sectorOfAddress(to) {
  const [path, query] = String(to || '').split('?')
  if (path === '/disaster') {
    const params = new URLSearchParams(query || '')
    if (params.get('tab') === 'fisheries' || params.get('report')) return 'FISHERFOLK'
    return params.get('tab') === 'farmer' ? 'FARMERS' : null      // bare /disaster: the page opens the person's own tab
  }
  if (under(path, FISHERFOLK_PAGES)) return 'FISHERFOLK'
  return under(path, FARMERS_PAGES) ? 'FARMERS' : null
}

// A page that is no sector's but shows the records of the person's sectors (the lists, reports and the disaster page): closed to a Focal Person
// with no sector assigned.
const needsASector = (to) => {
  const path = String(to || '').split('?')[0]
  return path === '/disaster' || under(path, ASSIGNED_PAGES)
}

// The choices of a list (report types, kinds, tabs) this person may pick. `sectorOf(item)` is 'FARMERS', 'FISHERFOLK' or nothing (shared).
export const allowedOf = (items, limit, sectorOf) => (limit ? items.filter((item) => !sectorOf(item) || sectorOf(item) === limit) : items)

export const sectorAllows = (limit, to) => (limit === NO_SECTOR ? !sectorOfAddress(to) && !needsASector(to) : allowedOf([to], limit, sectorOfAddress).length === 1)

// Menu groups without the other sector's entries, and without groups left empty.
export function menuFor(groups, limit) {
  if (!limit) return groups
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => sectorAllows(limit, item.to)) }))
    .filter((group) => group.items.length > 0)
}
