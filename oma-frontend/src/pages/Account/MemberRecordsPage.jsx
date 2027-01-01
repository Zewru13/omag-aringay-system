import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../api/axiosInstance.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { formatDate } from '../../utils/dateFormat.js'
import AccountPage from './AccountPage.jsx'
import ListTools from './ListTools.jsx'
import { memberRows, memberStatusText, membersWithNothing, monitoringRows, workspacePath } from './memberRecords.js'
import RecordList from './RecordList.jsx'
import StatusBadge from './StatusBadge.jsx'
import useKeptState from '../../hooks/useKeptState.js'

// A cooperative's Crop Records / Aquaculture Records (every current member's records, what is growing first) and, with mode="monitoring", its
// Crop Monitoring / Aquaculture Monitoring (only the work still running, the nearest harvest first). Open goes into that member's own screens to
// log, harvest, report damage or start a cycle for them.

const WORDS = {
  FARMER: { title: 'Crop Records', monitorTitle: 'Crop Monitoring', helper: 'Every crop of your current members. Open one to work on it for them.', monitorHelper: 'The crops of your members that are still growing, the nearest harvest first. Open one to log an activity, record the harvest or report damage for them.', name: 'Crop', size: 'Area (ha)', started: 'Date planted', what: 'your members\' crops', none: 'No crops yet' },
  FISHERFOLK: { title: 'Aquaculture Records', monitorTitle: 'Aquaculture Monitoring', helper: 'Every production cycle of your current members. Open one to work on it for them.', monitorHelper: 'The production cycles of your members that are still running, the nearest harvest first. Open one to log a feeding or a health check, record the harvest or report damage for them.', name: 'Stock', size: 'Ponds and cages', started: 'Date stocked', what: 'your members\' cycles', none: 'No cycles yet' },
}

export default function MemberRecordsPage({ mode = 'records' }) {
  const { isFisherfolkOrg } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useKeptState('member-records.search', '')
  const [version, setVersion] = useState(0)
  const [data, setData] = useState({ state: 'loading', records: [], members: [] })
  const kind = isFisherfolkOrg ? 'FISHERFOLK' : 'FARMER'
  const words = WORDS[kind]

  useEffect(() => {
    let cancelled = false
    api.get('/organizations/member-records/')
      .then(({ data: got }) => { if (!cancelled) setData({ state: 'ready', records: got.records, members: got.members }) })
      .catch(() => { if (!cancelled) setData((d) => ({ ...d, state: 'failed' })) })
    return () => { cancelled = true }
  }, [version])

  const monitoring = mode === 'monitoring'
  const rows = useMemo(() => (monitoring ? monitoringRows(data.records, search) : memberRows(data.records, search)), [data.records, search, monitoring])
  const idle = useMemo(() => membersWithNothing(data.members), [data.members])
  const columns = [
    { key: 'member', label: 'Member', phone: 'title', render: (r) => r.member_name },
    { key: 'name', label: words.name },
    { key: 'place', label: 'Location', phone: 'hide' },
    { key: 'size', label: words.size, align: 'right', phone: 'hide', render: (r) => (r.size != null ? Number(r.size).toLocaleString('en-US') : null) },
    { key: 'started', label: words.started, phone: 'hide', render: (r) => formatDate(r.started) },
    { key: 'expected', label: 'Harvest date', render: (r) => formatDate(r.expected) },
    { key: 'status', label: 'Status', phone: 'badge', render: (r) => <StatusBadge status={r.status}>{memberStatusText(r, kind)}</StatusBadge> },
  ]

  return (
    <AccountPage title={monitoring ? words.monitorTitle : words.title} helper={monitoring ? words.monitorHelper : words.helper}>
      {data.state === 'ready' && data.records.length > 0 && <ListTools search={search} onSearch={setSearch} placeholder="Search member, name or place" />}
      <RecordList
        columns={columns}
        rows={rows}
        state={data.state}
        onRetry={() => { setData((d) => ({ ...d, state: 'loading' })); setVersion((v) => v + 1) }}
        what={words.what}
        actions={(r) => [{ label: 'Open', primary: true, onClick: () => navigate(workspacePath(r.member_id, { kind, record: r })) }]}
        empty={search.trim()
          ? { title: 'Nothing matches', hint: 'Try another word.' }
          : monitoring && data.records.length > 0 ? { title: 'Nothing is running right now', hint: 'Finished crops and cycles are in the records.' }
          : { title: words.none, hint: data.members.length ? 'Your members\' records appear here once the office registers them.' : 'Add your members first.' }}
      />
      {data.state === 'ready' && !search.trim() && !monitoring && idle.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-[15px] font-semibold text-text-primary">Members with nothing yet</h2>
          <RecordList
            columns={[{ key: 'name', label: 'Member', phone: 'title' }]}
            rows={idle}
            what="your members"
            actions={(m) => [{ label: 'Open', onClick: () => navigate(workspacePath(m.id)) }]}
          />
        </section>
      )}
    </AccountPage>
  )
}
