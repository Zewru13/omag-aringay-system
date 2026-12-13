// The rules of the Admin / Focal Person profile ("My Profile"): the role's name, the rows of the details table and the warnings. No screen and no
// network, so they can be tested alone.

import { SECTOR_LABEL } from '../../utils/sectorAccess.js'

export const roleLabel = (role) => (role === 'ADMIN' ? 'Admin' : 'Focal Person')

// [{ key, label, value }] in the order the table shows them. The username only when it is not simply the email; barangays only for a Focal Person.
export function profileRows(profile, formatDate) {
  const username = profile?.username || ''
  const rows = [{ key: 'email', label: 'Email', value: profile?.email || '' }]
  if (username && username !== profile?.email) rows.push({ key: 'username', label: 'Username', value: username })
  rows.push({ key: 'contact', label: 'Contact number', value: profile?.contact_number || '' })
  if (profile?.role === 'EVALUATOR') {
    rows.push({ key: 'sector', label: 'Monitoring', value: SECTOR_LABEL[profile.monitoring_sector] || 'Not set yet. Ask the Admin to set it.' })
    rows.push({ key: 'barangays', label: 'Assigned barangays', value: profile.barangays?.length ? profile.barangays.join(', ') : 'None yet. Ask the Admin to assign them.' })
  }
  rows.push({ key: 'joined', label: 'Date joined', value: profile?.date_joined ? formatDate(profile.date_joined) : '' })
  return rows
}

// What the person still has to do, in words; nothing when all is well.
export function profileWarnings(profile) {
  if (!profile) return []
  const warnings = []
  if (!profile.is_email_verified) warnings.push('Your email address is not verified yet. Open the link sent to it.')
  if (profile.must_change_password) warnings.push('Change your password with the pencil button.')
  return warnings
}
