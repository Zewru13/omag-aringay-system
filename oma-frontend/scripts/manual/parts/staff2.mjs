// Staff screens, part 2: Fisherfolk registration and Organizations.
import { A, click, clickIncl, wait, rowMenu, SEARCH, FILTERS, PRINT, DOWNLOAD, COLS, ROW1, PAGER, PAGER_ROW, FILTERS_ROW, PRINT_ROW, DOWNLOAD_ROW, SEARCH_ROW, ID } from './common.mjs'

const H = '[class*="rounded-xl"]'
const field = (label, tag = 'th') => ({ text: label, tag, up: 1 })
const orgMenu = `${rowMenu}; ${wait(700)}`

const ORG_FORM_FIELDS = (kind) => [
  { find: { text: 'Organization Name', tag: 'th', up: 1 }, label: 'Organization Name', desc: 'Required. The name as registered with the agency.' },
  { find: [field('Barangay'), field('Street Address')], label: 'Barangay and Street Address', desc: 'The barangay is required (choose from the list). The street address is optional (for example Purok 3, San Antonio St.).' },
  { find: [field('Date Organized'), field('Date Registered')], label: 'Date Organized and Date Registered', desc: 'Both required: when the group was organized, and when it was registered with the agency. They cannot be in the future.' },
  { find: [field('Registration Number'), field('Registration Agency')], label: 'Registration Number and Agency', desc: `Required. The registration number in the agency's format (for example CN200626622: CN = prefix, 2006 = year, 26622 = unique number) and the agency that registered the group (SEC, CDA and the others in the list).` },
  { find: [field('Email Address'), field('Contact Number'), field('Contact Person Full Name')], label: 'Email, contact person and number', desc: 'Required. The organization\'s email, then one box for the full name of the contact person and a mobile number (09XXXXXXXXX). The report papers use them.' },
  { find: { text: 'EQUIPMENT', tag: 'h3', up: 1 }, label: 'Equipment', desc: `Add equipment adds a line: choose the kind of ${kind === 'farmers' ? 'farm equipment' : 'fishing equipment'} (or Other), how many units, and optionally the date acquired and remarks. Import equipment attaches a spreadsheet instead (Download template gives its columns). New equipment starts as Good. Leave it empty if there is none.` },
  { find: { text: 'MEMBERS', tag: 'h3', up: 1 }, label: 'Members', desc: `Add Members opens a table of registered ${kind === 'farmers' ? 'farmers' : 'fisherfolk'} who are not members yet. Import members attaches a spreadsheet; when the organization is saved its Import Members window opens so you can check it first.` },
]

// Add Organization is four steps (Details, Equipment, Members, Review and Save). These fill step 1 with sample values and press Next, so a picture
// can start at any later step. Nothing is saved: the window is only looked at.
const COOP_FILL = `const setv=(el,v)=>{ const p=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p,'value').set.call(el,v); el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true})) }; const q=(l)=>document.querySelector('.modal-content [aria-label="'+l+'"]'); setv(q('Organization Name'),'Sample Farmers Organization'); const bg=q('Barangay'); setv(bg,[...bg.options].find(o=>o.value).value); setv(q('Date Organized'),'2020-01-15'); setv(q('Date Registered'),'2020-03-01'); setv(q('Registration Number'),'CN202026622'); const ag=q('Registration Agency'); setv(ag,[...ag.options].find(o=>o.value).value); setv(document.querySelector('.modal-content [placeholder^="e.g. organization"]'),'sample.coop@example.com'); setv(q('Contact Person Full Name'),'Juan Dela Cruz'); setv(document.querySelector('.modal-content [placeholder^="09"]'),'09171234567')`
const COOP_NEXT = (label) => `{ ${wait(700)}; const nb=[...document.querySelectorAll('.modal-content button')].find(x=>x.offsetParent&&x.textContent.trim()===${JSON.stringify(label)}); if(nb) nb.click(); ${wait(1200)} }`
const COOP_AT = (step) => `${click('Add Organization')}; ${wait(1500)}; ${COOP_FILL}; ${['Next: Equipment', 'Next: Members', 'Next: Review and Save'].slice(0, step).map(COOP_NEXT).join('; ')}`
const COOP_STEPS = { find: { text: 'Review and Save', tag: 'span', exact: true, up: 3 }, label: 'Steps', desc: 'Add Organization is four steps: 1 Details, 2 Equipment, 3 Members, 4 Review and Save. The filled circles are the steps you have reached; nothing is saved until the last one.' }
const COOP_BACK = { find: { text: 'Back', tag: 'button' }, label: 'Back', desc: 'Returns to the step before, with everything you typed still there.' }

