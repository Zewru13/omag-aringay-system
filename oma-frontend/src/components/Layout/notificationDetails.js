// What the notification bell and its details window decide: titles and where the window's button leads. No screen and no network.
import { notificationRoute } from './notificationRoutes.js'

// Harvest reminders go to the farmer / fisherfolk who owns the crop record / production cycle: 30 and 7 and 3 days before,
// on the harvest day, and 7 days overdue (core/harvest_reminders.py). The type is `<prefix>_<milestone>`.
const HARVEST_REMINDER_TITLES = {
  '30d': 'Harvest in 30 Days',
  '7d': 'Harvest in 7 Days',
  '3d': 'Harvest in 3 Days',
  today: 'Harvest Day',
  overdue: 'Harvest Overdue',
}
const harvestReminderTitles = Object.fromEntries(
  ['crop_harvest_reminder', 'fisheries_harvest_reminder'].flatMap(prefix =>
    Object.entries(HARVEST_REMINDER_TITLES).map(([key, title]) => [`${prefix}_${key}`, title])),
)

// A short title shown above the message in the list for these event types (other notifications have none there).
export const RECORD_TYPE_TITLES = {
  ...harvestReminderTitles,
  fisheries_cycle_started: 'Production Cycle Started',
  fisheries_force_harvest: 'Force Harvest Recorded',
  fisheries_emergency_force_harvest: 'Emergency Force Harvest Recorded',
  fisheries_disaster_report: 'New Fisherfolk Disaster Report',
  equipment_loan: 'Equipment Loan',
}

// What the details window calls the other kinds, by what happened.
const VERB_TITLES = {
  'scheduled assistance for you:': 'Assistance Scheduled',
  'changed the schedule of your assistance:': 'Assistance Schedule Changed',
  'removed you from a scheduled distribution:': 'Removed from a Distribution',
  'recorded assistance for you:': 'Assistance Recorded',
  'updated their profile': 'Profile Updated',
  // older notices, from when the office approved each change
  'requested a profile change': 'Profile Change Request',
  'needs your approval': 'Profile Change Request',
  'approved your profile change': 'Profile Change Approved',
  'rejected your profile change': 'Profile Change Rejected',
  'reported a disaster on': 'Disaster Reported',
  'logged an activity on': 'Activity Logged',
  'recorded a harvest for': 'Harvest Recorded',
}

export function notificationTitle(n) {
  if (RECORD_TYPE_TITLES[n.record_type]) return RECORD_TYPE_TITLES[n.record_type]
  return VERB_TITLES[n.verb] || 'Notification'
}

// The names before and after the words of a notice: { actor, label }. Someone who edited their own profile is named once, by the record
// (an account only has its email).
export function noticeNames(n) {
  if (n.verb === 'updated their profile') return { actor: n.record_label || n.actor_name, label: '' }
  // An automatic (system) notice with a title reads as a sentence on its own.
  return { actor: n.actor || !RECORD_TYPE_TITLES[n.record_type] ? n.actor_name : '', label: n.record_label || '' }
}

const CITIZEN_HOME = '/my-account'

function actionLabel(path, isCitizen) {
  if (path.startsWith('/crop-monitoring')) return isCitizen ? 'Open my crops' : 'Open Crop Monitoring'
  if (path.startsWith('/fisheries-monitoring')) return isCitizen ? 'Open my cycles' : 'Open Aquaculture Monitoring'
  if (path.startsWith('/disaster')) return 'Open Disaster Reports'
  if (path === '/my-equipment' || path === '/my-organization?tab=borrowed') return 'View borrowed equipment'
  if (path === '/my-profile') return 'Open my profile'
  if (path.includes('-assistance')) return isCitizen ? 'View my assistance' : 'Open Assistance'
  if (path.startsWith('/reports')) return 'Open Reports'
  return 'View record'
}

// The window's button, or null when this account has no page for the notice.
export function notificationAction(n, viewer = {}) {
  const to = notificationRoute(n, viewer)
  if (!to || to === CITIZEN_HOME) return null
  return { to, label: actionLabel(to, Boolean(viewer.isCitizen)) }
}
