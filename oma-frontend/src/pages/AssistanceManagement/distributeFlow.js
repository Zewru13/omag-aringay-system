// Giving assistance from the Assistance pages, to selected farmers / fisherfolk or to selected organizations (one form for both): the
// blank form, what is wrong with it, what is sent, how the review and the outcome are counted, and the records the printable report is
// built from. No screen and no network, so it can be tested on its own.
import {
  EMPTY_TYPE_CONDITIONAL_FIELDS, MAX_TYPE_NAME, OTHER_ITEM, assistanceDateProblem, buildTypeConditionalPayload, isCashType, isTrainingType, itemKeyFor, itemLabelFor,
  quantityWithUnit, validateTrainingDuration,
} from './assistanceFieldHelpers.js'

export const MAX_RECIPIENTS = 300
export const MAX_PLACE_NAME = 200   // a record's place column holds 200 characters

export const makeAssistanceForm = (today) => ({
  assistance_type: '',
  assistance_type_other: '',
  source_agencies: [],
  source_other_on: false,   // the "Others" source agency is ticked: its name is typed in source_other
  source_other: '',
  date_given: today,
  distribution_time: '',    // when and where it is claimed on that date
  distribution_place: '',
  place_other_on: false,   // the Distribution Place box says Other: the place is typed by hand
  quantity_amount: '',   // the quantity per recipient is a number and a unit picked from the Units list
  quantity_unit: '',
  cash_amount: '',
  description: '',
  ...EMPTY_TYPE_CONDITIONAL_FIELDS,
})

// Changing the assistance type clears what belonged to the old one, so nothing stale is ever sent for the new one.
export const withAssistanceType = (form, type) => ({
  ...form, assistance_type: type, quantity_amount: '', quantity_unit: '', cash_amount: '', training_duration_days: '', training_type: '', equipment_type: '', seed_type: '', fertilizer_type: '',
  item_type: '', item_other: '',
})

// The "Others" source agency of a form: a tick, and the agency typed for it. Every form that chooses a source agency has these two fields
// (the Distribute window and the Edit Assistance windows); they are form-only and never sent as they are (see sourceAgencies).
export const EMPTY_OTHER_AGENCY = { source_other_on: false, source_other: '' }

// A ticked "Others" must say which agency ('' when there is nothing wrong).
export const otherAgencyProblem = (form) => (form.source_other_on && !(form.source_other || '').trim() ? 'Type the other source agency.' : '')

// The source agencies of the form as sent: the ones chosen, plus the typed "Others" one (when ticked and not the same as a chosen one).
export function sourceAgencies(form) {
  const list = [...form.source_agencies]
  const other = (form.source_other || '').trim()
  if (form.source_other_on && other && !list.some((a) => a.toLowerCase() === other.toLowerCase())) list.push(other)
  return list
}

export const typeName = (form) => (form.assistance_type === 'Other' ? (form.assistance_type_other || '').trim() : form.assistance_type)

// What the form gives per recipient, as the review and the request word it.
export function quantityText(form) {
  if (isCashType(form.assistance_type)) return form.cash_amount ? `₱${form.cash_amount} per head` : ''
  if (isTrainingType(form.assistance_type)) return ''
  return quantityWithUnit(form.quantity_amount, form.quantity_unit)
}

