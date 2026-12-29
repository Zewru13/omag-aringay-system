import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../UI/Button.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { downloadFile } from '../../utils/fileDownload.js'
import { harvestReportName, harvestReportUrl } from '../../utils/harvestReportUrl.js'
import { printPdf } from '../../utils/printPdf.js'

// Download report and Print report of saved harvest records. Both are the one PDF the server makes from what was saved.
export default function HarvestReportButtons({ kind, ids, size }) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState('')

  const run = async (action, work, failed) => {
    setBusy(action)
    try {
      await work()
    } catch {
      showToast(failed, 'error')
    } finally { setBusy('') }
  }
  const download = () => run('download', () => downloadFile(api, harvestReportUrl(kind, ids), harvestReportName(kind, ids)),
    'The report could not be downloaded. Please try again.')
  const print = () => run('print', () => printPdf(api, harvestReportUrl(kind, ids)), 'The report could not be printed. Please try again.')

  return (
    <>
      <Button type="button" variant="outline" size={size} icon={Download} onClick={download} isLoading={busy === 'download'} disabled={Boolean(busy)}>Download report</Button>
      <Button type="button" size={size} icon={Printer} onClick={print} isLoading={busy === 'print'} disabled={Boolean(busy)}>Print report</Button>
    </>
  )
}
