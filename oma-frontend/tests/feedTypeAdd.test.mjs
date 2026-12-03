// "+ Add Feed Type" at the end of the Feeding Log's Feed Type box: only Admin sees it, what the window needs, what counts as a repeat or a taken
// Feeding Order, what is sent (the body Fisheries Settings > Feed Types sends), how the list and the stages look after saving, and how the
// screens are wired. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const {
  ADD_FEED_TYPE, EMPTY_FEED_TYPE, GROWTH_STAGE_OPTIONS, canAddFeedType, feedTypeProblem, feedTypePayload, withFeedType,
} = await import(here('src/pages/Monitoring/feedTypeAdd.js').href)
const { feedChoices, choiceStates, stageSuggestion } = await import(here('src/pages/Monitoring/feedStages.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

const feed = (id, name, stage_order = null, duration_days = null, growth_stage = '') => ({ id, name, stage_order, duration_days, growth_stage, description: '' })
const LIST = [feed(1, 'Commercial Pellet Feed'), feed(3, 'Starter/Fingerling Feed', 1, 31), feed(4, 'Grower Feed', 2, 60), feed(5, 'Production Feed', 3, 60), feed(6, 'Finisher Feed', 4, 30)]
const FULL = { ...EMPTY_FEED_TYPE, name: 'Breeder Feed', stage_order: '5', duration_days: '45', growth_stage: 'Adult' }

// ── who: Admin only (not the Focal Person, not a fisherfolk account)
eq(['ADMIN', 'EVALUATOR', 'CITIZEN', 'FARMER', undefined, ''].map(canAddFeedType), [true, false, false, false, false, false], 'only Admin')
ok(ADD_FEED_TYPE !== '' && !LIST.some((f) => f.name === ADD_FEED_TYPE), 'a value no real feed can have')

// ── the growth stages are the ones Fisheries Settings > Feed Types offers
eq(GROWTH_STAGE_OPTIONS, ['Fry', 'Fingerling', 'Juvenile', 'Adult'], 'the same four stages')
eq(EMPTY_FEED_TYPE, { name: '', stage_order: '', duration_days: '', growth_stage: '' }, 'an empty window: any stage, no order, no duration')

// ── what stops a feed from being saved
eq(feedTypeProblem(FULL, LIST), '', 'a complete feed')
eq(feedTypeProblem({ ...FULL, name: '   ' }, LIST), 'Enter the feed type name.', 'a name is needed')
eq(feedTypeProblem({ ...FULL, name: 'x'.repeat(101) }, LIST), 'The feed type name can be at most 100 characters.', 'the length of the column')
for (const again of ['Grower Feed', 'grower feed', '  GROWER   FEED ', 'Grower-Feed', 'grower feed.']) {
  eq(feedTypeProblem({ ...FULL, name: again }, LIST), "A feed type named 'Grower Feed' already exists. Pick it from the list.", `a repeat: ${again}`)
}
eq(feedTypeProblem({ ...FULL, stage_order: '2' }, LIST), "Feeding order 2 is already used by 'Grower Feed'. Pick another number.", 'a taken order names the feed')
// a feed that can be used at any age: both blank
eq(feedTypeProblem({ ...FULL, stage_order: '', duration_days: '' }, LIST), '', 'both blank is allowed: usable at any age')
const BOTH = 'Enter both the Feeding Order and the Duration (days), or leave both blank for a feed that can be used at any age.'
eq(feedTypeProblem({ ...FULL, duration_days: '' }, LIST), BOTH, 'an order alone is not a stage')
eq(feedTypeProblem({ ...FULL, stage_order: '' }, LIST), BOTH, 'a duration alone is not a stage')
for (const bad of ['0', '-1', '2.5', 'x', '32001']) eq(feedTypeProblem({ ...FULL, stage_order: bad }, LIST), 'Feeding Order must be a whole number from 1 to 32000.', `order ${bad}`)
for (const bad of ['0', '-4', '12.5', 'x', '3651']) eq(feedTypeProblem({ ...FULL, duration_days: bad }, LIST), 'Duration must be a whole number of days from 1 to 3650.', `duration ${bad}`)
eq(feedTypeProblem({ ...FULL, growth_stage: 'Elder' }, LIST), 'Choose one of the growth stages in the list.', 'a stage that is not in the list')
eq(feedTypeProblem({ ...FULL, growth_stage: '' }, LIST), '', 'any stage')

// ── what is sent: the body Fisheries Settings > Feed Types sends
eq(feedTypePayload({ ...FULL, name: '  Breeder   Feed ' }), { name: 'Breeder Feed', description: '', growth_stage: 'Adult', stage_order: 5, duration_days: 45 }, 'tidied name, numbers as numbers')
eq(feedTypePayload({ ...EMPTY_FEED_TYPE, name: 'Treats' }), { name: 'Treats', description: '', growth_stage: '', stage_order: null, duration_days: null }, 'blank order and duration are null')

// ── the list after saving: the new feed joins it once, the old list is not changed
const added = feed(8, 'Breeder Feed', 5, 45, 'Adult')
const after = withFeedType(LIST, added)
eq(after.length, LIST.length + 1, 'one more')
eq(LIST.length, 5, 'the old list is untouched')
eq(withFeedType(after, added).length, after.length, 'adding the same one again does not double it')

// ── and the stages work from its saved order and duration at once
const choices = feedChoices(after)
eq(choices.map((c) => c.name), ['Starter/Fingerling Feed', 'Grower Feed', 'Production Feed', 'Finisher Feed', 'Breeder Feed', 'Commercial Pellet Feed', 'Others'], 'it sits in its feeding order')
eq(choices.find((c) => c.name === 'Breeder Feed'), { value: 'Breeder Feed', name: 'Breeder Feed', duration: 45, order: 5 }, 'with its saved duration')
eq(stageSuggestion(choices, 181).value, 'Breeder Feed', 'day 181: the cycle is on the new stage (31+60+60+30 days before it)')
eq(stageSuggestion(choices, 63).value, 'Grower Feed', 'a younger cycle is unchanged')
const at181 = Object.fromEntries(choiceStates(choices, 181).map((c) => [c.name, c.completed ? 'completed' : c.current ? 'current' : 'open']))
eq(at181['Finisher Feed'], 'completed', 'the stage before it is now completed')
eq(at181['Breeder Feed'], 'current', 'the new one is current and selectable')
// a feed with no order and no duration is open at any age
const any = feedChoices(withFeedType(LIST, feed(9, 'Treats')))
eq(Object.fromEntries(choiceStates(any, 63).map((c) => [c.name, c.completed]))['Treats'], false, 'an any-age feed is never completed')

// ── the screens
const log = read('src/pages/Monitoring/AquacultureCycleDetailModal.jsx')
ok(log.includes('canAddFeedType(user?.role)') && log.includes('ADD_FEED_TYPE'), 'the Feeding Log offers the choice by role')
ok(log.includes('+ Add Feed Type') && log.includes('<AddFeedTypeModal'), 'the choice opens the window')
ok(/\{canAdd[A-Za-z]* && <option value=\{ADD_FEED_TYPE\}>\+ Add Feed Type<\/option>\}/.test(log), 'the option is only rendered for Admin, after the other feeds')
ok(log.includes('withFeedType(') && log.includes('feed_type: added.name'), 'the saved feed joins the list and is selected in this form')
const modal = read('src/pages/Monitoring/AddFeedTypeModal.jsx')
ok(modal.includes("api.post('/fisheries/feed-types/'"), 'it saves through the Fisheries Settings list')
for (const piece of ['Feed Type Name', 'Feeding Order', 'Duration (Days)', 'Growth Stage', 'form="add-feed-type-form"']) ok(modal.includes(piece), `the window has ${piece}`)
const settings = read('src/pages/FisheriesSettings/FeedTypePage.jsx')
ok(settings.includes('GROWTH_STAGE_OPTIONS') && !settings.includes("const GROWTH_STAGE_OPTIONS = ['Fry'"), 'Settings and the window share one list of growth stages')

console.log(`feedTypeAdd: ${n} checks passed`)
