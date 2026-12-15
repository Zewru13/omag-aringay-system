import assert from 'node:assert/strict'
import fs from 'node:fs'

// The farmer's Disasters page: the reports first, and Report a disaster as a window.
const { reportBlock, disasterText, sortDisasters, cropChoiceLabel } =
  await import(new URL('../src/pages/Account/myDisasters.js', import.meta.url).href)
let n = 0
const eq = (a, e, label) => { assert.deepEqual(a, e, `${label}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(e)}`); n++ }
const ok = (v, label) => { assert.ok(v, label); n++ }
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

eq(reportBlock([]), 'You can only report a disaster on a crop you have on record.', 'no active crop: the reason')
eq(reportBlock([{ id: 1 }]), null, 'an active crop: the report can open')
eq(reportBlock(null), null, 'still loading: no reason yet')

const rows = [{ id: 1, date_of_occurrence: '2026-08-01' }, { id: 2, date_of_occurrence: '2026-10-20' }, { id: 3, date_of_occurrence: null }]
eq(sortDisasters(rows).map((r) => r.id), [2, 1, 3], 'newest first; one with no date last')
eq(rows.map((r) => r.id), [1, 2, 3], 'the list given is not reordered')
const text = disasterText({ disaster_type_label: 'Flood', crop: 'Ginger', report_number: 'DR-2026-0004' })
for (const word of ['Flood', 'Ginger', 'DR-2026-0004']) ok(text.includes(word), `the search reads ${word}`)
const label = cropChoiceLabel({ crop_type_name: 'Ginger', season: 'Wet', year: 2026, date_planted: '2026-08-13', farm_location_barangay: 'Santa Cecilia' })
for (const word of ['Ginger', 'Wet 2026', 'Aug 13, 2026', 'Santa Cecilia']) ok(label.includes(word), `a crop to choose names ${word}`)

const page = read('../src/pages/Account/MyDisastersPage.jsx')
for (const piece of ['RecordList', 'ChooseCropsModal', 'MultiCropDisasterModal', 'DisasterLogDetailsModal', "searchParams.get('crop')", 'Report a disaster', 'Total loss', 'onRetry={retry}', "'/production/disaster-logs/'"]) {
  ok(page.includes(piece), `Disasters uses ${piece}`)
}
ok(!/\binline\b/.test(page), 'the report opens as a window, not as the page')
const router = read('../src/pages/Monitoring/DisasterPage.jsx')
ok(router.includes('if (isFarmer) return <MyDisastersPage />') && router.includes('<AdminDisasterPage />'), 'a farmer gets the new page; the office keeps its own')
console.log(`ok - ${n} assertions`)
