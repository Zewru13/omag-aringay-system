// What a page looked like when you left it (its search, filters, tab and page number), so that coming back with Back shows it as it was.
// Kept in memory for this tab only: nothing is stored on the device, and a reload starts clean.
//
// Every page opened in the tab is a numbered step; the number stays the same when a page only changes its own address (?tab=…).
const kept = new Map()

export const historyStep = () => window.history.state?.idx ?? 0

const keyOf = ({ step, pathname, name }) => `${step}|${pathname}|${name}`

export const keep = (at, value) => { kept.set(keyOf(at), value) }

// The value to start with. `arriving` is how the page was reached: only Back (and Forward), 'POP', brings back what was left there.
export function keptValue(at, initial) {
  if (at.arriving === 'POP' && kept.has(keyOf(at))) return kept.get(keyOf(at))
  return typeof initial === 'function' ? initial() : initial
}

// Which steps were opened by a button or link of another page, not from the menu (the phone's menu passes `fromMenu` when it opens a page).
// Kept for the tab, so the back button is still there after a reload. Only step numbers are stored.
const LINKED = 'omag_linked_steps'
const readLinked = () => { try { return new Set(JSON.parse(sessionStorage.getItem(LINKED) || '[]')) } catch { return new Set() } }
let linked = readLinked()
const saveLinked = () => { try { sessionStorage.setItem(LINKED, JSON.stringify([...linked])) } catch { /* no storage: remembered until a reload */ } }

export function rememberArrival(step, byLink) {
  if (byLink) linked.add(step)
  else linked.delete(step)
  saveLinked()
}

// A page just opened says how itself; afterwards (it changed its own address, or was come back to) it is what was remembered.
export const cameByLink = ({ step, arriving, state }) => (arriving === 'PUSH' ? !state?.fromMenu : linked.has(step))

export function clearKept() {
  kept.clear()
  linked = new Set()
  saveLinked()
}

// Coming back to a page that was scrolled to `target`, while its list loads. `held`: it was already there a moment ago.
//   'stay' it is there · 'go' scroll to it · 'wait' the page is not long enough yet · 'stop' it was there and the person moved it
export function scrollMove({ now, target, furthest, held }) {
  if (Math.abs(now - target) <= 1) return 'stay'
  if (furthest < target) return 'wait'
  return held ? 'stop' : 'go'
}
