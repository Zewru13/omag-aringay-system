// Plain constants/functions split out of sharedAssistanceFields.jsx so that
// file can export components only (react-refresh/only-export-components).

// The agencies a form offers: the managed list (Assistance Settings), plus any already chosen on the record (deleted since, or
// typed long ago), alphabetical. `agencies` is [{ name }] or null while it loads.
export function agencyChoices(agencies, selected = []) {
  const names = new Set((agencies || []).map((a) => a.name))
  for (const name of selected || []) names.add(name)
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

// The chosen agencies as the box shows them: the first `max` by name, and how many more there are (shown as "and N more", the
// full list stays in the tooltip), so a long selection can never stretch the box.
export function agencyChipSummary(selected, max = 3) {
  const list = selected || []
  return { shown: list.slice(0, max), more: Math.max(0, list.length - max) }
}

// Assistance is recorded for today or a future date. A record that already has a (past) date may keep it.
export const PAST_DATE_MESSAGE = 'Assistance can only be recorded for today or a future date.'
export function assistanceDateProblem(value, { today, original = '' } = {}) {
  if (!value) return 'Choose the date the assistance is given.'
  if (original && value === original) return ''
  return value < today ? PAST_DATE_MESSAGE : ''
}

// The `min` of the date box. An old record has none (its own date is allowed, so a minimum would mark it invalid).
export function assistanceMinDate({ today, original = '' } = {}) {
  return original && original < today ? undefined : today
}

export const EMPTY_TYPE_CONDITIONAL_FIELDS = {
  training_duration_days: '',
  training_type: '',   // Training: the kind of training given, from the Types of Training list in Assistance Settings
  equipment_type: '',
  seed_type: '',
  fertilizer_type: '',
  item_type: '',   // fisheries: the feed, fishing gear or fingerlings given
  item_other: '',  // the type of item typed by hand when the dropdown says Other (see OTHER_ITEM)
}

// Which dropdown an assistance type asks for, per domain: the record field it fills (`key`), the list the choices come from (`choices`,
// see GET /interventions/assistance-choices/), its label and where an Admin manages that list.
export const TYPE_FIELDS = {
  crop: {
    Seeds:      { key: 'seed_type',       choices: 'seed',       label: 'Type of Seed',       where: 'Assistance Settings' },
    Fertilizer: { key: 'fertilizer_type', choices: 'fertilizer', label: 'Type of Fertilizer', where: 'Assistance Settings' },
    Equipment:  { key: 'equipment_type',  choices: 'equipment',  label: 'Type of Equipment',  where: 'Assistance Settings' },
    Training:   { key: 'training_type',   choices: 'training',   label: 'Type of Training',   where: 'Assistance Settings' },
  },
  fisheries: {
    Equipment:           { key: 'equipment_type', choices: 'equipment',  label: 'Type of Equipment',          where: 'Assistance Settings' },
    Feed:                { key: 'item_type',      choices: 'feed',       label: 'Type of Feed',               where: 'Assistance Settings' },
    'Fishing Gear':      { key: 'item_type',      choices: 'gear',       label: 'Type of Fishing Gear',       where: 'Assistance Settings' },
    'Fingerlings/Seeds': { key: 'item_type',      choices: 'fingerling', label: 'Type of Fingerlings / Species', where: 'Assistance Settings' },
    Training:            { key: 'training_type',  choices: 'training',   label: 'Type of Training',           where: 'Assistance Settings' },
  },
}
// The unit of the quantity in a distribution (2 sack): one fixed list for crop and fisheries assistance, no setting to maintain.
export const ASSISTANCE_UNITS = ['kg', 'sack', 'bag', 'piece', 'bundle', 'box', 'liter', 'set']

// The units the Unit box offers for an assistance type: the ones set for it in Assistance Settings (`byType`: type -> units), else every
// unit (settings not loaded yet, or a type with no setting), with a record's own unit kept so an old record never loses it.
export const unitsForType = (byType, type, current = '') => choicesWith(byType?.[type] || ASSISTANCE_UNITS, current)

export const typeFieldFor = (domain, assistanceType) => TYPE_FIELDS[domain]?.[assistanceType] || null

// The distribution form's dropdown of items (type of equipment, seed, fertilizer, training, feed, fishing gear, fingerlings) ends with Other: this
// value is chosen, and the name is typed in `item_other`. It is sent as the typed name, and added to the list when the distribution is saved.
export const OTHER_ITEM = '__other__'
export const itemKeyFor = (assistanceType) => TYPE_FIELDS.crop[assistanceType]?.key || TYPE_FIELDS.fisheries[assistanceType]?.key || ''
// The type of item the form asks for: the one picked, or the one typed under Other ('' when none).
export function itemValue(form, key) {
  return form[key] === OTHER_ITEM ? String(form.item_other || '').trim() : String(form[key] || '').trim()
}
// 'Type of Equipment' ... for the sentence that asks for a type of item typed under Other ('' when the type asks for none).
export const itemLabelFor = (assistanceType) => (TYPE_FIELDS.crop[assistanceType] || TYPE_FIELDS.fisheries[assistanceType])?.label || ''
export const MAX_TYPE_NAME = 30   // an assistance record's type column holds 30 characters

// The choices of a dropdown with the record's own value kept in (a value no longer in the list must stay selectable on an old record).
export function choicesWith(list, current) {
  const names = [...(list || [])]
  if (current && !names.includes(current)) names.push(current)
  return names
}

// A quantity typed as a number and picked as a unit, as the one text the record stores ("2 sack").
export function quantityWithUnit(amount, unit) {
  const number = String(amount ?? '').trim()
  if (!number) return ''
  return [number, String(unit ?? '').trim()].filter(Boolean).join(' ')
}

export const isCashType = (t) => t === 'Cash Assistance'

// Cash is an amount of pesos, not a quantity: the forms ask for "Amount (₱)" and the lists show it as ₱1,500.00.
// Text an older record stored ("₱500 per head") is shown as it was written.
export function formatAssistanceQuantity(type, quantity) {
  if (quantity == null || quantity === '') return ''
  if (!isCashType(type)) return quantity
  const text = String(quantity).trim()
  if (!/^[₱\s]*\d[\d,]*(\.\d+)?\s*$/.test(text)) return quantity
  const amount = Number(text.replace(/[₱,\s]/g, ''))
  return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// The number inside what an older cash record stored, for the edit form's amount box.
export function cashAmountFrom(quantity) {
  const match = String(quantity ?? '').replace(/,/g, '').match(/\d+(\.\d+)?/)
  return match ? match[0] : ''
}

export function cashAmountError(type, quantity) {
  if (!isCashType(type)) return ''
  const amount = Number(String(quantity ?? '').trim())
  return Number.isFinite(amount) && amount > 0 && String(quantity ?? '').trim() !== '' ? '' : 'Enter the amount of cash given.'
}

// The assistance type as a table cell or report line: Training names its type of training ("Training — Farm Business School").
export const assistanceTypeText = (group) => (group?.assistance_type === 'Training' && group.item ? `Training — ${group.item}` : group?.assistance_type)

// The assistance types a form offers: the built-in ones, with the types added in Assistance Settings (Add Assistance) before "Other". `custom`
// is the `types` list of GET /interventions/assistance-choices/ (undefined until it has loaded). The built-in list is never changed.
export function typesWithCustom(builtIn, custom = []) {
  const extra = (custom || []).filter((name) => !builtIn.includes(name))
  if (extra.length === 0) return builtIn
  const at = builtIn.indexOf('Other')
  return at === -1 ? [...builtIn, ...extra] : [...builtIn.slice(0, at), ...extra, ...builtIn.slice(at)]
}

export const isTrainingType = (t) => t === 'Training'
export const isEquipmentType = (t) => t === 'Equipment'
export const isSeedsType = (t) => t === 'Seeds'
export const isFertilizerType = (t) => t === 'Fertilizer'

// Builds the four type-conditional keys for a create/update payload — only
// the one matching the CURRENT assistance_type is ever populated, even if a
// stale value lingers in form state from a prior type selection.
// allowSeedFertilizer=false for the fisherfolk domain, which has no
// seed_type/fertilizer_type columns on its model.
export function buildTypeConditionalPayload(assistanceType, form, { allowSeedFertilizer = true } = {}) {
  const training = isTrainingType(assistanceType)
  const equipment = isEquipmentType(assistanceType)
  const seeds = allowSeedFertilizer && isSeedsType(assistanceType)
  const fertilizer = allowSeedFertilizer && isFertilizerType(assistanceType)
  // Fisheries only (the crop domain has no such field): the type of feed, fishing gear or fingerlings.
  const item = !allowSeedFertilizer && typeFieldFor('fisheries', assistanceType)?.key === 'item_type'
  return {
    training_duration_days: training && form.training_duration_days ? Number(form.training_duration_days) : null,
    training_type: training ? itemValue(form, 'training_type') : '',
    equipment_type: equipment ? itemValue(form, 'equipment_type') : '',
    seed_type: seeds ? itemValue(form, 'seed_type') : '',
    fertilizer_type: fertilizer ? itemValue(form, 'fertilizer_type') : '',
    item_type: item ? itemValue(form, 'item_type') : '',
  }
}

// Validates the training-duration field the same way DistributeAssistanceModal
// does (1-3 days, required once Training is the selected type). Returns an
// error message string, or '' if valid.
export function validateTrainingDuration(assistanceType, form) {
  if (!isTrainingType(assistanceType)) return ''
  const days = Number(form.training_duration_days)
  if (!form.training_duration_days || days < 1 || days > 3) {
    return 'Enter a valid training duration (1-3 days).'
  }
  return ''
}
