// A crop and a pond or cage stocking as the forecast pages show them: one shape, so the table, the cards, the details window and the outlook are the
// same for both. The crop's own field names stay (cropForecastActuals.js reads them); a stocking's are given those names. No screen and no network.
const known = (value) => value !== null && value !== undefined && value !== ''

export const FORECAST_WORDS = {
  crop: { one: 'crop', many: 'crops', group: 'Crop', person: 'Farmer', started: 'Date Planted', size: 'Area planted', none: 'No crops found' },
  fish: { one: 'stock', many: 'stocks', group: 'Species', person: 'Fisherfolk', started: 'Date Stocked', size: 'Fingerlings', none: 'No stocks found' },
}
export const countOf = (kind, n) => `${n.toLocaleString('en-US')} ${n === 1 ? FORECAST_WORDS[kind].one : FORECAST_WORDS[kind].many}`

const GROWING = ['Planted', 'Stocked', 'Near Harvest', 'Late']

export function forecastShape(rec, kind) {
  const growing = GROWING.includes(rec.status)
  if (kind === 'crop') {
    return {
      ...rec, kind, growing, name: rec.crop_type_name, person: rec.farmer_name, place: rec.farmer_barangay || rec.farm_location_barangay, started: rec.date_planted,
      size: known(rec.area_planted_ha) ? `${Number(rec.area_planted_ha).toFixed(2)} ha` : '',
    }
  }
  return {
    ...rec, kind, growing, name: rec.species_name, person: rec.fisherfolk_name, place: rec.pond_location_barangay, started: rec.date_stocked,
    size: rec.number_of_fingerlings ? `${Number(rec.number_of_fingerlings).toLocaleString('en-US')} fingerlings` : '',
    estimated_yield_kg: rec.estimated_harvest_kg,
    actual_yield_kg: rec.harvest_count ? rec.total_harvested_kg : null,      // 0 kg while nothing is harvested is not a harvest of 0 kg
    latest_harvest_date: rec.actual_harvest_date,
  }
}

export const isLate = (rec) => rec.growing && (rec.display_status || rec.status) === 'Late'
export const estimateText = (rec) => (rec.estimated_yield_kg ? Number(rec.estimated_yield_kg).toLocaleString('en-US') : '—')
