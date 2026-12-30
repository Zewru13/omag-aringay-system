// The Other Feed box of the Feeding Log (one cycle, and many cycles at once) offers the feed names staff added after the fixed choices, and ends
// with + Add feed.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const { OTHER_FEED_OPTIONS, otherFeedChoices, otherFeedName } = await import(new URL('../src/pages/Monitoring/cycleLogForms.js', import.meta.url).href)

const fixed = OTHER_FEED_OPTIONS
ok(!fixed.includes('Custom Feed'), 'Custom Feed became + Add feed')

// ── nothing remembered: the same eight choices
eq(otherFeedChoices([]), OTHER_FEED_OPTIONS, 'nothing remembered')
eq(otherFeedChoices(null), OTHER_FEED_OPTIONS, 'not loaded yet')

// ── remembered names come after the fixed choices, once each
eq(otherFeedChoices(['Azolla', 'Banana Trunk Meal']), [...fixed, 'Azolla', 'Banana Trunk Meal'], 'remembered names follow them')
eq(otherFeedChoices(['rice bran', ' azolla ', 'Azolla']), [...fixed, 'azolla'], 'a fixed choice or a repeat is not offered twice')

// ── a name already chosen (a draft, or a name since deleted from the list) stays selectable
eq(otherFeedChoices([], 'Moringa Leaf Meal'), [...fixed, 'Moringa Leaf Meal'], 'the chosen name stays')
eq(otherFeedChoices(['Azolla'], 'azolla'), [...fixed, 'Azolla'], 'the chosen name is not repeated')
eq([otherFeedName('Custom Feed', ' Azolla '), otherFeedName('Rice Bran', ''), otherFeedName('', '')], ['Azolla', 'Rice Bran', ''], 'an older draft with a typed name still counts')

// ── both forms use it and ask for the feed_name list
const single = read('src/pages/Monitoring/AquacultureCycleDetailModal.jsx')
const many = read('src/pages/Monitoring/LogOnManyCyclesModal.jsx')
for (const [label, src] of [['Feeding Log', single], ['Log on many cycles', many]]) {
  ok(src.includes("useRememberedChoices('feed_name')"), `${label} loads the remembered feed names`)
  ok(src.includes('otherFeedChoices('), `${label} offers them in the Other Feed box`)
}

// ── an Admin manages the names in Fisheries Settings
ok(read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx').includes('kind="feed_name"'), 'Fisheries Settings manages the feed names')

console.log(`${n} checks passed`)
