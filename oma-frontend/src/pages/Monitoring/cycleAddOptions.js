// "+ Add Species" and "+ Add Fingerling Source" in Start Production Cycle: who may use them, what a new species needs, what counts as a repeat of
// one that is already listed, what is sent and how the lists look afterwards. The server has the final say (it is the same Fisheries Settings
// list and the same checks); these rules only let the window say so before anything is sent. No screen and no network.

// The values of the two extra choices at the end of the dropdowns. No real species id or source name can equal them.
export const ADD_SPECIES = '__add_species__'
export const ADD_SOURCE = '__add_source__'

// Admin and Focal Person add to the lists; a fisherfolk account starting its own cycle can only pick.
export const canAddOptions = (role) => role === 'ADMIN' || role === 'EVALUATOR'

// A new species starts as Fisheries Settings > Species starts one.
export const EMPTY_SPECIES = {
  species_name: '', category: '', culture_environment: 'Freshwater', culture_duration_days: '', default_survival_rate_pct: '', default_avg_body_weight_kg: '',
}
export const CULTURE_ENVIRONMENTS = ['Freshwater', 'Brackishwater', 'Marine']

export const tidySpaces = (text) => String(text ?? '').split(/\s+/).filter(Boolean).join(' ')

// A species is a repeat when it differs only by capitals or extra spaces (the server's rule for species). A source is a repeat by the
// rule the source list has always had: capitals, spaces and punctuation do not make a new one.
const speciesKey = (name) => tidySpaces(name).toLowerCase()
const sourceKey = (name) => tidySpaces(name).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// The listed spelling of the species / source the typed name repeats, or ''.
export function sameSpecies(name, list) {
  const key = speciesKey(name)
  return key ? (list.find((sp) => speciesKey(sp.species_name) === key)?.species_name ?? '') : ''
}
export function sameSource(name, names) {
  const key = sourceKey(name)
  return key ? (names.find((existing) => sourceKey(existing) === key) ?? '') : ''
}

const isWhole = (text) => /^\d+$/.test(String(text).trim())

// What stops a new species from being saved ('' when nothing does): the fields Fisheries Settings requires, with its limits.
export function speciesProblem(form, existing = []) {
  if (!tidySpaces(form.species_name)) return 'Enter the species name.'
  if (tidySpaces(form.species_name).length > 150) return 'The species name can be at most 150 characters.'
  const repeat = sameSpecies(form.species_name, existing)
  if (repeat) return `A species named '${repeat}' already exists. Pick it from the list.`
  if (!form.category) return 'Choose a category.'
  if (!form.culture_environment) return 'Choose the culture environment.'
  if (!isWhole(form.culture_duration_days) || Number(form.culture_duration_days) < 1) return 'Culture duration must be a whole number of days, at least 1.'
  if (Number(form.culture_duration_days) > 3650) return 'Culture duration cannot be more than 3,650 days.'
  const survival = Number(form.default_survival_rate_pct)
  if (String(form.default_survival_rate_pct).trim() === '' || !(survival > 0) || survival > 100) return 'Default survival rate must be more than 0 and at most 100 (%).'
  const weight = Number(form.default_avg_body_weight_kg)
  if (String(form.default_avg_body_weight_kg).trim() === '' || !(weight > 0)) return 'Default average body weight must be more than 0 kg.'
  if (weight >= 100000) return 'Default average body weight must be less than 100,000 kg.'
  return ''
}

// The body of POST /fisheries/species/, the one Fisheries Settings > Species sends (the growth-stage days stay unset there too).
export const speciesPayload = (form) => ({
  species_name: tidySpaces(form.species_name),
  category: Number(form.category),
  culture_environment: form.culture_environment,
  culture_duration_days: parseInt(form.culture_duration_days, 10),
  default_survival_rate_pct: String(form.default_survival_rate_pct).trim(),
  default_avg_body_weight_kg: String(form.default_avg_body_weight_kg).trim(),
  fingerling_start_day: null,
  juvenile_start_day: null,
  adult_start_day: null,
})

export function sourceProblem(name, existing = []) {
  if (!tidySpaces(name)) return 'Enter the fingerling source name.'
  if (tidySpaces(name).length > 100) return 'The name can be at most 100 characters.'
  const repeat = sameSource(name, existing)
  return repeat ? `A fingerling source named '${repeat}' already exists. Pick it from the list.` : ''
}

// Why the server refused, as one sentence (`fallback` when it said nothing usable).
export function refusalMessage(data, fallback) {
  if (!data || typeof data !== 'object') return fallback
  const first = (value) => (Array.isArray(value) ? value[0] : value)
  if (typeof first(data.detail) === 'string') return first(data.detail)
  const [field, value] = Object.entries(data).find(([, v]) => typeof first(v) === 'string') || []
  if (!field) return fallback
  return ['species_name', 'name'].includes(field) ? first(value) : `${field.replace(/_/g, ' ')}: ${first(value)}`
}

// The lists with the new entry in the place the server lists it (by name); the old lists are not changed.
export const withSpecies = (list, added) => [...list.filter((sp) => sp.id !== added.id), added]
  .sort((a, b) => a.species_name.localeCompare(b.species_name, undefined, { sensitivity: 'base' }))
export const withSource = (names, added) => (sameSource(added, names)
  ? names
  : [...names, added].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })))
