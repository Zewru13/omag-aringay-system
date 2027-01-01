import { activeNavKey } from '../pages/Account/accountNav.js'

// Where the phone's back button goes. No screen and no network here, so it can be tested on its own.
//
// `step` is how many pages were opened in this tab before this one (see historyStep in pageMemory.js). After the first page, Back is the browser's own
// Back: the page you came from, whichever it was. A page opened straight from outside (a bookmark, a link in an email) has no such page, so
// Back goes to the one it belongs under.
const HOMES = ['/dashboard', '/my-account']

const PARENTS = [
  [/^\/farmers\/[^/]+$/, '/farmers'],
  [/^\/fisheries\/[^/]+$/, '/fisherfolk'],
  [/^\/organizations\/farmers\/[^/]+$/, '/farmers?tab=organizations'],
  [/^\/organizations\/fisherfolk\/[^/]+$/, '/fisherfolk?tab=organizations'],
  [/^\/member-records\/.+$/, '/member-records'],
]

// The phone shows the back button only where it is needed: on a page that a button or link of another page opened (`linked`), and on the page of
// one record, which is never in the menu. A page opened from the menu has none, and neither has Home.
export const needsBack = ({ pathname, linked }) => !HOMES.includes(pathname) && (linked || PARENTS.some(([pattern]) => pattern.test(pathname)))

// `nav` is the account's menu (accountNav); staff have none.
function parentOf(pathname, search, nav) {
  const parent = PARENTS.find(([pattern]) => pattern.test(pathname))
  if (parent) return parent[1]
  if (!nav) return '/dashboard'
  return pathname !== '/more' && activeNavKey(nav, pathname, search) === 'more' ? '/more' : '/my-account'
}

export const backTarget = ({ step, pathname, search = '', nav = null }) => (step > 0 ? -1 : parentOf(pathname, search, nav))

// Pressing the menu entry of the page you are on must not add a step, or Back would seem to do nothing.
export const isSameAddress = ({ pathname, search }, to) => `${pathname}${search}` === to
