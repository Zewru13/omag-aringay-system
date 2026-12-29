// Staff screens, part 4: Fisheries Management (Aquaculture and Capture Monitoring), Forecasting and Assistance.
import { A, click, clickIncl, wait, rowMenu, SEARCH, FILTERS, PRINT, DOWNLOAD, COLS, ROW1, PAGER, PAGER_ROW, FILTERS_ROW, PRINT_ROW, DOWNLOAD_ROW, SEARCH_ROW, ID } from './common.mjs'

const H = '[class*="rounded-xl"]'
const field = (label, tag = 'label') => ({ text: label, tag, up: 1 })
const lastRowMenu = (item) => `const r=document.querySelector('tbody tr'); const bs=r.querySelectorAll('button'); bs[bs.length-1].click(); ${wait(700)}; ${item ? `const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(item)}); b&&b.click()` : ''}`
const DOTS = { css: 'tbody tr:first-child td:last-child button', nth: 0 }
const ASSIST_TABS = [
  { find: [{ text: 'Current', tag: 'button', exact: true }, { text: 'History', tag: 'button', exact: true }], label: 'Current / History', desc: 'Current lists the assistance that is still scheduled, with the date, time and place to claim it. History lists what has passed and shows as Received. Nobody has to confirm anything. On History, Print Report and Download Report give the list as filtered, and the three dots of a row print or download that one distribution.' },
  { find: { text: 'Import File', tag: 'button' }, label: 'Import File', desc: 'Brings in assistance records from a spreadsheet (xlsx, xls or csv). Download the Excel template, fill it in, choose it, then Preview Import to check it before saving. Undo a recent import reverses a recent import you made by mistake.' },
]

const PICK_FISHERFOLK = `${click('Start Production Cycle')}; ${wait(2000)}; const q=document.querySelector('.modal-content input[placeholder^="Search fisherfolk"]'); if(q){ Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(q,${JSON.stringify(ID.fisherSearch)}); q.dispatchEvent(new Event('input',{bubbles:true})) }; ${wait(2000)}; const pb=document.querySelector('ul[aria-label="Search results"] li button'); if(pb) pb.click(); ${wait(2500)}`

// Fills the species and one pond of 10 m x 20 m with 300 fingerlings, so that the Stocking check shows in the picture.
const FILL_POND = `const put=(label,value)=>{ const el=document.querySelector('.modal-content [aria-label="'+label+'"]'); if(!el) return; const select=el.tagName==='SELECT'; const proto=select?HTMLSelectElement.prototype:HTMLInputElement.prototype; const v=select?([...el.options].find(o=>o.textContent.trim()===value)||{}).value:value; if(v===undefined) return; Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v); el.dispatchEvent(new Event(select?'change':'input',{bubbles:true})) }; put('Species Farmed','Tilapia'); put('Number of Ponds','1'); await new Promise(r=>setTimeout(r,900)); put('Pond 1 length (m)','10'); put('Pond 1 width (m)','20'); put('Pond 1 number of fingerlings','300')`

