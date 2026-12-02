import assert from 'node:assert/strict'

// Start Production Cycle for several fisherfolk (Admin and Focal Person): the pure rules behind the form. No screen, no network.
let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

const m = await import(new URL('../src/pages/Monitoring/cycleBatch.js', import.meta.url).href)
const {
  BATCH_MAX, canSelectMany, newEntry, addFisherfolk, removeEntry, updateEntry, goTo, progressLabel, footerAction, submitLabel,
  hasEnteredData, unitRows, entryProblem, buildCyclePayload, cycleErrorMessage, batchProblems, bulkFailures, fisherfolkInOrder,
} = m

const ann = { id: 1, full_name: 'Ann Reyes', barangay: 'Poblacion' }
const ben = { id: 2, full_name: 'Ben Cruz', barangay: 'Alaska' }
const cy = { id: 3, full_name: 'Cy Lim', barangay: 'Nowhere' }
const dee = { id: 4, full_name: 'Dee Sy', barangay: 'Poblacion' }
const species = [{ id: 7, species_name: 'Tilapia' }, { id: 8, species_name: 'Bangus' }]
const barangays = ['Poblacion', 'Alaska']

// A form that is complete, with every field a fisherfolk's own cycle carries.
const filled = (entry, over = {}) => ({
  ...entry,
  form: {
    ...entry.form, organization: '', cycle_name: 'Grow-out Phase', species_option: '7', culture_system: 'Fishpond', stocking_date: '2026-03-01',
    water_source: 'River', fingerling_source: 'BFAR', unit_count: '2', target_harvest_date: '2026-07-01', pond_location_barangay: 'Poblacion',
    ...over.form,
  },
  owner: { ownership: 'Owner', ownerName: '', ownerNo: '' },
  units: [{ length_m: '4', width_m: '2', fingerling_count: '20' }, { length_m: '5', width_m: '2', fingerling_count: '30' }],
  ...over.rest,
})

// ── who may pick many: Admin and Focal Person only
eq(canSelectMany('ADMIN'), true, 'admin')
eq(canSelectMany('EVALUATOR'), true, 'focal person')
eq(canSelectMany('CITIZEN'), false, 'fisherfolk account keeps the single workflow')
eq(canSelectMany(undefined), false, 'nobody')

// ── a fisherfolk's own form, with the pond location from their registered barangay
const a = newEntry(ann, { key: 'a', barangayOptions: barangays })
eq([a.key, a.ff.id, a.form.pond_location_barangay, a.form.cycle_name, a.units, a.owner.ownership, a.pcic.insured], ['a', 1, 'Poblacion', 'Stocking Phase', [], '', false], 'a new form')
eq(newEntry(cy, { key: 'c', barangayOptions: barangays }).form.pond_location_barangay, '', 'a barangay that is not on the list is not guessed')
eq(newEntry(ann, { key: 'x' }).locationInit, false, 'the lists are not loaded yet: the default comes later')
eq(a.locationInit, true, 'the default was applied')

// ── choosing: in the order picked, never twice
let batch = { entries: [], step: 0 }
let added = addFisherfolk(batch.entries, ben, { key: 'b', barangayOptions: barangays })
eq([added.added, added.entries.map((e) => e.ff.id)], [true, [2]], 'the first pick')
added = addFisherfolk(added.entries, ann, { key: 'a', barangayOptions: barangays })
added = addFisherfolk(added.entries, cy, { key: 'c', barangayOptions: barangays })
eq(added.entries.map((e) => e.ff.full_name), ['Ben Cruz', 'Ann Reyes', 'Cy Lim'], 'the order they were picked in')
const again = addFisherfolk(added.entries, { ...ann }, { key: 'a2' })
eq([again.added, again.duplicate, again.entries.length], [false, true, 3], 'the same fisherfolk twice is refused')
eq(addFisherfolk(added.entries, { id: '1', full_name: 'Ann Reyes' }, { key: 'a3' }).added, false, 'an id sent as text is the same fisherfolk')
eq(again.entries === added.entries, true, 'and nothing changed')
eq(fisherfolkInOrder(added.entries).map((f) => f.id), [2, 1, 3], 'their ids, in order, for the request')
const crowd = Array.from({ length: BATCH_MAX }, (_, i) => newEntry({ id: 100 + i, full_name: `F${i}`, barangay: '' }, { key: `k${i}` }))
eq(addFisherfolk(crowd, dee, { key: 'd' }).full, true, 'a batch has a limit')

