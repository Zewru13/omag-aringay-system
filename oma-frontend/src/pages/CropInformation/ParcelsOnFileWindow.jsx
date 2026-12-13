import { useEffect, useState } from 'react'
import { Download, MapPin } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { FormCell, FormRow, FormRows, FormSection, FormValue } from '../../components/UI/FormTable.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { formatDate } from '../../utils/dateFormat.js'
import { downloadFile } from '../../utils/fileDownload.js'
import { registeredText, reportAddress } from './parcelsOnFile.js'

// One farmer's parcels as they are on file, over the Add Farm Parcels form (which stays as typed): each parcel's details and crops,
// the assistance the farmer has received, and the report of all the parcels or of one.

// A short table inside a section; on a phone it scrolls sideways.
function Table({ label, head, rows, empty }) {
  if (rows.length === 0) return <p className="border-t border-[#F0F4F0] px-3 py-3 text-[13px] text-[#7A8E7A]">{empty}</p>
  return (
    <div className="overflow-x-auto border-t border-[#F0F4F0]">
      <table className="w-full min-w-[34rem] text-left text-[13px] text-[#1A2B1A]" aria-label={label}>
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-[#4A5E4A]">
            {head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-t border-[#F0F4F0]">
              {cells.map((cell, j) => <td key={j} className="px-3 py-2 align-top">{cell || '—'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Parcel({ parcel, busy, onDownload }) {
  const title = `Parcel ${parcel.parcel_number || '(no number)'}`
  const owner = [parcel.land_owner_name, parcel.land_owner_rsbsa_number].filter(Boolean).join(' / ')
  const value = (label, text, wide = false) => <FormCell label={label} wide={wide}><FormValue>{text}</FormValue></FormCell>
  const crops = [
    ...parcel.crops.map((c) => [c.name, c.variety, c.area, c.date_planted && formatDate(c.date_planted), c.expected_harvest && formatDate(c.expected_harvest), c.status]),
    ...parcel.listed_crops.map((c) => [c.name, c.variety, c.area, '', '', 'Listed on the parcel']),
  ]
  return (
    <FormSection title={title}>
      <FormRows label={`${title} details`}>
        <FormRow>{value('Barangay', parcel.barangay)}{value('Area (ha)', parcel.area_hectares)}</FormRow>
        <FormRow>{value('Land Ownership', parcel.land_ownership)}{value('Land Owner', owner)}</FormRow>
        <FormRow>{value('Farm Type', parcel.farm_type)}{value('Cropping Schedule', parcel.cropping_schedule)}</FormRow>
        <FormRow>{value('Tax Dec No.', parcel.tax_declaration_number)}{value('Classifications', parcel.classifications.join(', '))}</FormRow>
        <FormRow>{value('Date Registered', registeredText(parcel), true)}</FormRow>
      </FormRows>
      <Table label={`Crops on ${title}`} head={['Crop', 'Variety', 'Area (ha)', 'Planted', 'Expected harvest', 'Status']} rows={crops}
        empty="No crops on this parcel." />
      <div className="flex justify-end border-t border-[#F0F4F0] px-3 py-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onDownload}>
          <Download size={13} aria-hidden="true" /> Report of this parcel
        </Button>
      </div>
    </FormSection>
  )
}

export default function ParcelsOnFileWindow({ farmerId, farmerName, onClose }) {
  const [version, setVersion] = useState(0)
  const [data, setData] = useState({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  const [downloadError, setDownloadError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.get(`/farmers/${farmerId}/parcels/overview/`)
      .then(({ data: got }) => { if (!cancelled) setData({ state: 'ready', ...got }) })
      .catch(() => { if (!cancelled) setData({ state: 'failed' }) })
    return () => { cancelled = true }
  }, [farmerId, version])

  const download = async (parcelId) => {
    setBusy(true)
    setDownloadError('')
    try {
      await downloadFile(api, reportAddress(farmerId, parcelId), `farm_parcels_${farmerId}.pdf`)
    } catch {
      setDownloadError('The report could not be downloaded. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const ready = data.state === 'ready'
  return (
    <ModalShell
      title={`Parcels of ${farmerName}`}
      subtitle="What is on file for this farmer."
      icon={MapPin}
      onClose={onClose}
      maxWidth="max-w-3xl"
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          <Button type="button" disabled={!ready || busy} onClick={() => download()}>
            <Download size={14} aria-hidden="true" /> Download report
          </Button>
        </>
      )}
    >
      <div className="space-y-3">
        {downloadError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{downloadError}</p>}
        {data.state === 'loading' && <p className="text-[13px] italic text-[#7A8E7A]">Loading the parcels…</p>}
        {data.state === 'failed' && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">
            The parcels could not be loaded.
            <Button type="button" variant="outline" size="sm" onClick={() => { setData({ state: 'loading' }); setVersion((v) => v + 1) }}>Try again</Button>
          </div>
        )}
        {ready && data.parcels.length === 0 && <p className="text-[13px] text-[#7A8E7A]">No farm parcels on record.</p>}
        {ready && data.parcels.map((parcel) => <Parcel key={parcel.id} parcel={parcel} busy={busy} onDownload={() => download(parcel.id)} />)}
        {ready && (
          <FormSection title={`Assistance received by ${data.farmer.name}: ${data.assistance.length}`}>
            <Table label="Assistance received" head={['Date', 'Type', 'Item', 'Quantity', 'Source agency']} empty="No assistance on record."
              rows={data.assistance.map((a) => [a.date && formatDate(a.date), a.type, a.item, a.quantity, a.agencies.join(', ')])} />
          </FormSection>
        )}
      </div>
    </ModalShell>
  )
}
