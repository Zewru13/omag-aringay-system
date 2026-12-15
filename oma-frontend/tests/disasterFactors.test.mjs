// The disasters on record explain a harvest: "Possible Factors" names them (crops and ponds alike), and View Parcel and a pond's
// View Details list them.
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const ok = (value, label) => { assert.ok(value, label); n++ }
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, `${label}: got ${JSON.stringify(actual)}, wanted ${JSON.stringify(expected)}`); n++ }
const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')

const { possibleFactorsText } = await import(new URL('../src/utils/yieldAnalysis.js', import.meta.url).href)
const typhoon = { type: 'Typhoon', date: '2026-07-01', is_total_loss: false }
const rec = (variance, missed = [], disasters = []) => ({ variance_pct: variance, missed_high_priority: missed, activities_completed_count: 3 - missed.length, activities_total_count: 3, disasters })

eq(possibleFactorsText(rec(-40, [], [typhoon])), 'Disaster: Typhoon (Jul 1, 2026).', 'a shortfall with a disaster is explained by it')
eq(possibleFactorsText(rec(-40, [{ activity: 'Weeding', scheduled_day: 20 }], [{ ...typhoon, is_total_loss: true }])), 'Disaster: Typhoon (Jul 1, 2026, total loss). Missed: Weeding (Day 20)', 'missed activities follow')
eq(possibleFactorsText(rec(-10, [], [typhoon, { type: 'Flood', date: '2026-08-02' }])), 'Disaster: Typhoon (Jul 1, 2026); Flood (Aug 2, 2026).', 'two disasters')
ok(possibleFactorsText(rec(-10)).includes('factors outside'), 'without a disaster the wording is as before')
eq(possibleFactorsText(rec(5, [], [typhoon])), 'Disaster: Typhoon (Jul 1, 2026). All key activities completed', 'a good harvest still shows the disaster on record')

const list = read('../src/components/UI/DisasterList.jsx')
ok(list.includes('api.get(url, { params })') && list.includes('No disaster recorded.'), 'one list of the disasters on record')
ok(read('../src/pages/Monitoring/ParcelViewModal.jsx').includes("url=\"/production/disaster-logs/\" params={{ farm_parcel: group.id }}"), 'View Parcel lists them')
ok(read('../src/pages/FisheriesRecords/FisheriesRecordsPage.jsx').includes("url=\"/fisheries/disaster-reports/\" params={{ stocking: record.id }}"), "a pond's View Details lists them")

console.log(`disasterFactors: ${n} checks passed`)
