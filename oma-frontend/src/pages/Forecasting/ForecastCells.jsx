import StatusPill from '../../components/UI/StatusPill.jsx'
import { countdownText, fmtShortDate } from '../../utils/forecastDates.js'
import { statusTone } from '../../utils/statusTones.js'
import CropStatus from '../Monitoring/CropStatus.jsx'
import { actualYieldFacts, FORECAST_BADGE, timingFacts } from './cropForecastActuals.js'
import { isLate } from './forecastRecord.js'

// The cells of the forecast table, cards and details window, for a crop and a stocking alike (records in the shape of forecastRecord.js).

function Badge({ text, cls, onOpen, testId }) {
  if (!text) return null
  return onOpen
    ? <button type="button" data-testid={testId} title="View details" onClick={(e) => { e.stopPropagation(); onOpen() }} className={`${FORECAST_BADGE} ${cls}`}>{text}</button>
    : <span data-testid={testId} className={`${FORECAST_BADGE} ${cls}`}>{text}</span>
}

// What was harvested and how it compares with the estimate; a dash until something is harvested. `onOpen` makes the badge open the details.
export function ActualYieldCell({ rec, onOpen }) {
  const a = actualYieldFacts(rec)
  if (a.kgText === '—') return '—'
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span>{a.kgText}</span><Badge text={a.badge} cls={a.cls} onOpen={onOpen} testId="variance-indicator" /></span>
}

// The day of the latest harvest and Early / On-Time / Late, as the server classified it.
export function ActualDateCell({ rec, onOpen }) {
  const t = timingFacts(rec)
  if (!t) return '—'
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span>{fmtShortDate(t.date)}</span><Badge text={t.text} cls={t.cls} onOpen={onOpen} testId="timing-indicator" /></span>
}

export function ExpectedCell({ rec }) {
  return (
    <span className="block whitespace-nowrap">
      <span className="block text-[#1A2B1A]">{fmtShortDate(rec.expected_harvest_date)}</span>
      {rec.growing && rec.expected_harvest_date && <span className={`block text-[11px] ${isLate(rec) ? 'text-rose-600' : 'text-[#7A8E7A]'}`}>{countdownText(rec.expected_harvest_date)}</span>}
    </span>
  )
}

export function ForecastStatus({ rec }) {
  if (rec.kind === 'crop') return <CropStatus record={rec} />
  const label = rec.display_status || rec.status
  return <span className="whitespace-nowrap"><StatusPill tone={statusTone(label)}>{label}</StatusPill></span>
}
