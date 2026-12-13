// Wording for the list of recent imports (components/ImportUndoPanel.jsx) and for one parcel import's details
// (components/ParcelImportDetail.jsx). Only parcel imports can be viewed; the other imports can only be undone.

export const isParcelImport = (type) => type === 'farm_parcels'

export const bannerText = (type) => (isParcelImport(type)
  ? { question: 'See who imported what, or reverse an import made by mistake.', button: 'Recent imports' }
  : { question: 'Committed an import by mistake? You can review and reverse a recent one.', button: 'Undo a recent import' })

const SHOWN = 3
export function farmersText(farmers) {
  if (!farmers?.length) return ''
  const more = farmers.length - SHOWN
  return `${farmers.slice(0, SHOWN).join(', ')}${more > 0 ? ` and ${more} more` : ''}`
}

export const goneText = (n) => {
  if (!n) return ''
  return n === 1 ? '1 record from this import has since been removed.' : `${n} records from this import have since been removed.`
}

export const uploadedByText = ({ uploaded_by: name, role }) => (name ? `${name} (${role})` : 'Not recorded')

export const importReportAddress = (batchId) => `/farmers/parcel-imports/${batchId}/report/?format=pdf`

export const dateTimeText = (iso) => (iso
  ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  : '—')