// What is wrong with the form ('' when nothing), as a sentence.
export function assistanceFormProblem(form, { today }) {
  if (!form.assistance_type) return 'Choose the assistance type.'
  if (form.assistance_type === 'Other' && !(form.assistance_type_other || '').trim()) return 'Say what the assistance type is.'
  if (form.assistance_type === 'Other' && typeName(form).length > MAX_TYPE_NAME) return `The assistance type can be at most ${MAX_TYPE_NAME} characters.`
  // The source agency (one chosen, or "Others" typed out), the quantity per recipient (an amount for cash, days for training) and the date
  // are all required.
  if (otherAgencyProblem(form)) return otherAgencyProblem(form)
  if (sourceAgencies(form).length === 0) return 'Choose the source agency.'
  const dateProblem = assistanceDateProblem(form.date_given, { today })
  if (dateProblem) return dateProblem
  if (!form.distribution_time) return 'Enter the time of the distribution.'
  if (!String(form.distribution_place || '').trim()) return form.place_other_on ? 'Type the place of the distribution.' : 'Choose the place of the distribution.'
  if (String(form.distribution_place).trim().length > MAX_PLACE_NAME) return `The place can be at most ${MAX_PLACE_NAME} characters.`
  if (isCashType(form.assistance_type) && !(Number(form.cash_amount) > 0)) return 'Enter the cash amount per member.'
  const amount = String(form.quantity_amount ?? '').trim()
  if (!isCashType(form.assistance_type) && !isTrainingType(form.assistance_type)) {
    if (!amount) return 'Enter the quantity per recipient.'
    if (!(Number(amount) > 0)) return 'Enter a quantity of more than 0.'
    if (!form.quantity_unit) return 'Choose the unit of the quantity.'
  }
  const durationProblem = validateTrainingDuration(form.assistance_type, form)
  if (durationProblem) return durationProblem
  const itemKey = itemKeyFor(form.assistance_type)
  if (itemKey && form[itemKey] === OTHER_ITEM && !(form.item_other || '').trim()) return `Type the ${itemLabelFor(form.assistance_type).toLowerCase()}, or choose one from the list.`
  return isTrainingType(form.assistance_type) && !String(form.training_type || '').trim() ? 'Choose the type of training.' : ''
}

// ── several assistance in one distribution. The first is `form`; `more` holds the extra ones (each a form made by makeAssistanceForm). Each
// has its own type, quantity and source agencies, but the date, time, place and description are one for the whole distribution (the first form's), and
// the recipients are the same. Each assistance is saved as its own distribution.
export const MAX_ASSISTANCES = 5

export const assistanceLines = (form, more = []) => [form, ...(more || []).map((line) => ({
  ...line, date_given: form.date_given, distribution_time: form.distribution_time, distribution_place: form.distribution_place, description: form.description,
}))]

const sameType = (a, b) => typeName(a).trim().toLowerCase() === typeName(b).trim().toLowerCase()

// What is wrong with the assistance of a distribution ('' when nothing). With several, the sentence says which one.
export function assistanceLinesProblem(lines, { today }) {
  for (let i = 0; i < lines.length; i += 1) {
    const problem = assistanceFormProblem(lines[i], { today })
    if (problem) return lines.length > 1 ? `Assistance ${i + 1}: ${problem}` : problem
  }
  for (let i = 1; i < lines.length; i += 1) {
    const earlier = lines.slice(0, i).find((line) => sameType(line, lines[i]))
    if (earlier) return `${typeName(earlier)} is chosen twice. Give each type of assistance once in a distribution.`
  }
  return ''
}

// One assistance of the distribution in a line of the review: its type and what each recipient gets.
export function lineSummary(form) {
  const what = quantityText(form) || (form.training_duration_days ? `${form.training_duration_days} day(s)` : '')
  return [typeName(form), what].filter(Boolean).join(' · ')
}

// The review totals of every assistance together: `previewsByLine` and `selectedByLine` hold, for each assistance, what reviewTotals takes.
// An organization counts once however many of the assistance it receives.
export function reviewTotalsAll(previewsByLine, selectedByLine) {
  const totals = { organizations: 0, records: 0, blocked: 0 }
  const receiving = new Set()
  previewsByLine.forEach((previews, line) => {
    const selected = selectedByLine[line] || []
    const one = reviewTotals(previews, selected)
    totals.records += one.records
    totals.blocked += one.blocked
    previews.forEach((preview, i) => {
      if ((selected[i] ? [...selected[i]] : []).some((id) => eligibleIds(preview).includes(id))) receiving.add(i)
    })
  })
  totals.organizations = receiving.size
  return totals
}

// How many records every assistance of the distribution created (`outcomesByLine`: what outcomeTotals takes, for each assistance).
export const outcomeCreated = (outcomesByLine) => outcomesByLine.reduce((sum, outcomes) => sum + outcomeTotals(outcomes).created, 0)

// A type typed under Other is a new type of assistance: the server accepts it, and adds it to Assistance Settings once the distribution is saved.
const newTypeFlag = (form) => (form.assistance_type === 'Other' ? { new_assistance_type: true } : {})

const scheduleOf = (form) => ({ distribution_time: form.distribution_time, distribution_place: String(form.distribution_place || '').trim() })

