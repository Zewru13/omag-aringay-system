import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart2, TrendingUp } from 'lucide-react'
import PillTabs from '../../components/UI/PillTabs.jsx'
import fetchAllPages from '../Citizen/fetchAllPages.js'
import { ForecastDetailModal, YieldAnalysisTab } from '../Forecasting/ForecastingPage.jsx'
import AccountPage from './AccountPage.jsx'
import { searchRows } from './accountSearch.js'
import ListTools from './ListTools.jsx'
import { FORECAST_SECTIONS, forecastText } from './myForecast.js'
import { cropForecastCard } from './recordCards.js'
import RecordList from './RecordList.jsx'

// The farmer's Forecast page: when each crop still in the field is expected to be harvested (with a countdown) and its estimated
// yield, then the harvested crops with the estimate beside what was actually harvested. Details is the existing forecast window.
// The second tab, Yield analysis, is the existing one as it is (it explains missed activities). The backend limits both to the
// farmer's own crops.

function ForecastList() {
  const [crops, setCrops] = useState([])
  const [state, setState] = useState('loading')
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState(null)

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const retry = () => { setState('loading'); reload() }
  useEffect(() => {
    let cancelled = false
    // Growing crops first, the soonest expected harvest first, then the harvested ones: the order a forecast is read in.
    fetchAllPages('/production/monitoring/', { status: 'Planted,Near Harvest,Harvested', ordering: 'forecast' })
      .then((rows) => { if (!cancelled) { setCrops(rows); setState('ready') } })
      .catch(() => { if (!cancelled) setState('failed') })
    return () => { cancelled = true }
  }, [version])

  const rows = useMemo(() => searchRows(crops, search, forecastText), [crops, search])

  return (
    <>
      {state === 'ready' && crops.length > 0 && <ListTools search={search} onSearch={setSearch} placeholder="Search crop or place" />}
      <RecordList
        card={cropForecastCard}
        rows={rows}
        sections={FORECAST_SECTIONS}
        state={state}
        onRetry={retry}
        what="your forecast"
        actions={(crop) => [{ label: 'Details', onClick: () => setViewing(crop) }]}
        empty={search.trim()
          ? { title: 'No crop matches', hint: 'Try another word.' }
          : { title: 'Nothing to forecast yet', hint: 'Your crops appear here once the office registers them.' }}
      />
      {viewing && <ForecastDetailModal record={viewing} onClose={() => setViewing(null)} onUpdated={reload} />}
    </>
  )
}

export default function MyForecastPage() {
  const [tab, setTab] = useState('forecast')
  return (
    <AccountPage title="Forecast" helper="When each crop is expected to be harvested, and how past harvests compared.">
      <div className="mb-4">
        <PillTabs
          ariaLabel="Forecast views"
          tabs={[{ id: 'forecast', icon: TrendingUp, label: 'Forecast' }, { id: 'yield_analysis', icon: BarChart2, label: 'Yield analysis' }]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {tab === 'forecast' ? <ForecastList /> : <YieldAnalysisTab />}
    </AccountPage>
  )
}