export const STAFF4 = [
  // ───────────────────────────── Aquaculture Monitoring ─────────────────────────────
  A({ id: 'admin-aquaculture', file: 'admin/aquaculture.png', url: '/fisheries-monitoring?tab=stocking', width: 2000, height: 1200, js: "document.querySelector('tbody tr').click()", after: 2500, title: 'Fisheries Management > Aquaculture Monitoring', purpose: 'Follows every production cycle of ponds and cages, from stocking to harvest.',
    callouts: [
      SEARCH_ROW('a cycle by fisherfolk name, RSBSA number, species or barangay'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: pond or cage name, status, species, PCIC insurance, season, year and the Stocked From / To dates. A filter works as soon as you pick it. A new cycle is started in Aquaculture Records.' },
      { find: COLS, label: 'Columns', desc: 'Ownership (Tenant, Lease or Owner), species, fisherfolk, culture type (pond or cage), cycle number, date stocked, expected harvest, organization, pond location, status (a small red alert icon beside it means a disaster was recorded on the cycle) and Actions. The estimated and actual harvest of each pond or cage are in the row that opens when you click it.' },
      { find: { text: 'PRODUCTION UNIT', tag: 'th' }, label: 'Ponds or cages', desc: 'Click a row to open its ponds or cages: the unit, its fingerlings, dimensions, area, estimated and actual harvest and the date harvested. The PCIC insurance of each pond or cage is shown in Aquaculture Records and Cycle Details, and changed in the cycle\'s Edit form.' },
      { find: { css: 'tbody tr:first-child td:last-child button', nth: 0 }, label: 'Harvest / Actions', desc: 'The harvest button of a row is grayed out until at least half of the expected time has passed. The three dots next to it open the menu of the cycle.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-aquaculture-filters', file: 'admin/aquaculture-filters.png', url: '/fisheries-monitoring?tab=stocking', js: click('Filters'), after: 1200, title: 'Aquaculture Monitoring filters', purpose: 'Narrow the cycles.',
    callouts: [
      { find: { css: 'input[type=search]', nth: 1 }, label: 'Pond or cage name', desc: 'Type part of the pond or cage name.' },
      { find: { css: 'select', nth: 0 }, label: 'Status', desc: 'Stocked, Near Harvest, Late, Harvested, Total Loss or All Status.' },
      { find: { css: 'select', nth: 1 }, label: 'Species', desc: 'Only one species (bangus, tilapia, dalag, hito, shrimp and so on).' },
      { find: { css: 'select', nth: 2 }, label: 'PCIC insured', desc: 'Only insured cycles, or only cycles without insurance.' },
      { find: { css: 'select', nth: 3 }, label: 'Season', desc: 'Dry Season or Wet Season.' },
      { find: { css: 'select', nth: 4 }, label: 'Year', desc: 'The year the cycle was stocked.' },
      { find: [{ text: 'Stocked From', tag: 'label' }, { text: 'Stocked To', tag: 'label' }], label: 'Stocked From / To', desc: 'The first and last date stocked. Either can be left empty.' },
    ] }),
  A({ id: 'admin-aquaculture-menu', file: 'admin/aquaculture-menu.png', url: '/fisheries-monitoring?tab=stocking', width: 2000, js: lastRowMenu(), after: 800, title: 'The menu of a production cycle', purpose: 'The actions of one cycle.',
    callouts: [
      { find: { text: 'View Details', tag: 'button' }, label: 'View Details', desc: 'Shows the cycle\'s details: fisherfolk, species, dates, ponds, fingerlings, estimated and actual harvest.' },
      { find: { text: 'Edit', tag: 'button', exact: true }, label: 'Edit', desc: 'Opens the Start Production Cycle form filled in with the cycle: change the organization, culture phase, species (until anything is recorded for the cycle), water source, fingerling source, pond location, the stocking and target harvest dates, ownership, and the survival rate, body weight and seed cost. The fisherfolk and the ponds or cages are shown, not edited (PCIC insurance is changed per pond or cage).' },
      { find: { text: 'Log Activity', tag: 'button' }, label: 'Log Activity', desc: 'Logs a Feeding Log or a Health Log for the cycle: choose which one, then fill in the table. The logs are listed with the cycle afterwards.' },
      { find: { text: 'Report Disaster', tag: 'button' }, label: 'Report Disaster', desc: 'Reports a disaster on this cycle\'s ponds or cages, in the fisheries Log Disaster window.' },
      { find: { text: 'Print Report', tag: 'button' }, label: 'Print Report', desc: 'Prints a report of this one cycle: its details and its ponds or cages. Feeding and health logs are not in it.' },
      { find: { text: 'Force Harvest', tag: 'button' }, label: 'Force Harvest', desc: 'Harvests the cycle before it is ready, for a reason such as an upcoming typhoon.' },
    ] }),
  A({ id: 'admin-aquaculture-records', file: 'admin/aquaculture-records.png', url: '/aquaculture-records', height: 1000, title: 'Fisheries Management > Aquaculture Records', purpose: 'Every production cycle on record, and where a new one is started.',
    callouts: [
      SEARCH_ROW('a cycle by fisherfolk name, RSBSA number, species or barangay'),
      FILTERS_ROW,
      { find: { text: 'Start Production Cycle', tag: 'button' }, label: 'Start Production Cycle', desc: 'Opens the form for a new cycle (next picture).' },
      { find: COLS, label: 'Columns', desc: 'Ownership, cycle, species, fisherfolk, barangay, where the pond or cage is, culture type, organization, date stocked and whether it has PCIC insurance. Follow a cycle and record its harvest in Aquaculture Monitoring.' },
    ] }),
  A({ id: 'admin-start-cycle', file: 'admin/start-cycle.png', url: '/aquaculture-records', js: `{ ${PICK_FISHERFOLK} } ${wait(1200)}; { ${FILL_POND} }`, after: 3000, height: 2300, title: 'Start Production Cycle form', purpose: 'Starts a new production cycle for a fisherfolk.',
    callouts: [
      { find: { text: 'Fisherfolk', tag: 'th', in: '.modal-content' }, label: 'Fisherfolk', desc: 'Required. The window opens with a search box: type a name or registration number and choose the fisherfolk (Aquaculture type). + Add Another Fisherfolk starts the same cycle for several fisherfolk: each one gets a cycle of their own and is filled in in turn.' },
      { find: { text: 'Organization', tag: 'th', in: '.modal-content' }, label: 'Organization', desc: 'Optional. The organization the production counts for, if the fisherfolk belongs to one.' },
      { find: { text: 'Culture Phase', tag: 'th', in: '.modal-content' }, label: 'Culture Phase', desc: 'Required: Nursery, Stocking, Grow-out and the other phases.' },
      { find: [{ text: 'Species Farmed', tag: 'th', in: '.modal-content' }, { text: 'Culture System', tag: 'th', in: '.modal-content' }], label: 'Species and Culture System', desc: 'Required. The species (the list is in Fisheries Settings) and Fishpond or Fishcage. A species that is not in the list can be added without leaving the form: choose + Add Species at the end of the list, fill in its name, category, culture environment, culture duration, survival rate and average body weight, and press Save Species (next pictures). It is saved to Fisheries Settings and selected here.' },
      { find: [{ text: 'Water Source', tag: 'th', in: '.modal-content' }, { text: 'Fingerling Source', tag: 'th', in: '.modal-content' }], label: 'Water and fingerling source', desc: 'Required. River, spring, rain-fed, deep well or other; and where the fingerlings came from (BFAR, own production, private hatchery... from Fisheries Settings). A source that is not in the list is added with + Add Fingerling Source at the end of the list: type its name and press Save Fingerling Source. It is saved to Fisheries Settings and selected here.' },
      { find: [{ text: 'Pond Location', tag: 'th', in: '.modal-content' }, { text: 'Ownership', tag: 'th', in: '.modal-content' }], label: 'Pond location and ownership', desc: 'Required. The barangay of the pond or cage, and whether it is Tenant, Lease or Owner.' },
      { find: [{ text: 'Stocking Date', tag: 'th', in: '.modal-content' }, { text: 'Season', tag: 'th', in: '.modal-content' }, { text: 'Target Harvest Date', tag: 'th', in: '.modal-content' }], label: 'Stocking date, season, target harvest', desc: 'Required. The day the fingerlings were stocked; the season is detected from it; and the date the harvest is planned. The harvest button opens once half of this time has passed.' },
      { find: { text: 'Number of Ponds', tag: 'th', in: '.modal-content' }, label: 'Number of Ponds', desc: 'Required. How many ponds or cages are in this cycle. A line for each opens below, to give its size and fingerlings. PCIC Insured, beside it, is for the whole cycle: tick it and upload the photo of the insurance form.' },
      { find: { text: 'Average Fingerling Weight', tag: 'th', in: '.modal-content' }, label: 'Average Fingerling Weight (g)', desc: 'Optional. When it is given and the Feeding Guide has a percent-of-body-weight rule for that weight, the Feeding Log can work from the fish weight.' },
      { find: { text: 'Stocking check', tag: 'h4' }, label: 'Stocking check', desc: 'Compares the fingerlings of each pond or cage with the Stocking References and shows the most it may hold. More than that is refused. A cage needs its depth.' },
      { find: { text: 'Start Cycle', tag: 'button' }, label: 'Start Cycle', desc: 'Saves the production cycle with its ponds.' },
    ] }),
  A({ id: 'admin-cycle-details', file: 'admin/cycle-details.png', url: '/fisheries-monitoring?tab=stocking', js: `document.querySelector('tbody tr').click(); ${wait(2500)}; ${clickIncl('Log Activity')}; ${wait(600)}; const o=[...document.querySelectorAll('[role=menuitem]')].find(x=>/Feeding Log/.test(x.textContent)); if(o) o.click()`, after: 2500, height: 1000, title: 'Log Activity: Feeding Log', purpose: 'The Feeding Log of one cycle, with a row for each pond or cage.',
    callouts: [
      { find: { text: 'Date *', tag: 'th' }, label: 'Date', desc: 'Required. The day of the feeding; it starts as today and can be changed.' },
      { find: { css: '[data-testid="feed-type-select"]' }, label: 'Feed Type', desc: 'Required. Each feed shows how many days it lasts, as set in Fisheries Settings > Feed Types, for example Grower Feed (60 days). The system counts the days from the cycle\'s Stocking Date to the Date above and suggests the feed for that age as soon as the form opens; the line under the box says how old the cycle is. A feed stage that is already over is marked completed and cannot be chosen; the stage the cycle is in and the later ones can, and so can the feeds with no feeding order (Natural Pond Food, Others). Change the Date and the suggestion follows. Hito keeps its own rule. An Admin also finds + Add Feed Type at the end of the list, to add a feed that is not there (next picture); a Focal Person does not.' },
      { find: { text: 'Notes', tag: 'th' }, label: 'Notes', desc: 'Optional. Anything worth remembering about this feeding.' },
      { find: { css: '[data-testid="feeding-recommendation"]' }, label: 'Recommended feed', desc: 'For each pond or cage: the stocked fish, the growth stage, the rate and the daily feed, from Fisheries Settings > Feeding Guide. It names what is missing when nothing applies. The rates in this picture are samples.' },
      { find: { text: 'Feed Quantity', tag: 'th' }, label: 'Feed Quantity (kg)', desc: 'Required for at least one pond or cage: the feed given to each one, in kg. When there is a recommendation each box is filled with what is left of the day\'s feed; you may lower it, never raise it above that. The total adds up below.' },
      { find: { text: 'Save', tag: 'button', exact: true }, label: 'Save', desc: 'Adds the feeding log to the cycle and its ponds or cages. A Health Log is entered the same way from Log Activity, with a row to tick for each pond or cage.' },
    ] }),

  A({ id: 'admin-add-species-option', file: 'admin/add-species-option.png', url: '/aquaculture-records', js: `${PICK_FISHERFOLK}; const s=document.querySelector('select[aria-label="Species Farmed"]'); if(s){ const o=[...s.options].find(x=>/Add Species/.test(x.textContent)); if(o){ Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value); s.dispatchEvent(new Event('change',{bubbles:true})) } }`, after: 2000, height: 1300, title: 'Start Production Cycle: + Add Species', purpose: 'Adds a species that is not in the list, without leaving the form.',
    callouts: [
      { find: { text: 'Species Name', tag: 'th', in: '#add-species-form' }, label: 'Species Name', desc: 'Required. The name of the new species. A name that is already in the list (whatever its capitals or extra spaces) is refused: pick it from the list instead.' },
      { find: [{ text: 'Category', tag: 'th', in: '#add-species-form' }, { text: 'Culture Environment', tag: 'th', in: '#add-species-form' }], label: 'Category and Culture Environment', desc: 'Required. The category (from Fisheries Settings > Categories) and the environment the species is cultured in.' },
      { find: [{ text: 'Culture Duration (Days)', tag: 'th', in: '#add-species-form' }, { text: 'Default Survival Rate (%)', tag: 'th', in: '#add-species-form' }, { text: 'Default Avg Body Weight (kg)', tag: 'th', in: '#add-species-form' }], label: 'Culture and harvest', desc: 'Required. The days the species normally takes to mature (they set the target harvest date), its survival rate in percent and its average weight in kg (used to estimate the harvest).' },
      { find: { text: 'Save Species', tag: 'button' }, label: 'Save Species', desc: 'Saves the species to Fisheries Settings > Species for everyone and selects it in the cycle you were filling in. Only an Admin or a Focal Person sees + Add Species.' },
    ] }),
  A({ id: 'admin-add-source-option', file: 'admin/add-source-option.png', url: '/aquaculture-records', js: `${PICK_FISHERFOLK}; const s=document.querySelector('select[aria-label="Fingerling Source"]'); if(s){ const o=[...s.options].find(x=>/Add Fingerling Source/.test(x.textContent)); if(o){ Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value); s.dispatchEvent(new Event('change',{bubbles:true})) } }`, after: 2000, height: 1000, title: 'Start Production Cycle: + Add Fingerling Source', purpose: 'Adds a fingerling source that is not in the list, without leaving the form.',
    callouts: [
      { find: { text: 'Source Name', tag: 'th', in: '#add-fingerling-source-form' }, label: 'Source Name', desc: 'Required. Where the fingerlings came from, for example a hatchery. A name that is already in the list is refused: pick it from the list instead.' },
      { find: { text: 'Save Fingerling Source', tag: 'button' }, label: 'Save Fingerling Source', desc: 'Saves the source to Fisheries Settings > Fingerling Sources for everyone and selects it in the cycle you were filling in.' },
    ] }),

  A({ id: 'admin-add-feed-type-option', file: 'admin/add-feed-type-option.png', url: '/fisheries-monitoring?tab=stocking', js: `document.querySelector('tbody tr').click(); ${wait(2500)}; ${clickIncl('Log Activity')}; ${wait(600)}; const o=[...document.querySelectorAll('[role=menuitem]')].find(x=>/Feeding Log/.test(x.textContent)); if(o) o.click(); ${wait(2500)}; const s=document.querySelector('[data-testid="feed-type-select"]'); if(s){ Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'__add_feed_type__'); s.dispatchEvent(new Event('change',{bubbles:true})) }`, after: 2000, height: 1100, title: 'Feeding Log: + Add Feed Type', purpose: 'Adds a feed that is not in the list, without leaving the Feeding Log. Only an Admin sees it.',
    callouts: [
      { find: { text: 'Feed Type Name', tag: 'th', in: '#add-feed-type-form' }, label: 'Feed Type Name', desc: 'Required. The name of the new feed. A name that is already in the list (whatever its capitals, spaces or punctuation) is refused: pick it from the list instead.' },
      { find: { text: 'Growth Stage', tag: 'th', in: '#add-feed-type-form' }, label: 'Growth Stage', desc: 'Optional. The growth stage the feed is recommended for, from the same list as Fisheries Settings. Any stage means it suits all of them.' },
      { find: [{ text: 'Feeding Order', tag: 'th', in: '#add-feed-type-form' }, { text: 'Duration (Days)', tag: 'th', in: '#add-feed-type-form' }], label: 'Feeding Order and Duration', desc: 'Give both, or leave both blank. 1 is used first, then 2, and so on; no two feeds share a number. The duration is the days a cycle is fed this feed, counted from the end of the stage before it. Both blank makes a feed that can be used at any age and is never completed.' },
      { find: { text: 'Save Feed Type', tag: 'button' }, label: 'Save Feed Type', desc: 'Saves the feed to Fisheries Settings > Feed Types, adds it to the Feed Type box and selects it. What is already typed in the Feeding Log stays as it was, and the feed is in every later Feeding Log.' },
    ] }),

  // ───────────────────────────── Capture Monitoring ─────────────────────────────
  A({ id: 'admin-capture', file: 'admin/capture.png', url: '/fisheries-monitoring?tab=capture', title: 'Fisheries Management > Capture Monitoring', purpose: 'Fishing trips and what was caught, for capture fisherfolk.',
    callouts: [
      { ...FILTERS_ROW, desc: 'Opens the filter row: barangay, fisherfolk type, fishing ground, gear and the Trip From / To dates.' },
      PRINT_ROW, DOWNLOAD_ROW,
      { find: { text: 'Total Catch', tag: 'p, span, div', up: 2 }, label: 'Totals', desc: 'Total catch in kg and the number of trips, the estimated market value, and how many different fisherfolk went fishing, for the trips listed (the filters apply).' },
      { find: { text: 'Historical Timeline', tag: 'button' }, label: 'Historical Timeline', desc: 'A table of the catch season by season and year by year (next picture).' },
      { find: { text: 'Log Catch', tag: 'button' }, label: 'Log Catch', desc: 'Records one fishing trip and its catch (picture after next).' },
      { find: COLS, label: 'Columns', desc: 'Fisherfolk, type, trip date, fishing ground, gear, catch in kg, the top species, hours at sea and Actions.' },
      { find: DOTS, label: 'Actions menu', desc: 'View Details shows the trip; Edit changes it.' },
    ] }),
  A({ id: 'admin-capture-log', file: 'admin/capture-log.png', url: '/fisheries-monitoring?tab=capture', js: click('Log Catch'), after: 2500, height: 1100, title: 'Log Fishing Trip / Catch form', purpose: 'Records one fishing trip.',
    callouts: [
      { find: { text: 'Fisherfolk', tag: 'th', in: '.modal-content' }, label: 'Fisherfolk', desc: 'Required. Search by name or RSBSA number: only Capture or Inland Fishery fisherfolk are listed.' },
      { find: [{ text: 'Trip Date', tag: 'th', in: '.modal-content' }, { text: 'Return Date', tag: 'th', in: '.modal-content' }], label: 'Trip Date and Return Date', desc: 'The trip date is required; the return date is optional. The hours at sea come from them.' },
      { find: [{ text: 'Fishing Ground', tag: 'th', in: '.modal-content' }, { text: 'Gear Used', tag: 'th', in: '.modal-content' }], label: 'Fishing Ground and Gear Used', desc: 'Required. Choose from the lists (the gear list is in Fisheries Settings > Fishing Gear).' },
      { find: [{ text: 'Species Name', tag: 'th', in: '.modal-content' }, { text: 'Volume', tag: 'th', in: '.modal-content' }, { text: 'Notes', tag: 'th', in: '.modal-content' }], label: 'Catch lines', desc: 'One line per species: choose the species, then the volume in kg and optional notes. Add Species adds another line.' },
      { find: { text: 'Add Species', tag: 'button', exact: true }, label: 'Add Species', desc: 'Adds another species line. The remove button of a line deletes it.' },
      { find: { text: 'Remarks', tag: 'th', in: '.modal-content' }, label: 'Remarks', desc: 'Optional notes about the trip.' },
      { find: { text: 'Save Log', tag: 'button' }, label: 'Save Log', desc: 'Saves the trip and its catch.' },
    ] }),
  A({ id: 'admin-capture-timeline', file: 'admin/capture-timeline.png', url: '/fisheries-monitoring?tab=capture', js: click('Historical Timeline'), after: 2500, title: 'Fisheries Historical Timeline', purpose: 'The catch season by season.',
    callouts: [
      { find: { text: 'Barangay', tag: 'th', in: '.modal-content' }, label: 'Barangay', desc: 'Only one barangay, or All Barangays.' },
      { find: { text: 'Fisherfolk Type', tag: 'th', in: '.modal-content' }, label: 'Fisherfolk Type', desc: 'All Types, Capture or Aquaculture.' },
      { find: { css: 'table', last: true }, label: 'Timeline table', desc: 'For each season and year: the total catch in kg, the number of trips and how many fisherfolk were active.' },
    ] }),

  // ───────────────────────────── Forecasting ─────────────────────────────
  A({ id: 'admin-crop-forecast', file: 'admin/crop-forecast.png', url: '/forecasting', js: clickIncl('Filters'), after: 1000, height: 1300, title: 'Forecasting > Crop Forecasting', purpose: 'The harvest expected from the crops that are planted.',
    callouts: [
      { find: [{ text: 'Forecast', tag: 'button', exact: true }, { text: 'Yield analysis', tag: 'button' }], label: 'Forecast / Yield analysis', desc: 'Forecast looks ahead at the crops that are planted. Yield analysis looks back, comparing the estimate with the actual harvest (next pictures).' },
      SEARCH_ROW('a crop by farmer, RSBSA number, crop or organization'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: crop, barangay, group by, status and the date planted.' },
      { find: { text: 'Group by', tag: 'select' }, label: 'Group by', desc: 'Group by: none lists each crop. Group by farmer groups them under each farmer: a row shows the farmer\'s RSBSA No., Barangay and Contact No., how many records there are, how many are harvested and the average variance.' },
      { find: COLS, label: 'Columns', desc: 'Crop, farmer, area planted, the estimated yield in kg (area times the crop\'s yield per hectare), the expected harvest date, the status and Details.' },
      { find: { text: 'View', tag: 'button', exact: true, nth: 0 }, label: 'View', desc: 'Opens the forecast details of the crop, with a box for your remarks and notes.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-forecast-details', file: 'admin/forecast-details.png', url: '/forecasting', js: "const b=[...document.querySelectorAll('table button')].find(x=>x.textContent.trim()==='View'); b&&b.click()", after: 2500, height: 1000, title: 'Forecast Details window', purpose: 'The forecast of one crop.',
    callouts: [
      { find: { text: 'Forecast Details', tag: 'h2' }, label: 'Forecast details', desc: 'The crop, farmer, parcel, area, date planted, expected harvest date and the estimated yield, with how the estimate was worked out.' },
      { find: { text: 'Remarks', tag: 'label', up: 1 }, label: 'Remarks & notes', desc: 'Write observations about the forecast, for example why a harvest may be lower.' },
      { find: { text: 'Save remarks', tag: 'button' }, label: 'Save remarks', desc: 'Saves the note on the forecast.' },
    ] }),
  A({ id: 'admin-yield-analysis', file: 'admin/yield-analysis.png', url: '/forecasting', js: `{ ${click('Yield analysis')} }; ${wait(2500)}; { ${clickIncl('Filters')} }`, after: 1200, height: 1300, title: 'Crop Forecasting > Yield analysis', purpose: 'How the actual harvest compared with the estimate.',
    callouts: [
      { find: { text: 'Yield analysis', tag: 'button' }, label: 'Yield analysis', desc: 'Compares the estimate made at planting with the actual harvest.' },
      SEARCH_ROW('by crop, farmer or barangay'),
      FILTERS_ROW,
      { find: { text: 'Preview PDF', tag: 'button' }, label: 'Preview PDF', desc: 'Shows the analysis as a PDF to read, print or save.' },
      { find: { text: 'Download Excel', tag: 'button' }, label: 'Download Excel', desc: 'Saves the analysis as an Excel file.' },
      { find: { text: 'Group by', tag: 'select' }, label: 'Group by', desc: 'Group by: none lists each harvested crop. Group by farmer adds up the same figures under each farmer. Date Planted From and To keep only the crops planted in that period.' },
      { find: COLS, label: 'Columns', desc: 'Crop, farmer, barangay, estimated and actual yield (kg), the variance (how far the actual is above or below the estimate), the activities recorded and the possible factors (such as disasters) that may explain the difference.' },
    ] }),
  A({ id: 'admin-fisheries-forecast', file: 'admin/fisheries-forecast.png', url: '/fisheries-forecasting', js: clickIncl('Filters'), after: 1000, height: 1300, title: 'Forecasting > Fisheries Forecasting', purpose: 'The harvest expected from the production cycles.',
    callouts: [
      { find: [{ text: 'Forecast', tag: 'button', exact: true }, { text: 'Yield analysis', tag: 'button' }], label: 'Forecast / Yield analysis', desc: 'Forecast looks ahead at the cycles; Yield analysis compares the estimate with the actual harvest.' },
      SEARCH_ROW('a cycle by fisherfolk, species or barangay'),
      FILTERS_ROW,
      { find: { text: 'Group by', tag: 'select' }, label: 'Group by', desc: 'Group by: none lists each cycle; Group by fisherfolk groups them under each fisherfolk: a row shows their RSBSA No., Barangay and Contact No., how many records there are, how many are harvested and the average variance. Status and Date Stocked From and To narrow the list.' },
      { find: COLS, label: 'Columns', desc: 'Species, fisherfolk, culture type, date stocked, fingerlings, the estimated harvest yield (kg), the actual harvest, the estimated and actual harvest dates and the status.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),

  // ───────────────────────────── Assistance ─────────────────────────────
  A({ id: 'admin-crop-assistance', file: 'admin/crop-assistance.png', url: '/crop-assistance', title: 'Assistance > Crop Assistance', purpose: 'Help given to farmers and farmers organizations. Fisheries Assistance works the same way.',
    callouts: [
      ...ASSIST_TABS,
      { find: { text: 'Distribute to Organizations', tag: 'button' }, label: 'Distribute to Organizations', desc: 'Gives one assistance to the members of the organizations you tick (next pictures).' },
      { find: { text: 'Distribute Farmer Assistance', tag: 'button' }, label: 'Distribute Farmer Assistance', desc: 'Gives one assistance to the individual farmers you tick.' },
      { find: FILTERS, label: 'Filters', desc: 'Opens the filter row: barangay and year.' },
      { find: COLS, label: 'Columns', desc: 'The date, time and place, who it was given to (the organization, or the names of the farmers when it went to selected people), assistance type, source agency, quantity and status.' },
      { find: ROW1, label: 'A distribution row', desc: 'Click a row to drop down the members who benefited, with their barangay and status.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-assistance-history', file: 'admin/assistance-history.png', url: '/crop-assistance', js: click('History'), after: 2500, height: 1250, title: 'Assistance History', purpose: 'The assistance that was received, with a report you can print or download.',
    callouts: [
      ...ASSIST_TABS,
      { find: PRINT, label: 'Print Report', desc: 'Opens the History list as a report with the signature lines, ready to print. It follows the filters.' },
      { find: DOWNLOAD, label: 'Download Report', desc: 'Saves the same report as a PDF file.' },
      { find: COLS, label: 'Columns', desc: 'The date, time and place, who it was given to, assistance type, source agency, quantity and status.' },
      { find: { css: 'tbody tr:first-child td:last-child button', nth: 0 }, label: 'Row menu', desc: 'The three dots of a distribution: Print Report and Download Report give a report of that one distribution, with the people who received it.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-assistance-members', file: 'admin/assistance-members.png', url: '/crop-assistance', js: "const r=document.querySelector('tbody tr'); r&&r.click()", after: 2000, title: 'The members of a distribution', purpose: 'Who received it, and what you can do for each.',
    callouts: [
      { find: { text: 'NAME', tag: 'th' }, label: 'Member columns', desc: 'Each member who benefited, with the barangay and the status of that person\'s own record.' },
      { find: { css: 'tbody td:last-child button', last: true }, label: 'Actions menu', desc: 'View shows the record. Edit corrects it. Remove (not claimed) takes off a person who did not claim it: the entry is kept for audit but leaves the list and the reports.' },
    ] }),
  A({ id: 'admin-assistance-filters', file: 'admin/assistance-filters.png', url: '/crop-assistance', js: click('Filters'), after: 1200, title: 'Assistance filters', purpose: 'Narrow the distributions.',
    callouts: [
      { find: { css: 'select', nth: 0 }, label: 'Barangay', desc: 'Only the distributions to people of one barangay.' },
      { find: { css: 'select', nth: 1 }, label: 'Year', desc: 'The year the assistance was given.' },
    ] }),
  A({ id: 'admin-assistance-import', file: 'admin/assistance-import.png', url: '/crop-assistance', js: click('Import File'), after: 2000, title: 'Import Crop Assistance window', purpose: 'Brings in assistance records from a spreadsheet.',
    callouts: [
      { find: { text: 'Download the Excel template', tag: 'button' }, label: 'Download the Excel template', desc: 'The file with the columns to fill in.' },
      { find: { text: 'Click to choose', tag: 'label, span, div', up: 1 }, label: 'Choose a file', desc: 'Choose the filled-in .xlsx, .xls or .csv file.' },
      { find: { text: 'Undo a recent import', tag: 'button' }, label: 'Undo a recent import', desc: 'Lists your recent imports and reverses the one you pick, if you imported the wrong file.' },
      { find: { text: 'Preview Import', tag: 'button' }, label: 'Preview Import', desc: 'Reads the file and shows what would be saved, with any row that has a problem, before anything is saved.' },
    ] }),
  A({ id: 'admin-distribute', file: 'admin/distribute.png', url: '/crop-assistance', js: click('Distribute to Organizations'), after: 2500, height: 1300, title: 'Distribute to Organizations window', purpose: 'Gives one or more assistance to the members of several organizations.',
    callouts: [
      { find: { text: 'Assistance Type', tag: 'th', in: '.modal-content', up: 1, last: true }, label: 'Assistance Type', desc: 'Required. Fertilizer, Seeds, Equipment, Cash Assistance, Training or Other (the list is in Assistance Settings). Choose Other to type a new type; it is added to the list when the distribution is saved. The box for the kind of equipment, seed, fertilizer or training ends with Other too. The fields below change with the type: cash asks for an amount, training for the days.' },
      { find: { text: 'Source Agency', tag: 'th', in: '.modal-content', up: 1 }, label: 'Source Agency', desc: 'Required. The agencies that provided it (you can choose several). Choose Others to type an agency that is not in the list.' },
      { find: { text: 'Quantity per Recipient', tag: 'th', in: '.modal-content', up: 1 }, label: 'Quantity per Recipient', desc: 'Required. The quantity each recipient gets, and its unit. The units offered depend on the assistance type (Seeds offers kg, sack, bag and bundle, for example); an Admin sets them in Assistance Settings.' },
      { find: { text: 'Add Another Assistance', tag: 'button' }, label: 'Add Another Assistance', desc: 'Gives a second (up to five) assistance to the same organizations in one step. Each assistance has its own type, quantity and source agency; the date, time, place and description are shared. The same type cannot be chosen twice. Remove Assistance takes one away again.' },
      { find: [{ text: 'Distribution Date', tag: 'th', in: '.modal-content', up: 1 }, { text: 'Distribution Place', tag: 'th', in: '.modal-content', up: 1 }], label: 'Date, time and place', desc: 'All required. When and where it can be claimed. The place is a dropdown of the Distribution Places in Assistance Settings; choose Other to type a new one, which joins the list when the distribution is saved. People with an account are told right away. It shows Scheduled until that date and time, then Received.' },
      { find: { text: 'Description', tag: 'th', in: '.modal-content', up: 1 }, label: 'Description', desc: 'Optional notes about the assistance.' },
      { find: { css: 'input[type=search]', last: true }, label: 'Search organizations', desc: 'Find an organization by name.' },
      { find: { css: 'table input[type=checkbox]', nth: 0 }, label: 'Tick boxes', desc: 'Tick each organization to give it the assistance, or the top box to tick every organization on the page. Your ticks are kept across pages. The table shows the barangay and the number of members.' },
      { find: { text: 'Review Distribution', tag: 'button' }, label: 'Review Distribution', desc: 'Checks with the server what would happen and saves nothing: it shows who would be blocked (a person who got the same type from another organization in the last 30 days), lets you untick people, then Confirm and Distribute saves it. The result has Print Report.' },
    ] }),
  A({ id: 'admin-distribute-farmers', file: 'admin/distribute-farmers.png', url: '/crop-assistance', js: click('Distribute Farmer Assistance'), after: 2500, height: 1300, title: 'Distribute Farmer Assistance window', purpose: 'Gives one or more assistance to the individual farmers you choose.',
    callouts: [
      { find: { text: 'Assistance Type', tag: 'th', up: 1, last: true }, label: 'Same details', desc: 'Assistance type, source agency, quantity and unit, the distribution date, time and place, and the description: exactly as in Distribute to Organizations, including Add Another Assistance to give more than one in a single step.' },
      { find: { css: 'input[type=search]', last: true }, label: 'Search farmers', desc: 'Find a farmer by name or RSBSA number.' },
      { find: { css: 'table input[type=checkbox]', nth: 0 }, label: 'Tick boxes', desc: 'Tick each farmer to receive it, or the top box for every farmer on the page. The table shows name, RSBSA number and barangay.' },
      { find: { text: 'Review Distribution', tag: 'button' }, label: 'Review Distribution', desc: 'Shows the check of who is allowed before anything is saved.' },
    ] }),
  A({ id: 'admin-fisheries-assistance', file: 'admin/fisheries-assistance.png', url: '/fisheries-assistance', title: 'Assistance > Fisheries Assistance', purpose: 'The same page for fisherfolk and fisherfolk organizations.',
    callouts: [
      ...ASSIST_TABS,
      { find: { text: 'Distribute to Organizations', tag: 'button' }, label: 'Distribute to Organizations', desc: 'Gives one assistance to the members of the fisherfolk organizations you tick.' },
      { find: { text: 'Distribute Fisherfolk Assistance', tag: 'button' }, label: 'Distribute Fisherfolk Assistance', desc: 'Gives one assistance to the individual fisherfolk you tick.' },
      SEARCH_ROW('a fisherfolk by name or RSBSA number'),
      FILTERS_ROW,
    ] }),
]
