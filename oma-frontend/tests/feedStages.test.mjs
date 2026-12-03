// The Feeding Log's feed stages: the Feed Types list from Fisheries Settings (each with an optional Duration and Feeding Order), which feed a
// cycle of a given age is on, which it has outgrown, and how the options read. No screen and no network; the durations below are test values only.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const { daysRunning, feedChoices, feedLabel, choiceStates, stageSuggestion } = await import(here('src/pages/Monitoring/feedStages.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const feed = (id, name, stage_order = null, duration_days = null) => ({ id, name, stage_order, duration_days })
// As the settings list returns them (any order), with test durations.
const SETTINGS = [
  feed(9, 'Natural Pond Food'), feed(3, 'Production Feed', 3, 60), feed(1, 'Starter/Fingerling Feed', 1, 31), feed(7, 'Commercial Pellet Feed'),
  feed(4, 'Finisher Feed', 4, 30), feed(2, 'Grower Feed', 2, 60),
]
const names = (list) => list.map((c) => c.name)
const stateAt = (settings, days) => Object.fromEntries(choiceStates(feedChoices(settings), days).map((c) => [c.name, c.completed ? 'completed' : c.current ? 'current' : 'open']))

// ── the age of a cycle: the stocking date to the feeding date
eq(daysRunning('2026-01-01', '2026-01-01'), 0, 'the stocking day is day 0')
eq(daysRunning('2026-01-01', '2026-02-01'), 31, 'a month')
eq(daysRunning('2026-03-30', '2026-04-02'), 3, 'across a month end')
eq(daysRunning('2026-06-01', '2026-05-30'), -2, 'before stocking')
eq(daysRunning('', '2026-05-30'), null, 'no stocking date')
eq(daysRunning('2026-05-30', ''), null, 'no feeding date')
eq(daysRunning(null, undefined), null, 'nothing')

// ── the options: the feeds in their feeding order, then the others, then Others
eq(names(feedChoices(SETTINGS)), ['Starter/Fingerling Feed', 'Grower Feed', 'Production Feed', 'Finisher Feed', 'Commercial Pellet Feed', 'Natural Pond Food', 'Others'],
  'feeding order first, then the rest by name, Others last')
eq(feedChoices(SETTINGS).at(-1), { value: 'Others', name: 'Others', duration: null, order: null }, 'Others is offered even when settings has no row for it')
eq(feedChoices(SETTINGS)[0], { value: 'Starter/Fingerling Feed', name: 'Starter/Fingerling Feed', duration: 31, order: 1 }, 'the shape of a choice')
const withOthers = feedChoices([...SETTINGS, feed(20, 'Others', null, 14)])
eq(names(withOthers).filter((x) => x === 'Others').length, 1, 'a settings row called Others is the Others option, not a second one')
eq(withOthers.at(-1).duration, 14, 'and its duration shows')
eq(names(feedChoices([])), ['Starter/Fingerling Feed', 'Grower Feed', 'Production Feed', 'Finisher Feed', 'Natural Pond Food', 'Others'], 'no list from settings: the feeds the log always offered, without durations')
eq(feedChoices(undefined).every((c) => c.duration === null && c.order === null), true, 'and no stages')

// ── how an option reads
eq(feedLabel({ name: 'Grower Feed', duration: 60 }), 'Grower Feed (60 days)', 'name and duration')
eq(feedLabel({ name: 'Starter/Fingerling Feed', duration: 31 }), 'Starter/Fingerling Feed (31 days)', 'the first feed')
eq(feedLabel({ name: 'Quick Feed', duration: 1 }), 'Quick Feed (1 day)', 'one day')
eq(feedLabel({ name: 'Natural Pond Food', duration: null }), 'Natural Pond Food', 'no duration set: just the name')

// ── which feed a cycle of a given age is on (Starter 31, Grower 60, Production 60, Finisher 30)
eq(stateAt(SETTINGS, 0)['Starter/Fingerling Feed'], 'current', 'stocking day: Starter')
eq(stateAt(SETTINGS, 30)['Starter/Fingerling Feed'], 'current', 'day 30 is still the 31st day of Starter')
eq(stateAt(SETTINGS, 31)['Starter/Fingerling Feed'], 'completed', 'day 31: Starter has run its 31 days')
eq(stateAt(SETTINGS, 31)['Grower Feed'], 'current', 'and Grower begins')
eq(stateAt(SETTINGS, 90)['Grower Feed'], 'current', 'Grower runs through day 90')
eq(stateAt(SETTINGS, 91)['Production Feed'], 'current', 'Production begins on day 91')
eq(stateAt(SETTINGS, 151)['Finisher Feed'], 'current', 'Finisher begins on day 151')
// the example of the request: Starter 31 days, the cycle already 60 days old
eq(stateAt(SETTINGS, 60), { 'Starter/Fingerling Feed': 'completed', 'Grower Feed': 'current', 'Production Feed': 'open', 'Finisher Feed': 'open', 'Commercial Pellet Feed': 'open', 'Natural Pond Food': 'open', Others: 'open' },
  'day 60: Starter completed, Grower current, later stages and the feeds outside the order stay open')
