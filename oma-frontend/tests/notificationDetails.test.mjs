// Every notification opens a details window with what happened and a button to the page it is about. No screen and no network.
import assert from 'node:assert/strict'
import fs from 'node:fs'

const at = (p) => new URL(p, import.meta.url)
const read = (p) => fs.readFileSync(at(p), 'utf8').replace(/\r\n/g, '\n')
const load = (p) => import(at(p).href)

const { notificationTitle, noticeNames, notificationAction } = await load('../src/components/Layout/notificationDetails.js')
const { notificationRoute } = await load('../src/components/Layout/notificationRoutes.js')

const eq = (actual, expected, message) => assert.deepStrictEqual(actual, expected, message)
const ok = (value, message) => assert.ok(value, message)

// ── what each window is called ──
eq(notificationTitle({ record_type: 'beneficiary', verb: 'scheduled assistance for you:' }), 'Assistance Scheduled')
eq(notificationTitle({ record_type: 'ff_beneficiary', verb: 'removed you from a scheduled distribution:' }), 'Removed from a Distribution')
eq(notificationTitle({ record_type: 'equipment_loan', verb: 'approved' }), 'Equipment Loan', 'a title by type wins')
eq(notificationTitle({ record_type: 'crop_harvest_reminder_7d', verb: 'x' }), 'Harvest in 7 Days')
eq(notificationTitle({ record_type: 'FARMER', verb: 'requested a profile change' }), 'Profile Change Request')
eq(notificationTitle({ record_type: 'FARMER', verb: 'approved your profile change', detail: 'barangay is now "Basca"' }), 'Profile Change Approved')
eq(notificationTitle({ record_type: 'FARMER', verb: 'updated their profile' }), 'Profile Updated')
eq(notificationTitle({ record_type: 'something_new', verb: 'did a thing' }), 'Notification')

eq(noticeNames({ record_type: 'crop', actor: 1, actor_name: 'Ana', verb: 'recorded a harvest for', record_label: 'Rice' }), { actor: 'Ana', label: 'Rice' })
eq(noticeNames({ record_type: 'FARMER', actor: 1, actor_name: 'fara@x.test', verb: 'updated their profile', record_label: 'Fara Consent' }), { actor: 'Fara Consent', label: '' }, 'named once, by the record and not by the email')
eq(noticeNames({ record_type: 'crop_harvest_reminder_today', actor: null, actor_name: 'System', verb: 'x' }).actor, '', 'an automatic notice with a title has no actor')

// ── where the window's button leads ──
const staff = {}
const farmer = { isCitizen: true, isFarmer: true, linkedRecordType: 'FARMER' }
const fisher = { isCitizen: true, isFisherfolk: true, linkedRecordType: 'FISHERFOLK' }
const coop = { isCitizen: true, linkedRecordType: 'FARMERS_ORG' }
const action = (record_type, viewer, record_id = 4) => notificationAction({ record_type, record_id }, viewer)
eq(action('crop', staff), { to: '/crop-monitoring', label: 'Open Crop Monitoring' })
eq(action('crop', farmer), { to: '/crop-monitoring', label: 'Open my crops' })
eq(action('crop_harvest_reminder_3d', farmer), { to: '/crop-monitoring', label: 'Open my crops' })
eq(action('fisheries_cycle_started', fisher), { to: '/fisheries-monitoring?cycle=4', label: 'Open my cycles' })
eq(action('fisheries_cycle_started', staff), { to: '/fisheries-monitoring?tab=stocking&cycle=4', label: 'Open Aquaculture Monitoring' })
eq(action('fisherfolk_disaster', fisher), { to: '/disaster', label: 'Open Disaster Reports' })
eq(action('beneficiary', farmer), { to: '/crop-assistance', label: 'View my assistance' })
eq(action('ff_beneficiary', staff), { to: '/fisheries-assistance', label: 'Open Assistance' })
eq(action('equipment_loan', farmer), { to: '/my-equipment', label: 'View borrowed equipment' })
eq(action('equipment_loan', coop), { to: '/my-organization?tab=borrowed', label: 'View borrowed equipment' })
eq(action('FARMER', staff), { to: '/farmers/4', label: 'View record' })
eq(action('FISHERFOLK', staff), { to: '/fisheries/4', label: 'View record' })
eq(action('FARMERS_ORG', staff), { to: '/organizations/farmers/4', label: 'View record' })
eq(action('FISHERFOLK_ORG', staff), { to: '/organizations/fisherfolk/4', label: 'View record' })
eq(action('FARMER', staff, null), null, 'no record number, no button')
eq(action('FARMER', farmer), { to: '/my-profile', label: 'Open my profile' })
eq(action('crop', coop), null, 'a page that account does not have: no button')
eq(action('something_new', staff), null)
eq(notificationRoute({ record_type: 'crop' }, { isCitizen: true }), '/my-account', 'the route itself still ends on Home')

// ── the screens ──
for (const file of ['NotificationBell.jsx', 'NotificationDetailsWindow.jsx', 'notificationDetails.js']) {
  const source = read(`../src/components/Layout/${file}`)
  ok(!/change-requests|Approve\b|Reject\b|Needs action/.test(source), `${file}: nothing is approved from a notice any more`)
}
ok(read('../src/components/Layout/NotificationBell.jsx').includes('NotificationDetailsWindow'), 'the bell opens the window')

console.log('notification details: all checks passed')
