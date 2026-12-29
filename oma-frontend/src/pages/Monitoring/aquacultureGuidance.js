// The words and the small rules of the stocking check (Start Production Cycle) and the feeding recommendation (Feeding Log). The server works the
// figures out (monitoring/guidance.py); this asks for them and puts them in words. The two limits (the most feed a pond or cage may be given for the day, the
// most fingerlings it may be stocked with) are enforced by the server; the screens stop the typing at them and say why. No screen, no network.

const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null }
const plain = (v, places = 2) => Number(v).toLocaleString('en-US', { maximumFractionDigits: places })
const two = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ── Stocking check ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// The request for the server: each pond or cage as typed (a cage's depth only when typed), the species, the system and the fingerling weight when typed.
// Null when there is nothing to ask yet.
export function stockingCheckBody({ species, system, weight, rows }) {
  if (!species) return null
  const units = (rows || []).map((r, index) => ({ r, index })).filter(({ r }) => num(r.length_m) > 0 && num(r.width_m) > 0).map(({ r, index }) => ({
    index, length_m: num(r.length_m), width_m: num(r.width_m), ...(num(r.depth_m) > 0 ? { depth_m: num(r.depth_m) } : {}), fingerlings: num(r.actual) > 0 ? Math.floor(num(r.actual)) : 0,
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

// The most fingerlings a pond or cage may be stocked with (the server's answer for that row), or null when there is no limit to work out.
export const fingerlingMax = (check, index) => {
  const row = (check?.units || []).find((u) => u.unit === index + 1)
  return row?.fingerling_range ? row.fingerling_range.max : null
}

// Where the limit comes from, beside the fingerling field: "At most 800 fingerlings (200 m² × 4 fish/m²)."
export function fingerlingLimitNote(check, index) {
  const row = (check?.units || []).find((u) => u.unit === index + 1)
  if (!row) return null
  if (!row.fingerling_range) return row.missing?.length ? `No limit yet. Missing: ${row.missing.join('; ')}.` : null
  const top = row.recommended
  return `At most ${plain(row.fingerling_range.max, 0)} fingerlings (${plain(row.size)} ${row.size_unit} × ${plain(top.max, 4)} ${UNIT[top.unit] || 'fish'}).`
}

// A fingerling count held to the limit: the typed text, or the limit itself when the text is above it.
export function clampCount(text, max) {
  const n = parseInt(text, 10)
  return max != null && Number.isFinite(n) && n > max ? String(max) : text
}

// What the limit of a row depends on: the species, the system and the size typed, not the count.
export const rowSize = (species, system, row) => JSON.stringify([species, system, row.length_m, row.width_m, row.depth_m || ''])

// A count typed before the server had answered with the limit is brought down once it has, while the size is still the one it was typed for
// (`typedFor`). The new text, or null when nothing changes: a size edited later never rewrites a count, fingerlingProblem refuses the save.
export function lateClamp(typedFor, size, count, max) {
  if (typedFor !== size) return null
  const held = clampCount(count, max)
  return held === count ? null : held
}

// Why a row cannot be saved, or null: the count in the field against the limit worked out for the size now typed (a size changed after the count was typed).
export function fingerlingProblem(label, count, max) {
  const n = parseInt(count, 10)
  return max != null && Number.isFinite(n) && n > max ? `${label}: ${plain(n, 0)} fingerlings is more than the ${plain(max, 0)} it may be stocked with. Enter ${plain(max, 0)} or fewer.` : null
}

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

// The most one pond or cage (a row of the recommendation, or its total) may be given now: what the guide allows for the day less what the Feeding Log already
// holds for it. null when the server could not work out a limit.
export const feedLeft = (row) => (row && row.remaining_kg != null ? row.remaining_kg : null)

// Beside the feed field: the recommended amount for the day (also the most), what is already logged and what is left.
export function feedLimitNote(row) {
  if (!row || row.max_allowed_kg == null) return null
  return `Recommended today: ${two(row.max_allowed_kg)} kg (the most). Already logged: ${two(row.fed_kg || 0)} kg. Remaining: ${two(row.remaining_kg)} kg.`
}

// Why a typed quantity cannot be saved, or null: it is above what is left for the day.
export function feedProblem(label, entered, row) {
  const typed = num(entered)
  const left = feedLeft(row)
  if (left == null || !(typed > 0) || typed <= left + 1e-9) return null
  return `${label}: ${two(typed)} kg is more than the ${two(left)} kg left for the day (most ${two(row.max_allowed_kg)} kg). Enter ${two(left)} kg or less.`
}
export const warningMessage = (warnings) => (warnings || []).map((w) => w.message).join(' ')

// What the recommendation could not use, and that it is an estimate.
export function notesOf(rec) {
  if (!rec) return []
  const notes = (rec.missing || []).map((m) => `Missing: ${m}.`)
  if (!notes.length && rec.estimated) notes.push('This is an estimate: the fish count and weight are estimated until deaths are recorded and fish are weighed. Add a sampled weight to the Feeding Log to follow the real growth.')
  return notes
}
