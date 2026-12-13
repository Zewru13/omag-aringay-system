// What a Focal Person of one sector is shown. The server holds the limit (it refuses the other sector's records and addresses); this only
// keeps menus, pages and choices from offering what it would refuse. `limit` is /accounts/me/'s sector_limit: 'FARMERS', 'FISHERFOLK', or
// null for everyone who is not limited by sector (the Admin, "Both", a sector not chosen yet, farmers, fisherfolk and cooperatives).
// No screen and no network here.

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

// The choices of a list (report types, kinds, tabs) this person may pick. `sectorOf(item)` is 'FARMERS', 'FISHERFOLK' or nothing (shared).
export const allowedOf = (items, limit, sectorOf) => (limit ? items.filter((item) => !sectorOf(item) || sectorOf(item) === limit) : items)

export const sectorAllows = (limit, to) => allowedOf([to], limit, sectorOfAddress).length === 1

// Menu groups without the other sector's entries, and without groups left empty.
export function menuFor(groups, limit) {
  if (!limit) return groups
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => sectorAllows(limit, item.to)) }))
    .filter((group) => group.items.length > 0)
}
