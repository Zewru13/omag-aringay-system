import { ChevronLeft, ChevronRight, Sprout, Wheat } from 'lucide-react'
import { formatDate } from '../../utils/dateFormat.js'
import { dayNumber, markOf, monthGrid, seasonSteps, shiftMonth } from '../../utils/seasonCalendar.js'

// A month calendar of one crop or one pond/cage. It marks the day it was planted or stocked and the harvest day, and numbers every day between
// them (see utils/seasonCalendar.js). What else a day holds is the caller's: `chips(iso)` gives [{ key, label, tone }], `legend` names the tones
// used. On a phone a chip is a dot; the planted and harvest days keep their icon and colour.
//   season      from seasonOf(), or null when the planting date is unknown (a plain calendar)
//   month       'YYYY-MM'; onMonth(month). selected: 'YYYY-MM-DD' or ''; onSelect(iso)
const TONES = {
  done: { chip: 'bg-emerald-100 text-emerald-800 max-sm:bg-emerald-600', dot: 'bg-emerald-600' },
  pending: { chip: 'bg-sky-100 text-sky-800 max-sm:bg-sky-600', dot: 'bg-sky-600' },
  missed: { chip: 'bg-amber-100 text-amber-800 max-sm:bg-amber-500', dot: 'bg-amber-500' },
  health: { chip: 'bg-rose-100 text-rose-800 max-sm:bg-rose-600', dot: 'bg-rose-600' },
}
const MARKS = {
  start: { Icon: Sprout, cell: 'border-emerald-600 bg-emerald-50', text: 'text-emerald-800', dot: 'text-emerald-700' },
  harvest: { Icon: Wheat, cell: 'border-amber-600 bg-amber-50', text: 'text-amber-900', dot: 'text-amber-700' },
}
const CHIP = 'block truncate rounded px-1 text-[10.5px] leading-4 max-sm:h-1.5 max-sm:w-1.5 max-sm:rounded-full max-sm:p-0 max-sm:text-[0px]'
const NAV = 'flex h-10 w-10 items-center justify-center rounded-lg hover:bg-slate-100'

export default function SeasonCalendar({ season, month, onMonth, selected, onSelect, chips, legend = [], testId }) {
  const [y, m] = month.split('-').map(Number)
  const title = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const goTo = (iso) => { onMonth(iso.slice(0, 7)); onSelect(iso) }

  return (
    <div data-testid={testId}>
      {season && (
        <div className="mb-3 grid gap-2 sm:grid-cols-3" data-testid="season-dates">
          {seasonSteps(season).map((step) => {
            const mark = MARKS[step.key]
            return (
              <button key={step.key} type="button" onClick={() => goTo(step.date)} title="Show this day in the calendar"
                className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-2 text-left ${mark ? mark.cell : 'border-[#C8D5C8] bg-white'} hover:brightness-95`}>
                {mark && <mark.Icon size={18} className={`shrink-0 ${mark.dot}`} aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block text-[11.5px] text-[#4A5E4A]">{step.label}</span>
                  <span className="block text-[13px] font-semibold text-[#1A2B1A]">{formatDate(step.date)}</span>
                  {step.note && <span className="block text-[11.5px] text-[#4A5E4A]">{step.note}</span>}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={NAV} aria-label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}><ChevronLeft size={18} /></button>
        <p className="text-sm font-semibold text-[#1A2B1A]" aria-live="polite">{title}</p>
        <button type="button" className={NAV} aria-label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#7A8E7A]">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {monthGrid(month).flat().map((iso, i) => {
          if (!iso) return <span key={`blank-${i}`} />
          const items = chips(iso)
          const number = dayNumber(season, iso)
          const found = markOf(season, iso)
          const mark = found && MARKS[found.kind]
          const said = [found?.label, number !== null && `day ${number}`, ...legend.map((l) => {
            const count = items.filter((c) => c.tone === l.tone).length
            return count > 0 && `${count} ${l.label.toLowerCase()}`
          })].filter(Boolean).join(', ')
          const look = selected === iso ? 'border-[#1B4D2E] bg-[#F0F4F0] ring-2 ring-[#1B4D2E]/40' : mark ? mark.cell : 'border-[#E2E8E2] bg-white hover:bg-slate-50'
          return (
            <button key={iso} type="button" data-date={iso} onClick={() => goTo(iso)} aria-pressed={selected === iso}
              aria-label={`${formatDate(iso)}${said ? `: ${said}` : ''}`}
              className={`flex min-h-[52px] min-w-0 flex-col justify-start rounded-lg border p-1 text-left sm:min-h-[80px] ${look}`}>
              <span className="flex items-baseline justify-between gap-1 max-sm:flex-col max-sm:gap-0">
                <span className={`text-[12px] font-semibold ${season?.todayDate === iso ? 'rounded bg-[#1B4D2E] px-1 text-white' : 'text-[#1A2B1A]'}`}>{Number(iso.slice(8))}</span>
                {number !== null && <span className="whitespace-nowrap text-[10px] leading-4 text-[#5F735F]"><span className="max-sm:hidden">Day </span><span className="sm:hidden">D</span>{number}</span>}
              </span>
              {mark && (
                <span className={`mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold leading-4 ${mark.text}`}>
                  <mark.Icon size={13} className="shrink-0" aria-hidden="true" /><span className="truncate max-sm:hidden">{found.label}</span>
                </span>
              )}
              <span className="mt-0.5 flex flex-col gap-0.5 max-sm:flex-row max-sm:flex-wrap">
                {items.map((c) => <span key={c.key} className={`${CHIP} ${TONES[c.tone].chip}`}>{c.label}</span>)}
              </span>
            </button>
          )
        })}
      </div>
      {legend.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#4A5E4A]">
          {legend.map((l) => <span key={l.tone}><span className={`mr-1 inline-block h-2 w-2 rounded-full ${TONES[l.tone].dot}`} />{l.label}</span>)}
        </p>
      )}
    </div>
  )
}
