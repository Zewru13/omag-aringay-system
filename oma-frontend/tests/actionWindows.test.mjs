// The form windows of a parcel's and a crop's actions are one size, and Add Crops is a floating table form (not a page).
import assert from 'node:assert/strict'
import fs from 'node:fs'

let n = 0
const ok = (cond, label) => { assert.ok(cond, label); n++ }
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const { ACTION_WINDOW } = await import(new URL('../src/components/UI/modalSizes.js', import.meta.url).href)
ok(/^max-w-\[\d+rem\]$/.test(ACTION_WINDOW), 'one shared width')

// ── every form window of the parcel and crop actions opens at it
const windows = {
  'src/pages/CropInformation/AddCropsWindow.jsx': 1,           // Add Crops
  'src/pages/Farmers/EditParcelModal.jsx': 1,                  // Edit Parcel (inside View Parcel)
  'src/pages/Monitoring/LogActivityManyCropsModal.jsx': 1,     // Log Activity
  'src/pages/Monitoring/MultiCropDisaster.jsx': 2,             // Report Disaster: choose the crops, then the details
  'src/pages/CropInformation/ForceHarvestCropsModal.jsx': 1,   // Force Harvest
  'src/pages/CropInformation/CropInformationPage.jsx': 2,      // Edit Crop and Remarks
}
for (const [file, count] of Object.entries(windows)) {
  const code = read(file)
  ok(code.includes('modalSizes.js'), `${file} takes the shared width`)
  // the Report Disaster window keeps a narrower width only where it is shown inline in a page
  const uses = (code.match(/maxWidth=\{(inline \? '[^']*' : )?ACTION_WINDOW\}/g) || []).length
  ok(uses >= count, `${file} opens ${count} window(s) at it`)
}
ok(!/maxWidth="max-w-(sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)"/.test(read('src/pages/CropInformation/ForceHarvestCropsModal.jsx')), 'no leftover fixed width in Force Harvest')

// ── Add Crops: opened from the parcel's menu as a window, locked to that parcel; the old page address leads back to Parcel Records
const page = read('src/pages/CropInformation/CropInformationPage.jsx')
ok(page.includes('const addCrops = (parcel) => setAddingCrops(addCropsLockedState(parcel).prefill)'), 'the action opens the window')
ok(/<AddCropsWindow prefill=\{addingCrops\}/.test(page) && /onSaved=\{\(\) => \{ setAddingCrops\(null\); refresh\(\); \}\}/.test(page), 'it closes and reloads the list when saved')
const win = read('src/pages/CropInformation/AddCropsWindow.jsx')
ok(win.includes('<ModalShell') && win.includes('footer={(') && win.includes('form="add-crops-form"') && win.includes('id="add-crops-form"'), 'a window with the Submit button in its footer')
ok(win.includes('<CropRecordsTable'), 'the crop table is the form')
ok(!win.includes('PageLayout') && !win.includes('useNavigate'), 'not a page')
ok(!fs.existsSync(new URL('../src/pages/Monitoring/AddCropMonitoringPage.jsx', import.meta.url)), 'the old page is gone')
const app = read('src/App.jsx')
ok(/path="\/crop-records\/add" element=\{<Navigate to="\/crop-records" replace \/>\}/.test(app), 'the old address opens Parcel Records')

console.log(`${n} checks passed`)