// ── adding another while a form is half filled: the earlier forms and the current step stay as they are
const half = filled(added.entries[0])
half.form = { ...half.form, fingerling_source: 'Private hatchery' }
const working = { entries: [half, added.entries[1], added.entries[2]], step: 0 }
const more = addFisherfolk(working.entries, dee, { key: 'd', barangayOptions: barangays })
eq(more.entries.length, 4, 'now four')
eq(more.entries.slice(0, 3) === undefined, false, 'sanity')
eq(more.entries[0] === half, true, 'the first fisherfolk\'s form is the very same object: nothing was reset')
eq(more.entries[0].form.fingerling_source, 'Private hatchery', 'what was typed is still there')
eq(more.entries[3].ff.id, 4, 'the new one goes to the end')
eq(progressLabel(0, 3), 'Fisherfolk 1 of 3', 'progress before')
eq(progressLabel(0, 4), 'Fisherfolk 1 of 4', 'the total follows')
eq(progressLabel(3, 4), 'Fisherfolk 4 of 4', 'the new fisherfolk is 4 of 4')
eq(more.entries[3].form.cycle_name, 'Stocking Phase', 'and gets a blank form of their own, not a copy of another')
eq(more.entries[3].form.fingerling_source, '', 'no fingerling source carried over')
eq(more.entries[3].units, [], 'no ponds carried over')

// ── editing one form touches only that form
const edited = updateEntry(working, 'b', { owner: { ownership: 'Tenant', ownerName: 'Pedro', ownerNo: '1' } })
eq(edited.entries[0].owner.ownership, 'Tenant', 'the one asked for changed')
eq([edited.entries[1] === working.entries[1], edited.entries[2] === working.entries[2]], [true, true], 'the others are the same objects')
const byFn = updateEntry(working, 'a', (e) => ({ ...e, form: { ...e.form, water_source: 'Spring' } }))
eq(byFn.entries[1].form.water_source, 'Spring', 'a function can update it too')
eq(updateEntry(working, 'nope', { owner: {} }) === working, true, 'an unknown form changes nothing')

// ── removing: the others are untouched and the step follows
const four = { entries: more.entries, step: 1 }
const gone = removeEntry(four, 'b')                    // removed one before the current step
eq([gone.entries.map((e) => e.key), gone.step], [['a', 'c', 'd'], 0], 'the current form stays the current form')
eq(gone.entries[0] === four.entries[1], true, 'and is the same object')
const goneNow = removeEntry(four, 'a')                 // removed the current one: the next one takes its place
eq([goneNow.entries.map((e) => e.key), goneNow.step], [['b', 'c', 'd'], 1], 'the next fisherfolk takes the place')
const lastOut = removeEntry({ entries: four.entries, step: 3 }, 'd')
eq([lastOut.entries.length, lastOut.step], [3, 2], 'removing the last one steps back')
eq(removeEntry({ entries: four.entries, step: 2 }, 'd').step, 2, 'removing one after the current step leaves it')
eq(removeEntry({ entries: [a], step: 0 }, 'a'), { entries: [], step: 0 }, 'removing the only one starts over')
eq(progressLabel(lastOut.step, lastOut.entries.length), 'Fisherfolk 3 of 3', 'the progress follows a removal')
eq(removeEntry(four, 'nope') === four, true, 'an unknown form changes nothing')

// ── moving between forms
eq(goTo(four, 3).step, 3, 'jump to a form')
eq([goTo(four, -2).step, goTo(four, 99).step], [0, 3], 'never outside the list')
eq(goTo(four, 1) === four, true, 'already there')

// ── the buttons: Next until the last fisherfolk, then Start Cycles
eq([footerAction(0, 1), submitLabel(1)], ['submit', 'Start Cycle'], 'one fisherfolk: the usual button')
eq([footerAction(0, 3), footerAction(1, 3), footerAction(2, 3)], ['next', 'next', 'submit'], 'Next, Next, then the last one submits')
eq([submitLabel(3), submitLabel(2)], ['Start Cycles', 'Start Cycles'], 'plural for more than one')
eq(footerAction(2, 4), 'next', 'a fisherfolk added after the last form was reached makes it a Next again')

