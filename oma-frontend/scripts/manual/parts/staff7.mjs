// Screens added after part 6: the Feeding Guide and Stocking References of Fisheries Settings, and the pages of an organization account
// about its members' records (records, parcels, monitoring, disaster reports, forecasting and reports).
import { A, O, click, clickIncl, wait, SIDEBAR, SEARCH_ROW, COLS } from './common.mjs'

const H1 = { css: 'main h1' }
const HELPER = { css: 'main h1 + p' }
const TITLE = (desc) => ({ find: [H1, HELPER], label: 'Page heading', desc })
const MENU = { find: SIDEBAR, label: 'Menu', desc: 'The pages of the organization account. The page you are on is highlighted.' }
const SEARCH = (what) => ({ find: { css: 'main input[type=search]' }, label: 'Search box', desc: `Type to narrow the list to ${what}. The words can be in any order.` })
const COLUMNS = (desc) => ({ find: { css: 'main thead' }, label: 'Columns', desc })
const OPEN = (desc) => ({ find: { text: 'Open', tag: 'button', exact: true }, label: 'Open', desc })
const WINDOW_FIELD = (label) => ({ find: { css: `.modal-content [aria-label="${label}"]`, up: 1 }, label })

const FEEDING_TAB = `${click('Feeding Guide')}; ${wait(2000)}`
const STOCKING_TAB = `${clickIncl('Stocking References')}; ${wait(2000)}`

