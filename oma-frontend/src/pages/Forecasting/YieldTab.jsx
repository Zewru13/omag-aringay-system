import { useMemo, useState } from 'react'
import api from '../../api/axiosInstance.js'
import PaginationBar from '../../components/UI/PaginationBar.jsx'
import useDebouncedValue from '../../hooks/useDebouncedValue.js'
import { HEADING } from '../Account/homeStyles.js'
import ListTools from '../Account/ListTools.jsx'
import { LoadFailed } from '../Account/ListStates.jsx'
import ForecastFilters from './ForecastFilters.jsx'
import { FORECAST_KINDS, groupedParams, groupedRecord, NO_FILTERS, overallOf, sharedParams, yieldRecord } from './forecastKinds.js'
import { FORECAST_WORDS } from './forecastRecord.js'
import GroupedForecast from './GroupedForecast.jsx'
import useLoaded from './useLoaded.js'
import { CycleTrend, Disclaimer, YieldFigures, YieldRecords, YieldSignatures, YieldSummary } from './YieldParts.jsx'
import useKeptState from '../../hooks/useKeptState.js'

const NONE = []
const heading = (kind) => (kind === 'crop' ? 'Harvested crops' : 'Harvested stocks')

const load = (kind, params) => api.get(FORECAST_KINDS[kind].yieldUrl, { params })
  .then(({ data }) => ({ count: data.count || 0, records: (data.records || []).map((rec) => yieldRecord(kind, rec)) }))
const loadSummary = (kind, params) => api.get(`${FORECAST_KINDS[kind].yieldUrl}summary/`, { params: { ...params, group_by: 'barangay' } }).then(({ data }) => data)

// The page goes back to 1 when what is asked for changes.
function usePage(asked) {
  const [at, setAt] = useState({ asked: '', n: 1 })
  return [at.asked === asked ? at.n : 1, (n) => setAt({ asked, n })]
}

// The office's Yield analysis, crops and stocks alike.
export default function YieldTab({ kind }) {
  const words = FORECAST_KINDS[kind]
  const [filters, setFilters] = useKeptState('yield.filters', NO_FILTERS)
  const [search, setSearch] = useKeptState('yield.search', '')
  const typed = useDebouncedValue(search.trim())
  const [grouped, setGrouped] = useKeptState('yield.grouped', false)
  const [version, setVersion] = useState(0)
  const retry = () => setVersion((v) => v + 1)
  const asked = JSON.stringify([filters, typed])
  const [page, setPage] = usePage(asked)

  const summary = useLoaded(grouped ? null : JSON.stringify([filters, version]), () => loadSummary(kind, sharedParams(kind, filters)))
  const list = useLoaded(grouped ? null : JSON.stringify([asked, page, version]), () => load(kind, { ...sharedParams(kind, filters, typed), page, page_size: 25 }))
  const people = useLoaded(grouped ? JSON.stringify([asked, version]) : null, () => api.get(words.groupedUrl, { params: groupedParams(kind, filters, typed) })
    .then(({ data }) => (Array.isArray(data) ? data : data.records || data.results || []).map((rec) => groupedRecord(kind, rec))))

  return (
    <div className="space-y-5">
      <ForecastFilters kind={kind} search={search} onSearch={setSearch} placeholder={words.yieldSearch} filters={filters} onFilters={setFilters} withSeason
        grouped={grouped} onGrouped={setGrouped} actions={grouped ? null : <YieldSignatures kind={kind} params={sharedParams(kind, filters)} />} />
      {grouped ? (
        people.state === 'failed' ? <LoadFailed what="the grouped records" onRetry={retry} />
          : <GroupedForecast records={people.data || NONE} isLoading={people.state === 'loading'} personLabel={FORECAST_WORDS[kind].person} commodityLabel={FORECAST_WORDS[kind].group} dateLabel={words.dateLabel} />
      ) : (
        <>
          {summary.state === 'failed' ? <LoadFailed what="the summary" onRetry={retry} />
            : <YieldSummary kind={kind} groups={summary.data?.groups || NONE} overall={summary.data?.overall || null} cycleTrend={summary.data?.cycle_trend} state={summary.state} />}
          <Disclaimer>{words.disclaimer}</Disclaimer>
          <section className="space-y-3" aria-labelledby="yield-records">
            <div>
              <h2 id="yield-records" className={HEADING}>{heading(kind)}</h2>
              <p className="mt-0.5 text-[13px] text-text-secondary">Choose one to see which of its scheduled activities were done.</p>
            </div>
            {list.state === 'failed' ? <LoadFailed what="the harvested records" onRetry={retry} />
              : <YieldRecords kind={kind} records={list.data?.records || NONE} isLoading={list.state === 'loading'} empty={typed ? 'Nothing matches your search.' : 'Nothing harvested in this selection yet.'} />}
            <PaginationBar page={page} totalCount={list.data?.count || 0} pageSize={25} onPageChange={setPage} />
          </section>
        </>
      )}
    </div>
  )
}

const MEMBER_PAGE = 100

// A farmer's or fisherfolk's own Yield analysis: the same figures and cards, without the office's filters and comparison between barangays. The
// server sends only their own records. Fisherfolk may also download it (the crop report is the office's).
export function MemberYield({ kind }) {
  const fish = kind === 'fish'
  const [search, setSearch] = useState('')
  const typed = useDebouncedValue(search.trim())
  const [version, setVersion] = useState(0)
  const retry = () => setVersion((v) => v + 1)
  const [page, setPage] = usePage(typed)
  const list = useLoaded(JSON.stringify([typed, page, version]), () => load(kind, { page, page_size: MEMBER_PAGE, search: typed }))
  const summary = useLoaded(fish ? `${version}` : null, () => loadSummary(kind, {}))
  const records = useMemo(() => list.data?.records || NONE, [list.data])
  // The averages are of everything harvested: from the server for fish, from the list for crops (left out when it has more than one page or is searched).
  const [all, setAll] = useState(null)
  if (!fish && list.state === 'ready' && !typed && page === 1 && list.data !== all) setAll(list.data)
  const overall = fish ? summary.data?.overall || null : all && all.count <= MEMBER_PAGE ? overallOf(all.records) : null

  if (list.state === 'failed') return <LoadFailed what="your harvests" onRetry={retry} />
  return (
    <div className="space-y-5">
      {(overall || list.state === 'loading') && <YieldFigures kind={kind} overall={overall} />}
      <CycleTrend kind={kind} trend={summary.data?.cycle_trend} />
      <section aria-labelledby="yield-records">
        <h2 id="yield-records" className={`mb-2 ${HEADING}`}>{heading(kind)}</h2>
        <ListTools search={search} onSearch={setSearch} placeholder={fish ? 'Search species or place' : 'Search crop or place'} />
        <YieldRecords cards kind={kind} records={records} isLoading={list.state === 'loading'} empty={typed ? 'Nothing matches your search.' : 'Your harvests appear here once they are recorded.'} />
        <PaginationBar page={page} totalCount={list.data?.count || 0} pageSize={MEMBER_PAGE} onPageChange={setPage} />
      </section>
      <Disclaimer>{FORECAST_KINDS[kind].disclaimer}</Disclaimer>
      {fish && records.length > 0 && <div className="flex flex-wrap justify-end gap-2"><YieldSignatures kind="fish" params={{}} /></div>}
    </div>
  )
}