// ── has the Admin typed anything in this form? (asks before throwing it away)
eq(hasEnteredData(a), false, 'a fresh form')
eq(hasEnteredData(filled(a)), true, 'a filled one')
eq(hasEnteredData({ ...a, pcic: { insured: true, files: [], photos: [], removed: [] } }), true, 'PCIC ticked')

// ── the ponds/cages of a form
const rows = unitRows(filled(a).form, filled(a).units)
eq(rows.map((r) => r.area), [8, 10], 'area is length x width')
eq(unitRows({ ...filled(a).form, unit_count: '1' }, filled(a).units).length, 1, 'only the number asked for is shown')
eq(unitRows({ ...filled(a).form, unit_count: '' }, filled(a).units), [], 'no number: no rows')
eq(unitRows({ ...filled(a).form, unit_count: '3' }, filled(a).units).map((r) => r.actual), ['20', '30', ''], 'a missing row is blank')

// ── what each form must have before it counts as complete
const good = filled(a)
eq(entryProblem(good, species), '', 'a complete form')
const cases = [
  [{ rest: { ff: null } }, 'Select a fisherfolk.'],
  [{ form: { cycle_name: '' } }, 'Culture phase is required.'],
  [{ form: { cycle_name: 'Other', cycle_name_other: ' ' } }, 'Specify the culture phase.'],
  [{ form: { species_option: '' } }, 'Select a species.'],
  [{ form: { culture_system: '' } }, 'Culture system is required.'],
  [{ form: { water_source: '' } }, 'Select a water source.'],
  [{ form: { water_source: 'Other', water_source_other_specify: '' } }, 'Specify the water source.'],
  [{ form: { fingerling_source: '' } }, 'Select a fingerling source.'],
  [{ form: { pond_location_barangay: '' } }, 'Select the pond location.'],
  [{ form: { pond_location_barangay: 'Other', pond_location_other_specify: '  ' } }, 'Specify the pond location.'],
  [{ form: { stocking_date: '' } }, 'Stocking date is required, so the season can be detected.'],
  [{ form: { target_harvest_date: '' } }, 'Target harvest date is required.'],
  [{ form: { target_harvest_date: '2026-02-01' } }, 'Target harvest date cannot be earlier than the stocking date.'],
  [{ form: { unit_count: '' } }, 'Number of Ponds must be a positive whole number.'],
  [{ form: { unit_count: '51' } }, 'At most 50 ponds are allowed.'],
  [{ rest: { units: [{ length_m: '0', width_m: '2', fingerling_count: '20' }, { length_m: '5', width_m: '2', fingerling_count: '30' }] } }, 'Pond 1: length must be greater than 0.'],
  [{ rest: { units: [{ length_m: '4', width_m: '2', fingerling_count: '20' }, { length_m: '5', width_m: '2', fingerling_count: '' }] } }, 'Pond 2: actual fingerlings must be a positive whole number.'],
  [{ rest: { owner: { ownership: '', ownerName: '', ownerNo: '' } } }, 'Choose the ownership.'],
  [{ rest: { owner: { ownership: 'Tenant', ownerName: '', ownerNo: '' } } }, "Enter the owner's name."],
  [{ rest: { pcic: { insured: true, files: [], photos: [], removed: [] } } }, 'Upload a photo of the PCIC insurance form.'],
]
for (const [over, message] of cases) eq(entryProblem(filled(a, over), species), message, `problem: ${message}`)
eq(entryProblem(filled(a, { form: { culture_system: 'Fishcage' } }), species), '', 'a cage works too')
eq(entryProblem(filled(a, { form: { culture_system: 'Fishcage', unit_count: '' } }), species), 'Number of Cages must be a positive whole number.', 'and says cages')

