// Force Harvest is switched off, with the reason, for a crop or a cycle that is ready to harvest (Near Harvest or Late).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { READY_REASON, forceHarvestOff, readyToHarvest } from '../src/utils/readyToHarvest.js'
import { detailActions } from '../src/pages/Monitoring/cropDetails.js'
import { splitCrops } from '../src/pages/CropInformation/forcedHarvest.js'
import { parcelMenu } from '../src/pages/CropInformation/parcelRecords.js'

let n = 0
const eq = (a, b, label) => { assert.deepEqual(a, b, label); n++ }
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const inDays = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// ── the rule
for (const shown of ['Near Harvest', 'Late']) eq(readyToHarvest({ status: 'Planted', display_status: shown }), true, `${shown} is ready`)
eq(readyToHarvest({ status: 'Near Harvest', display_status: 'Planted' }), false, 'the badge decides, not the saved status')
eq(readyToHarvest({ status: 'Stocked', expected_harvest_date: inDays(8) }), false, 'eight days away: not ready')
eq(readyToHarvest({ status: 'Stocked', expected_harvest_date: inDays(7) }), true, 'a week away: ready')
eq(readyToHarvest({ status: 'Planted', expected_harvest_date: inDays(-30) }), true, 'past the date: ready')
eq([readyToHarvest({ status: 'Harvested' }), readyToHarvest({ status: 'Total Loss' }), readyToHarvest(null)], [false, false, false], 'ended or missing: not a question')
eq([forceHarvestOff({ status: 'Planted', display_status: 'Late' }), forceHarvestOff({ status: 'Planted', display_status: 'Planted' })], [READY_REASON, ''], 'the reason')

// ── a farmer's crop details
const force = (rec) => detailActions(rec, { force: true }).find((a) => a.key === 'force')
eq(force({ status: 'Planted', display_status: 'Late' }).off, READY_REASON, 'the button stays, off, with its reason')
eq(force({ status: 'Planted', display_status: 'Planted' }).off, '', 'a young crop: on')

// ── the crops offered in the window: never a ready one, even when an earlier harvested date is typed
const crop = (id, days) => ({ id, status: 'Planted', display_status: days > 7 ? 'Planted' : 'Near Harvest', date_planted: inDays(days - 100), expected_harvest_date: inDays(days), date_planted_is_estimated: false })
const { offered, skipped } = splitCrops([crop(1, 40), crop(2, 3)], inDays(-20))
eq(offered.map((o) => o.record.id), [1], 'only the crop that is not ready')
eq(skipped.map((s) => s.record.id), [2], 'the ready one is left out')

// ── a parcel's menu
const item = (parcel) => parcelMenu(parcel).find((m) => m.key === 'force-harvest')
eq(item({ crop_count: 2, forceable_count: 1 }).disabled, false, 'a crop of the parcel can be force harvested')
eq(item({ crop_count: 2, forceable_count: 0 }).disabled, true, 'none can')
ok(/ready to harvest or already harvested/.test(item({ crop_count: 2, forceable_count: 0 }).reason), 'and it says why')

// ── every screen that offers it
for (const file of ['pages/Monitoring/CropMonitoringPage.jsx', 'pages/FisheriesRecords/FisheriesRecordsPage.jsx', 'pages/Account/CycleDetailsWindow.jsx', 'pages/Monitoring/cropDetails.js']) {
  ok(read(file).includes('forceHarvestOff('), `${file} switches Force Harvest off for a ready record`)
}
console.log(`ok - ${n} assertions`)
