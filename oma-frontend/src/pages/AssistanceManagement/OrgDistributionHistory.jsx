import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import ListPrintButton from '../../components/ListPrintButton.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { formatDateTime, formatStamp } from '../../utils/distributionHelpers.js'
import { emptyAssistanceText } from './assistanceGroups.js'
import { STATUS_LABELS, SUMMARY_TONE, timeText } from './assistanceStatus.js'
import { typesWithCustom } from './assistanceFieldHelpers.js'
import { buildDistributionsReportSpec, historyFilterPairs } from './assistanceHistoryReport.js'
import useAssistanceAgencies from './useAssistanceAgencies.js'
import useAssistanceChoices from './useAssistanceChoices.js'
import { DATE_FILTER_BOX, DATE_FILTER_LABEL } from '../../components/UI/DateRangeFields.jsx'

// An organization's assistance history as distributions: one row per distribution, expandable to the members it went to.
// Used by the crop and the fisheries assistance pages in organization mode. Read only: OMAg staff record and change assistance.

const DOMAINS = {
  crop: {
    url: '/interventions/my-org-distributions/',
    types: ['Fertilizer', 'Seeds', 'Equipment', 'Cash Assistance', 'Training', 'Other'],
  },
  fisheries: {
    url: '/interventions/my-org-fisherfolk-distributions/',
    types: ['Fishing Gear', 'Boat/Vessel', 'Fingerlings/Seeds', 'Feed', 'Cash Assistance', 'Equipment', 'Training', 'Other'],
  },
}

// The statuses each tab can narrow to (Current: scheduled; History: received).
const STATUS_FILTERS = {
  current: [{ value: 'PENDING', label: 'Scheduled' }],
  history: [{ value: 'CONFIRMED', label: 'Received' }],
}
const EMPTY_FILTERS = { status: '', assistance_type: '', date_from: '', date_to: '', source_agency: '' }

const SELECT = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1E4620] focus:outline-none'

// The day, then the time and the place of a distribution that has them.
const whenText = (item) => (item.distribution_time ? `${formatDateTime(item.date_given, null)}, ${timeText(item.distribution_time)}` : formatDateTime(item.date_given, item.recorded_at))

function StatusCounts({ counts }) {
  const parts = Object.entries(counts || {}).filter(([, n]) => n > 0)
    .map(([status, n]) => `${n} ${(STATUS_LABELS[status] || status).toLowerCase()}`)
  return <span className="text-[12px] text-[#4A5A4C]">{parts.join(' · ')}</span>
}

