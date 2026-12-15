// The rules of Add Cooperative (CreateOrganizationModal.jsx): its four steps, what stops each one, where a refusal from the server is
// fixed, and what the review lists. No screen and no network, so it can be tested on its own.
import { EMPTY_ORGANIZATION, organizationProblems } from './organizationForm.js'
import { equipmentLinesProblem } from './registrationEquipment.js'
import { joinedOn, memberLinesProblem } from './registrationMembers.js'

export const CREATE_STEPS = [
  { key: 'details', label: 'Details' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'members', label: 'Members' },
  { key: 'review', label: 'Review and Save' },
]

// What stops one step: null, or { message, fields? } (`fields`: { field: message } of the Details step). `today` is YYYY-MM-DD.
export function stepProblem(step, { form, equipment = [], members = [] }, today) {
  if (step === 'details') {
    const fields = organizationProblems(form)
    return Object.keys(fields).length ? { message: 'Please fill in all required fields.', fields } : null
  }
  let message = ''
  if (step === 'equipment') message = equipmentLinesProblem(equipment, today)
  if (step === 'members') message = memberLinesProblem(members, form.date_registered, today)
  return message ? { message } : null
}

// Before saving: the first step that still has something to fix, as { step, message, fields? }, or null.
export function firstStepProblem(work, today) {
  for (const { key } of CREATE_STEPS) {
    const problem = stepProblem(key, work, today)
    if (problem) return { step: key, ...problem }
  }
  return null
}

const first = (value) => (Array.isArray(value) ? value[0] : value)

// The server's answer when it refuses the new cooperative: { step, message, fields }, the step being where it can be fixed.
export function serverRefusal(data) {
  const fallback = { step: 'details', message: 'Unable to create organization.', fields: {} }
  if (!data || typeof data !== 'object') return fallback
  const fields = {}
  for (const key of Object.keys(EMPTY_ORGANIZATION)) {
    if (typeof first(data[key]) === 'string') fields[key] = first(data[key])
  }
  if (Object.keys(fields).length) return { step: 'details', message: Object.values(fields)[0], fields }
  if (data.new_equipment) {
    const lines = [].concat(data.new_equipment)
    const index = lines.findIndex((line) => line && (typeof line === 'string' || Object.keys(line).length))
    const line = lines[index]
    const said = typeof line === 'string' ? line : first(Object.values(line || {})[0])
    return { step: 'equipment', message: typeof line === 'string' ? `Equipment: ${said}` : `Equipment ${index + 1}: ${said || 'was refused.'}`, fields }
  }
  const said = [data.detail, first(data.non_field_errors), ...Object.values(data).map(first)].find((value) => typeof value === 'string' && value)
  return said ? { ...fallback, message: said } : fallback
}

const day = (value) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—')

// The review of the details: every field of the form as [label, value].
export function reviewDetails(form, agencyOptions = []) {
  const text = (value) => String(value ?? '').trim() || '—'
  return [
    ['Organization Name', text(form.name)],
    ['Barangay', text(form.barangay)],
    ['Street Address', text(form.street_address)],
    ['Date Organized', day(form.date_organized)],
    ['Date Registered', day(form.date_registered)],
    ['Registration Number', text(form.registration_number)],
    ['Registration Agency', agencyOptions.find((o) => o.value === form.registration_agency)?.label || text(form.registration_agency)],
    ['Email Address', text(form.email_address)],
    ['Contact Person Full Name', text(form.contact_person)],
    ['Contact Number', text(form.contact_number)],
  ]
}

export const reviewEquipment = (lines) => lines.map((line) => [
  line.equipment_name === 'Other' ? (line.equipment_name_other || '').trim() : line.equipment_name,
  `Qty ${line.quantity}`,
  line.acquisition_date ? `acquired ${day(line.acquisition_date)}` : '',
  (line.remarks || '').trim(),
].filter(Boolean).join(' · '))

// Each member with the date joined that will be saved (the one typed, else the date registered, else today).
export const reviewMembers = (lines, registered, today) => lines.map((line) => ({
  key: line._uid, name: line.name, rsbsa: line.rsbsa, position: line.position, joined: day(joinedOn(line, registered, today)),
}))
