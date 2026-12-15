import assert from 'node:assert/strict'

const { forcedDetailRows, forcedCropRows, forcedFactorRows, activitiesLine, varianceText, kgText } = await import(new URL('../src/pages/Monitoring/forcedHarvestDetails.js', import.meta.url).href)

let n = 0
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }

const d = {
  farmer_name: 'Ana Cruz', rsbsa_number: '01-033-02-019-000123', harvest_date: '2026-10-28', reason: 'other', reason_label: 'Other',
  reason_text: 'Forced harvest due to early harvest: Other: Buyer pays double', remarks: 'before the storm', recorded_by_name: 'Admin One', total_kg: '250',
  crops: [
    { id: 1, crop: 'Palay (Rc222)', parcel_number: 'PA', expected_harvest_date: '2026-11-20', days_early: 23, area_harvested_hectares: '1.50', quantity_harvested: '1500', unit_of_measure: 'kg', volume_kg: '150', estimated_kg: '300.00', actual_kg: '150.00', variance_pct: -50,
      activities: { due: 3, done: 2, missed: [{ activity: 'Weeding', scheduled_day: 5 }] }, factors: 'Missed: Weeding (Day 5)' },
    { id: 2, crop: 'Corn', parcel_number: '', expected_harvest_date: null, days_early: null, area_harvested_hectares: '0.5', quantity_harvested: null, unit_of_measure: 'kg', volume_kg: '100', estimated_kg: null, actual_kg: '100.00', variance_pct: null, activities: { due: 0, done: 0, missed: [] }, factors: '' },
  ],
}
eq(forcedDetailRows(d), [
  ['Farmer', 'Ana Cruz'], ['RSBSA Number', '01-033-02-019-000123'], ['Harvested Date', 'Oct 28, 2026'], ['Reason for Forced Harvest', 'Other: Buyer pays double'],
  ['Remarks', 'before the storm'], ['Recorded By', 'Admin One'], ['Crops Harvested', '2'],
], 'the details table')
eq(forcedDetailRows({ reason_label: 'El Niño', crops: [] }).find(([k]) => k === 'Reason for Forced Harvest'), ['Reason for Forced Harvest', 'El Niño'], 'the label when no sentence was saved')
eq(forcedDetailRows({ crops: [] }).find(([k]) => k === 'Remarks'), ['Remarks', '—'], 'blank remarks')
eq(forcedCropRows(d), [
  { id: 1, crop: 'Palay (Rc222)', parcel: 'PA', expected: 'Nov 20, 2026', daysEarly: '23', area: '1.5', quantity: '1,500 kg', estimated: '300.00', kg: '150.00', variance: '-50%' },
  { id: 2, crop: 'Corn', parcel: '—', expected: '—', daysEarly: '—', area: '0.5', quantity: '—', estimated: '—', kg: '100.00', variance: '—' },
], 'one row per crop, blanks as a dash')
eq([kgText('250'), kgText(null), kgText('1234.5')], ['250.00', '—', '1,234.50'], 'kg text')
eq([varianceText(-33.33), varianceText(10), varianceText(0), varianceText(null)], ['-33.33%', '+10%', '0%', '—'], 'variance text')
eq([activitiesLine({ due: 3, done: 2, missed: [] }), activitiesLine({ due: 1, done: 1, missed: [] }), activitiesLine({ due: 0, done: 0, missed: [] }), activitiesLine(null)],
  ['2 of 3 activities due by the harvest day were done.', '1 of 1 activity due by the harvest day was done.', 'No activities were due by the harvest day.', 'No activities were due by the harvest day.'], 'the activities line')
eq(forcedFactorRows(d), [
  { id: 1, crop: 'Palay (Rc222)', activities: '2 of 3 activities due by the harvest day were done.', missed: ['Weeding (Day 5)'], factors: 'Missed: Weeding (Day 5)' },
  { id: 2, crop: 'Corn', activities: 'No activities were due by the harvest day.', missed: [], factors: '—' },
], 'the factors table')

console.log(`forcedHarvestDetails: ${n} checks passed`)
