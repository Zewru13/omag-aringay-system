// What the Borrow equipment page of a farmer or fisherfolk lists, as cards (Account/RecordCard.jsx draws them). `groups` is the server's
// answer: for each organization the person belongs to, its Good equipment and the person's own loans. No screen and no network here.
import { formatDate } from '../../utils/dateFormat.js'
import { groupEquipment } from '../../utils/equipmentLoans.js'

// A name typed by hand is stored as "Other — Tractor": here it is just the Tractor.
const plainName = (name) => String(name || 'Equipment').replace(/^Other — /, '')
const facts = (pairs) => pairs.filter(([, value]) => value)
const dayOf = (value) => (value ? formatDate(value) : null)

// One card for each kind of equipment, whatever the number of batches (`lines`) behind it.
export const availableCards = (groups) => groups.flatMap((group) => groupEquipment(group.equipment).map((g) => ({
  id: `${group.organization.id}:${g.id}`,
  name: plainName(g.label),
  available: g.available,
  lines: g.lines,
  card: {
    name: plainName(g.label),
    meta: `${g.available} available`,
    facts: facts([['From', group.organization.name], ['Remarks', [...new Set(g.lines.map((l) => l.remarks).filter(Boolean))].join('; ')]]),
  },
})))

export const loanCards = (groups) => groups.flatMap((group) => group.loans.map((loan) => ({
  ...loan,
  card: {
    name: plainName(loan.equipment_name),
    meta: `${loan.quantity} ${Number(loan.quantity) === 1 ? 'unit' : 'units'}`,
    late: Boolean(loan.overdue),
    line: loan.status === 'RETURN_PENDING' ? 'Waiting for the organization to confirm the return' : null,
    facts: facts([
      ['Borrowed', dayOf(loan.borrowed_at)],
      ['Return by', loan.status === 'RETURNED' ? null : dayOf(loan.due_date)],
      ['Returned', loan.status === 'RETURNED' ? dayOf(loan.returned_at) : null],
      ['Reason', loan.reject_reason],
      ['From', group.organization.name],
    ]),
  },
})))

const PAST = ['RETURNED', 'REJECTED', 'CANCELLED']
export const LOAN_SECTIONS = [
  { key: 'open', label: 'My loans and requests', match: (loan) => !PAST.includes(loan.status) },
  { key: 'past', label: 'Past loans', match: (loan) => PAST.includes(loan.status) },
]
