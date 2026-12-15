// The menu of a farmer, fisherfolk or organization account: five entries, the same names in the same order on the phone tab bar and on
// the computer sidebar (both read this file, so they cannot disagree). The fifth entry, More, holds the rest. No screen and no network
// here, so the menu can be tested on its own. `icon` is a name; AccountIcon.jsx draws it.

// Which account this is, from the flags of AuthContext. Staff (Admin, Focal Person) have no account menu: null.
export function accountKind({ isFarmer, isFisherfolk, isOrg, orgType } = {}) {
  if (isFarmer) return 'farmer'
  if (isFisherfolk) return 'fisherfolk'
  if (isOrg) return orgType === 'FISHERFOLK_ORG' ? 'orgFish' : 'orgFarm'
  return null
}

// Crop green for a farmer and a farmers' organization, fisheries blue for a fisherfolk and a fisherfolk organization.
export const accountTheme = (kind) => (kind === 'fisherfolk' || kind === 'orgFish' ? 'fish' : 'crop')

const HOME = { key: 'home', to: '/my-account', label: 'Home', icon: 'home' }
const MORE = { key: 'more', to: '/more', label: 'More', icon: 'more' }
const PROFILE = { key: 'profile', to: '/my-profile', label: 'My profile', icon: 'profile' }
// Help is the one help page: how to use each page, common questions and About This System.
const HELP = { key: 'help', to: '/help', label: 'Help', icon: 'help' }
const BORROW = { key: 'borrow', to: '/my-equipment', label: 'Borrow equipment', icon: 'borrow' }

// A farmer or fisherfolk who belongs to an organization can also borrow its equipment (`isMember`).
function personNav({ records, assistance, forecast }, isMember) {
  return {
    main: [HOME, records, { key: 'assistance', to: assistance, label: 'Assistance', icon: 'assistance' }, { key: 'disasters', to: '/disaster', label: 'Disasters', icon: 'disaster' }, MORE],
    more: [{ key: 'forecast', to: forecast, label: 'Forecast', icon: 'forecast' }, ...(isMember ? [BORROW] : []), PROFILE, HELP],
  }
}

// A cooperative works on its members' crops or ponds. The phone's tab bar keeps its five entries (`main`) and its More screen lists the rest
// (`more`); the computer's sidebar (`side`, then `sideMore`) has the working pages in the open: records, monitoring, forecasting and disaster
// reports, with Farm Parcels for a farmers organization. Only the farmers' or the fisherfolk's own pages are ever listed.
function orgNav(assistance, { kind, records, parcels, monitoring, forecast, disasters }) {
  const members = { key: 'members', to: '/my-organization', label: 'Members', icon: 'members' }
  const assistanceEntry = { key: 'assistance', to: assistance, label: 'Assistance', icon: 'assistance' }
  const working = [...(parcels ? [parcels] : []), monitoring, forecast, disasters]
  const rest = [
    { key: 'equipment', to: '/my-organization?tab=equipment', label: 'Equipment', icon: 'equipment' },
    { key: 'reports', to: '/member-reports', label: 'Reports', icon: 'reports' },
    { key: 'officers', to: '/my-organization?tab=officers', label: 'Officers', icon: 'officers' },
    { ...PROFILE, label: 'Organization profile' }, HELP,
  ]
  return {
    main: [HOME, members, { ...records, label: 'Records' }, assistanceEntry, MORE],
    more: [...working, ...rest],
    side: [HOME, members, records, ...working, assistanceEntry],
    sideMore: rest,
    kind,
  }
}

export function accountNav(kind, { isMember = false } = {}) {
  if (kind === 'farmer') {
    return personNav({ records: { key: 'crops', to: '/crop-monitoring', label: 'Crops', icon: 'crop' }, assistance: '/crop-assistance', forecast: '/forecasting' }, isMember)
  }
  if (kind === 'fisherfolk') {
    return personNav({ records: { key: 'cycles', to: '/fisheries-monitoring', label: 'Cycles', icon: 'cycle' }, assistance: '/fisheries-assistance', forecast: '/fisheries-forecasting' }, isMember)
  }
  if (kind === 'orgFish') {
    return orgNav('/fisheries-assistance', {
      kind,
      records: { key: 'records', to: '/member-records', label: 'Aquaculture Records', icon: 'cycle' },
      monitoring: { key: 'monitoring', to: '/member-monitoring', label: 'Aquaculture Monitoring', icon: 'monitor' },
      forecast: { key: 'forecast', to: '/member-forecast', label: 'Fisheries Forecasting', icon: 'forecast' },
      disasters: { key: 'member-disasters', to: '/disaster', label: 'Fisheries Disaster Reports', icon: 'disaster' },
    })
  }
  if (kind === 'orgFarm') {
    return orgNav('/crop-assistance', {
      kind,
      records: { key: 'records', to: '/member-records', label: 'Crop Records', icon: 'crop' },
      parcels: { key: 'parcels', to: '/member-parcels', label: 'Farm Parcels', icon: 'parcel' },
      monitoring: { key: 'monitoring', to: '/member-monitoring', label: 'Crop Monitoring', icon: 'monitor' },
      forecast: { key: 'forecast', to: '/member-forecast', label: 'Crop Forecasting', icon: 'forecast' },
      disasters: { key: 'member-disasters', to: '/disaster', label: 'Crop Disaster Reports', icon: 'disaster' },
    })
  }
  return { main: [], more: [] }
}

// The organization's page still holds several views behind ?tab=: which menu entry each one belongs to.
const ORG_TAB_KEY = { equipment: 'more', borrowed: 'more', 'borrowed-history': 'more', officers: 'more' }

const pathOf = (to) => to.split('?')[0]
const under = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`)

// The main entry a location belongs to (a page listed under More lights More); null when it is outside the menu.
// The same for the computer sidebar of an organization (`side`): each working page lights its own entry; the rest light More.
export function activeSideKey(nav, pathname, search = '') {
  if (!nav.side) return activeNavKey(nav, pathname, search)
  if (pathname === '/my-organization') {
    const tab = new URLSearchParams(search).get('tab')
    return ORG_TAB_KEY[tab] ? 'more' : 'members'
  }
  const entry = nav.side.find((e) => e.key !== 'home' && under(pathname, pathOf(e.to))) || nav.side.find((e) => under(pathname, pathOf(e.to)))
  if (entry) return entry.key
  return nav.sideMore.some((e) => under(pathname, pathOf(e.to))) ? 'more' : null
}

export function activeNavKey(nav, pathname, search = '') {
  if (pathname === '/my-organization' && nav.main.some((e) => e.key === 'members')) {
    return ORG_TAB_KEY[new URLSearchParams(search).get('tab')] || 'members'
  }
  const main = nav.main.find((e) => under(pathname, pathOf(e.to)))
  if (main) return main.key
  return nav.more.some((e) => under(pathname, pathOf(e.to))) ? 'more' : null
}
