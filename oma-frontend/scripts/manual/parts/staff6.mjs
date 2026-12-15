// Staff screens, part 6: the pages added after the first manual (Citizen Accounts, Organization Accounts, Barangay Management and three more reports).
import { A, F, SEARCH, FILTERS, COLS, ROW1, PAGER, PAGER_ROW, FILTERS_ROW, SEARCH_ROW, PRINT_ROW, DOWNLOAD_ROW } from './common.mjs'

const REPORT_TYPE = { find: { css: '#report-type' }, label: 'Report type', desc: 'Chooses the report. Each report has its own filters under this box.' }
const REPORT_SIGNERS = { find: { text: 'Enter Signatories', tag: 'button' }, label: 'Enter Signatories', desc: 'Opens a table where you choose who signs: Prepared by, Checked by, Noted by and Approved by. The signers print at the foot of Print Report and Download Report.' }
const REPORT_PAPER = { find: { css: '[aria-label="Print-ready report preview template"]' }, label: 'Print-ready preview', desc: 'The report as it will print: the letterhead, the title, the period, the table and the signature lines. It changes as you change the filters.' }
const REPORT_BUTTONS = [
  REPORT_SIGNERS,
  { find: { text: 'Print Report', tag: 'button', exact: true }, label: 'Print Report', desc: 'Opens the report as the same PDF as the preview, ready to print.' },
  { find: { text: 'Download Report', tag: 'button', exact: true }, label: 'Download Report', desc: 'Saves the same report as a PDF file.' },
]

export const STAFF6 = [
  A({ id: 'admin-citizen-accounts', file: 'admin/citizen-accounts.png', url: '/citizen-accounts', wait: 5000, title: 'Registration > Citizen Accounts', purpose: 'Which farmers and fisherfolk already have an account, so the office can tell who has one. The page is read only.',
    callouts: [
      { find: { text: 'Farmers (', tag: 'button' }, label: 'Farmers / Fisherfolk tabs', desc: 'Switch between the farmers and the fisherfolk who have an account. The number is how many there are.' },
      SEARCH_ROW('a person by name, RSBSA number or sign-in email'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: the barangay, and whether the person has signed in or is still waiting to sign in.' },
      { find: COLS, label: 'Columns', desc: 'The name, RSBSA number, barangay, the e-mail the person signs in with, the status (Signed in or Waiting to sign in) and when they last signed in.' },
      { find: ROW1, label: 'A person row', desc: 'Click a row to open that person\'s profile, where Set Up Account and Regenerate Password are.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-org-accounts', file: 'admin/organization-accounts.png', url: '/cooperative-accounts', wait: 5000, title: 'Organizations > Organization Accounts', purpose: 'Which farmers organizations and fisherfolk organizations have an account. The page is read only.',
    callouts: [
      { find: { text: 'Farmers (', tag: 'button' }, label: 'Farmers / Fisherfolk tabs', desc: 'Switch between the farmers organizations and the fisherfolk organizations that have an account.' },
      SEARCH_ROW('an organization by name, registration number or sign-in email'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: the barangay, and whether the organization has signed in or is still waiting to sign in.' },
      { find: COLS, label: 'Columns', desc: 'The organization, its registration number, barangay, the e-mail it signs in with, the status and when it last signed in.' },
      { find: ROW1, label: 'An organization row', desc: 'Click a row to open that organization, where its account is set up.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  F({ id: 'focal-barangays', file: 'focal/barangays.png', url: '/barangays', wait: 5000, height: 1300, title: 'Barangay Management (Focal Person)', purpose: 'The barangays you look after, one row each, with the people, organizations and accounts of your sector.',
    callouts: [
      { find: { css: 'main nav' }, label: 'Quick links', desc: 'Farmers, Farmers Organizations, Farmer Accounts, Organization Accounts, Fisherfolk, Fisherfolk Organizations and Fisherfolk Accounts: the same lists, for all your barangays at once. A Focal Person with one sector sees only that sector\'s links.' },
      { find: COLS, label: 'Columns', desc: 'For each barangay: how many farmers, farmers organizations, farmer accounts, organization accounts, fisherfolk, fisherfolk organizations and fisherfolk accounts there are.' },
      { find: { css: 'tbody tr:first-child a', nth: 0 }, label: 'A count', desc: 'Click a number to open that list already showing only this barangay.' },
    ] }),
  A({ id: 'admin-report-all-crops', file: 'admin/report-all-crops.png', url: '/reports?tab=all_crops', wait: 5000, height: 1400, title: 'Report: All Crops', purpose: 'Every crop record on file, whatever its status.',
    callouts: [
      REPORT_TYPE,
      SEARCH_ROW('a crop record by farmer, RSBSA number, crop or barangay'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: the barangay, the crop, the status and the Planted From / To dates.' },
      ...REPORT_BUTTONS,
      { ...REPORT_PAPER, desc: `${REPORT_PAPER.desc} Its columns: Farmer, RSBSA No., Barangay, Crop, Variety, Area (ha), Date Planted, Expected Harvest and Status.` },
    ] }),
  A({ id: 'admin-report-accounts', file: 'admin/report-accounts.png', url: '/reports?tab=registered_accounts', wait: 5000, height: 1400, title: 'Report: Registered Accounts', purpose: 'The registered farmers and fisherfolk who have an activated account, and those who do not.',
    callouts: [
      REPORT_TYPE,
      SEARCH_ROW('a person by name or RSBSA number'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: farmers or fisherfolk, whether the account is activated or not, and the barangay.' },
      ...REPORT_BUTTONS,
      { ...REPORT_PAPER, desc: `${REPORT_PAPER.desc} Its columns: Name, RSBSA No., Barangay, Contact Number, Account (activated or not), Email and Last Sign-in.` },
    ] }),
  A({ id: 'admin-report-aquaculture-records', file: 'admin/report-aquaculture-records.png', url: '/reports?tab=aquaculture_records', wait: 5000, height: 1400, title: 'Report: Aquaculture Records', purpose: 'The production cycles listed in Aquaculture Records.',
    callouts: [
      REPORT_TYPE,
      SEARCH_ROW('a cycle by fisherfolk, RSBSA number, species or barangay'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: barangay, species, ownership, culture type and PCIC insurance.' },
      ...REPORT_BUTTONS,
      { ...REPORT_PAPER, desc: `${REPORT_PAPER.desc} Its columns: Ownership, Cycle, Species, Fisherfolk, Barangay, Pond/Cage Location, Culture Type, Organization, Date Stocked and PCIC Insured.` },
    ] }),
]
