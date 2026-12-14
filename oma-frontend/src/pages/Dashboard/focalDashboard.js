// The Focal Person Dashboard: the line under the heading, the four counts and where each leads, and the ongoing disasters. `limit` is the
// account's sector_limit ('FARMERS', 'FISHERFOLK', or null for Both / not set); `board` is /production/dashboard/activity-status/.
// No screen and no network here.

export const sectorsOf = (limit) => (limit === 'FARMERS' ? ['crop'] : limit === 'FISHERFOLK' ? ['fisheries'] : ['crop', 'fisheries'])

const SECTOR_WORDS = { FARMERS: 'Farmers', FISHERFOLK: 'Fisherfolk', BOTH: 'Farmers and Fisherfolk' }

export function areaLine(user) {
  const barangays = user?.barangays?.length ? user.barangays.join(', ') : 'No barangay assigned yet'
  return `${barangays} · ${SECTOR_WORDS[user?.monitoring_sector] || 'Sector not set'}`
}

const MONITORING = { crop: '/crop-monitoring', fisheries: '/fisheries-monitoring?tab=stocking' }
const PAGES = {
  overdue: MONITORING,
  due_today: MONITORING,
  harvest_soon: { crop: '/crop-monitoring?filter=for_harvest', fisheries: '/fisheries-monitoring?tab=stocking' },
  active_disasters: { crop: '/disaster?tab=farmer', fisheries: '/disaster?tab=fisheries' },
}
const TILES = [
  { key: 'overdue', field: 'overdue', label: 'Overdue activities', tone: 'critical' },
  { key: 'due_today', field: 'due_today', label: 'Due today', tone: 'warn' },
  { key: 'harvest_soon', field: 'harvest_soon', label: 'Harvest within 7 days', tone: 'neutral' },
  { key: 'disasters', field: 'active_disasters', label: 'Disasters not yet recovered', tone: 'disaster' },
]
const LABEL = { crop: 'Crop', fisheries: 'Fisheries' }

// [{ key, label, tone, value (null while unknown), links: [{ label, to }] }]: a link for each sector the person works with.
export function focalTiles(board, limit) {
  const sectors = sectorsOf(limit)
  return TILES.map(({ key, field, label, tone }) => ({
    key, label, tone,
    value: board ? sectors.reduce((sum, s) => sum + (board[s]?.[field] || 0), 0) : null,
    links: sectors.map((s) => ({ label: LABEL[s], to: PAGES[field][s] })),
  }))
}

// The newest ongoing disasters of the person's sectors, each with where it opens.
export function ongoingDisasters(board, limit, max = 5) {
  const sectors = sectorsOf(limit)
  return (board?.active_disasters || [])
    .filter((d) => sectors.includes(d.domain))
    .slice(0, max)
    .map((d) => ({ ...d, to: d.domain === 'crop' ? (d.record_id ? `/crop-monitoring?record=${d.record_id}` : '/disaster?tab=farmer') : `/disaster?report=${d.id}` }))
}
