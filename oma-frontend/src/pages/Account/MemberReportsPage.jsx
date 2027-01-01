import { useEffect, useState } from 'react'
import { Boxes, CloudRain, HandHeart, Package, Sprout, Users, Wheat } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import DateRangeFields from '../../components/UI/DateRangeFields.jsx'
import PillTabs from '../../components/UI/PillTabs.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { reportFileName, reportQuery } from '../../utils/documentReport.js'
import { downloadFile } from '../../utils/fileDownload.js'
import { printPdf } from '../../utils/printPdf.js'
import { DocumentView } from '../Reports/DocumentReport.jsx'
import { ActionButtons } from '../Reports/ReportParts.jsx'
import AccountPage from './AccountPage.jsx'
import { LoadFailed } from './ListStates.jsx'
import { dateLabel, reportParams, reportStem, reportTabs } from './memberReport.js'
import useKeptState from '../../hooks/useKeptState.js'

// A cooperative's Reports page: what its current members have, harvested, lost and received, and its equipment, between two dates if
// asked. Read it here, or print or download the same report as a PDF.

const ICONS = { members: Users, records: Sprout, harvests: Wheat, losses: CloudRain, assistance: HandHeart, equipment: Package }
const PATH = '/organizations/member-reports/'

export default function MemberReportsPage() {
  const { isFisherfolkOrg } = useAuth()
  const { showToast } = useToast()
  const kind = isFisherfolkOrg ? 'FISHERFOLK' : 'FARMER'
  const [tab, setTab] = useKeptState('member-reports.tab', 'members')
  const [from, setFrom] = useKeptState('member-reports.from', '')
  const [to, setTo] = useKeptState('member-reports.to', '')
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState({ key: null, doc: null })
  const [busy, setBusy] = useState(false)

  const params = reportParams(tab, from, to)
  const query = reportQuery(params, 'json')
  const key = `${query}#${version}`
  const isLoading = loaded.key !== key
  const failed = !isLoading && !loaded.doc

  useEffect(() => {
    let current = true
    api.get(`${PATH}?${query}`)
      .then(({ data }) => { if (current) setLoaded({ key, doc: data }) })
      .catch(() => { if (current) setLoaded({ key, doc: null }) })
    return () => { current = false }
  }, [query, key])

  const make = async (work, failure) => {
    setBusy(true)
    try {
      await work(`${PATH}?${reportQuery(params, 'pdf')}`)
    } catch {
      showToast(failure, 'error')
    } finally {
      setBusy(false)
    }
  }
  const print = () => make((url) => printPdf(api, url), 'Failed to print the report.')
  const download = () => make((url) => downloadFile(api, url, reportFileName(reportStem(tab), 'pdf')), 'Failed to download the report.')

  const tabs = reportTabs(kind).map((t) => ({ ...t, icon: kind === 'FISHERFOLK' && t.id === 'records' ? Boxes : ICONS[t.id] }))

  return (
    <AccountPage
      title="Reports"
      helper="What your current members have done, to read here or download."
      action={<ActionButtons onPrint={print} onDownload={download} isDownloading={busy || isLoading || failed} />}
    >
      <div className="mb-4">
        <PillTabs ariaLabel="Reports" tabs={tabs} value={tab} onChange={setTab} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <DateRangeFields label={dateLabel(kind, tab)} from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
      </div>

      {failed
        ? <LoadFailed what="the report" onRetry={() => setVersion((v) => v + 1)} />
        : <DocumentView doc={isLoading ? null : loaded.doc} isLoading={isLoading} />}
    </AccountPage>
  )
}