// ── every form is checked before anything is saved, and the ones with a problem are named
const b = filled(newEntry(ben, { key: 'b', barangayOptions: barangays }))
const c = filled(newEntry(cy, { key: 'c', barangayOptions: barangays }), { form: { water_source: '' } })
const d = filled(newEntry(dee, { key: 'd', barangayOptions: barangays }), { rest: { owner: { ownership: '', ownerName: '', ownerNo: '' } } })
eq(batchProblems([good, b], species), [], 'two complete forms')
eq(batchProblems([good, b, c, d], species).map((p) => [p.index, p.key, p.name, p.message]),
  [[2, 'c', 'Cy Lim', 'Select a water source.'], [3, 'd', 'Dee Sy', 'Choose the ownership.']], 'each form with a problem, in order, by name')

// ── what is sent: one cycle per fisherfolk, with only their own details
const pa = buildCyclePayload(filled(a, { form: { organization: '5' }, rest: { pcic: { insured: true, files: [], photos: [], removed: [] } } }), species)
eq([pa.fisherfolk, pa.organization, pa.cycle_name, pa.species_farmed, pa.species_option, pa.culture_system, pa.pcic_insured], [1, 5, 'Grow-out Phase', 'Tilapia', 7, 'Fishpond', true], 'Ann\'s cycle')
eq(pa.units, [{ length_m: 4, width_m: 2, fingerling_count: 20 }, { length_m: 5, width_m: 2, fingerling_count: 30 }], 'her ponds')
const pb = buildCyclePayload(filled(b, { form: { species_option: '8', water_source: 'Other', water_source_other_specify: ' Creek ', pond_location_barangay: 'Other', pond_location_other_specify: ' Sitio A ', cycle_name: 'Other', cycle_name_other: ' Fry ', unit_count: '1' },
  rest: { owner: { ownership: 'Tenant', ownerName: ' Pedro ', ownerNo: '01-1' } } }), species)
eq([pb.fisherfolk, pb.organization, pb.cycle_name, pb.species_farmed, pb.water_source_other_specify, pb.pond_location_other_specify, pb.ownership, pb.owner_name, pb.pcic_insured],
  [2, null, 'Fry', 'Bangus', 'Creek', 'Sitio A', 'Tenant', 'Pedro', false], 'Ben\'s cycle is his own')
eq(pb.units.length, 1, 'his one pond')
eq('pond_location_other_specify' in pa, false, 'a listed barangay sends no free text')
eq(pa.ownership, 'Owner', 'Owner sends no owner details')
eq([pa.owner_name, pa.owner_registration_number], ['', ''], 'blank')

// ── the server's answers, as sentences (unchanged from the single form)
eq(cycleErrorMessage('plain'), 'plain', 'a text')
eq(cycleErrorMessage(['a', 'b']), 'a b', 'a list')
eq(cycleErrorMessage({ detail: 'No.' }), 'No.', 'detail')
eq(cycleErrorMessage({ detail: ['x', 'y'] }), 'x y', 'detail list')
eq(cycleErrorMessage({ water_source: ['Bad.'], units: [{ length_m: ['Must be > 0.'] }] }), 'water_source: Bad. |  1 length m: Must be > 0.', 'fields and ponds')
eq(cycleErrorMessage({}), 'Failed to save.', 'nothing to say')
eq(cycleErrorMessage(undefined), 'Failed to save.', 'no body')

// ── a refused batch: which forms to fix
const data = { detail: 'Fisherfolk 2 (Ben Cruz): water source: x', errors: [{ index: 1, fisherfolk: 2, errors: { water_source: ['Bad.'] } }, { index: 2, fisherfolk: 3, errors: { organization: ['Not theirs.'] } }] }
eq(bulkFailures(data, [good, b, c]).map((f) => [f.key, f.index, f.message]),
  [['b', 1, 'water_source: Bad.'], ['c', 2, 'organization: Not theirs.']], 'matched to the forms, by position and by fisherfolk')
eq(bulkFailures({ detail: 'x' }, [good]), [], 'an answer with no list of forms')
eq(bulkFailures(data, [good]).length, 0, 'a position that is no longer there is skipped')
eq(bulkFailures({ errors: [{ index: 0, fisherfolk: 99, errors: { a: ['b'] } }] }, [good]).length, 0, 'a position that is another fisherfolk now (one was removed) is not trusted')

console.log(`ok - ${n} assertions`)
