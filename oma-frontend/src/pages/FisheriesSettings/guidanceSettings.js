// The small rules of Fisheries Settings > Stocking References and Feeding Guides: the choices and how a row reads. No screen, no network.
export const SYSTEM_OPTIONS = ['Fishpond', 'Fishcage', 'Fishpen']
export const INTENSITY_OPTIONS = ['Extensive', 'Semi-intensive', 'Intensive']
export const UNIT_OPTIONS = [
  { value: 'per_m2', label: 'fish per square metre (m²)' },
  { value: 'per_m3', label: 'fish per cubic metre (m³)' },
  { value: 'per_ha', label: 'fish per hectare' },
]
export const unitLabel = (value) => UNIT_OPTIONS.find((u) => u.value === value)?.label || value
// A cage is counted by volume, a pond or pen by area: the units a culture system may use.
export const unitsFor = (system) => UNIT_OPTIONS.filter((u) => (system === 'Fishcage' ? u.value === 'per_m3' : system ? u.value !== 'per_m3' : true))

const plain = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 4 })
export const densityRange = (row) => `${plain(row.min_density)}–${plain(row.max_density)}`
export const weightBand = (row) => (row.max_weight_g == null ? `${plain(row.min_weight_g)} g and up` : `${plain(row.min_weight_g)}–${plain(row.max_weight_g)} g`)
export const rateRange = (row) => (Number(row.rate_min_pct) === Number(row.rate_max_pct) ? `${plain(row.rate_min_pct)}%` : `${plain(row.rate_min_pct)}–${plain(row.rate_max_pct)}%`)
export const systemText = (value) => value || 'Any system'

// Why the server refused, in one sentence (the first message of the first field).
export function refusalText(err, fallback = 'Failed to save.') {
  const data = err?.response?.data
  if (!data) return fallback
  if (typeof data === 'string') return data
  const first = Object.values(data).flat().find((v) => typeof v === 'string')
  return first || data.detail || fallback
}

// The numbers typed in a form, as the server takes them: a decimal string, or null for a blank optional box.
export const decimalOrNull = (text) => (String(text ?? '').trim() === '' ? null : String(text).trim())
