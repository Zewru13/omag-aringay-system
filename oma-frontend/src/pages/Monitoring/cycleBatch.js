// Start Production Cycle for SEVERAL fisherfolk (the Admin and the Focal Person): the rules behind the form, with no screen and no network
// so they can be tested on their own (tests/cycleBatch.test.mjs).
//
// The form keeps a BATCH: { entries: [entry, ...], step }. One entry is one fisherfolk's own production cycle form and holds everything typed
// into it (cooperative, culture phase, species, system, water source, fingerling source, pond location, dates, ownership, ponds/cages and the
// PCIC box with its document). Entries are only ever added at the END, never reordered, and changing one never touches another: that is what
// lets an Admin add a fisherfolk half way through without losing what was typed for the others.
import { EMPTY_PCIC, cyclePcicPayload, pcicError } from '../../utils/pcic.js'
import { EMPTY_OWNERSHIP, ownershipPayload, ownershipProblem } from '../../utils/ownership.js'

// The server takes at most this many cycles in one batch (monitoring/bulk_cycles.py).
export const BATCH_MAX = 100

// Aquaculture production cycles: ponds or cages only (the backend accepts only these for a new cycle).
export const CULTURE_SYSTEMS = ['Fishpond', 'Fishcage']
export const CULTURE_PHASE_OPTIONS = ['Nursery Phase', 'Stocking Phase', 'Grow-out Phase', 'Harvest Phase', 'Post-Harvest Phase', 'Other']
// Culture systems that are described by individual units (ponds / cages).
export const UNIT_SYSTEMS = { Fishpond: 'Pond', Fishcage: 'Cage' }
export const MAX_UNITS = 50
export const EMPTY_UNIT = { length_m: '', width_m: '', depth_m: '', fingerling_count: '' }

export const EMPTY_FORM = {
  organization: '',
  cycle_name: 'Stocking Phase',
  cycle_name_other: '',
  species_option: '',
  culture_system: 'Fishpond',
  stocking_date: '',
  pond_location_barangay: '',
  pond_location_other_specify: '',
  water_source: '',
  water_source_other_specify: '',
  fingerling_source: '',
  stocking_count: '',
  area_sqm: '',
  avg_fingerling_weight_g: '',
  unit_count: '',
  target_harvest_date: '',
}

// Only the Admin and the Focal Person pick several fisherfolk. A fisherfolk account keeps the single form for themselves.
export const canSelectMany = (role) => role === 'ADMIN' || role === 'EVALUATOR'

const sameFisherfolk = (a, b) => a != null && b != null && String(a.id) === String(b.id)

let counter = 0
const nextKey = () => `ff-${Date.now().toString(36)}-${++counter}`

// Pond Location starts as the fisherfolk's registered barangay when it is one of the listed ones; otherwise it stays empty for the Admin to
// choose, and nothing is guessed.
export const defaultLocation = (ff, options) => (ff?.barangay && Array.isArray(options) && options.includes(ff.barangay) ? ff.barangay : '')

// A blank form for one fisherfolk. `locationInit` says whether the default pond location has been applied (it waits for the barangay list);
// `orgInit` whether the cooperative has been filled in from the fisherfolk's memberships (it waits for them to load).
export function newEntry(ff, { key, barangayOptions = [] } = {}) {
  return {
    key: key || nextKey(),
    ff,
    form: { ...EMPTY_FORM, pond_location_barangay: defaultLocation(ff, barangayOptions) },
    owner: { ...EMPTY_OWNERSHIP },
    pcic: { ...EMPTY_PCIC },
    units: [],
    targetTouched: false,
    locationInit: barangayOptions.length > 0,
    orgInit: false,
  }
}

// ──────────────────────────────────────────────────────────────────────────────────── choosing and ordering
// Add a fisherfolk at the END. The same fisherfolk twice is refused (`duplicate`), and so is a batch that is already full (`full`); in both
// cases `entries` is the very same list, so nothing changes. Every earlier entry stays the same object.
export function addFisherfolk(entries, ff, options = {}) {
  if (entries.some((e) => sameFisherfolk(e.ff, ff))) return { entries, added: false, duplicate: true }
  if (entries.length >= BATCH_MAX) return { entries, added: false, full: true }
  return { entries: [...entries, newEntry(ff, options)], added: true }
}

export const fisherfolkInOrder = (entries) => entries.map((e) => e.ff)

// Change one entry, by key, with an object (merged in) or a function. Every other entry stays the same object.
export function updateEntry(batch, key, change) {
  if (!batch.entries.some((e) => e.key === key)) return batch
  return { ...batch, entries: batch.entries.map((e) => (e.key === key ? (typeof change === 'function' ? change(e) : { ...e, ...change }) : e)) }
}

// Take one entry out. The step follows: removing an earlier one keeps the same form open; removing the open one opens the next (or the
// previous one when it was the last); removing a later one changes nothing. The other entries are untouched.
export function removeEntry(batch, key) {
  const index = batch.entries.findIndex((e) => e.key === key)
  if (index < 0) return batch
  const entries = batch.entries.filter((e) => e.key !== key)
  if (entries.length === 0) return { entries, step: 0 }
  let step = batch.step
  if (index < step) step -= 1
  return { entries, step: Math.min(Math.max(step, 0), entries.length - 1) }
}

