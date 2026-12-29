// The stocking check of Start Production Cycle and the feeding recommendation of the Feeding Log: what they ask the server, how the answers are put in words,
// and the warnings (never refusals). Helpers and wiring. No screen and no network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(`../${p}`, import.meta.url)
const read = (p) => readFileSync(here(p), 'utf8').replaceAll(String.fromCharCode(13), '')
const g = await import(here('src/pages/Monitoring/aquacultureGuidance.js').href)
const { buildCyclePayload, unitRows, EMPTY_UNIT, EMPTY_FORM } = await import(here('src/pages/Monitoring/cycleBatch.js').href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const ok = (value, label) => { assert.ok(value, label); n++ }

// ── what the stocking check asks
const rows = [{ length_m: '10', width_m: '20', depth_m: '', actual: '600' }, { length_m: '5', width_m: '5', depth_m: '3', actual: '' }]
eq(g.stockingCheckBody({ species: '4', system: 'Fishpond', weight: '5.5', rows }), {
  species: '4', culture_system: 'Fishpond', fingerling_weight_g: 5.5,
  units: [{ index: 0, length_m: 10, width_m: 20, fingerlings: 600 }, { index: 1, length_m: 5, width_m: 5, depth_m: 3, fingerlings: 0 }],
}, 'the ponds as typed with their own row number, the depth only when typed')
eq(g.stockingCheckBody({ species: '4', system: 'Fishpond', rows: [{ length_m: '', width_m: '', actual: '' }, { length_m: '10', width_m: '20', actual: '' }] }).units.map((u) => u.index), [1], 'a row left empty above does not renumber the one below')
eq(g.stockingCheckBody({ species: '4', system: 'Fishpond', rows: [{ length_m: '10', width_m: '20', actual: '' }] }).units[0].fingerlings, 0, 'a size without a count still asks, so the limit shows before the count is typed')
eq(g.stockingCheckBody({ species: '', system: 'Fishpond', rows }), null, 'nothing to ask without a species')
eq(g.stockingCheckBody({ species: '4', system: 'Fishpond', rows: [{ length_m: '', width_m: '', actual: '' }] }), null, 'nothing to ask before a size is typed')
eq(g.stockingCheckBody({ species: '4', system: 'Fishcage', weight: '', rows: [{ length_m: '4', width_m: '2', depth_m: '3', actual: '50' }] }).fingerling_weight_g, undefined, 'no weight typed: none sent')

// ── the answers in words
eq(g.densityText(3, 'per_m2'), '3 fish/m²', 'a pond density')
eq(g.densityText(12.5, 'per_m3'), '12.5 fish/m³', 'a cage density')
eq(g.densityText(null, 'per_m2'), '—', 'no density')
eq(g.recommendedText({ unit: 'per_m2', min: 1, max: 4 }), '1–4 fish/m²', 'a pond range')
eq(g.recommendedText({ unit: 'per_m2', min: 0.3, max: 0.5 }), '0.3–0.5 fish/m² (3,000–5,000 fish/ha)', 'a range kept per hectare is shown both ways')
eq(g.recommendedText({ unit: 'per_m3', min: 10, max: 35 }), '10–35 fish/m³', 'a cage range')
eq(g.recommendedText(null), '—', 'no reference')
eq(g.fingerlingRangeText({ min: 200, max: 800 }), '200–800 fingerlings', 'the quantity range')
eq(g.fingerlingRangeText(null), '—', 'none')
eq(g.statusTone('Within Recommended'), 'green', 'within')
eq(g.statusTone('Above Recommended'), 'rose', 'above')
eq(g.statusTone('Below Recommended'), 'amber', 'below')
eq(g.statusTone(null), 'slate', 'no verdict')

// ── the feeding words
eq(g.feedRange(0.3, 0.3), '0.30 kg', 'one figure')
eq(g.feedRange(0.2, 0.3), '0.20–0.30 kg', 'a range')
eq(g.feedRange(0.075, 0.075, 3), '0.075 kg', 'grams matter in a small feeding')
eq(g.feedRange(null, null), '—', 'no guide')
eq(g.rateText(2, 3), '2–3%', 'a rate range'); eq(g.rateText(6, 6), '6%', 'one rate'); eq(g.rateText(null, null), '—', 'no rate')
eq([g.basisWord('recorded'), g.basisWord('estimated'), g.basisWord('sampled'), g.basisWord(undefined)], ['recorded', 'estimated', 'sampled', ''], 'where a figure comes from')

// ── the feed limit: the most a pond or cage may be given today, and what is left of it
const row = { unit: 7, label: 'Pond 1', max_allowed_kg: 3, remaining_kg: 2, fed_kg: 1 }
eq(g.feedLeft(row), 2, 'what is left for the day'); eq(g.feedLeft({ ...row, remaining_kg: null }), null, 'no limit worked out'); eq(g.feedLeft(undefined), null, 'no row')
eq(g.feedLimitNote(row), 'Recommended today: 3.00 kg (the most). Already logged: 1.00 kg. Remaining: 2.00 kg.', 'the note beside the field names the recommendation, what is logged and what remains')
eq(g.feedLimitNote({ ...row, fed_kg: 0, remaining_kg: 3 }), 'Recommended today: 3.00 kg (the most). Already logged: 0.00 kg. Remaining: 3.00 kg.', 'nothing logged yet')
eq(g.feedLimitNote({ ...row, max_allowed_kg: null }), null, 'no limit, no note')
eq(g.feedProblem('Pond 1', '2', row), null, 'exactly what is left is allowed')
ok(/Pond 1: 2\.50 kg is more than the 2\.00 kg left for the day \(most 3\.00 kg\)/.test(g.feedProblem('Pond 1', '2.5', row)), 'more than what is left is refused with the numbers')
ok(/Enter 2\.00 kg or less/.test(g.feedProblem('Pond 1', '9', row)), 'the refusal says what may be entered')
eq(g.feedProblem('Pond 1', '50', { ...row, remaining_kg: null }), null, 'no limit, nothing refused')
eq(g.feedProblem('Pond 1', '', row), null, 'nothing typed')

// ── the fingerling limit
const check = { units: [{ unit: 1, size: 200, size_unit: 'm²', fingerling_range: { min: 200, max: 800 }, recommended: { unit: 'per_m2', min: 1, max: 4 }, missing: [] },
  { unit: 2, size: null, size_unit: 'm³', fingerling_range: null, recommended: null, missing: ['cage depth (to work out the volume)'] }] }
eq(g.fingerlingMax(check, 0), 800, 'the most the first pond may hold'); eq(g.fingerlingMax(check, 1), null, 'no limit without a depth'); eq(g.fingerlingMax(null, 0), null, 'no answer yet')
eq(g.fingerlingLimitNote(check, 0), 'At most 800 fingerlings (200 m² × 4 fish/m²).', 'where the limit comes from')
ok(/No limit yet. Missing: cage depth/.test(g.fingerlingLimitNote(check, 1)), 'what is missing is named, not a made-up limit')
eq(g.clampCount('801', 800), '800', 'typing past the limit stops at it'); eq(g.clampCount('799', 800), '799', 'below the limit is kept'); eq(g.clampCount('99999', null), '99999', 'no limit, no stop'); eq(g.clampCount('', 800), '', 'empty stays empty')
// ── a count typed before the maximum had arrived is brought down when it does, only while the size it was typed for is unchanged
const typed = g.rowSize('1', 'Fishpond', { length_m: '10', width_m: '10' })
eq(typed, g.rowSize('1', 'Fishpond', { length_m: '10', width_m: '10', depth_m: '', actual: '1000' }), 'the size of a row does not depend on its count')
eq(g.lateClamp(typed, typed, '1000', 400), '400', 'a count typed early is brought down to the maximum')
eq(g.lateClamp(typed, typed, '300', 400), null, 'a count within the maximum is left alone')
eq(g.lateClamp(typed, typed, '1000', null), null, 'no maximum, nothing changed')
eq(g.lateClamp(typed, g.rowSize('1', 'Fishpond', { length_m: '1', width_m: '10' }), '1000', 40), null, 'a size changed since leaves the typed count, saving is refused instead')
eq(g.lateClamp(undefined, typed, '1000', 400), null, 'a count that was not typed early (a restored draft) is left alone')
eq(g.fingerlingProblem('Pond 1', '800', 800), null, 'exactly the limit is allowed')
ok(/Pond 1: 801 fingerlings is more than the 800 it may be stocked with/.test(g.fingerlingProblem('Pond 1', '801', 800)), 'a count above the limit is refused with the numbers')
eq(g.fingerlingProblem('Pond 1', '801', null), null, 'no limit, nothing refused')
eq(g.warningMessage([{ message: 'A.' }, { message: 'B.' }]), 'A. B.', 'the warnings as one notice')
eq(g.warningMessage([]), '', 'none')

// ── what is missing or estimated is said
const rec = { missing: ['feeding guide for X'], estimated: true, units: [], total: null }
ok(g.notesOf(rec).some((s) => /feeding guide for X/.test(s)), 'a missing guide is named')
ok(g.notesOf({ missing: [], estimated: true, units: [{}], total: {} }).some((s) => /estimated/i.test(s)), 'an estimate is called one')
eq(g.notesOf({ missing: [], estimated: false, units: [{}], total: {} }), [], 'nothing to say about complete information')

// ── the cycle payload carries the new optional fields only when typed
const base = { ff: { id: 3 }, form: { ...EMPTY_FORM, species_option: '4', culture_system: 'Fishcage', stocking_date: '2026-06-01', pond_location_barangay: 'Samara',
  water_source: 'River', fingerling_source: 'BFAR', unit_count: '1', cycle_name: 'Grow-out Phase', avg_fingerling_weight_g: '' },
  units: [{ ...EMPTY_UNIT, length_m: '4', width_m: '2', fingerling_count: '50', depth_m: '3' }], owner: {}, pcic: {} }
const species = [{ id: 4, species_name: 'Tilapia' }]
const payload = buildCyclePayload(base, species)
eq(payload.units, [{ length_m: 4, width_m: 2, depth_m: 3, fingerling_count: 50 }], 'a cage carries its depth')
eq('avg_fingerling_weight_g' in payload, false, 'no weight typed: not sent')
eq(buildCyclePayload({ ...base, form: { ...base.form, avg_fingerling_weight_g: '5.5' } }, species).avg_fingerling_weight_g, 5.5, 'the fingerling weight when typed')
const pond = buildCyclePayload({ ...base, form: { ...base.form, culture_system: 'Fishpond' } }, species)
eq(pond.units, [{ length_m: 4, width_m: 2, fingerling_count: 50 }], 'a pond sends no depth')
eq(unitRows(base.form, base.units)[0].depth_m, '3', 'the row keeps the depth')

// ── the wiring
const start = read('src/pages/Monitoring/StartProductionCycleModal.jsx')
ok(start.includes('StockingCheckPanel') && start.includes('Average Fingerling Weight'), 'Start Production Cycle shows the stocking check and asks the fingerling weight')
ok(/Depth \(m\)/.test(start), 'a cage asks its depth')
ok(start.includes('useStockingCheck') && start.includes('clampCount') && start.includes('fingerlingProblem'), 'the fingerling field stops at the limit and a count above it is not submitted')
ok(start.includes('lateClamp(') && start.includes('rowSize('), 'a count typed before the maximum arrived is corrected when it does')
const panel = read('src/pages/Monitoring/StockingCheckPanel.jsx')
ok(read('src/pages/Monitoring/useStockingCheck.js').includes('/monitoring/aquaculture-cycles/stocking-check/'), 'the stocking check asks the server')
ok(panel.includes('Maximum allowed'), 'the panel names the maximum allowed')
ok(panel.includes('not a guaranteed safe limit') || panel.includes('caution'), 'the panel carries the caution')
const feeding = read('src/pages/Monitoring/AquacultureCycleDetailModal.jsx')
const rpanel0 = read('src/pages/Monitoring/FeedingRecommendation.jsx')
ok(feeding.includes('FeedingRecommendation') && feeding.includes('sampled_weight_g'), 'the Feeding Log shows the recommendation and takes a sampled weight')
ok(feeding.includes('feedLeft(') && feeding.includes('feedProblem(') && feeding.includes('feed-limit'), 'the feed field is held to what is left for the day and shows the limit beside it')
ok(!feeding.includes('MissingFingerlingWeight'), 'no fingerling weight is asked for in the Feeding Log')
ok(feeding.includes('qtyOf(') && feeding.includes('prefill(') && feeding.includes('guideFeed'), 'each pond input starts at what is left of the recommendation and follows the chosen feed')
ok(read('src/pages/Monitoring/useFeedingRecommendation.js').includes('feed_type'), 'the recommendation is asked for the feed chosen')
ok(rpanel0.includes('StagePanel') && rpanel0.includes('needs_configuration'), 'the panel shows the growth-stage guide and says when the Admin has to configure it')
const rpanel = read('src/pages/Monitoring/FeedingRecommendation.jsx')
ok(read('src/pages/Monitoring/useFeedingRecommendation.js').includes('/feeding-recommendation/'), 'the recommendation is read from the server')
ok(/estimated/i.test(rpanel), 'estimates are labelled')
const settings = read('src/pages/FisheriesSettings/FisheriesSettingsHub.jsx')
ok(settings.includes('StockingReferencesTab') && settings.includes('FeedingGuidesTab'), 'Fisheries Settings has the two new tabs')
ok(read('src/pages/FisheriesSettings/FeedingGuidesTab.jsx').includes('/fisheries/feeding-guides/'), 'Feeding Guides are kept through the server')
ok(read('src/pages/FisheriesSettings/StockingReferencesTab.jsx').includes('/fisheries/stocking-references/'), 'Stocking References are kept through the server')

console.log(`ok - ${n} assertions`)
