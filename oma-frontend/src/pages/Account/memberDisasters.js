// The small rules of a cooperative's "Member disasters" page. No screen and no network.

// Each member who has something a disaster can hit, once, by name, with how many (`records` carry member_id and member_name).
export function membersWithRecords(records) {
  const byId = new Map()
  for (const record of records || []) {
    const found = byId.get(record.member_id)
    if (found) found.count += 1
    else byId.set(record.member_id, { id: record.member_id, name: record.member_name, count: 1 })
  }
  return [...byId.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)))
}

export const recordsOf = (records, memberId) => (records || []).filter((record) => record.member_id === memberId)

// Everything the search box looks at: the member's name too.
export const reportedText = (row) => [row.farmer_name, row.fisherfolk_name, row.disaster_type_label, row.crop, row.affected_stock, row.report_number].filter(Boolean).join(' ')

// Why there is nothing to report on. `memberCount` is how many members the cooperative may report for; `what` names what they lack.
export const nothingToReportText = (memberCount, what) => (memberCount === 0
  ? 'There is no member you can report for. Members with an activated account report their own disasters.'
  : `None of your members without an activated account has ${what} right now.`)
