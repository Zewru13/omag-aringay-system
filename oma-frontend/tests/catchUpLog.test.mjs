import assert from 'node:assert/strict'

// Logging several of one crop's scheduled activities together (the List and Calendar views of Log Activity): which steps it offers,
// the date each starts on, what is wrong with a ticked one, what is sent, and what each day of the calendar holds.
const { catchUpSteps, suggestedDate, rowDefaults, entryProblem, buildEntries, monthGrid, shiftMonth, calendarDays, confirmLines, editValues, editPayload } =
  await import(new URL('../src/pages/Monitoring/catchUpLog.js', import.meta.url).href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

const step = (activity_name, day, status, over = {}) => ({ activity_name, day_after_planting: day, occurrence_key: `${activity_name}_${day}`, status, recommendation: `${activity_name} advice`, ...over })
const steps = [
  step('Weeding', 30, 'due_now'),
  step('Basal Fertilizer', 14, 'overdue'),
  step('Irrigation / Watering', 10, 'done'),
  step('Pest Monitoring', 90, 'upcoming'),
  step('Land Preparation', 0, 'overdue'),
  step('Seed Bed Preparation', 1, 'passed'),
]

// ── which steps are offered: not yet logged and already due, earliest first
eq(catchUpSteps(steps).map((s) => s.activity), ['Seed Bed Preparation', 'Basal Fertilizer', 'Weeding'], 'overdue, due now and passed, by day')
eq(catchUpSteps(steps)[1], { key: 'Basal Fertilizer_14', activity: 'Basal Fertilizer', day: 14, status: 'overdue', recommendation: 'Basal Fertilizer advice' }, 'what a step carries')
eq(catchUpSteps(undefined), [], 'schedule not loaded')

// ── the date a row starts on: planting date plus the step's day, never in the future
eq(suggestedDate('2026-08-01', 14, '2026-12-01'), '2026-08-15', 'planting plus the day')
eq(suggestedDate('2026-11-28', 14, '2026-12-01'), '2026-12-01', 'not after today')
eq(suggestedDate('2026-12-31', 1, '2027-01-05'), '2027-01-01', 'across a year')
eq(suggestedDate('', 14, '2026-12-01'), '2026-12-01', 'no planting date')

// ── what a ticked row starts with
const record = { date_planted: '2026-08-01', recommended_input_type_name: 'Urea' }
const fert = { key: 'f', activity: 'Fertilizer Application', day: 14, recommendation: 'Apply it' }
eq(rowDefaults(fert, record, ['Urea'], '2026-12-01'),
  { ticked: false, date: '2026-08-15', plantCondition: '', notes: 'Apply it', fertilizer: 'Urea', fertilizerOther: '', quantity: '', unit: 'kg', pestName: '', severity: '' }, 'fertilizer row')
eq(rowDefaults(steps[0] && catchUpSteps(steps)[2], record, ['Urea'], '2026-12-01').fertilizer, '', 'no fertilizer on another activity')

// ── what is wrong with a ticked row ('' when nothing)
const values = (over) => ({ ...rowDefaults(fert, record, ['Urea'], '2026-12-01'), ticked: true, ...over })
eq(entryProblem(fert, values(), '2026-12-01'), '', 'fine')
eq(entryProblem(fert, values({ date: '' }), '2026-12-01'), 'Enter the date.', 'no date')
eq(entryProblem(fert, values({ date: '2026-12-02' }), '2026-12-01'), 'The date cannot be in the future.', 'future')
eq(entryProblem(fert, values({ fertilizer: 'Other', fertilizerOther: ' ' }), '2026-12-01'), 'Type the fertilizer.', 'other fertilizer')
const pest = { key: 'p', activity: 'Pest Control', day: 25, recommendation: '' }
eq(entryProblem(pest, values(), '2026-12-01'), 'Choose the severity of the pest or disease.', 'pest needs a severity')
eq(entryProblem(pest, values({ severity: 'Low' }), '2026-12-01'), '', 'with severity')

// ── what is sent: only ticked rows, only the boxes their activity uses, each tied to its step
const offered = [fert, pest]
const picks = {
  f: values({ quantity: '2', unit: 'bags', severity: 'High', notes: 'Done' }),
  p: values({ ticked: false }),
  gone: values(),
}
eq(buildEntries(offered, picks), [
  { activity_type: 'Fertilizer Application', target_day: 14, date_of_activity: '2026-08-15', notes: 'Done', fertilizer_type: 'Urea', quantity_applied: '2', quantity_unit: 'bags' },
], 'ticked and still offered')
eq(buildEntries([pest], { p: values({ pestName: 'Hopper ', severity: 'Low', plantCondition: 'Fair', notes: '' }) }), [
  { activity_type: 'Pest Control', target_day: 25, date_of_activity: '2026-08-15', notes: '', plant_condition: 'Fair', severity: 'Low', pest_disease_name: 'Hopper' },
], 'pest row')

// ── the month grid: whole weeks from Sunday
const dec = monthGrid('2026-12')
eq([dec.length, dec[0][0], dec[0][2], dec.at(-1)[6]], [5, '', '2026-12-01', ''], 'December 2026 starts on a Tuesday')
eq(monthGrid('2026-02').length, 4, 'a February that fits four weeks')
eq([shiftMonth('2026-12', 1), shiftMonth('2027-01', -1)], ['2027-01', '2026-12'], 'previous and next month')

// ── what each day holds: saved logs, ticked rows on their date, unticked steps on their suggested date
const logs = [{ id: 1, activity_type: 'Weeding', date_of_activity: '2026-08-15' }]
const days = calendarDays({ logs, steps: [fert, pest], picks: { f: values({ date: '2026-08-20' }) }, datePlanted: '2026-08-01', today: '2026-12-01' })
eq(days['2026-08-15'].logged.map((l) => l.id), [1], 'saved log')
eq(days['2026-08-20'].planned.map((s) => s.key), ['f'], 'ticked row on the date picked')
eq(days['2026-08-26'].missed.map((s) => s.key), ['p'], 'unticked step on its suggested date')
eq(days['2026-08-15'].missed, [], 'a ticked step is not also missed')

// ── the lines of the "are you sure" window
eq(confirmLines([fert, pest], { f: values(), p: values({ severity: 'Low', date: '2026-09-01' }) }),
  ['Fertilizer Application: Aug 15, 2026', 'Pest Control: Sep 1, 2026'], 'activity and date')

// ── editing a saved log: every field of the log is sent back, with the changes over it
const saved = { id: 9, activity_type: 'Pest Control', activity_type_other_specify: '', date_of_activity: '2026-08-20', plant_condition: '', fertilizer_type: '', quantity_applied: null, quantity_unit: '', pest_disease_name: 'Hopper', area_affected_ha: '0.5000', severity: '', notes: 'x' }
eq(editPayload(saved, { ...editValues(saved, []), date: '2026-08-21' }), {
  activity_type: 'Pest Control', activity_type_other_specify: '', date_of_activity: '2026-08-21', plant_condition: '', fertilizer_type: '',
  quantity_applied: null, quantity_unit: '', pest_disease_name: 'Hopper', area_affected_ha: '0.5000', severity: '', notes: 'x',
}, 'only the date changed')
const fertLog = { ...saved, activity_type: 'Fertilizer Application', fertilizer_type: 'Old mix', quantity_applied: '3.00', quantity_unit: 'bags', area_affected_ha: null, pest_disease_name: '' }
eq([editValues(fertLog, ['Urea']).fertilizer, editValues(fertLog, ['Urea']).fertilizerOther], ['Other', 'Old mix'], 'a typed fertilizer shows as Other')
eq([editPayload(fertLog, { ...editValues(fertLog, ['Urea']), fertilizer: 'Urea', quantity: '' }).fertilizer_type, editPayload(fertLog, { ...editValues(fertLog, ['Urea']), quantity: '' }).quantity_applied], ['Urea', null], 'fertilizer and an emptied quantity')

console.log(`catchUpLog: ${n} checks passed`)
