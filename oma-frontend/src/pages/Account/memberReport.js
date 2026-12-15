// A cooperative's Reports page: which reports it offers, what each date filter means and what is asked of
// GET /organizations/member-reports/. No screen and no network here.
import { dateRangeProblem } from '../../utils/dateRange.js'

// [id (the server's `report`), tab label, what the From / To dates are about]
const REPORTS = [
  ['members', 'Members', 'Joined'],
  ['records', 'Crops', 'Planted'],
  ['harvests', 'Harvests', 'Harvested'],
  ['losses', 'Losses and disasters', 'Happened'],
  ['assistance', 'Assistance', 'Given'],
  ['equipment', 'Equipment', 'Borrowed'],
]
// A fisherfolk cooperative's records are stocks in ponds and cages, not crops.
const FISHERFOLK_WORDS = { records: ['Stocks', 'Stocked'] }

const wordsOf = (kind, [id, label, dated]) => (kind === 'FISHERFOLK' && FISHERFOLK_WORDS[id]) || [label, dated]

export const reportTabs = (kind) => REPORTS.map((report) => ({ id: report[0], label: wordsOf(kind, report)[0] }))

export const dateLabel = (kind, id) => wordsOf(kind, REPORTS.find((report) => report[0] === id))[1]

// The dates are left out while the range is typed backwards (the server refuses it).
export function reportParams(report, from, to) {
  const usable = !dateRangeProblem(from, to)
  return { report, date_from: usable ? from : '', date_to: usable ? to : '' }
}

export const reportStem = (id) => `organization_${id}_report`
