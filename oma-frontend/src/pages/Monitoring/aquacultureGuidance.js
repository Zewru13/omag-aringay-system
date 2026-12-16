// The words and the small rules of the stocking check (Start Production Cycle) and the feeding recommendation (Feeding Log). The server works the
// figures out (monitoring/guidance.py); this asks for them and puts them in words. A warning is shown and never refuses a record. No screen, no network.

const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null }
const plain = (v, places = 2) => Number(v).toLocaleString('en-US', { maximumFractionDigits: places })
const two = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ── Stocking check ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// The request for the server: each pond or cage as typed (a cage's depth only when typed), the species, the system and the fingerling weight when typed.
// Null when there is nothing to ask yet.
export function stockingCheckBody({ species, system, weight, rows }) {
  if (!species) return null
  const units = (rows || []).filter((r) => num(r.length_m) > 0 && num(r.width_m) > 0 && (num(r.actual) > 0 || num(r.depth_m) > 0)).map((r) => ({
    length_m: num(r.length_m), width_m: num(r.width_m), ...(num(r.depth_m) > 0 ? { depth_m: num(r.depth_m) } : {}), fingerlings: num(r.actual) > 0 ? Math.floor(num(r.actual)) : 0,
  }))
  if (!units.length) return null
  return { species, culture_system: system, ...(num(weight) > 0 ? { fingerling_weight_g: num(weight) } : {}), units }
}

const UNIT = { per_m2: 'fish/m²', per_m3: 'fish/m³' }
export const densityText = (value, basis) => (value == null ? '—' : `${plain(value, 2)} ${UNIT[basis] || 'fish'}`)

// A reference range in the basis it is counted in; a pond range under 1 fish per m² is also given per hectare, as the sources give it.
export function recommendedText(rec) {
  if (!rec) return '—'
  const base = `${plain(rec.min, 4)}–${plain(rec.max, 4)} ${UNIT[rec.unit] || 'fish'}`
  return rec.unit === 'per_m2' && rec.max < 1 ? `${base} (${plain(rec.min * 10000, 0)}–${plain(rec.max * 10000, 0)} fish/ha)` : base
}

export const fingerlingRangeText = (range) => (range ? `${plain(range.min, 0)}–${plain(range.max, 0)} fingerlings` : '—')

const TONES = { 'Below Recommended': 'amber', 'Within Recommended': 'green', 'Above Recommended': 'rose' }
export const statusTone = (status) => TONES[status] || 'slate'

// ── Feeding recommendation ──────────────────────────────────────────────────────────────────────────────────────────────────────

export function feedRange(min, max, places = 2) {
  if (min == null || max == null) return '—'
  const one = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })
  return min === max ? `${one(min)} kg` : `${one(min)}–${one(max)} kg`
}

export function rateText(min, max) {
  if (min == null || max == null) return '—'
  return min === max ? `${plain(min)}%` : `${plain(min)}–${plain(max)}%`
}

const BASIS = { recorded: 'recorded', estimated: 'estimated', sampled: 'sampled' }
export const basisWord = (basis) => BASIS[basis] || ''

// What was typed for one pond or cage added to what the Feeding Log already holds for that day, against the guide's upper rate: a message, or null.
export function entryWarning(unit, entered) {
  const typed = num(entered)
  if (!unit || unit.daily_max_kg == null || !(typed > 0)) return null
  const total = typed + (unit.fed_kg || 0)
  return total > unit.daily_max_kg + 1e-9
    ? `${two(total)} kg for the day is above the recommended maximum of ${plain(unit.daily_max_kg)} kg. It can still be saved; overfeeding spoils the water and wastes feed.`
    : null
}

export const warningMessage = (warnings) => (warnings || []).map((w) => w.message).join(' ')

// What the recommendation could not use, and that it is an estimate.
export function notesOf(rec) {
  if (!rec) return []
  const notes = (rec.missing || []).map((m) => `Missing: ${m}.`)
  if (!notes.length && rec.estimated) notes.push('This is an estimate: the fish count and weight are estimated until deaths are recorded and fish are weighed. Add a sampled weight to the Feeding Log to follow the real growth.')
  return notes
}