// The body of an organization's request (POST .../distribute-assistance/). `dryRun` previews; `memberIds` chooses the real one's recipients.
export function organizationRequest(form, { dryRun = false, memberIds = null, allowSeedFertilizer = true } = {}) {
  return {
    assistance_type: typeName(form),
    ...newTypeFlag(form),
    source_agencies: sourceAgencies(form),
    date_given: form.date_given,
    ...scheduleOf(form),
    quantity: quantityText(form),
    description: form.description,
    ...buildTypeConditionalPayload(form.assistance_type, form, { allowSeedFertilizer }),
    ...(dryRun ? { dry_run: true } : {}),
    ...(memberIds ? { member_ids: memberIds } : {}),
  }
}

// The body of the request for selected people (POST .../adhoc/bulk/): `idsKey` is farmer_ids or fisherfolk_ids, `descriptionKey` the
// field the notes go to (remarks for farmers, description for fisherfolk). Fisherfolk have no seed or fertilizer type.
export function peopleRequest(form, { idsKey, ids, descriptionKey = 'remarks', dryRun = false, allowSeedFertilizer = true, confirmDuplicate = false }) {
  return {
    assistance_type: typeName(form),
    ...newTypeFlag(form),
    source_agencies: sourceAgencies(form),
    date_given: form.date_given,
    ...scheduleOf(form),
    quantity: quantityText(form),
    [descriptionKey]: form.description,
    ...buildTypeConditionalPayload(form.assistance_type, form, { allowSeedFertilizer }),
    [idsKey]: ids,
    ...(dryRun ? { dry_run: true } : {}),
    // saving after the review means the staff member has seen the "got it within 30 days" warnings and chose to record them anyway
    ...(confirmDuplicate ? { confirm_duplicate: true } : {}),
  }
}

// How many of the ticked people already received this type of assistance within 30 days (the review shows a warning on each).
export const repeatWarningCount = (preview, selected) => (preview?.results || []).filter((m) => m.warning && selected.has(m.person_id)).length

// ── the review of organizations: each one's preview ({ member_count, results: [{ person_id, status: would_create | would_block }] }) and
// which members are ticked (a Set of person ids per organization).
export const eligibleIds = (preview) => (preview?.results || []).filter((m) => m.status === 'would_create').map((m) => m.person_id)

export function reviewTotals(previews, selected) {
  let organizations = 0
  let records = 0
  let blocked = 0
  previews.forEach((preview, i) => {
    const chosen = (selected[i] ? [...selected[i]] : []).filter((id) => eligibleIds(preview).includes(id)).length
    if (chosen > 0) organizations += 1
    records += chosen
    blocked += (preview?.results || []).filter((m) => m.status === 'would_block').length
  })
  return { organizations, records, blocked }
}

// ── the outcome: what each organization's request answered ({ results: [{ status: created | blocked | error }] }) or the error that
// stopped it ({ failed: 'message' }).
export function outcomeTotals(outcomes) {
  const totals = { organizations: 0, created: 0, blocked: 0, errors: 0, failed: 0 }
  outcomes.forEach((outcome) => {
    if (outcome.failed) { totals.failed += 1; return }
    totals.organizations += 1
    ;(outcome.results || []).forEach((r) => {
      if (r.status === 'created') totals.created += 1
      else if (r.status === 'blocked') totals.blocked += 1
      else if (r.status === 'error') totals.errors += 1
    })
  })
  return totals
}

export function personOutcomeTotals(results) {
  return {
    created: results.filter((r) => r.status === 'created').length,
    errors: results.filter((r) => r.status === 'error').length,
  }
}

// The recipients picked in a table that has several pages: a Map of id -> record, so a pick on page 1 survives a look at page 2.
export function toggleInMap(map, record) {
  const next = new Map(map)
  if (next.has(record.id)) next.delete(record.id)
  else next.set(record.id, record)
  return next
}

// The assistance records of a finished distribution, for the printable report: only what was created. `results` are the per-person
// answers (a person's own `organization_name` wins over the `organizationName` of the whole request).
export function reportRecords(results, form, { organizationName = '' } = {}) {
  return results.filter((r) => r.status === 'created').map((r) => ({
    id: r.record_id,
    name: r.name,
    barangay: r.barangay || '',
    assistance_type: typeName(form),
    quantity: quantityText(form),
    source_agencies: sourceAgencies(form),
    date_given: form.date_given,
    ...scheduleOf(form),
    organization_name: r.organization_name || organizationName,
  }))
}