export const STAFF2 = [
  // ───────────────────────────── Fisherfolk ─────────────────────────────
  A({ id: 'admin-fisherfolk', file: 'admin/fisherfolk.png', url: '/fisherfolk?tab=registry', title: 'Registration > Fisherfolk', purpose: 'The list of every registered fisherfolk.',
    callouts: [
      SEARCH_ROW('a fisherfolk by name, RSBSA number, FishR number or barangay'),
      { ...FILTERS_ROW, desc: 'Opens the filter row: fisherfolk type, barangay, gender, senior citizen, ICC/IP, PWD and the Registered From / To dates.' },
      { find: { text: 'Import Fisherfolk', tag: 'button' }, label: 'Import Fisherfolk', desc: 'Registers many fisherfolk from a spreadsheet, with a preview first. A recent import can be undone from the import window.' },
      { find: { text: 'Register Fisherfolk', tag: 'button', exact: true }, label: 'Register Fisherfolk', desc: 'Opens the form to register one new fisherfolk.' },
      { find: COLS, label: 'Columns', desc: 'FishR number (the fisherfolk registration number), RSBSA number, full name, type (Aquaculture), barangay, age and date registered.' },
      { find: ROW1, label: 'A fisherfolk row', desc: 'Click a row to open that fisherfolk\'s profile.' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-register-fisherfolk', file: 'admin/register-fisherfolk.png', url: '/fisherfolk?tab=registry', js: click('Register Fisherfolk'), after: 2200, height: 1800, title: 'Register Fisherfolk form', purpose: 'Records a new fisherfolk once, with their RSBSA and FishR numbers.',
    callouts: [
      { find: { text: 'Register Fisherfolk', tag: 'h2' }, label: 'Form title and close button', desc: 'The X at the top right (or Cancel) closes the window without saving. Fields marked * are required.' },
      { find: [field('Prefix', 'th'), field('First Name', 'th'), field('Last Name', 'th'), field('Middle Name', 'th')], label: 'Name', desc: 'Optional prefix (Mr., Dr., Engr., Atty., Hon.), then first and last name (required) and the middle name (optional).' },
      { find: [field('Sex', 'th'), field('Birthdate', 'th'), field('Civil Status', 'th'), field('Highest Education', 'th')], label: 'Sex, birthdate, civil status, education', desc: 'Sex, Birthdate and Civil Status are required. The age on the lists comes from the birthdate, and 60 or older is marked Senior Citizen automatically.' },
      { find: [field('Contact Number', 'th'), field('Barangay', 'th')], label: 'Contact number and barangay', desc: 'The mobile number is optional (09XXXXXXXXX); the barangay is required.' },
      { find: [field('RSBSA Number', 'th'), field('FishR Number', 'th'), field('PhilSys', 'th')], label: 'RSBSA, FishR and PhilSys numbers', desc: 'The RSBSA number is required and must be new. The FishR number (the fisherfolk registration number) and the PhilSys national ID are optional.' },
      { find: field('Classification', 'th'), label: 'Classification', desc: 'Tick Person with Disability, 4Ps Beneficiary and ICC/IP Member if they apply. Senior Citizen is automatic from the birthdate.' },
      { find: { text: 'Every fisherfolk is registered as', tag: 'p' }, label: 'Fisherfolk Type', desc: 'Not asked: every fisherfolk is registered as Aquaculture (ponds and cages: they get production cycles).' },
      { find: field('Type of Fishery Activity', 'th'), label: 'Activities', desc: 'Tick what the fisherfolk does: Aquaculture, Capture Fishery, Mariculture, Inland Fishery.' },
      { find: field('Fisherfolk Organization', 'th'), label: 'Fisherfolk Organization', desc: 'Optional. Click the box and type part of the organization\'s name: the list narrows as you type. Pick it (or Not a member) to make the fisherfolk one of its members.' },
      { find: field('Email', 'th'), label: 'Email', desc: 'Optional. Only kept on the record; the login account is set up later from the profile.' },
      { find: { text: 'Cancel', tag: 'button', exact: true, last: true }, label: 'Cancel', desc: 'Closes the form; nothing is saved.' },
      { find: { text: 'Save Fisherfolk', tag: 'button', exact: true }, label: 'Save Fisherfolk', desc: 'Saves the fisherfolk and returns to the list.' },
    ] }),
  A({ id: 'admin-fisherfolk-profile', file: 'admin/fisherfolk-profile.png', url: `/fisheries/${ID.fisherfolk}`, wait: 6000, height: 1400, title: 'Fisherfolk profile', purpose: 'Everything about one fisherfolk: ID, details, registration numbers, organizations, records, stocking and ponds.',
    callouts: [
      { find: { css: 'section[aria-label="Fisherfolk profile"]' }, label: 'Profile header', desc: 'The fisherfolk\'s name, RSBSA number, type, place and the date registered. The chips below the name show the classifications, whether there is a vessel (capture and mariculture) and whether a disaster affected them.' },
      { find: { css: 'button[title="View Assistance History"]' }, label: 'View Assistance History', desc: 'Opens every assistance this fisherfolk received: type, source agency, quantity, season, year and the date given. Print Report and Download Report in that window give the history as a PDF.' },
      { find: { css: 'button[title="Generate Report"]' }, label: 'Generate Report', desc: 'Makes a PDF profile of the fisherfolk and downloads it.' },
      { find: { css: 'button[title="Edit Profile"]' }, label: 'Edit Profile', desc: 'Opens the same form as Register Fisherfolk, to correct the details.' },
      { find: { css: 'button[title="Regenerate Password"], button[title="Set Up Account"]' }, label: 'Set Up Account / Regenerate Password', desc: 'First asks for the email the fisherfolk signs in with, then makes a new random password and shows it once, to be read to them. Until an account exists it says Set Up Account. The person must sign in and set their own password within 3 days, or it has to be set up again. Rest the pointer on an icon to read its name.' },
      { find: { css: 'section[aria-label="Personal Information"]' }, label: 'Personal Information', desc: 'The name, gender, birthdate with the age, civil status and highest education.' },
      { find: { css: 'section[aria-label="Contact"]' }, label: 'Contact', desc: 'The contact number. The barangay and municipality are in the profile header.' },
      { find: { css: 'section[aria-label="Other IDs"]' }, label: 'Other IDs', desc: 'The Fish-R and Boat-R registration numbers and the PhilSys number. The RSBSA number and the date registered are in the profile header.' },
      { find: { css: 'section[aria-label="Organization"], section[aria-label="Organizations"]' }, label: 'Organization', desc: 'The organizations the fisherfolk belongs to.' },
      { find: { text: 'Fisheries Records', tag: 'h2', up: 1 }, label: 'Fisheries records', desc: 'What the fisherfolk farms or fishes: the Stocking Records (production cycles) with a View button for each, and the Ponds and cages. A fisherfolk who fishes has the vessel, gear and fishing ground here instead.' },
      { find: { css: 'section[aria-label="Stocking Records"]' }, label: 'Stocking Records', desc: 'How many production cycles the fisherfolk has. View opens each one: species, culture type, date stocked, expected harvest, estimated and actual harvest (kg), pond barangay and status.' },
      { find: { css: 'section[aria-label="Ponds"]' }, label: 'Ponds', desc: 'How many ponds and cages are on file. View opens them (next picture).' },
    ] }),
  A({ id: 'admin-fisherfolk-ponds', file: 'admin/fisherfolk-ponds.png', url: `/fisheries/${ID.fisherfolk}`, wait: 6000, height: 1000,
    js: `document.querySelector('section[aria-label="Ponds"] button').click(); ${wait(2000)}`,
    after: 800, title: 'Fisherfolk profile: Ponds', purpose: 'Every pond and cage of the fisherfolk.',
    callouts: [
      { find: { text: 'Bulk Add Ponds', tag: 'button' }, label: 'Bulk Add Ponds', desc: 'Adds several ponds or cages at once.' },
      { find: { text: 'Add Pond', tag: 'button', exact: true }, label: 'Add Pond', desc: 'Adds one pond or cage: its name (numbered automatically if left blank), barangay, area in hectares, water source, and whether it has PCIC insurance (with up to 5 photos of the insurance form).' },
      { find: { css: '.modal-content table' }, label: 'Ponds table', desc: 'Each pond with its barangay, area, water source, stocking history and the PCIC Insured round check. The Actions menu of a pond edits, deactivates or removes it.' },
    ] }),

  // ───────────────────────────── Organizations ─────────────────────────────
  A({ id: 'admin-organizations', file: 'admin/organizations.png', url: '/farmers?tab=organizations', title: 'Organizations > Farmers Organizations', purpose: 'Each organization with its members, officers and equipment. Fisherfolk Organizations works the same way.',
    callouts: [
      SEARCH_ROW('an organization by name or address'),
      FILTERS_ROW,
      { find: { text: 'Import Organizations', tag: 'button' }, label: 'Import Organizations', desc: 'Registers many organizations from a spreadsheet, with a preview first.' },
      { find: { text: 'Add Organization', tag: 'button', exact: true }, label: 'Add Organization', desc: 'Opens the registration form, with equipment and members inside it.' },
      { find: COLS, label: 'Columns', desc: 'Organization name, address, contact person, contact number and Actions.' },
      { find: { css: 'tbody tr:first-child td:last-child button' }, label: 'Actions menu', desc: 'The three dots of a row open the menu of that organization (next picture).' },
      { ...PAGER_ROW, find: PAGER },
    ] }),
  A({ id: 'admin-org-menu', file: 'admin/org-menu.png', url: '/farmers?tab=organizations', js: orgMenu, after: 600, title: 'The menu of an organization', purpose: 'What the three-dot menu of an organization does.',
    callouts: [
      { find: { text: 'Edit organization', tag: 'button' }, label: 'Edit organization', desc: 'Opens the Edit Organization form: the same fields as Add Organization, plus the Members section to add more members.' },
      { find: { text: 'View organization profile', tag: 'button' }, label: 'View organization profile', desc: 'Opens the organization\'s own page: members, equipment inventory, what it confirmed for members, and its officers.' },
      { find: { text: 'Add assistance', tag: 'button' }, label: 'Add assistance', desc: 'Opens the Assistance page with this organization already chosen, to distribute help to its members.' },
    ] }),
  A({ id: 'admin-add-organization', file: 'admin/add-organization.png', url: '/farmers?tab=organizations', js: click('Add Organization'), after: 2000, height: 1300, title: 'Add New Organization: step 1, Details', purpose: 'Registers an organization in four steps; the first asks for its details.',
    callouts: [
      { find: { text: 'Add New Organization', tag: 'h2' }, label: 'Form title and close button', desc: 'The X at the top right (or Cancel) closes the window without saving. Fields marked * are required.' },
      COOP_STEPS,
      ...ORG_FORM_FIELDS('farmers').slice(0, 5),
      { find: { text: 'Cancel', tag: 'button', exact: true, last: true }, label: 'Cancel', desc: 'Closes the window; nothing is saved.' },
      { find: { text: 'Next: Equipment', tag: 'button' }, label: 'Next: Equipment', desc: 'Checks the details and opens step 2. A field that needs fixing is marked and you stay on this step.' },
    ] }),
  A({ id: 'admin-add-organization-equipment', file: 'admin/add-organization-equipment.png', url: '/farmers?tab=organizations', js: COOP_AT(1), after: 1500, height: 1000, title: 'Add New Organization: step 2, Equipment', purpose: 'The equipment the organization has now (optional).',
    callouts: [
      COOP_STEPS,
      ORG_FORM_FIELDS('farmers')[5],
      { find: { text: 'Import equipment', tag: 'button' }, label: 'Import equipment', desc: 'Attaches a spreadsheet of equipment. Once the organization is saved, the Import Equipment window opens with the file so it can be checked before it is imported. Download template gives the file to fill in.' },
      COOP_BACK,
      { find: { text: 'Next: Members', tag: 'button' }, label: 'Next: Members', desc: 'Opens step 3. Equipment is optional: leave it empty to add it later from the organization\'s page.' },
    ] }),
  A({ id: 'admin-add-organization-members', file: 'admin/add-organization-members.png', url: '/farmers?tab=organizations', js: COOP_AT(2), after: 1500, height: 1000, title: 'Add New Organization: step 3, Members', purpose: 'The members the organization starts with (optional).',
    callouts: [
      COOP_STEPS,
      ORG_FORM_FIELDS('farmers')[6],
      { find: { text: 'Import members', tag: 'button' }, label: 'Import members', desc: 'Attaches a members file (RSBSA number, position, date joined). Once the organization is saved, the Import Members window opens with the file so it can be checked before it is imported.' },
      COOP_BACK,
      { find: { text: 'Next: Review and Save', tag: 'button' }, label: 'Next: Review and Save', desc: 'Checks the equipment and the members, then opens the last step.' },
    ] }),
  A({ id: 'admin-add-organization-review', file: 'admin/add-organization-review.png', url: '/farmers?tab=organizations', js: COOP_AT(3), after: 1500, height: 1200, title: 'Add New Organization: step 4, Review and Save', purpose: 'Everything in one place to check before the organization is saved.',
    callouts: [
      COOP_STEPS,
      { find: { text: 'Details', tag: 'h3', up: 1 }, label: 'Details', desc: 'The details typed in step 1, as they will be saved.' },
      { find: [{ css: '.modal-content section', nth: 1 }, { css: '.modal-content section', nth: 2 }], label: 'Equipment and Members', desc: 'The equipment lines and the members added, with how many of each (and the files attached for import). To change anything, press Back to that step.' },
      COOP_BACK,
      { find: { text: 'Add Organization', tag: 'button', last: true }, label: 'Add Organization', desc: 'Saves the organization with its equipment and members. Nothing is saved before this button.' },
    ] }),
  A({ id: 'admin-edit-organization', file: 'admin/edit-organization.png', url: '/farmers?tab=organizations', js: `${orgMenu}; ${clickIncl('Edit organization')}`, after: 2500, height: 1300, title: 'Edit Organization form', purpose: 'Changes an organization\'s details and adds more members.',
    callouts: [
      { find: { text: 'Edit Organization', tag: 'h2' }, label: 'Form title', desc: 'The same fields as Add New Organization, filled with the current details.' },
      ...ORG_FORM_FIELDS('farmers').filter((c) => !/Equipment/.test(c.label)),
      { find: { text: 'Update Organization', tag: 'button', exact: true }, label: 'Update Organization', desc: 'Saves the changes. Equipment is managed on the organization\'s page.' },
    ] }),
  A({ id: 'admin-add-members', file: 'admin/add-members.png', url: '/farmers?tab=organizations', js: `${COOP_AT(2)}; const m=[...document.querySelectorAll('.modal-content button')].find(x=>x.offsetParent&&x.textContent.trim()==='Add Members'); if(m){ m.scrollIntoView(); m.click() }`, after: 2500, title: 'Add Members table', purpose: 'Chooses the registered farmers to add as members, with their positions.',
    callouts: [
      { find: { text: 'Add Members', tag: 'h2', exact: true }, label: 'Window title', desc: 'Lists only the registered farmers who are not members of this organization yet.' },
      { find: { css: 'input[type=search]', last: true }, label: 'Search box', desc: 'Find a farmer by name or RSBSA number.' },
      { find: { css: 'table input[type=checkbox]' }, label: 'Tick box', desc: 'Tick each farmer to add. A Position box then appears on that row.' },
      { find: { text: 'Position', tag: 'th' }, label: 'Position', desc: 'Choose Member or an officer position (President, Vice President, Secretary, Treasurer and so on) for each ticked farmer. A position that is already taken, or chosen on another row, is grayed out and marked (taken).' },
      { find: { text: 'Showing', tag: 'span, p, div', up: 1, last: true }, label: 'Page bar', desc: 'Previous page and Next page move through the farmers. Your ticks are kept across pages.' },
      { find: { text: 'Cancel', tag: 'button', exact: true, last: true }, label: 'Cancel', desc: 'Closes the table without adding anyone.' },
      { find: { text: 'Add selected', tag: 'button' }, label: 'Add selected', desc: 'Puts the ticked farmers on the organization\'s member list. They are saved when the organization is saved.' },
    ] }),
  A({ id: 'admin-org-detail', file: 'admin/org-detail.png', url: `/organizations/farmers/${ID.farmersOrg}`, wait: 6000, height: 1000, title: 'Organization profile', purpose: 'One organization: its registration, contact, members, equipment, earlier confirmations and officers.',
    callouts: [
      { find: { css: 'section[aria-label="Organization profile"]' }, label: 'Profile header', desc: 'The organization\'s name, registration number, address, date registered and the agency it is registered with. The tag at the top right says which kind of organization it is.' },
      { find: { css: 'button[title="Regenerate Password"], button[title="Set Up Account"]' }, label: 'Set Up Account / Regenerate Password', desc: 'First asks for the email the organization signs in with, then makes a new random password and shows it once, to be read to its officer. Until an account exists it says Set Up Account. The person must sign in and set their own password within 3 days, or it has to be set up again. Rest the pointer on the icon to read its name.' },
      { find: { css: 'section[aria-label="Organization Details"]' }, label: 'Organization Details', desc: 'The date the organization was organized and when it was added to the system. The registration number, agency, date registered and address are in the profile header.' },
      { find: { css: 'section[aria-label="Contact"]' }, label: 'Contact', desc: 'The contact person, contact number and e-mail.' },
      { find: { css: 'section[aria-label="Members"]' }, label: 'Members', desc: 'How many members there are. View opens the members table (next picture).' },
      { find: { css: 'section[aria-label="Equipment Inventory"]' }, label: 'Equipment Inventory', desc: 'How many equipment lines the organization owns. View opens the inventory.' },
      { find: { css: 'section[aria-label="Earlier Confirmations"]' }, label: 'Earlier Confirmations', desc: 'What the organization confirmed for its members back when receipt was confirmed. Nothing new is added here. View opens it.' },
      { find: { css: 'section[aria-label="Officers"]' }, label: 'Officers', desc: 'How many officers are assigned. View opens them with their terms, Officer History and Assign Officer.' },
    ] }),
  A({ id: 'admin-org-members', file: 'admin/org-members.png', url: `/organizations/farmers/${ID.farmersOrg}`, wait: 6000, height: 900,
    js: `document.querySelector('section[aria-label="Members"] button').click(); ${wait(2000)}`, after: 800, title: 'Organization profile: Members', purpose: 'The members of the organization.',
    callouts: [
      { find: { text: 'Import Members', tag: 'button' }, label: 'Import Members', desc: 'Adds many members from a spreadsheet, with a preview first.' },
      { find: { text: 'Add Member', tag: 'button', exact: true }, label: 'Add Member', desc: 'Opens a window: search a registered farmer and pick the person, search again and pick as many as you need, choose each one\'s position (one that is taken is grayed out) and the date joined, then add them all together.' },
      { find: { css: '.modal-content table' }, label: 'Members table', desc: 'Full name, RSBSA number, position, date joined and Main (marks the organization that is this member\'s main one when they belong to several; Set as main changes it).' },
    ] }),
  A({ id: 'admin-org-equipment', file: 'admin/org-equipment.png', url: `/organizations/farmers/${ID.farmersOrg}`, wait: 6000, height: 900,
    js: `document.querySelector('section[aria-label="Equipment Inventory"] button').click(); ${wait(2000)}`, after: 800, title: 'Organization profile: Equipment Inventory', purpose: 'What the organization owns, as staff see it.',
    callouts: [
      { find: { text: 'Import Equipment', tag: 'button' }, label: 'Import Equipment', desc: 'Adds many equipment lines from a spreadsheet.' },
      { find: { text: 'Add Equipment', tag: 'button', exact: true }, label: 'Add Equipment', desc: 'Choose the equipment, how many units and optionally the date acquired and remarks. New equipment starts as Good.' },
      { find: { css: '.modal-content table' }, label: 'Columns', desc: 'Equipment, quantity, condition (Good, Needs Repair, Not Operational, Broken or Lost), date acquired and remarks. A line that was entered by mistake has a Remove button at its end.' },
    ] }),
  A({ id: 'admin-org-confirmed', file: 'admin/org-confirmed.png', url: `/organizations/farmers/${ID.farmersOrg}`, wait: 6000, height: 800,
    js: `document.querySelector('section[aria-label="Earlier Confirmations"] button').click(); ${wait(2000)}`, after: 800, title: 'Organization profile: Earlier Confirmations', purpose: 'What the organization confirmed for its members before confirming was removed.',
    callouts: [
      { find: { css: '.modal-content h2' }, label: 'Earlier Confirmations', desc: 'A table with a row for each assistance the organization confirmed for its members. Click a row to see who was confirmed and their proof photos; the row menu prints or downloads the report of the whole assistance, and each member has a report of their own.' },
    ] }),
  A({ id: 'admin-org-officers', file: 'admin/org-officers.png', url: `/organizations/farmers/${ID.farmersOrg}`, wait: 6000, height: 1000,
    js: `document.querySelector('section[aria-label="Officers"] button').click(); ${wait(2000)}`, after: 800, title: 'Organization profile: Officers', purpose: 'The officers of the organization and their terms.',
    callouts: [
      { find: { text: 'Officer History', tag: 'button' }, label: 'Officer History', desc: 'Every officer who held a position before, with the term dates and why it ended.' },
      { find: { text: 'Assign Officer', tag: 'button' }, label: 'Assign Officer', desc: 'Gives a position to one of the organization\'s members (next picture).' },
      { find: { css: '.modal-content table' }, label: 'Officers table', desc: 'The president, vice president, secretary, treasurer, auditor, board members and the other positions, with the term of each. End Term Early closes a term before its end date.' },
    ] }),
  A({ id: 'admin-assign-officer', file: 'admin/assign-officer.png', url: `/organizations/farmers/${ID.farmersOrg}`, wait: 6000,
    js: `document.querySelector('section[aria-label="Officers"] button').click(); ${wait(2000)}; ${click('Assign Officer')}`, after: 2000, title: 'Assign Officer window', purpose: 'Gives a position to a member.',
    callouts: [
      { find: { text: 'Position', tag: 'th', up: 1, last: true }, label: 'Position', desc: 'President, Vice President, Secretary, Treasurer, Auditor, Board Member and the others. A position that is already held is grayed out and marked (taken); the first free one is chosen for you.' },
      { find: { text: 'Member', tag: 'th', up: 1 }, label: 'Member', desc: 'Search this organization\'s members by name and choose one. Only members can be officers.' },
      { find: { text: 'Assign Officer', tag: 'button', last: true }, label: 'Assign Officer', desc: 'Saves the assignment, with the date it starts.' },
    ] }),
  A({ id: 'admin-fisherfolk-orgs', file: 'admin/fisherfolk-organizations.png', url: '/fisherfolk?tab=organizations', title: 'Organizations > Fisherfolk Organizations', purpose: 'The same page for fisherfolk organizations.',
    callouts: [
      SEARCH_ROW('an organization by name or address'),
      FILTERS_ROW,
      { find: { text: 'Import Organizations', tag: 'button' }, label: 'Import Organizations', desc: 'Registers many fisherfolk organizations from a spreadsheet.' },
      { find: { text: 'Add Organization', tag: 'button', exact: true }, label: 'Add Organization', desc: 'The same form as for farmers, with fisherfolk as members and fishing equipment.' },
      { find: COLS, label: 'Columns and Actions', desc: 'Name, address, contact person and number; the Actions menu has Edit organization, View organization profile and Add assistance.' },
    ] }),
]
