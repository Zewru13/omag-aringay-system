import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart2, TrendingUp } from 'lucide-react'
import PillTabs from '../../components/UI/PillTabs.jsx'
import fetchAllPages from '../Citizen/fetchAllPages.js'
import ForecastingTab, { StockingForecastDetailModal } from '../Monitoring/FisheriesForecastingTab.jsx'
import AccountPage from './AccountPage.jsx'
import { searchRows } from './accountSearch.js'
import ListTools from './ListTools.jsx'
import { CYCLE_FORECAST_SECTIONS, cycleText, sortCycles } from './myCycles.js'
import { cycleForecastCard } from './recordCards.js'
import RecordList from './RecordList.jsx'

// The fisherfolk's Forecast page: when each cycle still in the water is expected to be harvested (with a countdown) and its estimated
// harvest, then the harvested cycles with the estimate beside what was actually harvested. Details is the existing forecast window. The
// second tab, Yield analysis, is the office's own analysis as it is (view="yield": only that tab). The backend limits both to the
// fisherfolk's own cycles.

function ForecastList() {
  const [cycles, setCycles] = useState([])
  const [state, setState] = useState('loading')
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState(null)

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const retry = () => { setState('loading'); reload() }
  useEffect(() => {
    let cancelled = false
    // The same cycles the office's forecast reads (a lost cycle has nothing to forecast).
    fetchAllPages('/fisheries/stocking/', { status: 'Stocked,Near Harvest,Harvested' })
      .then((rows) => { if (!cancelled) { setCycles(rows); setState('ready') } })
      .catch(() => { if (!cancelled) setState('failed') })
    return () => { cancelled = true }
  }, [version])

  const rows = useMemo(() => sortCycles(searchRows(cycles, search, cycleText)), [cycles, search])

  return (
    <>
      {state === 'ready' && cycles.length > 0 && <ListTools search={search} onSearch={setSearch} placeholder="Search species or place" />}
      <RecordList
        card={cycleForecastCard}
        rows={rows}
        sections={CYCLE_FORECAST_SECTIONS}
        state={state}
        onRetry={retry}
        what="your forecast"
        actions={(rec) => [{ label: 'Details', onClick: () => setViewing(rec) }]}
        empty={search.trim()
          ? { title: 'No cycle matches', hint: 'Try another word.' }
          : { title: 'Nothing to forecast yet', hint: 'Start a production cycle to see its expected harvest here.' }}
      />
      {viewing && <StockingForecastDetailModal record={viewing} onClose={() => setViewing(null)} onUpdated={reload} />}
    </>
  )
}

export default function MyFisheriesForecastPage() {
  const [tab, setTab] = useState('forecast')
  return (
    <AccountPage title="Forecast" helper="When each cycle is expected to be harvested, and how past harvests compared.">
      <div className="mb-4">
        <PillTabs
          ariaLabel="Forecast views"
          tabs={[{ id: 'forecast', icon: TrendingUp, label: 'Forecast' }, { id: 'yield_analysis', icon: BarChart2, label: 'Yield analysis' }]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {tab === 'forecast' ? <ForecastList /> : <ForecastingTab asTab view="yield" />}
    </AccountPage>
  )
}
