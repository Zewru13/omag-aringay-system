import { useState } from 'react'
import { TrendingUp } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { DetailTable, FormSection } from '../../components/UI/FormTable.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import useConfirm from '../../components/UI/useConfirm.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { countdownText, fmtShortDate } from '../../utils/forecastDates.js'
import { actualYieldFacts, timingFacts, timingText, varianceLongLabel } from './cropForecastActuals.js'
import { ActualDateCell, ActualYieldCell, ForecastStatus } from './ForecastCells.jsx'
import { FORECAST_WORDS } from './forecastRecord.js'
import HarvestVarianceDetails from './HarvestVarianceDetails.jsx'

const DRAFT = { crop: 'forecast-remarks', fish: 'stocking-forecast-remarks' }

const Note = ({ children }) => <span className="mt-0.5 block text-[12px] text-[#7A8E7A]">{children}</span>

// The office's remarks on a forecast. What is typed is a draft: still here when the window is opened again (see hooks/useDraftForm.js).
function Remarks({ record, onUpdated }) {
  const [confirm, confirmDialog] = useConfirm()
  const { showToast } = useToast()
  const saved = record.notes || ''
  const draft = useDraftForm(`${DRAFT[record.kind]}:${record.id}`)
  const [notes, setNotes] = useDraftField(draft, 'notes', saved)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!(await confirm({ title: 'Save these remarks?' }))) return
    setSaving(true)
    try {
      if (record.kind === 'crop') await api.patch(`/production/monitoring/${record.id}/`, { notes })
      else await api.patch(`/fisheries/stocking/${record.id}/`, { notes })
      showToast('Remarks saved.', 'success')
      draft.clear()
      onUpdated?.()
    } catch {
      showToast('Failed to save remarks.', 'error')
    } finally { setSaving(false) }
  }

  return (
    <>
      <DraftBanner draft={draft} />
      <FormSection title="Remarks">
        <div className="p-3">
          <textarea rows={3} aria-label="Remarks" className={baseInputClasses} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add remarks or observations..." />
          <div className="mt-2 flex justify-end">
            <Button type="button" onClick={save} disabled={saving || notes === saved} variant="primary">{saving ? 'Saving…' : 'Save remarks'}</Button>
          </div>
        </div>
      </FormSection>
      {confirmDialog}
    </>
  )
}

// The forecast of one crop or stocking (`record` in the shape of forecastRecord.js), the same window for every account. Only the office sees and
// writes the remarks.
export default function ForecastDetails({ record, onClose, onUpdated }) {
  const { isFarmer, isFisherfolk, isOrg } = useAuth()
  const [harvests, setHarvests] = useState(false)
  const words = FORECAST_WORDS[record.kind]
  const actual = actualYieldFacts(record)
  const timing = timingFacts(record)
  const fish = record.kind === 'fish'
  if (harvests) return <HarvestVarianceDetails record={record} onClose={() => setHarvests(false)} />

  return (
    <ModalShell
      title={`${record.name || '—'} forecast`}
      subtitle={[record.person, record.place].filter(Boolean).join(' · ')}
      icon={TrendingUp}
      onClose={onClose}
      maxWidth="max-w-2xl"
      footer={(
        <>
          {fish && record.harvest_count > 0 && <Button type="button" variant="secondary" onClick={() => setHarvests(true)}>Harvest records and logs</Button>}
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
        </>
      )}
    >
      <div className="space-y-4">
        <DetailTable title="Harvest" fields={[
          { label: 'Expected Harvest', value: <>{fmtShortDate(record.expected_harvest_date)}{record.growing && record.expected_harvest_date && <Note>{countdownText(record.expected_harvest_date)}</Note>}</> },
          { label: 'Status', value: <ForecastStatus rec={record} /> },
          { label: 'Estimated Yield', value: record.estimated_yield_kg ? `${Number(record.estimated_yield_kg).toLocaleString('en-US')} kg` : '' },
          { label: record.growing ? 'Harvested So Far' : 'Actual Yield', hidden: actual.kgText === '—', value: <><ActualYieldCell rec={record} /> kg{actual.v && <Note>{varianceLongLabel(actual.v)}</Note>}</> },
          { label: 'Actual Harvest Date', hidden: !timing, value: <><ActualDateCell rec={record} />{timing && timingText(timing) && <Note>{timingText(timing)}</Note>}</> },
        ]} />
        <DetailTable title={fish ? 'Stock' : 'Crop'} fields={[
          { label: words.group, value: record.name },
          { label: fish ? 'Culture System' : 'Variety', value: fish ? record.culture_type : record.variety_used },
          { label: words.size, value: fish ? record.size.split(' ')[0] : record.size },
          { label: words.started, value: fmtShortDate(record.started) },
        ]} />
        <DetailTable title={`${words.person} and Location`} fields={[
          { label: words.person, value: record.person }, { label: 'Barangay', value: record.place }, { label: 'Organization', value: record.organization_name || 'None' },
        ]} />
        {!isFarmer && !isFisherfolk && !isOrg && <Remarks record={record} onUpdated={onUpdated} />}
      </div>
    </ModalShell>
  )
}
