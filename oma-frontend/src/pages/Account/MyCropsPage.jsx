import { useAuth } from '../../context/AuthContext.jsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import DisasterIndicator from '../../components/UI/DisasterIndicator.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { formatDate } from '../../utils/dateFormat.js'
import fetchAllPages from '../Citizen/fetchAllPages.js'
import ForceHarvestCropsModal from '../CropInformation/ForceHarvestCropsModal.jsx'
import { growingCrops } from '../Monitoring/bulkCropLog.js'
import CropDetailsModal from '../Monitoring/CropDetailsModal.jsx'
import LogActivityManyCropsModal from '../Monitoring/LogActivityManyCropsModal.jsx'
import { DisasterReportModal, RecordHarvestFromMonitoringModal, ViewLogsModal } from '../Monitoring/CropMonitoringPage.jsx'
import { harvestGateInfo } from '../Monitoring/harvestGateInfo.js'
import AccountPage from './AccountPage.jsx'
import { inYear, searchRows, yearsOf } from './accountSearch.js'
import ListTools from './ListTools.jsx'
import { CROP_SECTIONS, cropDate, cropHarvestDate, cropMainAction, cropStatusLabel, cropText, sortCrops } from './myCrops.js'
import RecordList from './RecordList.jsx'
import StatusBadge from './StatusBadge.jsx'

// The farmer's Crops page: every crop the office has on record for them, in sections (Growing, Ready to harvest, Harvested, Lost).
// Each row leads with what the farmer does next (Log activity, or Record harvest once the crop is ready) and Details. The forms are
// the office's own windows (Log Activity, Record Harvest, Force Harvest, Crop Details, Report Disaster); this page only lists and opens them.
// The backend limits the list to the farmer's own crops.

const ALL_CROPS = 'Planted,Near Harvest,Harvested,Total Loss'

const COLUMNS = [
  {
    key: 'crop', label: 'Crop', phone: 'title',
    render: (r) => (r.variety_used ? `${r.crop_type_name || 'Crop'} (${r.variety_used})` : r.crop_type_name || 'Crop'),
  },
  { key: 'area', label: 'Area (ha)', align: 'right', phone: 'hide', render: (r) => (r.area_planted_ha != null ? Number(r.area_planted_ha).toFixed(2) : null) },
  { key: 'farm_location_barangay', label: 'Location' },
  { key: 'planted', label: 'Date planted', phone: 'hide', render: (r) => formatDate(r.date_planted) },
  { key: 'harvest', label: 'Harvest date', render: (r) => formatDate(cropHarvestDate(r)) },
  {
    key: 'status', label: 'Status', phone: 'badge',
    render: (r) => (
      <span className="inline-flex items-center gap-1.5">
        <StatusBadge status={r.status}>{cropStatusLabel(r)}</StatusBadge>
        <DisasterIndicator disastersCount={r.disasters_count} />
      </span>
    ),
  },
]

