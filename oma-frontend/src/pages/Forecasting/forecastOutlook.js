// The harvest outlook at the top of every forecast page: what is ready, what comes next and one bar a month. It works from rows of growing records,
// { expected, group, count, estimated_kg, missing }: the office pages get them from the server (/production/forecast-outlook/,
// /fisheries/forecast-outlook/), a member's page makes them from the records it already holds. No screen and no network here.
import { toLocalISO, todayISO } from '../../utils/localDate.js'
import { countOf, FORECAST_WORDS } from './forecastRecord.js'

const READY_DAYS = 7      // the Near Harvest window of the status badges
const MONTHS_SHOWN = 12
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const known = (value) => value !== null && value !== undefined && value !== ''
const round = (kg) => Math.round(kg * 100) / 100
const parts = (iso) => iso.split('-').map(Number)
const plusDays = (iso, days) => { const [y, m, d] = parts(iso); return toLocalISO(new Date(y, m - 1, d + days)) }
const monthPlus = (key, months) => { const [y, m] = parts(key); return toLocalISO(new Date(y, m - 1 + months, 1)).slice(0, 7) }
const monthLabel = (key) => `${MONTHS[parts(key)[1] - 1]} ${parts(key)[0]}`

// Records in the shape of forecastRecord.js as outlook rows.
export const outlookRows = (records) => records.filter((r) => r.growing).map((r) => ({
  expected: r.expected_harvest_date || null, group: r.name || '—', count: 1,
  estimated_kg: known(r.estimated_yield_kg) ? Number(r.estimated_yield_kg) : null, missing: known(r.estimated_yield_kg) ? 0 : 1,
}))

const total = (rows) => {
  const withKg = rows.filter((r) => known(r.estimated_kg))
  return { count: rows.reduce((sum, r) => sum + r.count, 0), kg: withKg.length ? round(withKg.reduce((sum, r) => sum + Number(r.estimated_kg), 0)) : null }
}
const missing = (rows) => rows.reduce((sum, r) => sum + (r.missing || 0), 0)

export function outlook(rows, today = todayISO()) {
  const dated = rows.filter((r) => r.expected)
  const late = dated.filter((r) => r.expected < today)
  const ahead = dated.filter((r) => r.expected >= today)
  const thisMonth = today.slice(0, 7)
  const firstLater = monthPlus(thisMonth, MONTHS_SHOWN)

  const bar = (key, label, inside) => { const t = total(inside); return { key, label, count: t.count, kg: t.kg ?? 0, missing: missing(inside) } }
  const months = []
  if (late.length) months.push(bar('late', 'Past date', late))
  const last = ahead.map((r) => r.expected.slice(0, 7)).filter((key) => key < firstLater).sort().at(-1)
  for (let key = thisMonth; last && key <= last; key = monthPlus(key, 1)) months.push(bar(key, monthLabel(key), ahead.filter((r) => r.expected.startsWith(key))))
  const later = ahead.filter((r) => r.expected.slice(0, 7) >= firstLater)
  if (later.length) {
    for (let key = last ? monthPlus(last, 1) : thisMonth; key < firstLater; key = monthPlus(key, 1)) months.push(bar(key, monthLabel(key), []))
    months.push(bar('later', 'Later', later))
  }

  const groups = [...new Set(rows.map((r) => r.group))].map((group) => ({ group, ...total(rows.filter((r) => r.group === group)) }))
    .sort((a, b) => (b.kg ?? 0) - (a.kg ?? 0) || b.count - a.count || a.group.localeCompare(b.group))
  const all = total(rows)
  return {
    growing: all.count, kg: all.kg, missing: missing(rows),
    late: total(late).count, undated: total(rows.filter((r) => !r.expected)).count,
    ready: total(dated.filter((r) => r.expected <= plusDays(today, READY_DAYS))).count,
    next30: total(ahead.filter((r) => r.expected <= plusDays(today, 30))),
    months, groups, measure: all.kg ? 'kg' : 'count',
  }
}

// The expected harvest dates of a chosen bar, as the lists take them (?expected_from=, ?expected_to=).
export function monthRange(key, today = todayISO()) {
  if (!key) return {}
  if (key === 'late') return { expected_to: plusDays(today, -1) }
  if (key === 'later') return { expected_from: `${monthPlus(today.slice(0, 7), MONTHS_SHOWN)}-01` }
  const first = `${key}-01`
  return { expected_from: first < today ? today : first, expected_to: plusDays(`${monthPlus(key, 1)}-01`, -1) }
}

// The same for a list that is already on the screen.
export function inMonth(expected, key, today = todayISO()) {
  if (!key) return true
  const { expected_from: from, expected_to: to } = monthRange(key, today)
  return !!expected && (!from || expected >= from) && (!to || expected <= to)
}

export const monthChoice = (key) => (key === 'late' ? 'Past the harvest date' : key === 'later' ? 'Harvests a year from now or later' : `Harvests in ${monthLabel(key)}`)

export const kgText = (kg) => `${Math.round(kg).toLocaleString('en-US')} kg`

// The four figures (FactsStrip's shape); `data` is null while it is loading or could not be loaded.
export function outlookFigures(data, kind) {
  const words = FORECAST_WORDS[kind]
  const value = (make) => (data ? make(data) : null)
  return [
    { icon: kind === 'crop' ? 'crop' : 'cycle', label: `Growing ${words.many}`, value: value((d) => d.growing.toLocaleString('en-US')), note: data?.undated ? `${data.undated} without a date` : undefined },
    { icon: 'harvest', label: 'Ready to harvest', value: value((d) => d.ready.toLocaleString('en-US')), note: data?.late ? `${data.late} past the date` : undefined },
    {
      icon: 'calendar', label: 'Next 30 days', value: value((d) => (d.next30.kg === null ? String(d.next30.count) : kgText(d.next30.kg))),
      note: data ? (data.next30.kg === null ? words.many : countOf(kind, data.next30.count)) : undefined,
    },
    { icon: 'forecast', label: 'Estimated harvest in all', value: value((d) => (d.kg === null ? '—' : kgText(d.kg))), note: data?.missing ? `${data.missing} without an estimate` : undefined },
  ]
}
