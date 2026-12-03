// The Feeding Log's feed stages. The feeds are the Feed Types of Fisheries Settings; each can have a Duration (days) and a Feeding Order.
// The feeds that have both are the stages of a cycle's feeding, in order: a cycle is on the first for its first `duration` days from the
// stocking date, then on the next, and so on. A feed with no order (Natural Pond Food, a commercial pellet feed ...) is open at any age.
// Nothing here invents a duration: a feed with no duration is not a stage yet. No screen and no network.
import { FEED_TYPE_CHOICES } from './cycleLogForms.js'

const OTHERS = 'Others'
const positive = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 && value !== null && value !== '' ? Number(value) : null)
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

// How many days a cycle has been running on the feeding date (the stocking day is day 0). null when either date is missing.
export function daysRunning(stockingDate, feedingDate) {
  if (!stockingDate || !feedingDate) return null
  const [ay, am, ad] = String(stockingDate).slice(0, 10).split('-').map(Number)
  const [by, bm, bd] = String(feedingDate).slice(0, 10).split('-').map(Number)
  if ([ay, am, ad, by, bm, bd].some((x) => !Number.isFinite(x))) return null
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}

// The options of the Feed Type box, from the Feed Types list: the stages in their feeding order, then the other feeds by name, and
// "Others" (which opens its own list) last. With no list at all (settings could not be read) the feeds the log has always offered, with no
// durations. { value, name, duration, order }
export function feedChoices(feedTypes) {
  const rows = Array.isArray(feedTypes) ? feedTypes.filter((f) => f && String(f.name || '').trim()) : []
  if (!rows.length) return FEED_TYPE_CHOICES.map((name) => ({ value: name, name, duration: null, order: null }))
  const all = rows.map((f) => ({ value: f.name.trim(), name: f.name.trim(), duration: positive(f.duration_days), order: positive(f.stage_order) }))
  const others = all.find((c) => c.name.toLowerCase() === OTHERS.toLowerCase())
  const stages = all.filter((c) => c !== others && c.order !== null).sort((a, b) => a.order - b.order || byName(a, b))
  const rest = all.filter((c) => c !== others && c.order === null).sort(byName)
  return [...stages, ...rest, others ? { ...others, value: OTHERS, name: OTHERS, order: null } : { value: OTHERS, name: OTHERS, duration: null, order: null }]
}

// "Grower Feed (60 days)"; no duration set: just the name.
export const feedLabel = (choice) => (choice.duration ? `${choice.name} (${choice.duration} ${choice.duration === 1 ? 'day' : 'days'})` : choice.name)

// The stages (feeds with an order AND a duration, in order) with the days each covers: [start, end) counted from the stocking day. null when
// no feed is a stage yet, or the age is unknown or before stocking.
function stageAt(choices, elapsed) {
  const sequence = choices.filter((c) => c.order !== null && c.duration !== null)
  if (!sequence.length || elapsed === null || elapsed === undefined || elapsed < 0) return null
  let start = 0
  const ranges = sequence.map((c) => { const range = { choice: c, start, end: start + c.duration }; start = range.end; return range })
  // Inside its days: that stage. Past the last one: the last stage stays current.
  const current = ranges.find((r) => elapsed >= r.start && elapsed < r.end) || ranges.at(-1)
  return { ranges, current }
}

// The options for a cycle of this age: each with `completed` (its stage is over: the form disables it), `current` (the stage the cycle is on)
// and the `label` the box shows. Feeds outside the stages, and every future stage, stay open.
export function choiceStates(choices, elapsed) {
  const at = stageAt(choices, elapsed)
  return choices.map((c) => {
    const range = at && at.ranges.find((r) => r.choice === c)
    const current = Boolean(at) && at.current.choice === c
    const completed = Boolean(range) && !current && range.end <= elapsed
    return { ...c, current, completed, label: completed ? `${feedLabel(c)} - completed` : feedLabel(c) }
  })
}

// The feed to suggest for a cycle of this age, with a note saying why; null when the stages are not set up or the age is not known.
export function stageSuggestion(choices, elapsed) {
  const at = stageAt(choices, elapsed)
  if (!at) return null
  const age = `${elapsed} ${elapsed === 1 ? 'day' : 'days'} old`
  const { choice, start, end } = at.current
  const over = elapsed >= end
  return {
    value: choice.name,
    note: over
      ? `This cycle is ${age}, past the last feed stage set in Fisheries Settings, so ${choice.name} stays suggested.`
      : `This cycle is ${age}. ${choice.name} covers days ${start} to ${end - 1} of the cycle, as set in Fisheries Settings.`,
  }
}
