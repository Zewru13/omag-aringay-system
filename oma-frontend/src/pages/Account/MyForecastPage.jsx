import MemberOwnForecast from './MemberOwnForecast.jsx'
import { FORECAST_SECTIONS, forecastText } from './myForecast.js'
import { cropForecastCard } from './recordCards.js'

// Growing crops first, the soonest expected harvest first, then the harvested ones: the order a forecast is read in.
const PARAMS = { status: 'Planted,Near Harvest,Harvested', ordering: 'forecast' }

// The farmer's Forecast page (MemberOwnForecast.jsx, shared with the fisherfolk's).
export default function MyForecastPage() {
  return (
    <MemberOwnForecast
      kind="crop" url="/production/monitoring/" params={PARAMS} card={cropForecastCard} sections={FORECAST_SECTIONS} text={forecastText}
      helper="When each crop is expected to be harvested, and how past harvests compared."
      search="Search crop or place"
      empty={{ title: 'Nothing to forecast yet', hint: 'Your crops appear here once the office registers them.' }}
    />
  )
}
