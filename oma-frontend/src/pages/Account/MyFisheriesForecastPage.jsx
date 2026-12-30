import MemberOwnForecast from './MemberOwnForecast.jsx'
import { CYCLE_FORECAST_SECTIONS, cycleText, sortCycles } from './myCycles.js'
import { cycleForecastCard } from './recordCards.js'

// The same cycles the office's forecast reads (a lost cycle has nothing to forecast).
const PARAMS = { status: 'Stocked,Near Harvest,Harvested', ordering: 'forecast' }

// The fisherfolk's Forecast page (MemberOwnForecast.jsx, shared with the farmer's).
export default function MyFisheriesForecastPage() {
  return (
    <MemberOwnForecast
      kind="fish" url="/fisheries/stocking/" params={PARAMS} card={cycleForecastCard} sections={CYCLE_FORECAST_SECTIONS} text={cycleText} sort={sortCycles}
      helper="When each cycle is expected to be harvested, and how past harvests compared."
      search="Search species or place"
      empty={{ title: 'Nothing to forecast yet', hint: 'Start a production cycle to see its expected harvest here.' }}
    />
  )
}
