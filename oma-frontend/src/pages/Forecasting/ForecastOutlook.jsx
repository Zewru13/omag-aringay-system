import { X } from 'lucide-react'
import { FactsStrip } from '../Account/HomeParts.jsx'
import { HEADING, PANEL, STATE_COLOR } from '../Account/homeStyles.js'
import { LoadFailed } from '../Account/ListStates.jsx'
import { kgText, monthChoice, outlookFigures } from './forecastOutlook.js'
import { countOf } from './forecastRecord.js'

// The top of every forecast page: four figures, one bar for each month of expected harvests, and the crops or species they are of (what they say is
// worked out in forecastOutlook.js). A bar is a button that narrows the list below to that month; `month` is the chosen one.
// On a phone the months are rows, so each has its name and figure written beside it.

const GROUPS_SHOWN = 5
const SHORT = { late: 'Past date', later: 'Later' }
const shortLabel = (m) => SHORT[m.key] || m.label.slice(0, 3)
const color = (m) => (m.key === 'late' ? STATE_COLOR.due : STATE_COLOR.growing)

function MonthsPanel({ kind, data, month, onMonth }) {
  const { months, measure } = data
  const size = (m) => (measure === 'kg' ? m.kg : m.count)
  const largest = Math.max(1, ...months.map(size))
  const peak = months.find((m) => size(m) === largest)
  const text = (m) => (measure === 'kg' ? kgText(m.kg) : countOf(kind, m.count))
  const says = (m) => [measure === 'kg' && kgText(m.kg), countOf(kind, m.count), m.missing > 0 && `${m.missing} without an estimate`].filter(Boolean)
  const choose = (m) => onMonth(month === m.key ? '' : m.key)
  const dim = (m) => (month && month !== m.key ? 'opacity-35' : '')
  // The year is written under the first month and under every January.
  const year = (m, i) => (!/^\d/.test(m.key) ? '' : i === months.findIndex((x) => /^\d/.test(x.key)) || m.key.endsWith('-01') ? m.key.slice(0, 4) : '')

  return (
    <section aria-labelledby="outlook-months" className={`${PANEL} min-w-0 px-5 pb-4 pt-4`}>
      <h2 id="outlook-months" className={HEADING}>Expected harvest by month</h2>
      <p className="mt-0.5 text-[13px] text-text-secondary">
        {measure === 'kg' ? 'Estimated kilos.' : `Number of ${kind === 'crop' ? 'crops' : 'stocks'}; none has an estimate yet.`} Choose a month to see only its harvests.
      </p>

      <ul className="mt-5 hidden h-[190px] items-stretch gap-0.5 border-b border-border-strong md:mb-9 md:flex">
        {months.map((m, i) => (
          <li key={m.key} className="relative min-w-0 flex-1">
            <button type="button" disabled={m.count === 0} aria-pressed={month === m.key} aria-label={`${m.label}: ${says(m).join(', ')}`} onClick={() => choose(m)}
              className="group flex h-full w-full flex-col items-center justify-end rounded-t-[var(--radius-sm)] outline-none enabled:hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary/40">
              {(m === peak || month === m.key) && m.count > 0 && <span className="mb-1 whitespace-nowrap text-[12px] font-semibold tabular-nums text-text-primary">{text(m)}</span>}
              <span className={`block w-full max-w-9 rounded-t-[4px] transition-opacity ${dim(m)}`}
                style={{ height: m.count ? `${Math.max(2, (size(m) / largest) * 84)}%` : 0, backgroundColor: color(m) }} />
              {m.count > 0 && (
                <span role="presentation" className={`pointer-events-none absolute bottom-full z-20 mb-1 hidden whitespace-nowrap rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-left text-[12px] leading-relaxed text-text-secondary shadow-md group-hover:block group-focus-visible:block ${i < months.length / 2 ? 'left-0' : 'right-0'}`}>
                  <span className="block font-semibold text-text-primary">{m.label}</span>
                  {says(m).map((line) => <span key={line} className="block tabular-nums">{line}</span>)}
                </span>
              )}
            </button>
            <span aria-hidden="true" className={`absolute inset-x-0 top-full mt-1.5 text-center text-[12px] leading-tight ${month === m.key ? 'font-semibold text-text-primary' : 'text-text-secondary'}`}>
              {shortLabel(m)}<span className="block text-[11px] font-normal text-text-muted">{year(m, i)}</span>
            </span>
          </li>
        ))}
      </ul>

      <ul className="mt-3 md:hidden">
        {months.filter((m) => m.count > 0).map((m) => (
          <li key={m.key}>
            <button type="button" aria-pressed={month === m.key} onClick={() => choose(m)} className="grid min-h-[44px] w-full grid-cols-[72px_1fr_auto] items-center gap-3 text-left">
              <span className={`text-[13px] ${month === m.key ? 'font-semibold text-text-primary' : 'text-text-secondary'}`}>{SHORT[m.key] || `${m.label.slice(0, 3)} ${m.key.slice(0, 4)}`}</span>
              <span className={`block h-3 rounded-r-[4px] transition-opacity ${dim(m)}`} style={{ width: `${Math.max(2, (size(m) / largest) * 100)}%`, backgroundColor: color(m) }} />
              <span className="text-right text-[13px] font-semibold tabular-nums text-text-primary">{text(m)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function GroupsPanel({ kind, groups }) {
  const byKg = groups.some((g) => g.kg)
  const size = (g) => (byKg ? g.kg ?? 0 : g.count)
  const largest = Math.max(1, ...groups.map(size))
  return (
    <section aria-labelledby="outlook-groups" className={`${PANEL} min-w-0 px-5 pb-5 pt-4`}>
      <h2 id="outlook-groups" className={HEADING}>{kind === 'crop' ? 'By crop' : 'By species'}</h2>
      <ul className="mt-4 space-y-4">
        {groups.slice(0, GROUPS_SHOWN).map((g) => (
          <li key={g.group}>
            <p className="flex items-baseline justify-between gap-3 text-[14px] text-text-primary">
              <span className="min-w-0 truncate" title={g.group}>{g.group}</span>
              <span className="shrink-0 text-[13px] text-text-secondary">
                {countOf(kind, g.count)}{byKg && <span className="ml-2 font-semibold tabular-nums text-text-primary">{g.kg === null ? 'No estimate' : kgText(g.kg)}</span>}
              </span>
            </p>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-r-[4px] bg-surface-2" aria-hidden="true">
              <span className="block h-full rounded-r-[4px]" style={{ width: size(g) ? `${Math.max(1.5, (size(g) / largest) * 100)}%` : 0, backgroundColor: STATE_COLOR.growing }} />
            </span>
          </li>
        ))}
      </ul>
      {groups.length > GROUPS_SHOWN && <p className="mt-4 text-[13px] text-text-secondary">and {groups.length - GROUPS_SHOWN} more</p>}
    </section>
  )
}

// `data` is what outlook() worked out, or null while there is none yet.
export default function ForecastOutlook({ kind, data, state = 'ready', onRetry, month, onMonth }) {
  if (state === 'failed') return <LoadFailed what="the harvest outlook" onRetry={onRetry} />
  const groups = data && data.groups.length > 1 ? data.groups : null
  return (
    <div className="space-y-4" aria-busy={state === 'loading'}>
      <FactsStrip id="outlook-facts" heading="Harvest outlook" facts={outlookFigures(data, kind)} />
      {data && data.months.length > 0 && (
        <div className={groups ? 'grid gap-4 lg:grid-cols-[3fr_2fr]' : ''}>
          <MonthsPanel kind={kind} data={data} month={month} onMonth={onMonth} />
          {groups && <GroupsPanel kind={kind} groups={groups} />}
        </div>
      )}
    </div>
  )
}

// Above the list while a month is chosen: which one, and the way back to all of them.
export function MonthChoice({ month, onClear }) {
  if (!month) return null
  return (
    <button type="button" onClick={onClear} className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-primary bg-primary-light px-3.5 text-[13px] font-semibold text-primary">
      {monthChoice(month)}<X size={15} aria-hidden="true" /><span className="sr-only">Show all harvests</span>
    </button>
  )
}