// past the last stage: the last one stays current and selectable, every earlier one is completed
eq(stateAt(SETTINGS, 181), { 'Starter/Fingerling Feed': 'completed', 'Grower Feed': 'completed', 'Production Feed': 'completed', 'Finisher Feed': 'current', 'Commercial Pellet Feed': 'open', 'Natural Pond Food': 'open', Others: 'open' },
  'past every duration')
eq(stateAt(SETTINGS, 400)['Finisher Feed'], 'current', 'long past: the last feed is still the one to use')
// each cycle is its own age
eq([stateAt(SETTINGS, 10)['Grower Feed'], stateAt(SETTINGS, 45)['Grower Feed']], ['open', 'current'], 'two cycles, two answers')
// before stocking, or no age: nothing is decided
for (const age of [-1, null, undefined]) eq(Object.values(stateAt(SETTINGS, age)).every((s) => s === 'open'), true, `age ${age}: nothing disabled`)

// ── only what has been configured counts: no invented durations
const NOTHING_SET = [feed(1, 'Starter/Fingerling Feed', 1), feed(2, 'Grower Feed', 2), feed(3, 'Production Feed', 3), feed(4, 'Finisher Feed', 4), feed(5, 'Natural Pond Food')]
eq(Object.values(stateAt(NOTHING_SET, 100)).every((s) => s === 'open'), true, 'feeds in order but with no duration yet: nothing is disabled')
eq(stageSuggestion(feedChoices(NOTHING_SET), 100), null, 'and no stage is suggested (the log keeps its earlier suggestion)')
const SOME = [feed(1, 'Starter/Fingerling Feed', 1, 31), feed(2, 'Grower Feed', 2), feed(3, 'Production Feed', 3, 60)]
eq(stateAt(SOME, 40), { 'Starter/Fingerling Feed': 'completed', 'Grower Feed': 'open', 'Production Feed': 'current', Others: 'open' }, 'a feed with no duration is skipped; the next configured one takes over')
const ONLY_DURATION = [feed(1, 'Natural Pond Food', null, 15), feed(2, 'Starter/Fingerling Feed', 1, 31)]
eq(stateAt(ONLY_DURATION, 200)['Natural Pond Food'], 'open', 'a duration without a feeding order is shown, never used to disable')

// ── the suggestion
const at = (days) => stageSuggestion(feedChoices(SETTINGS), days)
eq(at(0).value, 'Starter/Fingerling Feed', 'a new cycle: Starter')
eq(at(60).value, 'Grower Feed', 'day 60: Grower')
eq(at(500).value, 'Finisher Feed', 'long past: the last feed')
ok(at(60).note.includes('60 days old') && at(60).note.includes('Fisheries Settings'), 'the note says the age and where the stages come from')
ok(at(500).note.includes('past the last feed stage'), 'the note says when every stage is over')
eq(at(-3), null, 'before stocking: none')

// ── labels of the options as the form shows them
const labels = Object.fromEntries(choiceStates(feedChoices(SETTINGS), 60).map((c) => [c.name, c.label]))
eq(labels['Starter/Fingerling Feed'], 'Starter/Fingerling Feed (31 days) - completed', 'a finished stage says so')
eq(labels['Grower Feed'], 'Grower Feed (60 days)', 'the current stage reads plainly')
eq(labels['Natural Pond Food'], 'Natural Pond Food', 'a feed with no duration')

// ── the screens
const log = read('src/pages/Monitoring/AquacultureCycleDetailModal.jsx')
ok(log.includes("api.get('/fisheries/feed-types/')"), 'the Feeding Log reads the Feed Types from settings')
ok(log.includes('disabled={o.completed}') && log.includes('{o.label}'), 'completed stages are disabled in the dropdown, with their labels')
ok(log.includes('stageSuggestion('), 'the Feeding Log suggests from the configured stages')
ok(log.includes("'hito'") && log.includes('HITO_CRUMBLE_DAYS'), "Hito's own crumble/pellet rule is still there")
const many = read('src/pages/Monitoring/LogOnManyCyclesModal.jsx')
ok(many.includes('feedLabel(') && many.includes("api.get('/fisheries/feed-types/')"), 'Log on many cycles shows the durations')
ok(!many.includes('completed'), 'and decides nothing by age: its workflow is unchanged')
const settings = read('src/pages/FisheriesSettings/FeedTypePage.jsx')
for (const piece of ['duration_days', 'stage_order', 'Duration (days)', 'Feeding Order']) ok(settings.includes(piece), `Fisheries Settings > Feed Types has ${piece}`)

console.log(`feedStages: ${n} checks passed`)
