import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, History, Printer } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import Button from '../../components/UI/Button.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import RowActions from '../../components/UI/RowActions.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { fmtLong } from '../FisheriesRecords/stockingHelpers.js'
import DisasterLogDetailsModal from './DisasterLogDetailsModal.jsx'
import DisasterHistoryModal from './DisasterHistoryModal.jsx'
import { FISHERIES_LOG, downloadLog, fetchAllStocks, printLog } from './disasterReportDocument.js'
import FisherfolkStockDisasterModal from './FisherfolkStockDisasterModal.jsx'

// DISASTER (fisherfolk accounts): My Logged Disasters + Log Disaster. The account is already the
// Fisheries/Aquaculture context, so there is no category choice. Log Disaster -> one form: the affected
// stock(s) with fingerlings lost per pond/cage (or "not linked to a stock") and the disaster details ->
// saved AND submitted to Admin in that one action (Admin is notified). Afterwards
// the fisherfolk can view, print and download what they logged - never edit it (the backend refuses).
// The list is GET /fisheries/disaster-reports/, which the backend limits to this fisherfolk's own logs.

const REPORTABLE = 'Stocked,Near Harvest'

const fmtDateTime = (v) => (v ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(v)) : '—')

// Also used by the fisherfolk's own Disasters page (pages/Account/MyFisheriesDisastersPage.jsx).
export default function FisherfolkDisasterPage() {
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [stocks, setStocks] = useState([])
  const [eligibility, setEligibility] = useState(null)   // { can_log_disaster, message }: logging needs a pond or cage on record
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const reload = () => setVersion(v => v + 1)
  const [formKey, setFormKey] = useState(0)          // a new key empties the form after a disaster is saved
  const [historyOpen, setHistoryOpen] = useState(false)
  const [viewingId, setViewingId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  // ?stock=<id> (from the phone home): log a disaster on that stock straight away.
  const [searchParams, setSearchParams] = useSearchParams()
  const linkedStockId = Number(searchParams.get('stock')) || null
  const [linkUsed, setLinkUsed] = useState(false)
  const endLink = () => { setLinkUsed(true); if (linkedStockId) setSearchParams({}, { replace: true }) }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      api.get('/fisheries/disaster-reports/'),
      fetchAllStocks({ status: REPORTABLE }),
      api.get('/monitoring/fisherfolk-disasters/eligibility/'),
    ]).then(([logs, stock, eligible]) => {
      if (cancelled) return
      setRows(Array.isArray(logs.data) ? logs.data : [])
      setStocks(stock)
      setEligibility(eligible.data)
      setError('')
    }).catch(() => { if (!cancelled) setError('Failed to load your logged disasters.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [version])

  const onLogged = (log) => {
    setFormKey(k => k + 1)
    reload()
    if (log?.id) setViewingId(log.id)
  }

  const act = async (id, fn, failMsg) => {
    setBusyId(id)
    try { await fn() } catch (err) { showToast(err?.message || failMsg, 'error') } finally { setBusyId(null) }
  }

  const data = useMemo(() => rows.map(r => ({
    ...r,
    date_fmt: fmtLong(r.date_of_occurrence),
    stock_cell: r.affected_stock || <span className="text-slate-400">Not linked to a stock</span>,
    volume_fmt: r.volume_lost_kg != null ? `${Number(r.volume_lost_kg).toLocaleString()} kg` : '—',
    loss_cell: r.is_total_loss ? <StatusPill tone="rose">Total loss</StatusPill> : '—',
    logged_fmt: fmtDateTime(r.date_reported),
    actions_cell: (
      // View Details is the row/card itself (onRowClick below), so the menu keeps only the other actions.
      <RowActions actions={[
        { key: 'print', label: 'Print Disaster Log', icon: Printer, disabled: busyId === r.id,
          onClick: () => act(r.id, () => printLog(FISHERIES_LOG, r.id), 'The disaster log could not be printed.') },
        { key: 'download', label: 'Download Disaster Log', icon: Download, disabled: busyId === r.id,
          onClick: () => act(r.id, () => downloadLog(FISHERIES_LOG, r.id, r.pdf_filename), 'The PDF could not be generated.') },
      ]} />
    ),
  })), [rows, busyId]) // eslint-disable-line react-hooks/exhaustive-deps

  const linkedStock = linkedStockId && !linkUsed && eligibility?.can_log_disaster !== false ? stocks.find(st => st.id === linkedStockId) : null

  const historyColumns = [
    { key: 'report_number', label: 'Reference No.' },
    { key: 'stock_cell', label: 'Stock / Cycle' },
    { key: 'disaster_type_label', label: 'Disaster Type' },
    { key: 'date_fmt', label: 'Date' },
    { key: 'volume_fmt', label: 'Volume Lost', align: 'right' },
    { key: 'loss_cell', label: 'Total Loss' },
    { key: 'logged_fmt', label: 'Date Logged' },
  ]
  const blocked = eligibility?.can_log_disaster === false

  return (
    <PageLayout
      title="Disaster"
      action={(
        <Button variant="outline" onClick={() => setHistoryOpen(true)}>
          <History size={15} className="mr-1.5" /> Disaster history
        </Button>
      )}
    >
      <div className="space-y-4">
        {blocked && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800" data-testid="disaster-blocked">{eligibility.message}</p>
        )}
        {error && <ErrorMessage message={error} />}
        {/* The page IS the Log Disaster form: the affected stock(s) with fingerlings lost per pond/cage (or "not linked to a stock") and
            the disaster details, saved AND submitted to Admin in that one action. After saving, the form is emptied again. */}
        {isLoading && !error && <p className="text-sm italic text-slate-500">Loading…</p>}
        {!isLoading && !error && !blocked && (
          <FisherfolkStockDisasterModal key={formKey} inline stocks={stocks} initialStockIds={linkedStock ? [linkedStock.id] : []}
            onClose={endLink} onSaved={(log) => { endLink(); onLogged(log) }} />
        )}
      </div>

      {historyOpen && (
        <DisasterHistoryModal
          subtitle="Every disaster you have logged"
          columns={historyColumns} rows={data} isLoading={isLoading} error={error}
          actionsFor={(r) => r.actions_cell}
          onView={(id) => setViewingId(id)}
          onClose={() => setHistoryOpen(false)}
        />
      )}
      {viewingId && <DisasterLogDetailsModal key={viewingId} kind="fisheries" logId={viewingId} onClose={() => setViewingId(null)} />}
    </PageLayout>
  )
}
