import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, Download, FileText, Info } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { ActivityBreakdown, PhoneYieldCard } from '../../components/UI/YieldPhone.jsx'
import { TABLE_HEAD_CELL, TABLE_HEAD_ROW } from '../../components/UI/tableStyles.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { downloadFile } from '../../utils/fileDownload.js'
import { factorsSummary } from '../../utils/fisheriesYieldLogs.js'
import { possibleFactorsText } from '../../utils/yieldAnalysis.js'
import { FactsStrip } from '../Account/HomeParts.jsx'
import { HEADING, PANEL } from '../Account/homeStyles.js'
import YieldCycleActivity from '../Monitoring/YieldCycleActivity.jsx'
import { VARIANCE_TONE_CLS } from './cropForecastActuals.js'
import { FORECAST_KINDS, groupCount, signedPct, yieldFigures } from './forecastKinds.js'
import { countOf, FORECAST_WORDS } from './forecastRecord.js'

// The parts of the Yield analysis, crops and stocks alike (records in the shape of yieldRecord() in forecastKinds.js).

const tone = (pct) => (pct == null ? 'slate' : pct >= 0 ? 'green' : pct >= -20 ? 'amber' : 'rose')
const BAR = { green: '#1F8A4C', amber: '#E39A1E', rose: '#B4271B' }

