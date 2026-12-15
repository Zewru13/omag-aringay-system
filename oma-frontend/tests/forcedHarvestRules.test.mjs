// The forced harvest rules on the screens: the crop's first harvest day setting, the locked 0 and the estimate limit in Force Harvest, and
// Estimated vs Actual with Factors: Activities in the details windows (crops and ponds).
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const settings = read('src/pages/CropOption/CropOptionPage.jsx')
ok(settings.includes("aria-label=\"First day it can give a harvest\"") && settings.includes('first_harvest_day: form.first_harvest_day === \'\' ? null : form.first_harvest_day'), 'Crop Settings sets the first harvest day (blank sends null)')
ok(/Leave it blank to use half of the growing time/.test(settings), 'and says what blank means')

const modal = read('src/pages/CropInformation/ForceHarvestCropsModal.jsx')
ok(modal.includes('applyLimits(r, date)') && modal.includes('shownRow(record.id)'), 'the rows are shown as the date makes them')
ok(modal.includes('Nothing to harvest yet') && modal.includes('value="0" disabled'), 'a crop that gives nothing yet has its quantity locked at 0')
ok(modal.includes('the estimate for this area'), 'the estimate limit is told beside the quantity')

const crop = read('src/pages/Monitoring/CropForcedHarvestDetails.jsx')
for (const piece of ['Estimated (kg)', 'Actual (kg)', 'Variance', 'Factors: Activities', 'crop-forced-harvest-factors']) ok(crop.includes(piece), `crop details: ${piece}`)
const pond = read('src/pages/FisheriesRecords/ForcedHarvestDetails.jsx')
for (const piece of ['Estimated vs Actual and Factors: Activities', 'forced-harvest-factors', 'forced-harvest-estimated-total', 'forced-harvest-total']) ok(pond.includes(piece), `pond details: ${piece}`)
ok(read('src/pages/FisheriesRecords/ForceHarvestModal.jsx').includes('when harvested this early'), 'the pond form tells the early limit')

console.log(`${n} checks passed`)
