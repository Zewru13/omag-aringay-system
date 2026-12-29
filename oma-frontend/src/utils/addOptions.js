// The "+ Add ..." choice at the end of a form's crop, variety, assistance type and machinery lists: who gets it, what the small windows send
// and what stops them. The server has the final say (the same Settings lists and checks). No screen and no network.
import { canAddOptions, sameSource, tidySpaces } from '../pages/Monitoring/cycleAddOptions.js'

export { canAddOptions }

// The value of the extra choice. No real name or id can equal it.
export const ADD_NEW = '__add_new__'

// What a list ends with: Add when the box can add to the list, Other (type it in the box) when it cannot.
export const lastChoice = ({ onAdd, addLabel, otherLabel }) => (onAdd ? { value: ADD_NEW, label: addLabel } : { value: 'Other', label: otherLabel })

// What stops a new name from being saved ('' when nothing does). `what` is the word used in the message.
export function nameProblem(name, existing = [], what) {
  const typed = tidySpaces(name)
  if (!typed) return `Enter the ${what} name.`
  if (typed.length > 100) return 'The name can be at most 100 characters.'
  const repeat = sameSource(typed, existing)
  return repeat ? `A ${what} named '${repeat}' already exists. Pick it from the list.` : ''
}

export function cropProblem(form, existing = []) {
  const problem = nameProblem(form.name, existing, 'crop')
  if (problem) return problem
  return Number(form.days_to_harvest) >= 1 ? '' : 'Enter the days to harvest, at least 1.'
}

// The body of POST /production/crop-types/. Category and growth stages are set later in Crop Settings.
export const cropPayload = (form) => ({
  name: tidySpaces(form.name),
  days_to_harvest: parseInt(form.days_to_harvest, 10),
  yield_per_ha_kg: form.yield_per_ha_kg || null,
  category: null,
  subcategory: null,
  planting_type: form.planting_type,
  is_active: true,
})

// The body of POST /production/varieties/.
export const varietyPayload = (form, cropTypeId) => ({
  name: tidySpaces(form.name),
  crop_type: Number(cropTypeId),
  is_active: true,
  days_to_harvest: form.days_to_harvest === '' ? null : parseInt(form.days_to_harvest, 10),
})

// The body of POST /interventions/options/: Crop Settings or Fisheries Settings > Equipment Types (`domain` is crop | fisheries).
export const equipmentPayload = (domain, name) => ({ domain, kind: 'equipment', name: tidySpaces(name) })