export function VarianceBadge({ pct, label }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${VARIANCE_TONE_CLS[tone(pct)]}`}>{label ?? signedPct(pct) ?? 'N/A'}</span>
}

export function Disclaimer({ children }) {
  return (
    <p className="flex items-start gap-2 text-[13px] leading-relaxed text-text-secondary">
      <Info size={16} className="mt-0.5 shrink-0 text-text-muted" aria-hidden="true" /><span>{children}</span>
    </p>
  )
}

const SIGNERS = [['reviewed_by', 'Reviewed by'], ['noted_by', 'Noted by']]
const LABEL = 'mb-1 block text-[12px] font-medium text-text-secondary'

// Who signs the report, asked before it is made.
function SignatureWindow({ pdf, onClose, onGenerate }) {
  const { user } = useAuth()
  const [names, setNames] = useState({ prepared_by: user?.full_name || '', prepared_role: '' })
  const field = (key, label, placeholder) => (
    <label className="block"><span className={LABEL}>{label}</span>
      <input type="text" className={baseInputClasses} value={names[key]} placeholder={placeholder} onChange={(e) => setNames((n) => ({ ...n, [key]: e.target.value }))} />
    </label>
  )
  return (
    <ModalShell title={pdf ? 'Signatures for the PDF' : 'Signatures for the Excel file'} onClose={onClose} maxWidth="max-w-sm"
      footer={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" variant="primary" onClick={() => onGenerate(names)}>{pdf ? 'Generate PDF' : 'Generate Excel'}</Button></>}>
      <div className="space-y-4">
        {field('prepared_by', 'Prepared by')}
        {field('prepared_role', 'Position', 'Your position or designation')}
        {SIGNERS.map(([key, label]) => (key in names
          ? <div key={key}>{field(key, `${label} (optional)`)}<button type="button" className="mt-1 text-[12px] font-medium text-primary hover:underline" onClick={() => setNames((n) => Object.fromEntries(Object.entries(n).filter(([k]) => k !== key)))}>Remove</button></div>
          : <button key={key} type="button" className="block text-[13px] font-medium text-primary hover:underline" onClick={() => setNames((n) => ({ ...n, [key]: '' }))}>+ Add {label}</button>))}
      </div>
    </ModalShell>
  )
}

// Preview PDF and Download Excel, with their signature step. `params` are the filters of the page.
export function YieldSignatures({ kind, params }) {
  const { showToast } = useToast()
  const [format, setFormat] = useState(null)      // the file being asked for: 'pdf' | 'excel'
  const [busy, setBusy] = useState(false)
  const { reportUrl, reportFile } = FORECAST_KINDS[kind]
  const generate = async (names) => {
    const asked = format
    setFormat(null); setBusy(true)
    const signed = Object.fromEntries(Object.entries(names).filter(([key, value]) => value && (key !== 'prepared_role' || names.prepared_by)))
    try {
      await downloadFile(api, `${reportUrl}?${new URLSearchParams({ ...params, group_by: 'barangay', format: asked, ...signed })}`, `${reportFile}.${asked === 'pdf' ? 'pdf' : 'xlsx'}`)
    } catch {
      showToast(`Failed to generate ${asked === 'pdf' ? 'PDF' : 'Excel'}.`, 'error')
    } finally { setBusy(false) }
  }
  return (
    <>
      <Button type="button" variant="secondary" disabled={busy} onClick={() => setFormat('pdf')} className="whitespace-nowrap"><FileText className="h-4 w-4" />Preview PDF</Button>
      <Button type="button" variant="primary" disabled={busy} onClick={() => setFormat('excel')} className="whitespace-nowrap"><Download className="h-4 w-4" />Download Excel</Button>
      {format && <SignatureWindow pdf={format === 'pdf'} onClose={() => setFormat(null)} onGenerate={generate} />}
    </>
  )
}

export function YieldFigures({ kind, overall }) {
  return <FactsStrip id="yield-facts" heading="Harvests against their estimates" facts={yieldFigures(overall, kind)} />
}

// A bar either side of zero: more than the estimate to the right, less to the left.
function VarianceBar({ pct, largest }) {
  const width = pct == null ? 0 : Math.max(1, (Math.abs(pct) / largest) * 50)
  return (
    <span className="relative block h-2.5 bg-surface-2" aria-hidden="true">
      {pct != null && pct !== 0 && <span className={`absolute inset-y-0 ${pct > 0 ? 'left-1/2 rounded-r-[4px]' : 'right-1/2 rounded-l-[4px]'}`} style={{ width: `${width}%`, backgroundColor: BAR[tone(pct)] }} />}
      <span className="absolute -inset-y-1 left-1/2 w-px bg-border-strong" />
    </span>
  )
}

const FIRST = 8

// How each barangay's harvests compared with their estimates, and how much of the scheduled activities was done.
export function YieldSummary({ kind, groups, overall, cycleTrend, state }) {
  const [all, setAll] = useState(false)
  const largest = Math.max(10, ...groups.map((g) => Math.abs(g.avg_variance_pct ?? 0)))
  const shown = all ? groups : groups.slice(0, FIRST)
  return (
    <div className="space-y-4" aria-busy={state === 'loading'}>
      <YieldFigures kind={kind} overall={overall} />
      {groups.length > 0 && (
        <section aria-labelledby="yield-barangays" className={`${PANEL} px-5 pb-4 pt-4`}>
          <h2 id="yield-barangays" className={HEADING}>By barangay</h2>
          <div className="mt-3 hidden grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_64px_minmax(0,1.4fr)_52px] items-end gap-4 border-b border-border pb-2 text-[12px] text-text-secondary md:grid">
            <span>Barangay</span>
            <span className="flex justify-between"><span>Less than the estimate</span><span>More</span></span><span />
            <span>Activities done</span><span />
          </div>
          <ul className="divide-y divide-border">
            {shown.map((g) => (
              <li key={g.group} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3 text-[13px] text-text-primary md:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_64px_minmax(0,1.4fr)_52px]">
                <span className="min-w-0 max-md:col-span-2">
                  <span className="block truncate font-semibold" title={g.group}>{g.group}</span>
                  <span className="block text-[12px] text-text-secondary">{countOf(kind, groupCount(g))}{g.total_loss_count > 0 && `, ${g.total_loss_count} total loss`}</span>
                </span>
                <span><span className="mb-1 block text-[12px] text-text-secondary md:hidden">Against the estimate</span><VarianceBar pct={g.avg_variance_pct} largest={largest} /></span>
                <span className="text-right font-semibold tabular-nums">{signedPct(g.avg_variance_pct) ?? 'N/A'}</span>
                <span><span className="mb-1 block text-[12px] text-text-secondary md:hidden">Activities done</span>
                  <span className="block h-2.5 overflow-hidden rounded-r-[4px] bg-surface-2" aria-hidden="true"><span className="block h-full rounded-r-[4px] bg-primary" style={{ width: `${Math.min(100, g.avg_activity_completion_pct ?? 0)}%` }} /></span></span>
                <span className="text-right tabular-nums">{g.avg_activity_completion_pct == null ? 'N/A' : `${Math.round(g.avg_activity_completion_pct)}%`}</span>
              </li>
            ))}
          </ul>
          {groups.length > FIRST && <button type="button" onClick={() => setAll((v) => !v)} className="min-h-[44px] text-[13px] font-semibold text-primary hover:underline">{all ? 'Show fewer' : `Show all ${groups.length} barangays`}</button>}
        </section>
      )}
      <CycleTrend kind={kind} trend={cycleTrend} />
    </div>
  )
}

// Whether repeat cycles of the same fisherfolk and species land closer to their estimate (fisheries only).
export function CycleTrend({ kind, trend }) {
  if (!trend?.length) return null
  return (
    <section aria-labelledby="yield-trend" className={`${PANEL} px-5 pb-5 pt-4`}>
      <h2 id="yield-trend" className={HEADING}>Repeat cycles against their estimates</h2>
      <p className="mt-0.5 text-[13px] text-text-secondary">The same fisherfolk and species, cycle after cycle.</p>
      <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
        {trend.map((c) => (
          <li key={c.cycle}>
            <p className="text-[18px] font-bold leading-none tabular-nums text-text-primary">{signedPct(c.avg_variance_pct)}</p>
            <p className="mt-1.5 text-[13px] text-text-secondary">Cycle {c.cycle}, {countOf(kind, c.stocking_count)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

const CELL = 'px-3 py-[11px] text-[13px] text-text-primary'

// The harvested records: a table on a computer and cards on a phone; `cards` keeps the cards at every size (a member's own few harvests).
export function YieldRecords({ kind, records, isLoading, empty, cards = false }) {
  const [open, setOpen] = useState(() => new Set())
  const toggle = (id) => setOpen((before) => { const next = new Set(before); if (!next.delete(id)) next.add(id); return next })
  const words = FORECAST_WORDS[kind]
  const { disclaimer } = FORECAST_KINDS[kind]
  const factors = (rec) => (kind === 'crop' ? possibleFactorsText(rec, 'crop') : factorsSummary(rec))
  const badge = (rec) => (rec.is_total_loss ? <StatusPill tone="rose">Total loss</StatusPill> : <VarianceBadge pct={rec.variance_pct} />)
  const kg = (value) => (value == null ? 'N/A' : value.toLocaleString('en-US'))
  const more = (rec) => (
    <div className="space-y-3">
      {kind === 'fish' && <YieldCycleActivity rec={rec} />}
      <ActivityBreakdown items={rec.activity_breakdown} emptyText={`No activity schedule defined for this ${kind === 'crop' ? 'crop' : 'species'}.`} disclaimer={cards ? undefined : disclaimer} />
    </div>
  )

  if (isLoading || records.length === 0) {
    return <p role={isLoading ? 'status' : undefined} className={`${PANEL} px-4 py-10 text-center text-[13px] text-text-secondary`}>{isLoading ? 'Loading…' : empty}</p>
  }
  return (
    <>
      <div className={cards ? 'grid items-start gap-3 md:grid-cols-2' : 'space-y-3 md:hidden'} data-testid="yield-cards">
        {records.map((rec) => (
          <PhoneYieldCard key={rec.id} title={rec.name} badge={badge(rec)} subtitle={[!cards && rec.person, rec.cycle, rec.barangay].filter(Boolean).join(' · ')}
            estimated={rec.estimated_kg == null ? 'N/A' : `${kg(rec.estimated_kg)} kg`} actual={`${kg(rec.actual_total_kg)} kg`}
            activities={`${rec.activities_completed_count}/${rec.activities_total_count}`} factors={factors(rec)} expanded={open.has(rec.id)} onToggle={() => toggle(rec.id)}>
            {more(rec)}
          </PhoneYieldCard>
        ))}
      </div>
      {!cards && (
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-border bg-surface shadow-sm max-md:hidden">
          <table className="min-w-full text-left">
            <thead><tr className={TABLE_HEAD_ROW}>
              {['', words.group, words.person, 'Barangay', 'Est. Yield (kg)', 'Act. Yield (kg)', 'Difference', 'Activities', 'Possible Factors'].map((h, i) => <th key={i} scope="col" className={TABLE_HEAD_CELL}>{h || <span className="sr-only">Open</span>}</th>)}
            </tr></thead>
            <tbody>
              {records.map((rec) => (
                <Fragment key={rec.id}>
                  <tr onClick={() => toggle(rec.id)} className="cursor-pointer border-b border-border transition-colors hover:bg-surface-2">
                    <td className="py-2 pl-3">
                      <button type="button" aria-expanded={open.has(rec.id)} aria-label={`Activities of ${rec.name}, ${rec.person || ''}`} onClick={(e) => { e.stopPropagation(); toggle(rec.id) }} className="flex h-7 w-7 items-center justify-center text-text-muted">
                        {open.has(rec.id) ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </button>
                    </td>
                    <td className={`${CELL} whitespace-nowrap font-medium`}>{rec.name}{rec.cycle && <span className="block text-[11px] font-normal text-text-muted">{rec.cycle}</span>}</td>
                    <td className={`${CELL} whitespace-nowrap`}>{rec.person}</td>
                    <td className={`${CELL} whitespace-nowrap`}>{rec.barangay}</td>
                    <td className={`${CELL} tabular-nums`}>{kg(rec.estimated_kg)}</td>
                    <td className={`${CELL} tabular-nums`}>{kg(rec.actual_total_kg)}</td>
                    <td className={`${CELL} whitespace-nowrap`}>{badge(rec)}</td>
                    <td className={`${CELL} tabular-nums`}>{rec.activities_completed_count}/{rec.activities_total_count}</td>
                    <td className="max-w-xs px-3 py-[11px] text-[12px] text-text-secondary"><span className="line-clamp-2" title={factors(rec)}>{factors(rec)}</span></td>
                  </tr>
                  {open.has(rec.id) && <tr className="border-b border-border bg-surface-2"><td colSpan={9} className="px-6 py-4">{more(rec)}</td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
