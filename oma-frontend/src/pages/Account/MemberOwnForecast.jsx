import { useMemo, useState } from 'react'
import PillTabs from '../../components/UI/PillTabs.jsx'
import fetchAllPages from '../Citizen/fetchAllPages.js'
import ForecastDetails from '../Forecasting/ForecastDetails.jsx'
import ForecastOutlook, { MonthChoice } from '../Forecasting/ForecastOutlook.jsx'
import { inMonth, outlook, outlookRows } from '../Forecasting/forecastOutlook.js'
import { forecastShape } from '../Forecasting/forecastRecord.js'
import { FORECAST_TABS } from '../Forecasting/forecastTabs.js'
import useLoaded from '../Forecasting/useLoaded.js'
import { MemberYield } from '../Forecasting/YieldTab.jsx'
import AccountPage from './AccountPage.jsx'
import { searchRows } from './accountSearch.js'
import ListTools from './ListTools.jsx'
import RecordList from './RecordList.jsx'
import useKeptState from '../../hooks/useKeptState.js'

// The Forecast page of a farmer and of a fisherfolk: the same outlook the office sees, worked out from their own records, then a card for each one
// still growing (with a countdown) and each harvested one (with its estimate beside what was harvested). The backend sends only their own records.
// `url`, `params`, `card`, `sections`, `text` and `sort` are what differs between crops and cycles.
export default function MemberOwnForecast({ kind, url, params, helper, card, sections, text, sort = (rows) => rows, search: placeholder, empty }) {
  const [tab, setTab] = useKeptState('own-forecast.tab', 'forecast')
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useKeptState('own-forecast.search', '')
  const [month, setMonth] = useKeptState('own-forecast.month', '')
  const [viewing, setViewing] = useState(null)
  const reload = () => setVersion((v) => v + 1)
  const { data: records, state } = useLoaded(`${version}`, () => fetchAllPages(url, params))

  const shaped = useMemo(() => (records || []).map((rec) => forecastShape(rec, kind)), [records, kind])
  const ahead = useMemo(() => (records ? outlook(outlookRows(shaped)) : null), [records, shaped])
  const rows = sort(searchRows(shaped, search, text)).filter((rec) => !month || (rec.growing && inMonth(rec.expected_harvest_date, month)))
  const listed = records ? 'ready' : state

  return (
    <AccountPage title="Forecast" helper={helper}>
      <div className="mb-5"><PillTabs ariaLabel="Forecast views" tabs={FORECAST_TABS} value={tab} onChange={setTab} /></div>
      {tab === 'yield_analysis' ? <MemberYield kind={kind} /> : (
        <>
          {listed !== 'failed' && !(records && shaped.length === 0) && <div className="mb-6"><ForecastOutlook kind={kind} data={ahead} month={month} onMonth={setMonth} /></div>}
          {shaped.length > 0 && <ListTools search={search} onSearch={setSearch} placeholder={placeholder} />}
          {month && <div className="mb-4"><MonthChoice month={month} onClear={() => setMonth('')} /></div>}
          <RecordList card={card} rows={rows} sections={sections} state={listed} onRetry={reload} what="your forecast"
            actions={(rec) => [{ label: 'Details', onClick: () => setViewing(rec) }]}
            empty={search.trim() || month ? { title: 'Nothing matches', hint: 'Try another word, or show every month.' } : empty} />
          {viewing && <ForecastDetails record={viewing} onClose={() => setViewing(null)} onUpdated={reload} />}
        </>
      )}
    </AccountPage>
  )
}