export function goTo(batch, index) {
  const step = Math.min(Math.max(index, 0), Math.max(batch.entries.length - 1, 0))
  return step === batch.step ? batch : { ...batch, step }
}

// ───────────────────────────────────────────────────────────────────────────────────────── words and buttons
export const progressLabel = (step, total) => `Fisherfolk ${step + 1} of ${total}`
// Next until the last fisherfolk's form, then the form is saved. A fisherfolk added later makes the last form a Next again.
export const footerAction = (step, total) => (step < total - 1 ? 'next' : 'submit')
export const submitLabel = (total) => (total > 1 ? 'Start Cycles' : 'Start Cycle')

// Has anything been typed into this form (so removing it should ask first)? The cooperative and the pond location are filled in by
// themselves and do not count.
export function hasEnteredData(entry) {
  const f = entry.form
  const text = [f.species_option, f.stocking_date, f.target_harvest_date, f.water_source, f.fingerling_source, f.unit_count,
    f.cycle_name_other, f.water_source_other_specify, f.pond_location_other_specify, entry.owner.ownership, entry.owner.ownerName, entry.owner.ownerNo]
  return text.some(Boolean)
    || f.cycle_name !== EMPTY_FORM.cycle_name || f.culture_system !== EMPTY_FORM.culture_system
    || Boolean(entry.pcic?.insured) || (entry.pcic?.files || []).length > 0
    || (entry.units || []).some((u) => u.length_m || u.width_m || u.fingerling_count)
}

// ─────────────────────────────────────────────────────────────────────────────────────────── ponds / cages
export const unitLabelOf = (form) => UNIT_SYSTEMS[form.culture_system] || null
export const unitCountOf = (form) => {
  const parsed = Number(form.unit_count)
  return unitLabelOf(form) && Number.isInteger(parsed) && parsed >= 1 ? Math.min(parsed, MAX_UNITS) : 0
}
export const unitArea = (u) => {
  const l = parseFloat(u.length_m)
  const w = parseFloat(u.width_m)
  return l > 0 && w > 0 ? Math.round(l * w * 100) / 100 : 0
}
// `units` may hold more entries than are shown (so 5 -> 2 -> 5 keeps what was typed); only the first `unit_count` are shown and sent.
// Area = length x width (display only; the backend recomputes it). Actual fingerlings is always the user's own required number.
export function unitRows(form, units) {
  return Array.from({ length: unitCountOf(form) }, (_, i) => {
    const u = units[i] || EMPTY_UNIT
    return { ...u, area: unitArea(u), actual: u.fingerling_count }
  })
}

function unitsProblem(form, units) {
  const label = unitLabelOf(form)
  if (!label) return ''
  const plural = `${label.toLowerCase()}s`
  const parsed = Number(form.unit_count)
  if (!Number.isInteger(parsed) || parsed < 1 || form.unit_count === '') return `Number of ${label}s must be a positive whole number.`
  if (parsed > MAX_UNITS) return `At most ${MAX_UNITS} ${plural} are allowed.`
  const rows = unitRows(form, units)
  for (let i = 0; i < rows.length; i++) {
    const u = rows[i]
    const count = Number(u.actual)
    if (!(parseFloat(u.length_m) > 0)) return `${label} ${i + 1}: length must be greater than 0.`
    if (!(parseFloat(u.width_m) > 0)) return `${label} ${i + 1}: width must be greater than 0.`
    if (u.area < 0.01) return `${label} ${i + 1}: length x width must be at least 0.01 sq.m.`
    if (u.actual === '' || !Number.isInteger(count) || count < 1) return `${label} ${i + 1}: actual fingerlings must be a positive whole number.`
  }
  return ''
}

// ────────────────────────────────────────────────────────────────────────────────────────────── checking
// Why this fisherfolk's form cannot be saved yet ('' when it can): the first thing missing, in the order the form shows it. The same rules
// the single form always had, plus the "required" boxes the browser checks only on the form that is open.
export function entryProblem(entry, speciesList = []) {
  const f = entry.form
  if (!entry.ff) return 'Select a fisherfolk.'
  if (!f.cycle_name) return 'Culture phase is required.'
  if (f.cycle_name === 'Other' && !f.cycle_name_other.trim()) return 'Specify the culture phase.'
  if (!f.species_option || !speciesList.some((sp) => String(sp.id) === String(f.species_option))) return 'Select a species.'
  if (!CULTURE_SYSTEMS.includes(f.culture_system)) return 'Culture system is required.'
  if (!f.water_source) return 'Select a water source.'
  if (f.water_source === 'Other' && !f.water_source_other_specify.trim()) return 'Specify the water source.'
  if (!f.fingerling_source) return 'Select a fingerling source.'
  if (!f.pond_location_barangay) return 'Select the pond location.'
  if (f.pond_location_barangay === 'Other' && !f.pond_location_other_specify.trim()) return 'Specify the pond location.'
  if (!f.stocking_date) return 'Stocking date is required, so the season can be detected.'
  if (!f.target_harvest_date) return 'Target harvest date is required.'
  if (f.target_harvest_date < f.stocking_date) return 'Target harvest date cannot be earlier than the stocking date.'
  const units = unitsProblem(f, entry.units || [])
  if (units) return units
  return ownershipProblem(entry.owner) || pcicError(entry.pcic)
}

