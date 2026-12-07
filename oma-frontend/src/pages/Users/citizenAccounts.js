// The small rules of the Citizen Accounts page. No screen and no network.
import { formatDate } from '../../utils/dateFormat.js'

export const profilePath = (row) => (row.record_type === 'FISHERFOLK' ? `/fisheries/${row.record_id}` : `/farmers/${row.record_id}`)

export const statusOf = (row) => (row.status === 'waiting' ? { label: 'Waiting to sign in', tone: 'amber' } : { label: 'Signed in', tone: 'green' })

// The last sign-in, or the deadline of someone who has not replaced the temporary password yet.
export function whenText(row) {
  if (row.status === 'waiting') return row.sign_in_by ? `Must sign in by ${formatDate(row.sign_in_by)}` : '—'
  return row.last_login ? `Last signed in ${formatDate(row.last_login)}` : '—'
}

export function accountsQuery({ type, search, barangay, status, page }) {
  const params = new URLSearchParams({ type, page: String(page) })
  if (search) params.set('search', search)
  if (barangay) params.set('barangay', barangay)
  if (status) params.set('status', status)
  return params.toString()
}
