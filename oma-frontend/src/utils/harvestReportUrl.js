// The harvest report of saved harvest records (GET /reports/harvest-record/): kind 'crop' or 'fish', one record or several saved together.
const prefix = (kind) => (kind === 'crop' ? 'HR' : 'FHR')

export const harvestReportUrl = (kind, ids) => `/reports/harvest-record/?kind=${kind}&ids=${ids.join(',')}`

export const harvestReportName = (kind, ids) => `harvest_report_${prefix(kind)}-${String(Math.min(...ids)).padStart(6, '0')}.pdf`
