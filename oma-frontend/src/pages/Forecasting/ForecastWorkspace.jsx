import PageLayout from '../../components/Layout/PageLayout.jsx'
import PillTabs from '../../components/UI/PillTabs.jsx'
import { FORECAST_KINDS } from './forecastKinds.js'
import ForecastTab from './ForecastTab.jsx'
import { FORECAST_TABS } from './forecastTabs.js'
import YieldTab from './YieldTab.jsx'
import useKeptState from '../../hooks/useKeptState.js'

// The office's forecasting page: Crop Forecasting (kind "crop") and Fisheries Forecasting (kind "fish") are this one page.
export default function ForecastWorkspace({ kind }) {
  const [tab, setTab] = useKeptState('forecasting.tab', 'forecast')
  const { title, subtitle } = FORECAST_KINDS[kind]
  return (
    <PageLayout title={title} subtitle={subtitle}>
      <div className="space-y-4">
        <PillTabs ariaLabel="Forecast views" tabs={FORECAST_TABS} value={tab} onChange={setTab} />
        {tab === 'forecast' ? <ForecastTab kind={kind} /> : <YieldTab kind={kind} />}
      </div>
    </PageLayout>
  )
}
