import { useState } from 'react'
import { Fish, MapPin, Sprout } from 'lucide-react'
import DashPanel from './DashPanel.jsx'

// Overdue / due today / upcoming activities per barangay, from /production/dashboard/activity-status/. `domains` are the sectors offered
// ('crop', 'fisheries'); the Crop / Fisheries switch shows only when there are two. Used by the Admin and the Focal Person Dashboards.
const TH = 'px-3 py-2.5 md:px-5 text-left text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted'
const TD = 'px-3 py-3 md:px-5 text-[14px]'
const CHOICES = [{ key: 'crop', label: 'Crop', Icon: Sprout }, { key: 'fisheries', label: 'Fisheries', Icon: Fish }]

export default function BarangayActivityPanel({ board, isLoading, domains = ['crop', 'fisheries'], title = 'Barangay Activity Status' }) {
  const [chosen, setChosen] = useState(domains[0])
  const domain = domains.includes(chosen) ? chosen : domains[0]
  const rows = board?.[domain]?.by_barangay || []
  return (
    <DashPanel
      title={title} icon={MapPin}
      subtitle="Overdue, due today and upcoming"
      right={domains.length > 1 ? (
        <div className="flex shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-border-strong">
          {CHOICES.filter((c) => domains.includes(c.key)).map(({ key, label, Icon }) => (
            <button
              key={key} type="button" onClick={() => setChosen(key)}
              className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 px-4 transition-colors ${
                domain === key ? 'bg-primary text-white' : 'bg-surface text-text-secondary hover:bg-surface-2'
              }`}
            >
              <Icon size={13} aria-hidden="true" />
              <span className="text-[12.5px] font-semibold">{label}</span>
            </button>
          ))}
        </div>
      ) : null}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border">
              <th className={TH}>Barangay</th>
              <th className={TH}>Overdue</th>
              <th className={TH}>Due Today</th>
              <th className={TH}>Upcoming</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className={`${TD} italic text-text-muted`} colSpan={4}>
                {isLoading ? 'Loading…' : 'No outstanding activities in any barangay.'}
              </td></tr>
            ) : rows.map((r, i) => (
              <tr key={r.barangay} className={i === rows.length - 1 ? '' : 'border-b border-border'}>
                <td className={`${TD} text-text-primary`}>{r.barangay}</td>
                <td className={`${TD} font-bold tabular-nums ${r.overdue ? 'text-[color:var(--color-semantic-critical)]' : 'text-text-muted'}`}>
                  {r.overdue || '—'}
                </td>
                <td className={`${TD} font-bold tabular-nums ${r.due_today ? 'text-[color:var(--color-semantic-warning)]' : 'text-text-muted'}`}>
                  {r.due_today || '—'}
                </td>
                <td className={`${TD} tabular-nums text-text-secondary`}>{r.upcoming || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashPanel>
  )
}