export default function MyCropsPage() {
  const { actingFor } = useAuth()   // a cooperative here works for this member
  const { showToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [crops, setCrops] = useState([])
  const [state, setState] = useState('loading')
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [year, setYear] = useState('')
  const [open, setOpen] = useState(null)     // { kind: 'details' | 'activity' | 'many' | 'harvest' | 'force' | 'disaster', crop }

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const retry = () => { setState('loading'); reload() }
  useEffect(() => {
    let cancelled = false
    fetchAllPages('/production/monitoring/', { status: ALL_CROPS })
      .then((rows) => { if (!cancelled) { setCrops(rows); setState('ready') } })
      .catch(() => { if (!cancelled) setState('failed') })
    return () => { cancelled = true }
  }, [version])

  // ?record=<id> (a link from Home or a notification): open that crop's details. The endpoint applies the usual access rules, so a
  // record that cannot be opened simply does not open.
  const linkedId = searchParams.get('record')
  useEffect(() => {
    if (!linkedId) return undefined
    let cancelled = false
    api.get(`/production/monitoring/${linkedId}/`)
      .then((res) => { if (!cancelled) setOpen({ kind: 'details', crop: res.data }) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [linkedId])

  // ?open=log (Home's Log activity): the log of the only crop still growing, or the one for many crops. Closing uses the link up.
  const [linkUsed, setLinkUsed] = useState(false)
  const growing = growingCrops(crops)
  const linked = searchParams.get('open') === 'log' && !linkUsed && state === 'ready' && growing.length > 0
    ? (growing.length > 1 ? { kind: 'many' } : { kind: 'activity', crop: growing[0] })
    : null
  const shown = open || linked
  const close = () => {
    setOpen(null)
    if (searchParams.get('open')) { setLinkUsed(true); setSearchParams({}, { replace: true }) }
  }
  // Record Harvest opens only when the crop may be harvested; otherwise the reason is shown.
  const openHarvest = (crop) => {
    const gate = harvestGateInfo(crop)
    if (gate.gated) showToast(gate.message, 'error')
    else setOpen({ kind: 'harvest', crop })
  }

  const rows = useMemo(
    () => sortCrops(inYear(searchRows(crops, search, cropText), year, cropDate)),
    [crops, search, year],
  )
  const actions = (crop) => {
    const main = cropMainAction(crop, harvestGateInfo(crop))
    return [
      main === 'harvest' && { label: 'Record harvest', primary: true, onClick: () => openHarvest(crop) },
      main === 'activity' && { label: 'Log activity', primary: true, onClick: () => setOpen({ kind: 'activity', crop }) },
      { label: 'Details', onClick: () => setOpen({ kind: 'details', crop }) },
    ].filter(Boolean)
  }
  const narrowed = Boolean(search.trim() || year)

  return (
    <AccountPage
      title={actingFor ? 'Crops' : 'My crops'}
      helper={actingFor ? `Every crop the office has on record for ${actingFor.name}.` : 'Every crop the office has on record for you.'}
      // The same work done on many crops in a day is logged once, not crop by crop.
      action={state === 'ready' && growing.length > 1 ? <Button icon={ClipboardList} onClick={() => setOpen({ kind: 'many' })}>Log activity on many crops</Button> : null}
    >
      {state === 'ready' && crops.length > 0 && (
        <ListTools search={search} onSearch={setSearch} placeholder="Search crop or place" years={yearsOf(crops, cropDate)} year={year} onYear={setYear} />
      )}
      <RecordList
        columns={COLUMNS}
        rows={rows}
        sections={CROP_SECTIONS}
        state={state}
        onRetry={retry}
        what={actingFor ? 'these crops' : 'your crops'}
        actions={actions}
        empty={narrowed
          ? { title: 'No crop matches', hint: 'Try another word or another year.' }
          : { title: 'No crops yet', hint: 'Your crops appear here once the office registers them.' }}
      />

      {open?.kind === 'details' && (
        <CropDetailsModal
          record={open.crop}
          onClose={close}
          allowForce
          onAction={(action) => {
            const crop = open.crop
            if (action === 'activity') setOpen({ kind: 'activity', crop })
            else if (action === 'disaster') setOpen({ kind: 'disaster', crop })
            else if (action === 'force') setOpen({ kind: 'force', crop })
            else if (action === 'harvest') { close(); openHarvest(crop) }
            else close()
          }}
        />
      )}
      {shown?.kind === 'activity' && <ViewLogsModal record={shown.crop} onClose={close} onLogAdded={reload} />}
      {shown?.kind === 'many' && <LogActivityManyCropsModal onClose={close} onDone={() => { close(); reload() }} />}
      {open?.kind === 'harvest' && <RecordHarvestFromMonitoringModal record={open.crop} onClose={close} onSuccess={reload} />}
      {open?.kind === 'disaster' && <DisasterReportModal record={open.crop} onClose={close} onSuccess={reload} />}
      {open?.kind === 'force' && (
        // The crops offered are the farmer's own (the server limits the list to them); this crop starts ticked.
        <ForceHarvestCropsModal
          farmer={{ id: open.crop.farmer, name: open.crop.farmer_name || open.crop.farmer_full_name || 'Farmer' }}
          preselectId={open.crop.id}
          onClose={close}
          onDone={reload}
        />
      )}
    </AccountPage>
  )
}
