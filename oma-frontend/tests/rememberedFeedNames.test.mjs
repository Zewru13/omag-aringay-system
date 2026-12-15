// A feed name typed under Custom Feed is remembered: the Other Feed Type box of the Feeding Log (one cycle, and many cycles at once) offers the
// names staff typed before, between the fixed choices and Custom Feed. Picking one is saved as that feed's name, exactly as if it had been typed.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const { OTHER_FEED_OPTIONS, otherFeedChoices } = await import(new URL('../src/pages/Monitoring/cycleLogForms.js', import.meta.url).href)

const fixed = OTHER_FEED_OPTIONS.filter((o) => o !== 'Custom Feed')

// ── nothing remembered: the same eight choices, Custom Feed last
eq(otherFeedChoices([]), OTHER_FEED_OPTIONS, 'nothing remembered')
eq(otherFeedChoices(null), OTHER_FEED_OPTIONS, 'not loaded yet')

// ── remembered names come after the fixed choices and before Custom Feed, once each
eq(otherFeedChoices(['Azolla', 'Banana Trunk Meal']), [...fixed, 'Azolla', 'Banana Trunk Meal', 'Custom Feed'], 'remembered names go before Custom Feed')
eq(otherFeedChoices(['rice bran', ' azolla ', 'Azolla']), [...fixed, 'azolla', 'Custom Feed'], 'a fixed choice or a repeat is not offered twice')

// ── a name already chosen (a draft, or a name since deleted from the list) stays selectable
eq(otherFeedChoices([], 'Moringa Leaf Meal'), [...fixed, 'Moringa Leaf Meal', 'Custom Feed'], 'the chosen name stays')
eq(otherFeedChoices(['Azolla'], 'azolla'), [...fixed, 'Azolla', 'Custom Feed'], 'the chosen name is not repeated')
eq(otherFeedChoices([], 'Custom Feed'), OTHER_FEED_OPTIONS, 'Custom Feed itself is not added')

// ── both forms use it and ask for the feed_name list
const single = read('src/pages/Monitoring/AquacultureCycleDetailModal.jsx')
const many = read('src/pages/Monitoring/LogOnManyCyclesModal.jsx')
for (const [label, src] of [['Feeding Log', single], ['Log on many cycles', many]]) {
  ok(src.includes("useRememberedChoices('feed_name')"), `${label} loads the remembered feed names`)
  ok(src.includes('otherFeedChoices('), `${label} offers them in the Other Feed Type box`)
}

// ── an Admin manages the names in Fisheries Settings
ok(read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx').includes('kind="feed_name"'), 'Fisheries Settings manages the feed names')

console.log(`${n} checks passed`)