// The members a distribution went to, with each one's status; shared by the table row and the phone card.
function MemberList({ item }) {
  return (
    <ul className="divide-y divide-[#EEF2EE] rounded-lg border border-[#E2E8E2] bg-white" aria-label="Members in this distribution">
      {item.members.map((m) => (
        <li key={m.record_id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2">
          <span className="min-w-0 font-medium text-[#1A2B1A]">{m.name}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusPill status={m.status}>{STATUS_LABELS[m.status] || m.status}</StatusPill>
            {m.confirmed_at && <span className="text-[12px] text-[#7A8E7A]">confirmed {formatStamp(m.confirmed_at)}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function OrgDistributionHistory({ domain = 'crop', group = 'current', organizationName = '' }) {
  const config = DOMAINS[domain]
  const typeChoices = useAssistanceChoices(domain === 'fisheries' ? 'fisheries' : 'crop')
  const agencies = useAssistanceAgencies()
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [memberInput, setMemberInput] = useState('')
  const [member, setMember] = useState('')
  const [items, setItems] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(new Set())

  useEffect(() => {
    const handle = setTimeout(() => setMember(memberInput.trim()), 300)
    return () => clearTimeout(handle)
  }, [memberInput])

  const params = useMemo(() => {
    const p = { ...filters }
    if (member) p.member = member
    Object.keys(p).forEach((k) => { if (!p[k]) delete p[k] })
    if (!p.status) p.status = group   // no status chosen: everything that belongs to the tab
    return p
  }, [filters, member, group])

  // Loads on mount and on every filter change.
  useEffect(() => {
    let cancelled = false
    api.get(config.url, { params })
      .then((r) => { if (!cancelled) { setItems(Array.isArray(r.data) ? r.data : []); setError('') } })
      .catch(() => { if (!cancelled) setError('Failed to load the assistance history.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [config.url, params])

  const activeCount = Object.values(filters).filter(Boolean).length
  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }))
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setMemberInput(''); setMember('') }
  const toggle = (id) => setExpanded((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  return (
    <div className="space-y-4">
      <FilterPanel
        search={memberInput} onSearchChange={setMemberInput} searchPlaceholder="Search member..."
        activeCount={activeCount + (member ? 1 : 0)}
        actions={group === 'history' ? <ListPrintButton disabled={isLoading || items.length === 0} build={async () => buildDistributionsReportSpec({ noun: domain === 'fisheries' ? 'fisherfolk' : 'farmers', distributions: items, organizationName, filters: historyFilterPairs({ ...filters, member, status: filters.status || group }) })} /> : null}
      >
        <select className={SELECT} value={filters.status} onChange={setFilter('status')} aria-label="Status">
          <option value="">All statuses</option>
          {STATUS_FILTERS[group].map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select className={SELECT} value={filters.assistance_type} onChange={setFilter('assistance_type')} aria-label="Assistance type">
          <option value="">All assistance types</option>
          {typesWithCustom(config.types, typeChoices?.types).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className={SELECT} value={filters.source_agency} onChange={setFilter('source_agency')} aria-label="Source agency">
          <option value="">All source agencies</option>
          {(agencies || []).map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
        </select>
        <label className={DATE_FILTER_LABEL}>
          From
          <input type="date" className={`${SELECT} ${DATE_FILTER_BOX}`} value={filters.date_from} max={filters.date_to || undefined}
            onChange={setFilter('date_from')} aria-label="Date from" />
        </label>
        <label className={DATE_FILTER_LABEL}>
          To
          <input type="date" className={`${SELECT} ${DATE_FILTER_BOX}`} value={filters.date_to} min={filters.date_from || undefined}
            onChange={setFilter('date_to')} aria-label="Date to" />
        </label>
        {(activeCount > 0 || member) && (
          <button type="button" onClick={clearFilters} className="text-[13px] font-medium text-[#1E5637] hover:underline">
            Clear filters
          </button>
        )}
      </FilterPanel>

      {error ? <ErrorMessage message={error} /> : (
        <>
        {/* Phone: one card per distribution, with labelled buttons. */}
        <div className="space-y-3 md:hidden" data-testid="distribution-cards">
          {isLoading && items.length === 0 && <p className="px-1 py-6 text-center text-[13px] text-[#7A8E7A]">Loading...</p>}
          {!isLoading && items.length === 0 && (
            <p className="rounded-xl border border-[#E2E8E2] bg-white px-4 py-6 text-center text-[13px] text-[#7A8E7A]">
              {activeCount || member ? 'No distributions match these filters.' : emptyAssistanceText(group)}
            </p>
          )}
          {items.map((item) => {
            const isOpen = expanded.has(item.id)
            return (
              <div key={item.id} className="rounded-xl border border-[#E2E8E2] bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1A2B1A]">{item.assistance_type || '—'}</p>
                    <p className="text-[12px] text-[#7A8E7A]">{whenText(item)}</p>
                    {item.distribution_place && <p className="text-[12px] text-[#7A8E7A]">{item.distribution_place}</p>}
                  </div>
                  <StatusPill tone={SUMMARY_TONE[item.summary_status] || 'slate'}>{item.summary_status}</StatusPill>
                </div>
                <p className="mt-2 text-[12px] text-[#4A5A4C]">
                  {item.member_count} member{item.member_count === 1 ? '' : 's'}
                  {item.quantity ? ` · ${item.quantity}` : ''}
                  {item.source_agencies?.length > 0 ? ` · ${item.source_agencies.join(', ')}` : ''}
                </p>
                <p className="mt-0.5"><StatusCounts counts={item.status_counts} /></p>
                <div className="mt-3 grid gap-2">
                  <button type="button" aria-expanded={isOpen} onClick={() => toggle(item.id)}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[#C8D5C8] px-2 text-[12px] font-semibold text-[#1B4D2E] hover:bg-[#F0F4F0]">
                    {isOpen ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                    {isOpen ? 'Hide members' : 'Show members'}
                  </button>
                </div>
                {isOpen && <div className="mt-3"><MemberList item={item} /></div>}
              </div>
            )
          })}
        </div>

        <div className="hidden overflow-x-auto rounded-xl border border-[#E2E8E2] bg-white md:block">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead>
              <tr className="bg-[#1B4D2E] text-[11px] font-semibold uppercase tracking-wide text-white">
                <th className="w-8 px-3 py-3" aria-label="Expand" />
                <th className="px-3 py-3">Date, Time and Place</th>
                <th className="px-3 py-3">Assistance</th>
                <th className="px-3 py-3">Quantity</th>
                <th className="px-3 py-3">Members</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && items.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-[#7A8E7A]">Loading...</td></tr>
              )}
              {!isLoading && items.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-[#7A8E7A]">
                  {activeCount || member ? 'No distributions match these filters.' : emptyAssistanceText(group)}
                </td></tr>
              )}
              {items.map((item) => {
                const isOpen = expanded.has(item.id)
                return [
                  <tr key={item.id} className="cursor-pointer border-t border-[#EEF2EE] hover:bg-[#F5F7F5]"
                    onClick={() => toggle(item.id)} data-testid="distribution-row">
                    <td className="px-3 py-3 text-[#4A5A4C]">
                      <button type="button" aria-expanded={isOpen} aria-label={isOpen ? 'Hide members' : 'Show members'}
                        onClick={(e) => { e.stopPropagation(); toggle(item.id) }}>
                        {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                    </td>
                    <td className="px-3 py-3 font-medium text-[#1A2B1A]">
                      <span className="block whitespace-nowrap">{whenText(item)}</span>
                      {item.distribution_place && <span className="block text-[12px] font-normal text-[#7A8E7A]">{item.distribution_place}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-medium text-[#1A2B1A]">{item.assistance_type || '—'}</span>
                      {item.source_agencies?.length > 0 && <span className="block text-[12px] text-[#7A8E7A]">{item.source_agencies.join(', ')}</span>}
                    </td>
                    <td className="px-3 py-3">{item.quantity || '—'}</td>
                    <td className="px-3 py-3">{item.member_count}</td>
                    <td className="px-3 py-3">
                      <StatusPill tone={SUMMARY_TONE[item.summary_status] || 'slate'}>{item.summary_status}</StatusPill>
                      <span className="mt-1 block"><StatusCounts counts={item.status_counts} /></span>
                    </td>
                  </tr>,
                  isOpen && (
                    <tr key={`${item.id}-members`} className="bg-[#F9FAF9]">
                      <td />
                      <td colSpan={5} className="px-3 py-3">
                        <MemberList item={item} />
                      </td>
                    </tr>
                  ),
                ]
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

    </div>
  )
}
