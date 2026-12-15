// The Assistance Distribution Report: what a confirmation just recorded, as a printable document for the office. Pure (no screen,
// no network); the print itself is printSpec() from the disaster report document, the same one the harvest report uses.
import { formatAssistanceQuantity } from './assistanceFieldHelpers.js'
import { timeText } from './assistanceStatus.js'

const SECTORS = { crop: 'Crop (Farmers)', fisheries: 'Fisheries (Fisherfolk)' }

const fmt = (value) => (value
  ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${String(value).slice(0, 10)}T00:00:00`))
  : '')

export const beneficiaryName = (record) => record.farmer_full_name || record.fisherfolk_full_name || record.name || '—'

// The assistance's name in a report: its type, and the item when there is one ("Seeds — Palay (Rice)"). Quantities are still formatted by type.
const assistanceLabel = (r) => (r.item ? `${r.assistance_type || 'Assistance'} — ${r.item}` : r.assistance_type)

const unique = (values) => [...new Set(values.filter(Boolean))]
const byText = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })

// records: the assistance rows that were confirmed (or just distributed); confirmedOn: the day of the confirmation (an ISO date or datetime);
// dateLabel: what that day is called in the header ('Date Distributed' for a report printed right after distributing).
export function buildAssistanceReportSpec({ domain = 'crop', records, confirmedOn, organizationName = '', note = '', dateLabel = 'Date Confirmed' }) {
  const day = String(confirmedOn || '').slice(0, 10)
  const firstId = Math.min(...records.map((r) => Number(r.id)).filter(Number.isFinite))
  const reference = `AD-${day.replace(/-/g, '')}-${String(firstId).padStart(6, '0')}`

  const sorted = [...records].sort((a, b) => byText(beneficiaryName(a), beneficiaryName(b)))
  // A report of several organizations' members says which organization each beneficiary belongs to.
  const orgNames = unique(records.map((r) => r.organization_name))
  const orgColumn = orgNames.length > 1
  const dates = records.map((r) => r.date_given).filter(Boolean).sort()
  const dateGiven = dates.length === 0 ? '' : (dates[0] === dates.at(-1) ? fmt(dates[0]) : `${fmt(dates[0])} to ${fmt(dates.at(-1))}`)
  const agencies = unique(records.flatMap((r) => r.source_agencies || [])).sort(byText)
  const times = unique(records.map((r) => r.distribution_time)).sort()
  const places = unique(records.map((r) => r.distribution_place)).sort(byText)

  const sections = [
    {
      title: 'Summary',
      rows: [
        ['Beneficiaries', String(records.length)],
        ['Assistance', unique(records.map(assistanceLabel)).sort(byText).join(', ')],
        ...(agencies.length ? [['Source agencies', agencies.join(', ')]] : []),
        ...(dateGiven ? [['Date given', dateGiven]] : []),
        ...(times.length ? [['Time', times.map(timeText).join(', ')]] : []),
        ...(places.length ? [['Place', places.join(', ')]] : []),
      ],
    },
    {
      title: 'Beneficiaries',
      table: {
        head: ['No.', 'Beneficiary', ...(orgColumn ? ['Organization'] : []), 'Barangay', 'Assistance', 'Quantity / Amount', 'Source Agency', 'Date Given'],
        rows: sorted.map((r, i) => [
          String(i + 1), beneficiaryName(r), ...(orgColumn ? [r.organization_name || '—'] : []),
          r.farmer_barangay || r.fisherfolk_barangay || r.barangay || '—', assistanceLabel(r) || '—',
          String(formatAssistanceQuantity(r.assistance_type, r.quantity) || '—'), (r.source_agencies || []).join(', ') || '—', fmt(r.date_given) || '—',
        ]),
        boldRows: new Set(),
      },
    },
  ]
  if (note && String(note).trim()) sections.push({ title: 'Notes', paragraphs: [String(note).trim()], empty: '' })

  return {
    title: 'ASSISTANCE DISTRIBUTION REPORT',
    reference,
    header: [
      ['Reference No.', reference],
      [dateLabel, fmt(day)],
      ['Sector', SECTORS[domain] || SECTORS.crop],
      ...(organizationName ? [['Organization', organizationName]] : orgNames.length === 1 ? [['Organization', orgNames[0]]] : []),
    ],
    sections,
    photos: [],
    footerLabel: 'assistance record',
    signatures: ['Prepared by', 'Noted by'],
  }
}