export const STAFF7 = [
  A({ id: 'admin-feeding-guide', file: 'admin/feeding-guide.png', url: '/fisheries-settings', js: FEEDING_TAB, after: 1500, height: 1900, title: 'Admin > Fisheries Settings > Feeding Guide', purpose: 'How much to feed, for each species, culture system and growth stage. The rows in this picture are samples, not recommendations.',
    callouts: [
      { find: { text: 'Feeding Guide', tag: 'button', exact: true }, label: 'Feeding Guide tab', desc: 'Opens the feeding rules. The Feeding Log works out the daily feed from them: stocked fish ÷ 1,000 × the kg per 1,000 fish per day of the growth stage the cycle is in.' },
      { find: { text: 'Setup status', tag: 'h3, h4, p, span, strong, div' }, label: 'Setup status', desc: 'Which species and culture systems still need a rule. A cycle with no rule gets no recommendation and no limit: nothing is assumed.' },
      { find: { css: 'thead', nth: 1 }, label: 'Columns', desc: 'Species, culture system, the method (growth stage, or percent of body weight), the stage, the rate, the feed, how often and at what time, and where the figure comes from.' },
      { find: { css: 'tbody tr:first-child td:last-child button' }, label: 'Row menu', desc: 'Edit and Delete for the row. Changing a rule never changes feeding logs already saved. Add Feeding Guide, below the last row, adds a rule (next picture): enter only figures from BFAR, SEAFDEC or a verified feed maker\'s guide.' },
    ] }),
  A({ id: 'admin-add-feeding-guide', file: 'admin/add-feeding-guide.png', url: '/fisheries-settings', js: `{ ${FEEDING_TAB} } { ${clickIncl('Add Feeding Guide')} }`, after: 2000, height: 1200, title: 'Adding a feeding rule', purpose: 'One rule for one species, culture system and growth stage.',
    callouts: [
      { find: { css: '.modal-content' }, label: 'Feeding rule', desc: 'Choose the species and culture system, the growth stage counted in days or months from stocking, the feed quantity in kg per 1,000 fish per day, the feed type, the feedings a day, the schedule and the source. Leave the end of the stage blank for "from then onward".' },
      { find: { text: 'Save', tag: 'button', exact: true }, label: 'Save', desc: 'Saves the rule. Cycles of that species and system use it from then on.' },
    ] }),
  A({ id: 'admin-stocking-references', file: 'admin/stocking-references.png', url: '/fisheries-settings', js: STOCKING_TAB, after: 1500, height: 1000, title: 'Admin > Fisheries Settings > Stocking References', purpose: 'How many fish a pond or cage may hold.',
    callouts: [
      { find: { text: 'Stocking References', tag: 'button' }, label: 'Stocking References tab', desc: 'Start Production Cycle checks the fingerlings of each pond or cage against these ranges and refuses more than the highest one.' },
      { find: COLS, label: 'Columns', desc: 'Species, culture system, the unit (fish per m² or per hectare for ponds, fish per m³ for cages), the lowest and highest density, and the source.' },
      { find: { css: 'tbody tr:first-child td:last-child button' }, label: 'Row menu', desc: 'Edit and Delete for the row.' },
      { find: { text: 'Add Stocking Reference', tag: 'button' }, label: 'Add Stocking Reference', desc: 'Adds a range for a species and culture system, with the unit and the source.' },
    ] }),

  O({ id: 'org-records', file: 'org/records.png', url: '/member-records', wait: 6000, title: 'Crop Records (Organization)', purpose: 'Every crop of your current members (every production cycle, for a fisherfolk organization).',
    callouts: [
      MENU,
      TITLE('What the list shows.'),
      SEARCH('a member, a crop or a place'),
      COLUMNS('The member, the crop and variety, the place, the size, the dates and the status.'),
      OPEN('Opens that member\'s record, where you can log activity, record the harvest or report damage for them. It is saved under the member, with the organization as the one who did it.'),
    ] }),
  O({ id: 'org-parcels', file: 'org/parcels.png', url: '/member-parcels', wait: 6000, title: 'Farm Parcels (Organization)', purpose: 'The farm parcels of your current members, with the crops grown on them.',
    callouts: [
      TITLE('A farmers organization only.'),
      SEARCH('a farmer, a parcel number, a barangay or a crop'),
      { find: [{ css: 'main select[aria-label="Farmer"]' }, { css: 'main select[aria-label="Barangay"]' }, { css: 'main select[aria-label="Ownership"]' }], label: 'Filters', desc: 'Narrows the list by farmer, barangay or land ownership.' },
      COLUMNS('The farmer, the parcel, where it is, its area, the land ownership and the crops on it.'),
    ] }),
  O({ id: 'org-monitoring', file: 'org/monitoring.png', url: '/member-monitoring', wait: 6000, title: 'Crop Monitoring (Organization)', purpose: 'What is still growing, the nearest harvest first.',
    callouts: [
      TITLE('Only what is still running. Finished records stay in Crop Records.'),
      SEARCH('a member, a crop or a place'),
      COLUMNS('The member, the crop, the dates and the status.'),
      OPEN('Opens the record to log an activity, record the harvest or report damage for that member.'),
    ] }),
  O({ id: 'org-disasters', file: 'org/disasters.png', url: '/disaster', wait: 7000, title: 'Disaster Reports (Organization)', purpose: 'Damage on your members.',
    callouts: [
      TITLE('The disaster reports of your current members.'),
      { find: { text: 'Report a disaster', tag: 'button', exact: true }, label: 'Report a disaster', desc: 'Asks whose damage it is first, one member per report, then which crops or ponds were hit.' },
      COLUMNS('The member, the disaster, the date and the damage.'),
    ] }),
  O({ id: 'org-forecast', file: 'org/forecast.png', url: '/member-forecast', wait: 6000, title: 'Forecasting (Organization)', purpose: 'What your members are expected to harvest, and how past harvests compared.',
    callouts: [
      TITLE('For your current members only.'),
      { find: [{ text: 'Coming harvests', tag: 'button' }, { text: 'Estimate and actual', tag: 'button' }], label: 'Views', desc: 'Coming harvests lists what is still to be harvested. Estimate and actual compares past harvests with their estimates.' },
      COLUMNS('The month or group, how many members and records, and the estimated harvest.'),
      { find: { text: 'View', tag: 'button', exact: true }, label: 'View', desc: 'Lists whose harvests they are; Open goes to that record.' },
    ] }),
  O({ id: 'org-reports', file: 'org/reports.png', url: '/member-reports', wait: 7000, height: 1200, title: 'Reports (Organization)', purpose: 'Your members, their harvests and losses, assistance and equipment, on paper.',
    callouts: [
      TITLE('Open More, then Reports.'),
      { find: { css: 'main [aria-label="Reports"]' }, label: 'Report tabs', desc: 'Choose the report.' },
      { find: [{ css: 'main input[type=date]', nth: 0 }, { css: 'main input[type=date]', nth: 1 }], label: 'From / To', desc: 'Set them if you want only those days.' },
      { find: [{ text: 'Print Report', tag: 'button', exact: true }, { text: 'Download Report', tag: 'button', exact: true }], label: 'Print and Download', desc: 'Prints the report, or saves it as a PDF.' },
    ] }),
]
