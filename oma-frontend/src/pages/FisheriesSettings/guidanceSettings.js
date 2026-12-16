// The small rules of Fisheries Settings > Stocking References and Feeding Guide: the choices and how a row reads. No screen, no network.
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

// ── Feeding Guide: the two kinds of row ─────────────────────────────────────────────────────────────────────────────────────────────
export const STAGE_METHOD = 'per_1000_fish'
export const BIOMASS_METHOD = 'biomass_pct'
export const METHOD_OPTIONS = [
  { value: STAGE_METHOD, label: 'Growth stage: kg of feed per 1,000 fish per day' },
  { value: BIOMASS_METHOD, label: 'Percent of body weight (for cycles with a sampled fish weight)' },
]
export const isStageRow = (row) => (row?.method || BIOMASS_METHOD) === STAGE_METHOD

// A stage is the cycle's age in days from its stocking date (day 1 is the stocking day), both ends included. Months are 30 days: month 3 is days 61 to 90.
export const DAYS_IN_MONTH = 30
export const monthsToDays = (fromMonth, toMonth) => ({
  start: (Number(fromMonth) - 1) * DAYS_IN_MONTH + 1,
  end: toMonth === '' || toMonth == null ? null : Number(toMonth) * DAYS_IN_MONTH,
})
export const daysToMonths = (start, end) => (
  Number.isInteger((start - 1) / DAYS_IN_MONTH) && (end == null || Number.isInteger(end / DAYS_IN_MONTH))
    ? { from: (start - 1) / DAYS_IN_MONTH + 1, to: end == null ? '' : end / DAYS_IN_MONTH }
    : null
)
export function stageSpan(row) {
  const { stage_start_day: start, stage_end_day: end } = row
  const days = end == null ? `Day ${start} onward` : end === start ? `Day ${start}` : `Days ${start}–${end}`
  const months = daysToMonths(start, end)
  const inMonths = months ? (months.to === '' ? ` (month ${months.from} onward)` : months.from === months.to ? ` (month ${months.from})` : ` (months ${months.from}–${months.to})`) : ''
  return `${days}${inMonths}`
}
export const perThousand = (row) => `${plain(row.kg_per_1000_fish)} kg per 1,000 fish`
export const guideMeasure = (row) => (isStageRow(row) ? stageSpan(row) : weightBand(row))
export const guideRate = (row) => (isStageRow(row) ? perThousand(row) : rateRange(row))

// The worked example under the stage form: the daily feed for 2,000 fish at the typed rate.
export function exampleFeed(kgPer1000, fish = 2000) {
  const rate = parseFloat(kgPer1000)
  return rate > 0 ? `${plain(fish)} stocked fish × ${plain(rate)} kg per 1,000 fish = ${plain((fish / 1000) * rate)} kg a day` : ''
}

// The setup status of a species and culture system (the server's coverage report) in words: what the Admin still has to do.
export function coverageDetail(system) {
  if (!system) return ''
  if (system.status === 'Needs configuration') return 'No growth-stage rule yet: the Feeding Log shows no recommendation.'
  const parts = []
  if (system.gaps?.length) parts.push(`No rule for ${system.gaps.map(([a, b]) => (a === b ? `day ${a}` : `days ${a}–${b}`)).join(', ')}.`)
  if (system.feed_types_missing?.length) parts.push(`No rate for ${system.feed_types_missing.join(', ')}.`)
  return parts.join(' ')
}
export const COVERAGE_TONE = { 'Needs configuration': 'rose', 'Partly configured': 'amber', Configured: 'green' }
