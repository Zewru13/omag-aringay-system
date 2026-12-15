import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, LineChart } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import WelcomeBand from '../../components/dashboard/WelcomeBand.jsx'
import { formatDate, formatDateWithWeekday } from '../../utils/dateFormat.js'
import BarangayActivityPanel from './BarangayActivityPanel.jsx'
import DashPanel from './DashPanel.jsx'
import { NO_SECTOR } from '../../utils/sectorAccess.js'
import { areaLine, focalTiles, recentDisasters, sectorsOf } from './focalDashboard.js'

// A Focal Person's Dashboard: only what needs doing in their own barangays and sector. Four counts that open the matching list, the
// activity table of their barangays, and the newest ongoing disasters. The trend charts stay on the Admin's Dashboard and in Forecasting.

const TONE = {
  critical: 'text-[color:var(--color-semantic-critical)]',
  warn: 'text-[color:var(--color-semantic-warning)]',
  neutral: 'text-text-primary',
  disaster: 'text-[#B4531B]',
}

function Tile({ tile }) {
  const value = tile.value === null ? '—' : tile.value.toLocaleString()
  const body = (
    <>
      <p className="text-[12px] font-semibold leading-tight text-text-muted">{tile.label}</p>
      <p className={`mt-1.5 text-[28px] font-bold leading-none tabular-nums ${TONE[tile.tone]}`}>{value}</p>
    </>
  )
  const box = 'flex min-h-[104px] flex-col rounded-[var(--radius-md)] border border-border bg-surface p-4 shadow-sm'
  // One sector: the whole tile is the link. Both: a link for each sector under the number.
  if (tile.links.length === 1) {
    return (
      <Link to={tile.links[0].to} className={`${box} press-scale transition-colors hover:border-primary`}>
        {body}
        <span className="mt-auto pt-2 text-[12.5px] text-primary">Open →</span>
      </Link>
    )
  }
  return (
    <div className={box}>
      {body}
      <div className="mt-auto flex gap-3 pt-2">
        {tile.links.map((l) => (
          <Link key={l.label} to={l.to} className="flex min-h-[32px] items-center text-[12.5px] text-primary hover:underline">{l.label} →</Link>
        ))}
      </div>
    </div>
  )
}

export default function FocalDashboard({ user }) {
  const [board, setBoard] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  useEffect(() => {
    let cancelled = false
    api.get('/production/dashboard/activity-status/')
      .then((r) => { if (!cancelled) setBoard(r.data) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [])

  const limit = user?.sector_limit || null
  const disasters = recentDisasters(board, limit)
  const subtitle = `${formatDateWithWeekday(new Date())} · ${areaLine(user)}`

  // No Monitoring Assignment yet: the account works with neither Farmers nor Fisherfolk until the Admin assigns one.
  if (limit === NO_SECTOR) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <WelcomeBand title="What needs attention today" subtitle={subtitle} theme="staff" />
        <div role="status" className="flex items-start gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-5 shadow-sm">
          <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-[color:var(--color-semantic-warning)]" />
          <div>
            <p className="text-[15px] font-semibold text-text-primary">No sector is assigned to your account yet</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-text-muted">
              The Admin has not set whether you monitor Farmers, Fisherfolk or both, so you cannot open any farmer or fisheries records yet.
              Ask the Admin to assign one. Your barangays stay as they are.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <WelcomeBand title="What needs attention today" subtitle={subtitle} theme="staff" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
        {focalTiles(board, limit).map((tile) => <Tile key={tile.key} tile={tile} />)}
      </div>

      <BarangayActivityPanel board={board} isLoading={isLoading} domains={sectorsOf(limit)} title="My barangays" />

      <DashPanel title="Recent disasters" icon={AlertTriangle} tone="disaster" subtitle="Newest first">
        {disasters.length === 0 ? (
          <p className="px-5 py-6 text-[13px] italic text-text-muted">{isLoading ? 'Loading…' : 'No disasters recorded.'}</p>
        ) : (
          <ul className="divide-y divide-border">
            {disasters.map((d) => (
              <li key={`${d.domain}-${d.id}`}>
                <Link to={d.to} className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-2 md:px-5">
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-text-primary">{d.disaster_type} · {d.subject || '—'}</span>
                    <span className="block text-[12.5px] text-text-muted">{[d.barangay, formatDate(d.date_of_occurrence)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-[12.5px] text-primary">Open →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DashPanel>

      <Link to={limit === 'FISHERFOLK' ? '/fisheries-forecasting' : '/forecasting'}
        className="flex min-h-[44px] items-center gap-2 self-start text-[13px] text-primary hover:underline">
        <LineChart size={15} aria-hidden="true" /> See charts in Forecasting
      </Link>
    </div>
  )
}