// Every form with a problem, in order, by name: what the final Start Cycles shows before anything is saved.
export function batchProblems(entries, speciesList = []) {
  return entries.flatMap((entry, index) => {
    const message = entryProblem(entry, speciesList)
    return message ? [{ index, key: entry.key, name: entry.ff?.full_name || '', message }] : []
  })
}

// ───────────────────────────────────────────────────────────────────────────────────────── what is sent
// One fisherfolk's cycle, exactly as the single form always sent it (the server builds every cycle with the same serializer).
export function buildCyclePayload(entry, speciesList) {
  const f = entry.form
  const species = speciesList.find((sp) => String(sp.id) === String(f.species_option))
  const unitLabel = unitLabelOf(f)
  const cycleName = f.cycle_name === 'Other' ? f.cycle_name_other.trim() : f.cycle_name
  return {
    fisherfolk: entry.ff.id,
    organization: f.organization ? Number(f.organization) : null,
    cycle_name: cycleName,
    species_farmed: species.species_name,
    species_option: species.id,
    culture_system: f.culture_system,
    stocking_date: f.stocking_date,
    pond_location_barangay: f.pond_location_barangay,
    ...(f.pond_location_barangay === 'Other' ? { pond_location_other_specify: f.pond_location_other_specify.trim() } : {}),
    water_source: f.water_source,
    ...(f.water_source === 'Other' ? { water_source_other_specify: f.water_source_other_specify.trim() } : {}),
    fingerling_source: f.fingerling_source,
    ...(unitLabel
      // Area and totals are derived server-side from length x width and the actual counts.
      ? { units: unitRows(f, entry.units || []).map((u) => ({ length_m: parseFloat(u.length_m), width_m: parseFloat(u.width_m), fingerling_count: parseInt(u.actual),
          // a cage's depth (optional) gives its volume; a pond is counted by area
          ...(f.culture_system === 'Fishcage' && parseFloat(u.depth_m) > 0 ? { depth_m: parseFloat(u.depth_m) } : {}) })) }
      : {
          stocking_count: f.stocking_count ? parseInt(f.stocking_count) : null,
          area_sqm: f.area_sqm ? parseFloat(f.area_sqm) : null,
        }),
    // optional: the average weight of one fingerling (g), the start of the growth the Feeding Log's recommendation follows
    ...(parseFloat(f.avg_fingerling_weight_g) > 0 ? { avg_fingerling_weight_g: parseFloat(f.avg_fingerling_weight_g) } : {}),
    target_harvest_date: f.target_harvest_date || null,
    ...ownershipPayload(entry.owner),
    ...cyclePcicPayload(entry.pcic),
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────── the server's answers
// A server answer as one sentence (the single form's own wording).
export function cycleErrorMessage(data) {
  let message = 'Failed to save.'
  if (typeof data === 'string') {
    message = data
  } else if (Array.isArray(data)) {
    message = data.join(' ')
  } else if (data && typeof data === 'object') {
    if (typeof data.detail === 'string') {
      message = data.detail
    } else if (Array.isArray(data.detail)) {
      message = data.detail.join(' ')
    } else {
      const parts = []
      Object.entries(data).forEach(([field, value]) => {
        if (field === 'units' && Array.isArray(value)) {
          value.forEach((unitErrors, i) => {
            if (unitErrors && typeof unitErrors === 'object') {
              Object.entries(unitErrors).forEach(([k, v]) => parts.push(` ${i + 1} ${k.replace(/_/g, ' ')}: ${[].concat(v).join(' ')}`))
            } else if (typeof unitErrors === 'string') {
              parts.push(unitErrors)
            }
          })
        } else if (Array.isArray(value)) {
          parts.push(`${field}: ${value.join(' ')}`)
        } else if (typeof value === 'string') {
          parts.push(`${field}: ${value}`)
        }
      })
      if (parts.length > 0) message = parts.join(' | ')
    }
  }
  return message
}

// A refused batch (400 with `errors: [{ index, fisherfolk, errors }]`) matched back to the forms. An answer is trusted only when the form at that
// position is still that fisherfolk's, so a form removed in the meantime can never get another fisherfolk's problem.
export function bulkFailures(data, entries) {
  const list = Array.isArray(data?.errors) ? data.errors : []
  return list.flatMap((e) => {
    const entry = entries[e.index]
    if (!entry || (e.fisherfolk != null && String(entry.ff?.id) !== String(e.fisherfolk))) return []
    return [{ key: entry.key, index: e.index, message: cycleErrorMessage(e.errors) }]
  })
}
