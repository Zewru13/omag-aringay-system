import { useEffect, useMemo, useState } from 'react'
import api from '../../api/axiosInstance.js'
import AccountPage from './AccountPage.jsx'
import ListTools from './ListTools.jsx'
import { parcelFilters, parcelRows } from './memberRecords.js'
import RecordList from './RecordList.jsx'
import useKeptState from '../../hooks/useKeptState.js'

// A farmers organization's Farm Parcels: the parcels of its current members (the server sends no one else's), with the crops grown on each. Read
// only. Searched by member, parcel number, barangay, ownership or crop, and narrowed by member, barangay and ownership.

const SELECT = 'h-11 min-w-0 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 text-[15px] text-text-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 md:h-10 md:text-[13px]'

export default function MemberParcelsPage() {
  const [version, setVersion] = useState(0)
  const [data, setData] = useState({ state: 'loading', parcels: [], members: [] })
  const [search, setSearch] = useKeptState('member-parcels.search', '')
  const [member, setMember] = useKeptState('member-parcels.member', '')
  const [barangay, setBarangay] = useKeptState('member-parcels.barangay', '')
  const [ownership, setOwnership] = useKeptState('member-parcels.ownership', '')

  useEffect(() => {
    let cancelled = false
    api.get('/organizations/member-parcels/')
      .then(({ data: got }) => { if (!cancelled) setData({ state: 'ready', parcels: got.parcels, members: got.members }) })
      .catch(() => { if (!cancelled) setData((d) => ({ ...d, state: 'failed' })) })
    return () => { cancelled = true }
  }, [version])

  const choices = useMemo(() => parcelFilters(data.parcels), [data.parcels])
  const rows = useMemo(() => parcelRows(data.parcels, { search, member, barangay, ownership }), [data.parcels, search, member, barangay, ownership])
  const filtering = Boolean(search.trim() || member || barangay || ownership)
  const columns = [
    { key: 'member_name', label: 'Farmer', phone: 'title' },
    { key: 'parcel_number', label: 'Parcel number' },
    { key: 'barangay', label: 'Barangay', phone: 'hide' },       // on a phone the two lines are the parcel number and the crops; the barangay is a filter
    { key: 'area_hectares', label: 'Area (ha)', align: 'right', phone: 'hide', render: (r) => Number(r.area_hectares).toLocaleString('en-US') },
    { key: 'ownership', label: 'Ownership', phone: 'hide' },
    { key: 'crops', label: 'Crops grown', render: (r) => r.crops.join(', ') },
    { key: 'growing', label: 'Growing now', align: 'right', phone: 'hide', render: (r) => String(r.growing) },
  ]

  return (
    <AccountPage title="Farm Parcels" helper="The farm parcels of your current members, with the crops grown on them.">
      {data.state === 'ready' && data.parcels.length > 0 && (
        <>
          <ListTools search={search} onSearch={setSearch} placeholder="Search farmer, parcel number, barangay or crop" />
          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select value={member} onChange={(e) => setMember(e.target.value)} aria-label="Farmer" className={SELECT}>
              <option value="">All farmers</option>
              {data.members.filter((m) => m.parcels > 0).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={barangay} onChange={(e) => setBarangay(e.target.value)} aria-label="Barangay" className={SELECT}>
              <option value="">All barangays</option>
              {choices.barangays.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select value={ownership} onChange={(e) => setOwnership(e.target.value)} aria-label="Ownership" className={SELECT}>
              <option value="">All ownership</option>
              {choices.ownerships.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        </>
      )}
      <RecordList
        columns={columns}
        rows={rows}
        state={data.state}
        onRetry={() => { setData((d) => ({ ...d, state: 'loading' })); setVersion((v) => v + 1) }}
        what="your members' parcels"
        empty={filtering
          ? { title: 'Nothing matches', hint: 'Try another word or clear a filter.' }
          : { title: 'No parcel of your members is on file', hint: data.members.length ? 'Their parcels appear here once the office registers them.' : 'Add your members first.' }}
      />
    </AccountPage>
  )
}
