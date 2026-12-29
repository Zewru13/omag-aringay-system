import assert from 'node:assert/strict'

const {
  FORCED_REASONS, FORCED_OTHER, LATE_REASONS, OTHER_REASON, harvestTiming, composeReason, reasonProblem,
  composeForcedReason, forcedProblem, forcedReasonLabel, harvestOpensOn, harvestGate,
} = await import(new URL('../src/pages/Monitoring/harvestReport.js', import.meta.url).href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

// ── how early or late a harvest is (a 100-day crop planted 2026-05-01, expected 2026-08-09)
const P = '2026-05-01'
const E = '2026-08-09'
eq(harvestTiming(P, E, '2026-05-21'), { varianceDays: -80, isEarly: true, isLate: false, percentGrown: 20 }, 'harvest at 20% of the growing time')
eq(harvestTiming(P, E, '2026-08-05').isEarly, false, '4 days early is within the 7-day tolerance')
eq(harvestTiming(P, E, '2026-08-02').isEarly, false, 'exactly 7 days early is still within the tolerance')
eq(harvestTiming(P, E, '2026-08-01').isEarly, true, '8 days early needs a reason')
eq(harvestTiming(P, E, '2026-08-17').isLate, true, '8 days late needs a reason')
eq(harvestTiming(P, E, '2026-08-09'), { varianceDays: 0, isEarly: false, isLate: false, percentGrown: 100 }, 'on the expected date')
eq(harvestTiming(P, null, '2026-05-21'), { varianceDays: null, isEarly: false, isLate: false, percentGrown: null }, 'no expected date: nothing to compare')
eq(harvestTiming(P, E, ''), { varianceDays: null, isEarly: false, isLate: false, percentGrown: null }, 'no harvest date yet')

// ── the reason that is saved
eq(composeReason('Upcoming storm or typhoon', ''), 'Upcoming storm or typhoon', 'a listed reason on its own')
eq(composeReason('Drought', '  fields cracking  '), 'Drought (fields cracking)', 'a listed reason with a detail')
eq(composeReason(OTHER_REASON, 'Price collapse'), 'Other: Price collapse', 'Other uses the typed text')
eq(composeReason(OTHER_REASON, '   '), '', 'Other without text is not a reason')
eq(composeReason('', 'something'), '', 'no choice, no reason')
eq(composeReason('Drought', 'x'.repeat(400)).length, 255, 'never longer than the 255 characters the record holds')

eq(reasonProblem('', ''), 'Choose a reason.', 'nothing chosen')
eq(reasonProblem(OTHER_REASON, ''), 'Describe the reason.', 'Other needs a description')
eq(reasonProblem('Drought', ''), '', 'a listed reason is enough')
eq(FORCED_REASONS.map((r) => r.value), ['upcoming_typhoon', 'super_typhoon', 'el_nino', 'drought', 'possible_flooding', 'pest_or_disease', 'other'], 'the forced harvest reasons')
eq(forcedReasonLabel('el_nino'), 'El Niño', 'reason label')
eq(forcedReasonLabel('nope'), '', 'unknown reason has no label')
eq(composeForcedReason('upcoming_typhoon', ''), 'Forced harvest due to early harvest: Upcoming Typhoon', 'forced sentence')
eq(composeForcedReason('drought', '  dry spell  '), 'Forced harvest due to early harvest: Drought (dry spell)', 'forced sentence with a detail')
eq(composeForcedReason(FORCED_OTHER, 'Buyer pays double'), 'Forced harvest due to early harvest: Other: Buyer pays double', 'Other is its description')
eq(composeForcedReason('', 'x'), '', 'nothing chosen')
eq(composeForcedReason('drought', 'x'.repeat(400)).length, 255, 'forced sentence never longer than 255')
eq(forcedProblem('', ''), 'Choose why the crop is being harvested early.', 'forced: nothing chosen')
eq(forcedProblem('boredom', ''), 'Choose why the crop is being harvested early.', 'forced: unknown reason')
eq(forcedProblem(FORCED_OTHER, ' '), 'Describe the reason.', 'forced: Other needs a description')
eq(forcedProblem('drought', ''), '', 'forced: a listed reason is enough')
assert.ok(LATE_REASONS.includes(OTHER_REASON)); n++

// ── Record Harvest opens once half the growing time (planting to expected date) has passed; before that it is Force Harvest
eq(harvestOpensOn('2026-05-01', '2026-08-09'), '2026-06-20', 'a 100-day crop opens on day 50')
eq(harvestOpensOn('2026-05-01', '2026-05-10'), '2026-05-06', 'an odd number of days rounds up (9 days -> day 5)')
eq(harvestOpensOn('', '2026-08-09'), '', 'no planting date: nothing to measure')
eq(harvestOpensOn('2026-05-01', '2026-04-01'), '', 'an expected date before planting: nothing to measure')
eq(harvestGate('2026-05-01', '2026-08-09', '2026-06-19').gated, true, 'the day before it opens')
eq(harvestGate('2026-05-01', '2026-08-09', '2026-06-20').gated, false, 'the day it opens')
eq(harvestGate('2026-05-01', '2026-08-09', '2026-07-01'), { gated: false, message: null, opensOn: '2026-06-20' }, 'open: no message')
assert.match(harvestGate('2026-05-01', '2026-08-09', '2026-05-10').message, /half.*Force Harvest/s); n++
eq(harvestGate('', '', '2026-05-10').gated, false, 'no dates: never gated')

console.log(`harvestReport: ${n} checks passed`)
