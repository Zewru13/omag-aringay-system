// Logging several of one crop's scheduled activities together (the List and Calendar views of Log Activity). No screen and no
// network, so these rules can be tested on their own. The steps come from GET /production/monitoring/<id>/suggestions/ and the
// ticked ones are sent to POST /production/monitoring/<id>/logs/catch-up/, which checks each exactly like a single log.
import { BEFORE_ADDING } from '../../utils/activityPicker.js'
import { formatDate } from '../../utils/dateFormat.js'
import { fertilizerDefault, joinFertilizer, splitFertilizer } from './cropLogDefaults.js'

// Due and not yet logged. A step still to come is left out: it cannot have been done on a future day.
const OPEN = ['overdue', 'due_now', 'passed']

export const isFertilizer = (activity) => activity === 'Fertilizer Application'
export const isPest = (activity) => activity === 'Pest Control' || activity === 'Disease Control'

export function catchUpSteps(suggestions) {
  return (suggestions || [])
    .filter((s) => OPEN.includes(s.status) && !BEFORE_ADDING.includes(s.activity_name))
    .sort((a, b) => a.day_after_planting - b.day_after_planting)
    .map((s) => ({ key: s.occurrence_key, activity: s.activity_name, day: s.day_after_planting, status: s.status, recommendation: s.recommendation || '' }))
}

const addDays = (iso, days) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

// The day the schedule put the step on, never after today.
export function suggestedDate(datePlanted, day, today) {
  if (!datePlanted) return today
  const date = addDays(datePlanted, day)
  return date > today ? today : date
}

export function rowDefaults(step, record, fertilizerNames, today) {
  return {
    ticked: false,
    date: suggestedDate(record?.date_planted, step.day, today),
    plantCondition: '',
    notes: step.recommendation || '',
    fertilizer: fertilizerDefault(step.activity, record, fertilizerNames),
    fertilizerOther: '',
    quantity: '',
    unit: 'kg',
    pestName: '',
    severity: '',
  }
}

export function entryProblem(step, values, today) {
  if (!values.date) return 'Enter the date.'
  if (values.date > today) return 'The date cannot be in the future.'
  if (isFertilizer(step.activity) && values.fertilizer === 'Other' && !values.fertilizerOther.trim()) return 'Type the fertilizer.'
  if (isPest(step.activity) && !values.severity) return 'Choose the severity of the pest or disease.'
  return ''
}

// Only ticked rows of steps still offered, and only the boxes their activity uses.
export function buildEntries(steps, picks) {
  return steps.filter((step) => picks[step.key]?.ticked).map((step) => {
    const v = picks[step.key]
    const entry = { activity_type: step.activity, target_day: step.day, date_of_activity: v.date, notes: v.notes }
    if (v.plantCondition) entry.plant_condition = v.plantCondition
    if (isFertilizer(step.activity)) {
      const name = v.fertilizer === 'Other' ? v.fertilizerOther.trim() : v.fertilizer
      if (name) entry.fertilizer_type = name
      if (v.quantity !== '') { entry.quantity_applied = v.quantity; entry.quantity_unit = v.unit }
    }
    if (isPest(step.activity)) {
      entry.severity = v.severity
      if (v.pestName.trim()) entry.pest_disease_name = v.pestName.trim()
    }
    return entry
  })
}

export const confirmLines = (steps, picks) => buildEntries(steps, picks).map((e) => `${e.activity_type}: ${formatDate(e.date_of_activity)}`)

// ── a saved log, edited from the calendar ───────────────────────────────────
export function editValues(log, fertilizerNames) {
  const fertilizer = splitFertilizer(log.fertilizer_type, fertilizerNames)
  return {
    date: log.date_of_activity || '', plantCondition: log.plant_condition || '', notes: log.notes || '',
    fertilizer: fertilizer.value, fertilizerOther: fertilizer.other, quantity: log.quantity_applied ?? '', unit: log.quantity_unit || 'kg',
    pestName: log.pest_disease_name || '', severity: log.severity || '',
  }
}

// Every field of the log goes back (the server checks them together); only the boxes its activity has can change.
export function editPayload(log, v) {
  const fertilizer = isFertilizer(log.activity_type)
  const pest = isPest(log.activity_type)
  return {
    activity_type: log.activity_type,
    activity_type_other_specify: log.activity_type_other_specify || '',
    date_of_activity: v.date,
    plant_condition: v.plantCondition,
    fertilizer_type: fertilizer ? joinFertilizer({ value: v.fertilizer, other: v.fertilizerOther }) : (log.fertilizer_type || ''),
    quantity_applied: fertilizer ? (v.quantity === '' ? null : v.quantity) : log.quantity_applied,
    quantity_unit: fertilizer ? (v.quantity === '' ? '' : v.unit) : (log.quantity_unit || ''),
    pest_disease_name: pest ? v.pestName.trim() : (log.pest_disease_name || ''),
    area_affected_ha: log.area_affected_ha ?? null,
    severity: pest ? v.severity : (log.severity || ''),
    notes: v.notes,
  }
}

// ── calendar ────────────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0')

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

// Weeks from Sunday; '' for a day outside the month.
export function monthGrid(month) {
  const [y, m] = month.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells = [...Array(lead).fill(''), ...Array.from({ length }, (_, i) => `${month}-${pad(i + 1)}`)]
  while (cells.length % 7) cells.push('')
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

// { 'YYYY-MM-DD': { logged, planned, missed } }: saved logs, ticked steps on the date picked, unticked ones on their scheduled day.
export function calendarDays({ logs, steps, picks, datePlanted, today }) {
  const days = {}
  const day = (iso) => (days[iso] ||= { logged: [], planned: [], missed: [] })
  for (const log of logs || []) if (log.date_of_activity) day(log.date_of_activity).logged.push(log)
  for (const step of steps || []) {
    const v = picks[step.key]
    const scheduled = suggestedDate(datePlanted, step.day, today)
    day(scheduled)
    if (v?.ticked) { if (v.date) day(v.date).planned.push(step) } else day(scheduled).missed.push(step)
  }
  return days
}
