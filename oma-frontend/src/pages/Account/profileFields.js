// The rules of the one profile page of farmer, fisherfolk and organization accounts (AccountProfilePage.jsx draws them): the rows of its
// table, which details the account holder may edit (the server holds the same list, core/profile_self_service.py), and what is sent.
// All of it is one edit, allowed once every 30 days; the rest of the record belongs to the office.
// A detail of the office with no real value is left out ('' and 'Unspecified' count as none: 'Unspecified' is what an import stores
// when it did not know); a detail they may edit always shows, so they see that it is empty.
// No screen and no network, so the rules can be tested on their own.
import { formatDate } from '../../utils/dateFormat.js'
import { tidyPhone } from '../../utils/inputGuards.js'
import { validateEmail, validatePhone } from '../../utils/validation.js'
import { agencyLabel } from '../Organizations/agencyOptions.js'

const BLANK = new Set(['', 'Unspecified'])
const hasValue = (v) => v !== null && v !== undefined && !BLANK.has(String(v).trim())
const own = (label, value) => ({ label, value: hasValue(value) ? value : null })
const office = (label, value) => (hasValue(value) ? [{ label, value }] : [])
const officeDate = (label, value) => (hasValue(value) ? [{ label, value: formatDate(value) }] : [])

const isOrg = (kind) => kind === 'orgFarm' || kind === 'orgFish'

// The table: what they may edit first, then what the office keeps. The name is in the header.
export function profileRows(kind, record) {
  if (!record) return []
  if (isOrg(kind)) {
    return [
      own('Barangay', record.barangay),
      own('Street address', record.street_address),
      own('Email address', record.email_address),
      own('Contact person', record.contact_person),
      own('Contact number', record.contact_number),
      ...office('Registration number', record.registration_number),
      ...office('Registration agency', record.registration_agency ? agencyLabel(record.registration_agency) : ''),
      ...officeDate('Date organized', record.date_organized),
      ...officeDate('Date registered', record.date_registered),
    ]
  }
  const orgs = record.organization_names || []
  return [
    own('Barangay', record.barangay),
    own('Contact number', record.contact_number),
    ...office('RSBSA number', record.rsbsa_number),
    ...(kind === 'fisherfolk' ? [...office('FishR number', record.fishr_number), ...office('Type', record.fisherfolk_type)] : []),
    ...officeDate('Date of birth', record.birthdate),
    ...office('Civil status', record.civil_status),
    ...office('Highest education', record.highest_education),
    // Always shown, even when there is none, so the person knows.
    { label: 'Organization', value: orgs.length ? orgs.join(', ') : 'Not a member of any organization' },
    ...office('Also listed as', [record.is_pwd && 'PWD', record.is_4ps_beneficiary && '4Ps beneficiary'].filter(Boolean).join(', ')),
  ]
}

const KIND = { farmer: 'Farmer', fisherfolk: 'Fisherfolk', orgFarm: 'Farmers organization', orgFish: 'Fisherfolk organization' }

export function profileHeader(kind, record) {
  const name = isOrg(kind) ? (record?.name || record?.label) : ([record?.first_name, record?.middle_name, record?.last_name].filter(Boolean).join(' ') || record?.label)
  return { name: name || 'Account', kind: KIND[kind] || 'Account' }
}

const PERSON_FIELDS = [
  { field: 'first_name', label: 'First name', required: true, max: 100 },
  { field: 'middle_name', label: 'Middle name', required: false, max: 100 },
  { field: 'last_name', label: 'Last name', required: true, max: 100 },
  { field: 'barangay', label: 'Barangay', required: true },
  { field: 'contact_number', label: 'Contact number', required: false },
]
const ORG_FIELDS = [
  { field: 'name', label: 'Organization name', required: true, max: 200 },
  { field: 'barangay', label: 'Barangay', required: true },
  { field: 'street_address', label: 'Street address', required: false, max: 200 },
  { field: 'email_address', label: 'Email address', required: true },
  { field: 'contact_person', label: 'Contact person', required: true, max: 150 },
  { field: 'contact_number', label: 'Contact number', required: true },
]
export const editFields = (kind) => (isOrg(kind) ? ORG_FIELDS : PERSON_FIELDS)

// What the form starts with.
export function draftOf(kind, record) {
  const value = (field) => {
    if (field === 'name') return record?.name || record?.label || ''
    if (field === 'contact_number') return tidyPhone(record?.contact_number || '')
    return record?.[field] || ''
  }
  return Object.fromEntries(editFields(kind).map(({ field }) => [field, value(field)]))
}

// { field: new value } of what differs from the start, trimmed.
export function changedDetails(start, draft) {
  return Object.fromEntries(Object.keys(start)
    .map((field) => [field, (draft[field] ?? '').trim()])
    .filter(([field, value]) => value !== start[field].trim()))
}

// { field: what is wrong } of the changed details; {} when they can be sent.
export function editProblems(kind, changed, currentPassword) {
  const problems = {}
  for (const { field, required } of editFields(kind)) {
    if (!(field in changed)) continue
    const value = changed[field]
    const wrong = !value
      ? (required ? 'This cannot be empty.' : '')
      : field === 'contact_number' ? validatePhone(value) : field === 'email_address' ? validateEmail(value) : ''
    if (wrong) problems[field] = wrong
  }
  // The email is also how an organization signs in.
  if ('email_address' in changed && !problems.email_address && !currentPassword) problems.current_password = 'Enter the current password to change the email.'
  return problems
}

// `state` is the answer of /profile/edit/: { can_edit, next_edit_date }.
export const nextEditText = (state) => (state && !state.can_edit && state.next_edit_date ? `You can edit again on ${formatDate(state.next_edit_date)}` : '')

// The server's refusal: { fields: { field: message }, general: message }.
const EDIT_KEYS = new Set([...PERSON_FIELDS, ...ORG_FIELDS].map((f) => f.field).concat('current_password'))
export function serverProblems(error) {
  const data = error?.response?.data
  const first = (v) => (Array.isArray(v) ? v[0] : v)
  if (!data || typeof data !== 'object') return { fields: {}, general: 'Your profile could not be saved. Try again.' }
  const fields = Object.fromEntries(Object.entries(data).filter(([key]) => EDIT_KEYS.has(key)).map(([key, value]) => [key, String(first(value))]))
  const general = first(data.detail)
  return { fields, general: typeof general === 'string' ? general : Object.keys(fields).length ? '' : 'Your profile could not be saved. Try again.' }
}
