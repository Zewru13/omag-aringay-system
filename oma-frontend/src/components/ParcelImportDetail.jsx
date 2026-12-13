import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import api from '../api/axiosInstance.js'
import Button from './UI/Button.jsx'
import { FormCell, FormRow, FormRows, FormSection, FormValue } from './UI/FormTable.jsx'
import { downloadFile } from '../utils/fileDownload.js'
import { dateTimeText, goneText, importReportAddress, uploadedByText } from '../utils/recentImports.js'

// One parcel import: who added it and when, the file, what it added, and the same as a PDF. Backend: farmers/parcel_import_report.py.

const HEAD = ['Farmer', 'RSBSA No.', 'Parcel No.', 'Barangay', 'Area (ha)', 'Crop']
const ERROR_BOX = 'rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700'

export default function ParcelImportDetail({ batchId }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [downloadFailed, setDownloadFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    api.get(`/farmers/parcel-imports/${batchId}/`)
      .then((r) => { if (!cancelled) setData(r.data) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [batchId])

  const download = async () => {
    setBusy(true)
    setDownloadFailed(false)
    try {
      await downloadFile(api, importReportAddress(batchId), 'parcel_import.pdf')
    } catch {
      setDownloadFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (failed) return <p role="alert" className={ERROR_BOX}>This import could not be loaded. Go back and open it again.</p>
  if (!data) return <p className="text-[13px] italic text-[#7A8E7A]">Loading the import…</p>

  const value = (label, text) => <FormCell label={label}><FormValue>{text}</FormValue></FormCell>
  return (
    <div className="space-y-3">
      <FormSection title="Import">
        <FormRows label="Import details">
          <FormRow>{value('Uploaded by', uploadedByText(data))}{value('Date and time', dateTimeText(data.created_at))}</FormRow>
          <FormRow>{value('File', data.file_name || '—')}{value('Records added', `${data.row_count}${data.undone ? ' (undone)' : ''}`)}</FormRow>
        </FormRows>
      </FormSection>

      <FormSection title="Added by this import">
        {data.rows.length > 0 && goneText(data.gone) && <p className="border-t border-[#F0F4F0] px-3 py-2 text-[12.5px] text-[#7A8E7A]">{goneText(data.gone)}</p>}
        {data.rows.length === 0 ? (
          <p className="border-t border-[#F0F4F0] px-3 py-3 text-[13px] text-[#7A8E7A]">Everything this import added has since been removed.</p>
        ) : (
          <div className="max-h-72 overflow-auto border-t border-[#F0F4F0]">
            <table className="w-full min-w-[38rem] text-left text-[13px] text-[#1A2B1A]" aria-label="Added by this import">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-[#4A5E4A]">
                  {HEAD.map((h) => <th key={h} scope="col" className="sticky top-0 bg-white px-3 py-2 font-semibold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={i} className="border-t border-[#F0F4F0]">
                    {[r.farmer, r.rsbsa, r.parcel_number, r.barangay, r.area_hectares, r.crop].map((cell, j) => (
                      <td key={HEAD[j]} className="px-3 py-2 align-top">{cell || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </FormSection>

      {downloadFailed && <p role="alert" className={ERROR_BOX}>The report could not be downloaded. Try again.</p>}
      <div className="flex justify-end">
        <Button type="button" variant="outline" disabled={busy} className="max-sm:w-full" onClick={download}>
          <Download size={14} aria-hidden="true" /> Download report
        </Button>
      </div>
    </div>
  )
}
