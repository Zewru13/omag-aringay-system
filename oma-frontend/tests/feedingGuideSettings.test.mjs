// Fisheries Settings > Feeding Guide: the growth-stage rows (kg per 1,000 fish per day by the cycle's age), the months-to-days rule, the worked example and the setup status
// words. No screen, no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(fileURLToPath(here(p)), 'utf8')
const s = await import(here('src/pages/FisheriesSettings/guidanceSettings.js').href)
let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

// months are 30 days: month 3 is days 61 to 90
eq(s.monthsToDays('3', '3'), { start: 61, end: 90 }, 'month 3')
eq(s.monthsToDays('1', '2'), { start: 1, end: 60 }, 'months 1 to 2')
eq(s.monthsToDays('4', ''), { start: 91, end: null }, 'month 4 onward')
eq(s.daysToMonths(61, 90), { from: 3, to: 3 }, 'days 61-90 read back as month 3')
eq(s.daysToMonths(1, null), { from: 1, to: '' }, 'from day 1 onward')
eq(s.daysToMonths(10, 20), null, 'days that are not whole months stay in days')

const stage = { method: 'per_1000_fish', stage_start_day: 61, stage_end_day: 90, kg_per_1000_fish: '6.000', stage_label: 'Grower' }
eq(s.isStageRow(stage), true, 'a stage row'); eq(s.isStageRow({ method: 'biomass_pct' }), false, 'a body-weight row'); eq(s.isStageRow({}), false, 'an old row without a method is a body-weight row')
eq(s.stageSpan(stage), 'Days 61–90 (month 3)', 'a stage that is a whole month'); eq(s.stageSpan({ stage_start_day: 31, stage_end_day: 40 }), 'Days 31–40', 'days that are not months')
eq(s.stageSpan({ stage_start_day: 91, stage_end_day: null }), 'Day 91 onward (month 4 onward)', 'open ended'); eq(s.stageSpan({ stage_start_day: 5, stage_end_day: 5 }), 'Day 5', 'one day')
eq(s.perThousand(stage), '6 kg per 1,000 fish', 'the rate as typed by the Admin')
eq(s.guideRate(stage), '6 kg per 1,000 fish', 'the rate column'); eq(s.guideRate({ method: 'biomass_pct', rate_min_pct: '3', rate_max_pct: '3' }), '3%', 'the body-weight rate')
eq(s.guideMeasure({ method: 'biomass_pct', min_weight_g: '0', max_weight_g: '20' }), '0–20 g', 'the body-weight band')

// the worked example under the form: 2,000 fish at 6 kg per 1,000 fish a day is 12 kg
eq(s.exampleFeed('6'), '2,000 stocked fish × 6 kg per 1,000 fish = 12 kg a day', 'the example in the request')
eq(s.exampleFeed(''), '', 'nothing typed'); eq(s.exampleFeed('0'), '', 'zero is not a rate')

// the setup status
eq(s.coverageDetail({ status: 'Needs configuration' }), 'No growth-stage rule yet: the Feeding Log shows no recommendation.', 'a species that needs its guide')
eq(s.coverageDetail({ status: 'Partly configured', gaps: [[31, 120]], feed_types_missing: ['Grower Feed'] }), 'No rule for days 31–120. No rate for Grower Feed.', 'what is left to configure')
eq(s.coverageDetail({ status: 'Configured', gaps: [], feed_types_missing: [] }), '', 'nothing to do'); eq(s.COVERAGE_TONE['Needs configuration'], 'rose', 'the colour of a species still to configure')

// the wiring
const tab = read('src/pages/FisheriesSettings/FeedingGuidesTab.jsx')
ok(tab.includes('/fisheries/feeding-guides/coverage/') && tab.includes('FeedingGuideCoverage'), 'the tab shows the setup status')
ok(tab.includes('kg_per_1000_fish') && tab.includes('stage_start_day') && tab.includes('schedule') && tab.includes('source'), 'the form takes the stage, the rate, the schedule and the source')
ok(/months/.test(tab) && /Days/.test(tab), 'the age may be counted in days or months')
ok(read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx').includes("label: 'Feeding Guide'"), 'the section is called Feeding Guide')
console.log(`ok - ${n} assertions`)
