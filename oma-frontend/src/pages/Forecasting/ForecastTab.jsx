import { useMemo, useState } from 'react'
import api from '../../api/axiosInstance.js'
import PaginationBar from '../../components/UI/PaginationBar.jsx'
import useDebouncedValue from '../../hooks/useDebouncedValue.js'
import { LoadFailed } from '../Account/ListStates.jsx'
import ForecastDetails from './ForecastDetails.jsx'
import ForecastFilters from './ForecastFilters.jsx'
import { FORECAST_KINDS, groupedParams, groupedRecord, listParams, NO_FILTERS, sharedParams, stillGrowing } from './forecastKinds.js'
import ForecastOutlook, { MonthChoice } from './ForecastOutlook.jsx'
import { outlook } from './forecastOutlook.js'
import { countOf, forecastShape, FORECAST_WORDS } from './forecastRecord.js'
import ForecastTable from './ForecastTable.jsx'
import GroupedForecast from './GroupedForecast.jsx'
import useLoaded from './useLoaded.js'
import useKeptState from '../../hooks/useKeptState.js'

const PAGE_SIZE = 10
const NONE = []

// The office's Forecast tab, crops and stocks alike: the filters, the harvest outlook they narrow, and the list (or the records of each person).
export default function ForecastTab({ kind }) {
  const words = FORECAST_KINDS[kind]
  const [filters, setFilters] = useKeptState('forecast.filters', NO_FILTERS)
  const [search, setSearch] = useKeptState('forecast.search', '')
  const typed = useDebouncedValue(search.trim())
  const [status, setStatus] = useKeptState('forecast.status', '')
  const [month, setMonth] = useKeptState('forecast.month', '')
  const [grouped, setGrouped] = useKeptState('forecast.grouped', false)
  const [version, setVersion] = useState(0)
  const [open, setOpen] = useState(null)
  const reload = () => setVersion((v) => v + 1)
  // A month is about what is still growing, so it and the Harvested status leave each other.
  const chooseMonth = (key) => { setMonth(key); if (key && status === 'Harvested') setStatus('') }
  const chooseStatus = (value) => { setStatus(value); if (value === 'Harvested') setMonth('') }

  // The page goes back to 1 when what is asked for changes: the page number is kept together with what it was for.
  const asked = JSON.stringify([filters, typed, status, month])
  const [pageAt, setPageAt] = useKeptState('forecast.page', { asked: '', n: 1 })
  const page = pageAt.asked === asked ? pageAt.n : 1

  const ahead = useLoaded(JSON.stringify([filters, typed, version]), () => api.get(words.outlookUrl, { params: sharedParams(kind, filters, typed) }).then(({ data }) => outlook(data.rows)))
  const list = useLoaded(grouped ? null : JSON.stringify([asked, page, version]), () => api.get(words.listUrl, { params: { ...listParams(kind, filters, typed, { status, month }), page } })
    .then(({ data }) => ({ count: data.count ?? 0, records: (data.results || []).map((rec) => forecastShape(rec, kind)) })))
  const people = useLoaded(grouped ? JSON.stringify([asked, version]) : null, () => api.get(words.groupedUrl, { params: groupedParams(kind, filters, typed, { status, month }) })
    .then(({ data }) => (Array.isArray(data) ? data : data.records || data.results || []).map((rec) => groupedRecord(kind, rec)).filter((rec) => !month || stillGrowing(rec))))
  const records = useMemo(() => list.data?.records || NONE, [list.data])
  const current = grouped ? people : list

  return (
    <div className="space-y-5">
      <ForecastFilters kind={kind} search={search} onSearch={setSearch} placeholder={words.search} filters={filters} onFilters={setFilters}
        grouped={grouped} onGrouped={setGrouped} status={status} onStatus={chooseStatus} />
      <ForecastOutlook kind={kind} data={ahead.data} state={ahead.state} onRetry={reload} month={month} onMonth={chooseMonth} />
      <section className="space-y-3" aria-label="Records">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {!grouped && list.data && (
            <p className="text-[13px] text-text-secondary" role="status">
              {countOf(kind, list.data.count)}{status || month ? ', soonest harvest first' : ', growing ones first (soonest harvest first), then harvested'}
            </p>
          )}
          <MonthChoice month={month} onClear={() => setMonth('')} />
        </div>
        {current.state === 'failed' ? <LoadFailed what="the forecast records" onRetry={reload} />
          : grouped ? <GroupedForecast records={people.data || NONE} isLoading={people.state === 'loading'} personLabel={FORECAST_WORDS[kind].person} commodityLabel={FORECAST_WORDS[kind].group} dateLabel={words.dateLabel} />
            : (
              <>
                <ForecastTable kind={kind} records={records} isLoading={list.state === 'loading'} onOpen={setOpen} />
                <PaginationBar page={page} totalCount={list.data?.count || 0} pageSize={PAGE_SIZE} onPageChange={(n) => setPageAt({ asked, n })} />
              </>
            )}
      </section>
      {open && <ForecastDetails record={open} onClose={() => setOpen(null)} onUpdated={reload} />}
    </div>
  )
}
