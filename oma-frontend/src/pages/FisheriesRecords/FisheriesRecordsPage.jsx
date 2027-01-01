import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import useDebouncedValue from '../../hooks/useDebouncedValue.js'
import { AlertTriangle, ChevronDown, ChevronRight, ClipboardList, Eye, Fish, HelpCircle, Layers, Lock, Pencil, Printer, Unlock, Zap } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import api from '../../api/axiosInstance.js'
import RowActions from '../../components/UI/RowActions.jsx'
import DisasterIndicator from '../../components/UI/DisasterIndicator.jsx'
import FishingNetIcon from '../../components/UI/FishingNetIcon.jsx'
import HarvestVarianceBadge from '../../components/UI/HarvestVarianceBadge.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import DateRangeFields from '../../components/UI/DateRangeFields.jsx'
import { dateRangeParams } from '../../utils/dateRange.js'
import { cycleReport } from '../Monitoring/listReports.js'
import ModalShell from '../../components/UI/ModalShell.jsx'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import PaginationBar from '../../components/UI/PaginationBar.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { ownershipLabel } from '../../utils/ownership.js'
import AquacultureCycleDetailModal, { CycleInfoSummary } from '../Monitoring/AquacultureCycleDetailModal.jsx'
import LogActivityModal from '../Monitoring/LogActivityModal.jsx'
import CycleActivityLogsModal from '../Monitoring/CycleActivityLogsModal.jsx'
import MultiFisherfolkDisasterModal from '../Monitoring/MultiFisherfolkDisasterModal.jsx'
import PcicCell from '../../components/UI/PcicCell.jsx'
import DisasterList from '../../components/UI/DisasterList.jsx'
import { statusTone } from '../../utils/statusTones.js'
import LogActivityButton from './LogActivityButton.jsx'
import { rowClickProps } from '../../utils/rowClick.js'
import StartProductionCycleModal from '../Monitoring/StartProductionCycleModal.jsx'
import {
  RecordStockingHarvestModal,
} from './StockingMonitoringModals.jsx'
import EditStockingModal from './EditStockingModal.jsx'
import { ProductionUnitsCards, ProductionUnitsTable } from './ProductionUnitsPanel.jsx'
import useExpandableProductionUnits from './useExpandableProductionUnits.js'
import { fmtLong, fmtShort } from './stockingHelpers.js'
import { stockingHarvestGate as harvestGateInfo } from './stockingHarvestGate.js'
import PcicBadge from '../../components/UI/PcicBadge.jsx'
import OwnershipCell from '../../components/UI/OwnershipCell.jsx'
import { AQUACULTURE_PCIC_OPTIONS } from '../../utils/pcic.js'
import { printSpec } from '../Monitoring/disasterReportDocument.js'
import ForceHarvestModal from './ForceHarvestModal.jsx'
import { ForcedHarvestDetailsModal, ForcedHarvestedStatus } from './ForcedHarvestDetails.jsx'
import { FORCED_UNIT_STATUS, canForceHarvest, cycleStatusText } from './emergencyForceHarvest.js'
import HarvestReportButtons from '../../components/Harvest/HarvestReportButtons.jsx'
import { forceHarvestOff } from '../../utils/readyToHarvest.js'
import useKeptState from '../../hooks/useKeptState.js'
import useOnChange from '../../hooks/useOnChange.js'

const filterSelectCls =
  'rounded-lg border border-[#E2E8E2] bg-[#F9FAF9] px-3 py-[7px] text-[13px] text-[#4A5E4A] focus:border-[#1B4D2E] focus:outline-none'

// ─── helpers ──────────────────────────────────────────────────────────────────

const COLUMNS = [
  { key: 'species_name_cell',   label: 'SPECIES' },
  { key: 'fisherfolk_cell',     label: 'FISHERFOLK' },
  { key: 'pond_location',       label: 'BARANGAY' },
  { key: 'organization_cell',   label: 'ORGANIZATION' },
  { key: 'ownership_cell',      label: 'OWNERSHIP' },
  { key: 'culture_type',        label: 'CULTURE TYPE' },
  { key: 'cycle_cell',          label: 'CYCLE' },
  { key: 'date_stocked_fmt',    label: 'DATE STOCKED' },
  { key: 'expected_harvest_fmt',label: 'EXPECTED HARVEST' },
  { key: 'pcic_cell',           label: 'PCIC INSURED' },
  { key: 'status_cell',         label: 'STATUS' },
  { key: 'actions_cell',        label: 'ACTIONS' },
]

// ─── Detail Modal (Eye) ────────────────────────────────────────────────────────

// Harvest details for a record: one block per harvest record, listing the actual ponds/cages
// linked to it. Loaded from the record's detail endpoint (which nests the harvest records).
function HarvestDetailsSection({ record }) {
  const [harvests, setHarvests] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!record.harvest_count) { setHarvests([]); return }
    let cancelled = false
    api.get(`/fisheries/stocking/${record.id}/`)
      .then(r => { if (!cancelled) setHarvests(r.data.harvests || []) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [record.id, record.harvest_count])

  // Harvested vs remaining ponds/cages, from the backend's harvest_units (harvest <-> production-unit link).
  const units = record.harvest_units || []
  const harvestedUnits = units.filter(u => u.harvested)
  const remainingUnits = units.filter(u => !u.harvested)
  if (!record.harvest_count && harvestedUnits.length === 0) return null

  const fmtKg = (v) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const unitWord = (units[0]?.label || 'Pond').split(' ')[0]
  // Only harvests actually linked to a production unit (backend production_units relation) are primary.
  const linkedHarvests = (harvests || []).filter(h => (h.production_unit_details || []).length > 0)
  // Harvest records with no linked production unit are not listed here, but they can still be reported below.
  if (harvests !== null && harvests.length === 0 && units.length === 0) return null
  return (
    <div className="space-y-3" data-testid="harvest-details">
      <p className="text-[13px] font-semibold text-[#1B4D2E]">Harvest Details</p>
      {failed && <p className="text-[12px] text-rose-600">Failed to load harvest details.</p>}
      {harvests === null && !failed && <p className="text-[12px] text-[#7A8E7A]">Loading harvest details…</p>}
      {linkedHarvests.map(h => {
        const details = h.production_unit_details
        const type = details[0]?.unit_type_label
        const reasons = [...new Set(details.flatMap(d => d.reasons || []))]
        return (
          <div key={h.id} className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[13px]">
            <div>
              <p className="font-medium text-[#4A5E4A]">{details.length > 1 ? `Harvested ${type}s` : `Harvested ${type}`}</p>
              {details.map(d => {
                const own = (h.unit_harvests || []).find(r => r.production_unit === d.id)
                return (
                  <p key={d.id} className="font-semibold text-emerald-700">
                    {d.label} — Harvested{own ? ` (${fmtKg(own.quantity_kg)} kg)` : ''}
                  </p>
                )
              })}
            </div>
            <p><span className="font-medium text-[#4A5E4A]">Harvest Date: </span><span className="font-semibold">{fmtLong(h.harvest_date)}</span></p>
            <p><span className="font-medium text-[#4A5E4A]">Actual Harvest: </span><span className="font-semibold">{fmtKg(h.quantity_kg)} kg</span></p>
            {h.early_late_reason && (
              <p><span className="font-medium text-[#4A5E4A]">Reason for Early Harvest: </span><span className="font-semibold">{h.early_late_reason}</span></p>
            )}
            {h.is_force_harvest && reasons.length > 0 && (
              <p><span className="font-medium text-[#4A5E4A]">Force Harvest: </span><span className="font-semibold">{reasons.join('; ')}</span></p>
            )}
          </div>
        )
      })}
      {harvests?.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2"><HarvestReportButtons kind="fish" ids={harvests.map((h) => h.id)} size="sm" /></div>
      )}
      {units.length > 0 && (
        <div className="rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] px-3 py-2.5 text-[13px]" data-testid="unit-harvest-status">
          <p className="font-medium text-[#4A5E4A]">{`Remaining ${unitWord}s`}</p>
          {remainingUnits.length === 0
            ? <p className="text-[#7A8E7A]">None</p>
            : remainingUnits.map(u => <p key={u.id} className="font-semibold text-[#1A2B1A]">{u.label} — Remaining (Stocked)</p>)}
        </div>
      )}
    </div>
  )
}

// `staffView` (Admin / Focal Person): for a stock linked to a production cycle the top of the window is the cycle's own saved
// details - the very block "View Cycle Details & Logs" shows - so both views carry the same fields and values; the rows below
// are only what the cycle block does not already say. A fisherfolk account, a stock without a cycle, or a cycle that could not be
// loaded keeps the full list of rows.
// Also opened from the fisherfolk's own Cycles page (pages/Account/MyCyclesPage.jsx).
export function StockingDetailModal({ record, onClose, staffView = false }) {
  const wantsCycle = staffView && Boolean(record.production_cycle)
  const [cycle, setCycle] = useState(null)
  const [cycleFailed, setCycleFailed] = useState(false)
  useEffect(() => {
    if (!wantsCycle) return undefined
    let cancelled = false
    api.get(`/monitoring/aquaculture-cycles/${record.production_cycle}/`)
      .then(r => { if (!cancelled) setCycle(r.data) })
      .catch(() => { if (!cancelled) setCycleFailed(true) })
    return () => { cancelled = true }
  }, [wantsCycle, record.production_cycle])
  const cycleLoading = wantsCycle && !cycle && !cycleFailed
  const waterSourceDisplay =
    record.water_source === 'Other' ? (record.water_source_other_specify || 'Other') : record.water_source || '—'
  const fingerlingSourceDisplay =
    record.fingerling_source === 'Other' ? (record.fingerling_source_other_specify || 'Other') : record.fingerling_source || '—'
  const culturePhaseDisplay =
    record.culture_phase === 'Other' ? (record.culture_phase_other_specify || 'Other') : record.culture_phase || '—'
  const fmtNum = (v) => (v == null ? '—' : Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

  const rows = [
    ['Species', record.species_name || '—'],
    ['Category', record.category_name || '—'],
    ['Fisherfolk', record.fisherfolk_name || '—'],
    ['Pond Location', record.pond_location_barangay || '—'],
    ['Culture Type', record.culture_type || '—'],
    ['Culture Phase', culturePhaseDisplay],
    ['Season / Year', `${record.season || '—'} ${record.year || ''}`],
    ['Date Stocked', fmtLong(record.date_stocked)],
    ['PCIC Insurance', <PcicBadge key="pcic" insured={record.has_pcic_insurance} url={record.pcic_form_photo} photos={record.pcic_form_photos} none="No" />],
    ['Area (ha)', record.area_hectares ? Number(record.area_hectares).toFixed(4) : '—'],
    ['Number of Fingerlings', record.number_of_fingerlings ?? '—'],
    ['Water Source', waterSourceDisplay],
    ['Number of Units', record.number_of_units ?? '—'],
    ['Unit Dimensions', record.unit_dimensions || '—'],
    ['Fingerling Source', fingerlingSourceDisplay],
    ['Avg Fingerling Size', record.avg_fingerling_size || '—'],
    ['Expected Harvest Date', fmtLong(record.expected_harvest_date)],
    [
      'Total Harvested (kg)',
      <span className="flex items-center justify-end gap-1.5" key="thk">
        {fmtNum(record.total_harvested_kg)}
        <HarvestVarianceBadge days={record.harvest_variance_days} />
      </span>,
    ],
    ['Estimated Harvest (kg)', fmtNum(record.estimated_harvest_kg)],
    ['Stocking Density (fingerlings/ha)', record.stocking_density ?? '—'],
    ['Production Cycle', record.production_cycle_no ? `#${record.production_cycle_no}` : '—'],
    ['Status', record.display_status || record.status || '—'],
    ['Notes', record.notes || '—'],
  ]
  // What the cycle block above does not already say. The stocking's status is the one the table shows (Forced Harvested included).
  const stockStatus = cycleStatusText(record) === FORCED_UNIT_STATUS
    ? <ForcedHarvestedStatus harvestIds={(record.forced_harvests || []).map(f => f.id)} />
    : <StatusPill tone={statusTone(cycleStatusText(record))}>{cycleStatusText(record)}</StatusPill>
  const restRows = [
    ['Category', record.category_name || '—'],
    ['Season / Year', `${record.season || '—'} ${record.year || ''}`],
    ['Water Source', waterSourceDisplay],
    ['Avg Fingerling Size', record.avg_fingerling_size || '—'],
    rows.find(r => r[0] === 'Total Harvested (kg)'),
    ['Stocking Density (fingerlings/ha)', record.stocking_density ?? '—'],
    ['Production Cycle', record.production_cycle_no ? `#${record.production_cycle_no}` : '—'],
    ['Status', stockStatus],
  ]
  const shownRows = cycle ? restRows : rows

  return (
    <ModalShell
      title={`Stocking Record — ${record.species_name}`}
      subtitle="Read-only detail view"
      icon={Eye}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        {cycleLoading && <p className="text-[12px] text-[#7A8E7A]">Loading details…</p>}
        {cycle && <CycleInfoSummary cycle={cycle} hideStatus />}
        {!cycleLoading && (
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {shownRows.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 border-b border-[#F0F4F0] pb-2">
              <span className="text-[12px] font-medium text-[#7A8E7A]">{label}</span>
              <span className="text-right text-[13px] font-semibold text-[#1A2B1A]">{value}</span>
            </div>
          ))}
        </div>
        )}

        <HarvestDetailsSection record={record} />

        <section>
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#4A5E4A]">Disasters recorded</h3>
          <DisasterList url="/fisheries/disaster-reports/" params={{ stocking: record.id }} />
        </section>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] p-3 text-center">
            <p className="text-[20px] font-bold text-[#1B4D2E]">{record.log_count ?? 0}</p>
            <p className="text-[11px] text-[#7A8E7A]">Activity Log(s)</p>
          </div>
          <div className="rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] p-3 text-center">
            <p className="text-[20px] font-bold text-[#1B4D2E]">{record.disaster_report_count ?? 0}</p>
            <p className="text-[11px] text-[#7A8E7A]">Disaster Report(s)</p>
          </div>
          <div className="rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] p-3 text-center">
            <p className="text-[20px] font-bold text-[#1B4D2E]">{record.harvest_count ?? 0}</p>
            <p className="text-[11px] text-[#7A8E7A]">Harvest Record(s)</p>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

// ─── Row Actions Menu (⋮): CRUD group (View Details / Edit) + lifecycle group ──
// (View Logs / Record Harvest / Report Disaster / Force Unlock), one merged
// menu — Batch B. Previously two separate ⋮ menus plus a standalone Force
// Unlock icon; RowActions collapses them into one dropdown with a divider
// between the groups since a row always offers 3+ applicable actions here.
// Delete lives inside EditStockingModal's Danger Zone, not in this menu.

// The row itself expands the cycle's ponds/cages, and the Feeding Log / Health Log are entered from the Log Activity button there (no longer in this
// menu). Print Report prints this one cycle (the same report as the phone card's Print button). The menu is the same for every account: View Logs /
// Record Harvest / Report Disaster are not repeated in it - harvest is the fishing-net button beside the menu; disasters are reported through Disaster.
function StockingRowActions({
  rec, isAdmin, isLocked, lockedByName,
  onViewDetails, onEdit, onActivityLogs, onPrint, onForceHarvest, onRecordHarvest, onForceUnlock, onReportDisaster,
}) {
  const canEdit = rec.status !== 'Harvested'
  const canHarvest = rec.status !== 'Total Loss' && rec.status !== 'Harvested'
  const harvestGate = harvestGateInfo(rec)

  const actions = [
    { key: 'view', label: 'View Details', icon: Eye, onClick: onViewDetails, group: 'crud' },
    // The Feeding Logs and Health Logs saved for this production cycle, with Log Activity to add one (every role that sees the row;
    // the logs keep their own access rules).
    rec.production_cycle && { key: 'activity-logs', label: 'Log Activity', icon: ClipboardList, onClick: onActivityLogs, group: 'crud' },
    // Staff only, and only while there is a stock left to lose.
    onReportDisaster && canHarvest && { key: 'disaster', label: 'Report Disaster', icon: AlertTriangle, onClick: onReportDisaster, tone: 'rose', group: 'crud' },
    // The emergency Force Harvest (reason, several cycles / ponds / cages). A separate workflow: the fishing-net button (normal
    // harvest) and the Health Log Force Harvest are unchanged.
    canForceHarvest(rec) && {
      key: 'force-harvest', label: 'Force Harvest', icon: Zap, onClick: onForceHarvest, tone: 'rose', group: 'crud',
      disabled: Boolean(forceHarvestOff(rec)), disabledReason: forceHarvestOff(rec),   // a cycle that is ready is harvested with the net button
    },
    canEdit && { key: 'edit', label: 'Edit', icon: Pencil, onClick: onEdit, group: 'crud' },
    { key: 'print', label: 'Print Report', icon: Printer, onClick: onPrint, group: 'crud' },
    isAdmin && isLocked && {
      key: 'unlock', label: `Force Unlock (${lockedByName || 'locked'})`, icon: Unlock, onClick: onForceUnlock,
      tone: 'amber', group: 'lifecycle',
    },
  ]

  // Quick-access Record Harvest shortcut beside the ⋮ menu. It opens the SAME Record Harvest modal as
  // the menu item (same handler, same gate) - it never records anything by itself. Red = the cycle's
  // Health Log has fish mortality or a disease (Force Harvest).
  const force = Boolean(rec.force_harvest)
  // Inactive (disabled) before 50% of the culture duration, unless Force Harvest overrides the rule.
  const netActive = canHarvest && !harvestGate.gated
  const netTitle = rec.status === 'Harvested' ? 'Already harvested'
    : rec.status === 'Total Loss' ? 'Harvest not available (Total Loss)'
    : harvestGate.gated ? harvestGate.message
    : force ? 'Record Harvest — Force Harvest' : 'Record Harvest'
  const netColor = !netActive
    ? 'cursor-not-allowed text-[#C8D5C8]'
    : force ? 'text-red-600 hover:bg-red-50' : 'text-[#1B4D2E] hover:bg-[#F0F4F0]'

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        data-testid="quick-harvest"
        data-force={force ? 'true' : 'false'}
        title={netTitle}
        aria-label={netTitle}
        disabled={!netActive}
        onClick={(e) => {
          e.stopPropagation()
          onRecordHarvest()
        }}
        className={`rounded-lg p-1.5 transition-colors ${netColor}`}
      >
        <FishingNetIcon size={16} />
      </button>
      <RowActions actions={actions} menuTitle="Actions" menuWidthClassName="w-52" />
    </div>
  )
}

// Fisherfolk phones (< md): one card per stock instead of the wide table. Tapping the card expands its
// ponds/cages as compact cards (same as the table row); the buttons are full-height touch targets for the
// same actions the row menu offers (Cycle details, View Details, Edit, Record Harvest with the same gate).
function StockingMobileCard({ row, expanded, unitsState, onToggle, onRetryUnits, onLogActivity, onOpenCycle, onViewDetails, onEdit, onPrint, onRecordHarvest, onForceHarvest, onReportDisaster }) {
  const canEdit = row.status !== 'Harvested'
  const canHarvest = row.status !== 'Total Loss' && row.status !== 'Harvested'
  const harvestGate = harvestGateInfo(row)
  const netActive = canHarvest && !harvestGate.gated
  const force = Boolean(row.force_harvest)
  const harvestTitle = row.status === 'Harvested' ? 'Already harvested'
    : row.status === 'Total Loss' ? 'Harvest not available (Total Loss)'
    : harvestGate.gated ? harvestGate.message
    : force ? 'Record Harvest — Force Harvest' : 'Record Harvest'
  const fields = [
    ['Culture Type', row.culture_type || '—'],
    ['Date Stocked', row.date_stocked_fmt],
    ['Expected Harvest', row.expected_harvest_fmt],
    ['Barangay', row.pond_location],
    ['Organization', row.organization_cell],
    ['PCIC Insured', row.pcic_cell],
  ]
  const btn = 'flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-[13px] font-medium transition-colors'
  return (
    <div
      data-testid="stock-card"
      className="cursor-pointer rounded-xl border border-[#E2E8E2] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
      aria-expanded={expanded}
      {...rowClickProps(onToggle, `${expanded ? 'Hide' : 'Show'} ponds/cages: ${row.species_name || 'stock'}${row.production_cycle_no ? ` #${row.production_cycle_no}` : ''}`)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="break-words text-[15px] text-[#1A2B1A] [&>span>svg:first-child]:hidden">{row.species_name_cell}</div>
          <p className="mt-0.5 break-words text-[12px] text-[#7A8E7A]">
            {row.fisherfolk_cell && row.fisherfolk_cell !== '—' ? row.fisherfolk_cell : null}
            {row.fisherfolk_cell && row.fisherfolk_cell !== '—' && row.cycle_cell && row.cycle_cell !== '—' ? ' · ' : null}
            {row.cycle_cell && row.cycle_cell !== '—' ? `Cycle ${row.cycle_cell}` : null}
            {row.ownership ? ` · ${ownershipLabel(row.ownership)}` : null}
          </p>
        </div>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-[#7A8E7A] transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </div>
      {expanded && (
        // Everything else opens when the card is tapped; data-no-row-click: taps inside never collapse it.
        <div className="mt-3 cursor-default space-y-3 border-t border-[#F0F4F0] pt-3" data-no-row-click>
          <div className="flex flex-wrap items-center gap-1.5">{row.status_cell}</div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            {fields.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-[#7A8E7A]">{label}</dt>
                <dd className="mt-0.5 break-words text-[13px] text-[#1A2B1A]">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t border-[#F0F4F0] pt-3">
            <ProductionUnitsCards state={unitsState} speciesName={row.species_name} onRetry={onRetryUnits}
              headerAction={unitsState?.status === 'ok' && unitsState.hasCycle ? <LogActivityButton onChoose={onLogActivity} /> : null} />
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-[#F0F4F0] pt-3 min-[420px]:flex">
            <button type="button" className={`${btn} border-[#E2E8E2] text-[#1B4D2E] hover:bg-[#F0F4F0]`} onClick={onOpenCycle}>
              <Layers size={15} /> Cycle
            </button>
            <button type="button" className={`${btn} border-[#E2E8E2] text-[#1B4D2E] hover:bg-[#F0F4F0]`} onClick={onViewDetails}>
              <Eye size={15} /> Details
            </button>
            {canEdit && (
              <button type="button" className={`${btn} border-[#E2E8E2] text-[#1B4D2E] hover:bg-[#F0F4F0]`} onClick={onEdit}>
                <Pencil size={15} /> Edit
              </button>
            )}
            <button type="button" className={`${btn} border-[#E2E8E2] text-[#1B4D2E] hover:bg-[#F0F4F0]`} onClick={onPrint}>
              <Printer size={15} /> Print
            </button>
            <button
              type="button" data-testid="card-harvest" data-force={force ? 'true' : 'false'}
              title={harvestTitle} aria-label={harvestTitle} disabled={!netActive} onClick={onRecordHarvest}
              className={`${btn} ${!netActive ? 'cursor-not-allowed border-[#E2E8E2] text-[#C8D5C8]'
                : force ? 'border-red-300 text-red-600 hover:bg-red-50' : 'border-[#E2E8E2] text-[#1B4D2E] hover:bg-[#F0F4F0]'}`}
            >
              <FishingNetIcon size={16} /> Harvest
            </button>
            {onReportDisaster && canHarvest && (
              <button type="button" className={`${btn} border-red-300 text-red-600 hover:bg-red-50`} onClick={onReportDisaster}>
                <AlertTriangle size={15} /> Report Disaster
              </button>
            )}
            {canForceHarvest(row) && (
              <button
                type="button" data-testid="card-force-harvest" disabled={Boolean(forceHarvestOff(row))} title={forceHarvestOff(row) || undefined} onClick={onForceHarvest}
                className={`${btn} ${forceHarvestOff(row) ? 'cursor-not-allowed border-[#E2E8E2] text-[#C8D5C8]' : 'border-red-300 text-red-600 hover:bg-red-50'}`}
              >
                <Zap size={15} /> Force Harvest
              </button>
            )}
          </div>
          {canForceHarvest(row) && forceHarvestOff(row) && <p className="text-[12px] text-[#4A5E4A]">Force Harvest is off: this cycle is ready to harvest. Use Harvest.</p>}
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function FisheriesRecordsPage({ asTab = false }) {
  const { user, isFisherfolk } = useAuth()
  // A fisherfolk account sees only its own cycles, so its own name is not a column.
  const columns = isFisherfolk ? COLUMNS.filter(c => c.key !== 'fisherfolk_cell') : COLUMNS
  // Report Disaster from a row is the office's Log Disaster window, so only the Admin and a Focal Person are offered it.
  const canLogDisaster = user?.role === 'ADMIN' || user?.role === 'EVALUATOR'
  const [disasterRec, setDisasterRec] = useState(null)   // the record whose ⋮ > Report Disaster window is open
  const [searchParams, setSearchParams] = useSearchParams()
  const { showToast } = useToast()
  const [records,      setRecords]      = useState([])
  const [totalCount,   setTotalCount]   = useState(0)
  const [page,         setPage]         = useKeptState('stocking.page', 1)
  const [isLoading,    setIsLoading]    = useState(true)
  const [error,        setError]        = useState('')
  const [search,       setSearch]       = useKeptState('stocking.search', '')
  // Server-side search over every record (fisherfolk name or RSBSA / FishR number, species,
  // barangay) - debounced; the latest-request guard below already drops any slower, older answer.
  const debouncedSearch = useDebouncedValue(search.trim())
  // Pond / cage name: the stock's pond name or one of its units ("Pond 2", "Cage 1"); typed, so debounced like the search.
  const [pondFilter,   setPondFilter]   = useKeptState('stocking.pond', '')
  const debouncedPond = useDebouncedValue(pondFilter.trim())
  const [statusFilter, setStatusFilter] = useKeptState('stocking.status', 'All Status')
  const [speciesFilter, setSpeciesFilter] = useKeptState('stocking.species', '')
  const [pcicFilter,  setPcicFilter]  = useKeptState('stocking.pcic', '')   // '' (All) | insured | not_insured: the cycle's saved PCIC status
  const [seasonFilter, setSeasonFilter] = useKeptState('stocking.season', '')
  const [yearFilter,   setYearFilter]   = useKeptState('stocking.year', '')
  const [stockedFrom,  setStockedFrom]  = useKeptState('stocking.stockedFrom', '')
  const [stockedTo,    setStockedTo]    = useKeptState('stocking.stockedTo', '')
  const [editingRec,   setEditingRec]   = useState(null)
  const [viewingRec,   setViewingRec]   = useState(null)
  const [speciesList,  setSpeciesList]  = useState([])
  const [harvestRec,   setHarvestRec]   = useState(null)
  const [showStartCycle, setShowStartCycle] = useState(false)
  const [viewingCycle,   setViewingCycle]   = useState(null)
  const [activityLogsRec, setActivityLogsRec] = useState(null)   // the record whose ⋮ > Activity Logs window is open
  const [logging,         setLogging]        = useState(null)   // Log Activity: { kind: 'feeding' | 'health', cycle, subtitle }
  const [forceRec,       setForceRec]       = useState(null)   // the record whose ⋮ > Force Harvest form is open
  // ?forced=<id> (an emergency Force Harvest notification): open that saved Force Harvest's details.
  const linkedForcedId = searchParams.get('forced')
  const closeLinkedForced = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('forced')
    setSearchParams(next, { replace: true })
  }

  // Print Report: this cycle's details and its ponds / cages, built in the browser (nothing is saved).
  const printCycle = async (rec) => {
    try {
      const cycle = rec.production_cycle ? (await api.get(`/monitoring/aquaculture-cycles/${rec.production_cycle}/`)).data : null
      await printSpec(cycleReport({ record: rec, cycle }))
    } catch {
      showToast('Failed to print the report.', 'error')
    }
  }

  // View Cycle uses the real production_cycle FK — never production_cycle_no.
  const handleViewCycle = async (rec) => {
    if (!rec.production_cycle) { showToast('No Production Cycle linked', 'error'); return }
    try {
      const r = await api.get(`/monitoring/aquaculture-cycles/${rec.production_cycle}/`)
      setViewingCycle(r.data)
    } catch (err) {
      showToast(err?.response?.data?.detail || 'Failed to load production cycle.', 'error')
    }
  }

  // Log Activity (the button of an expanded cycle): the Feeding Log or Health Log of that production cycle, in its own window. The cycle is read
  // the way View Cycle reads it, so the form has the cycle's ponds/cages (the log is saved to the cycle's fisherfolk, cycle and those ponds/cages).
  const startLogActivity = async (rec, kind) => {
    if (!rec.production_cycle) { showToast('No Production Cycle linked', 'error'); return }
    try {
      const r = await api.get(`/monitoring/aquaculture-cycles/${rec.production_cycle}/`)
      const who = rec.fisherfolk_name || r.data.fisherfolk_name || ''
      setLogging({ kind, cycle: r.data, subtitle: [who, r.data.cycle_name].filter(Boolean).join(' · ') })
    } catch (err) {
      showToast(err?.response?.data?.detail || 'Failed to load production cycle.', 'error')
    }
  }

  // ?cycle=<id> (a Fisheries notification link): open that production cycle's existing details. The cycle
  // endpoint applies the usual ownership rules, so a fisherfolk can only ever open their own cycle.
  // ?record=<id> (a link from a fisherfolk's profile): open that stocking record's details window.
  const linkedRecordId = searchParams.get('record')
  useEffect(() => {
    if (!linkedRecordId) return undefined
    let cancelled = false
    api.get(`/fisheries/stocking/${linkedRecordId}/`)
      .then(r => { if (!cancelled) setViewingRec(r.data) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [linkedRecordId])
  // Closing it uses the link up, so coming back to this page does not open it again.
  const closeViewingRec = () => {
    setViewingRec(null)
    if (linkedRecordId) {
      const next = new URLSearchParams(searchParams)
      next.delete('record')
      setSearchParams(next, { replace: true })
    }
  }
  const linkedCycleId = searchParams.get('cycle')
  useEffect(() => {
    if (!linkedCycleId) return undefined
    let cancelled = false
    api.get(`/monitoring/aquaculture-cycles/${linkedCycleId}/`)
      .then(r => { if (!cancelled) setViewingCycle(r.data) })
      .catch(err => { if (!cancelled) showToast(err?.response?.data?.detail || 'This production cycle could not be opened.', 'error') })
    return () => { cancelled = true }
  }, [linkedCycleId, showToast])
  const closeViewingCycle = () => {
    setViewingCycle(null)
    if (linkedCycleId) {
      const next = new URLSearchParams(searchParams)
      next.delete('cycle')
      setSearchParams(next, { replace: true })
    }
  }

  useEffect(() => {
    api.get('/fisheries/species/')
      .then(r => setSpeciesList(Array.isArray(r.data) ? r.data : (r.data.results || [])))
      .catch(() => {})
  }, [])

  // Only the latest request may update the table (a slower earlier response never overwrites a newer one).
  const latestFetch = useRef(0)
  const fetchRecords = useCallback(async (pageNum = 1) => {
    const fetchId = ++latestFetch.current
    setIsLoading(true); setError('')
    try {
      const params = new URLSearchParams({ page: pageNum })
      if (debouncedSearch) params.set('search', debouncedSearch)
      if (debouncedPond) params.set('pond', debouncedPond)
      if (statusFilter === 'All Status') {
        params.set('status', 'Stocked,Near Harvest,Harvested')
      } else if (statusFilter !== 'All Status') {
        params.set('status', statusFilter)
      }
      if (speciesFilter) params.set('species', speciesFilter)
      if (pcicFilter) params.set('pcic', pcicFilter)
      if (seasonFilter) params.set('season', seasonFilter)
      if (yearFilter)   params.set('year', yearFilter)
      Object.entries(dateRangeParams(stockedFrom, stockedTo, 'stocked_from', 'stocked_to')).forEach(([k, v]) => params.set(k, v))
      const r = await api.get(`/fisheries/stocking/?${params.toString()}`)
      if (fetchId !== latestFetch.current) return
      setRecords(Array.isArray(r.data) ? r.data : (r.data.results || []))
      setTotalCount(typeof r.data?.count === 'number' ? r.data.count : 0)
    } catch {
      if (fetchId === latestFetch.current) setError('Failed to load stocking records.')
    } finally {
      if (fetchId === latestFetch.current) setIsLoading(false)
    }
  }, [statusFilter, speciesFilter, pcicFilter, seasonFilter, yearFilter, stockedFrom, stockedTo, debouncedSearch, debouncedPond])

  // ONE fetch per page view: changing a filter also resets the page to 1 in the same update (changeFilter
  // below), so this single effect runs once with the new filters and page.
  useEffect(() => { fetchRecords(page) }, [fetchRecords, page])
  // A new search starts from the first page.
  useOnChange([debouncedSearch, debouncedPond], () => setPage(1))
  const changeFilter = (setter) => (value) => { setter(value); setPage(1) }

  // Lock indicators for the currently-visible page only - one batched request for all its rows.
  const [lockStatuses, setLockStatuses] = useState({})

  const refreshLockStatuses = useCallback(async (recs) => {
    if (!recs.length) { setLockStatuses({}); return }
    try {
      const r = await api.get('/locks/status/', { params: { record_type: 'stocking', record_ids: recs.map(rec => rec.id).join(',') } })
      const results = r.data?.results || {}
      setLockStatuses(Object.fromEntries(Object.entries(results).filter(([, v]) => v?.locked).map(([id, v]) => [Number(id), v])))
    } catch { setLockStatuses({}) }
  }, [])

  useEffect(() => { refreshLockStatuses(records) }, [records, refreshLockStatuses])

  // Clicking a row expands that stock's ponds/cages under it (one row at a time); clicking it again collapses.
  const {
    expandedId, unitsState, toggle: toggleExpanded, retry: retryUnits,
  } = useExpandableProductionUnits(records)

  const handleForceUnlock = async (recordId) => {
    try {
      await api.post('/locks/release/', { record_type: 'stocking', record_id: recordId })
      refreshLockStatuses(records)
    } catch { /* ignore */ }
  }

  // The search runs on the server (above), so the rows are exactly what came back.
  const filtered = records

  const rows = filtered.map(rec => ({
    ...rec,
    _rec: rec,   // the untouched record, for the mobile card actions
    species_name_cell: (
      <span className="flex items-center gap-1.5">
        {expandedId === rec.id
          ? <ChevronDown size={15} className="shrink-0 text-[#1B4D2E]" aria-hidden="true" />
          : <ChevronRight size={15} className="shrink-0 text-[#7A8E7A]" aria-hidden="true" />}
        <span className="font-medium">{rec.species_name}</span>
        {lockStatuses[rec.id] && (
          <span
            className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5 whitespace-nowrap"
            title={`Locked by ${lockStatuses[rec.id].locked_by?.name || 'another user'}`}
          >
            <Lock className="w-2.5 h-2.5" /> {lockStatuses[rec.id].locked_by?.name}
          </span>
        )}
      </span>
    ),
    ownership_cell:       <OwnershipCell record={rec} />,
    fisherfolk_cell:      isFisherfolk ? '—' : (rec.fisherfolk_name || '—'),
    cycle_cell:           rec.production_cycle_no ? `#${rec.production_cycle_no}` : '—',
    date_stocked_fmt:     rec.date_stocked_is_estimated ? (
      <span className="flex flex-col gap-0.5">
        <span>{fmtShort(rec.date_stocked)}</span>
        <span
          className="inline-flex w-fit items-center gap-0.5 text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5 whitespace-nowrap"
          title="Not a confirmed field date."
        >
          <HelpCircle className="w-2.5 h-2.5" /> Estimated
        </span>
      </span>
    ) : fmtShort(rec.date_stocked),
    expected_harvest_fmt: fmtShort(rec.expected_harvest_date),
    pond_location: rec.pond_location_barangay || '—',
    organization_cell: rec.organization_name || '—',
    pcic_cell: <PcicCell insured={rec.has_pcic_insurance} photos={rec.pcic_form_photos} url={rec.pcic_form_photo} />,
    status_cell: (
      <span className="flex items-center gap-1.5">
        {/* Overall cycle status is the backend's display_status (rec.status with Stocked / Near Harvest / Late
            from today's date): it only becomes Harvested on the final harvest, so force-harvesting some
            ponds/cages leaves it active. Those units show as HP/HC badges below. */}
        {cycleStatusText(rec) === FORCED_UNIT_STATUS ? (
          // The one status badge; it opens the saved Force Harvest details. No second label beside it.
          <ForcedHarvestedStatus harvestIds={(rec.forced_harvests || []).map(f => f.id)} />
        ) : rec.harvest_count > 0 ? (
          <button type="button" data-testid="harvested-status" title="View harvest details" onClick={() => setViewingRec(rec)}>
            <StatusPill tone={statusTone(cycleStatusText(rec))}>{cycleStatusText(rec)}</StatusPill>
          </button>
        ) : (
          <StatusPill tone={statusTone(cycleStatusText(rec))}>{cycleStatusText(rec)}</StatusPill>
        )}
        {/* The disaster notice of the cycle, right beside its status badge: a red alert, shown only when a disaster is on record; its hover text says how many. */}
        <DisasterIndicator disastersCount={rec.disaster_count} />
      </span>
    ),
    actions_cell: (
      <StockingRowActions
        rec={rec}
        isAdmin={user?.role === 'ADMIN'}
        isLocked={Boolean(lockStatuses[rec.id])}
        lockedByName={lockStatuses[rec.id]?.locked_by?.name}
        onViewDetails={() => setViewingRec(rec)}
        onEdit={() => setEditingRec(rec)}
        onActivityLogs={() => setActivityLogsRec(rec)}
        onPrint={() => printCycle(rec)}
        onForceHarvest={() => setForceRec(rec)}
        onReportDisaster={canLogDisaster ? () => setDisasterRec(rec) : null}
        onRecordHarvest={() => setHarvestRec(rec)}
        onForceUnlock={() => handleForceUnlock(rec.id)}
      />
    ),
  }))

  const innerContent = (
    <div className="space-y-4">
      {/* Production cycles are started in Aquaculture Records (staff). A fisherfolk account has no Records page, so it keeps the button here. */}
      {isFisherfolk && (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E2E8E2] px-4 py-2 text-[13px] font-medium text-[#1B4D2E] transition-colors hover:bg-[#F0F4F0] md:min-h-0 md:w-auto"
            onClick={() => setShowStartCycle(true)}
          >
            <Fish size={15} /> Start Production Cycle
          </button>
        </div>
      )}

      <div className="space-y-4">
        {/* Search + Filters are staff tools; a fisherfolk account sees only its own records, so it gets the
            table directly (search/status/season/year stay at their defaults). */}
        {!isFisherfolk && (
        <FilterPanel
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by fisherfolk, RSBSA no., species, or barangay..."
          activeCount={[statusFilter !== 'All Status', Boolean(speciesFilter), Boolean(pcicFilter), Boolean(seasonFilter), Boolean(yearFilter), Boolean(stockedFrom), Boolean(stockedTo), Boolean(pondFilter.trim())].filter(Boolean).length}
        >
          <input
            type="search"
            className={`${filterSelectCls} w-44`}
            placeholder="Pond / cage name"
            aria-label="Pond or cage name"
            value={pondFilter}
            onChange={e => setPondFilter(e.target.value)}
          />
          <select className={filterSelectCls} value={statusFilter} onChange={e => changeFilter(setStatusFilter)(e.target.value)}>
            <option value="All Status">Status</option>
            <option value="Stocked">Stocked</option>
            <option value="Near Harvest">Near Harvest</option>
            <option value="Late">Late</option>
            <option value="Harvested">Harvested</option>
            <option value="Total Loss">Total Loss</option>
          </select>
          <select className={filterSelectCls} value={speciesFilter} onChange={e => changeFilter(setSpeciesFilter)(e.target.value)} aria-label="Species">
            <option value="">Species</option>
            {speciesList.map(sp => <option key={sp.id} value={sp.id}>{sp.species_name}</option>)}
          </select>
          <select className={filterSelectCls} value={pcicFilter} onChange={e => changeFilter(setPcicFilter)(e.target.value)} aria-label="PCIC insurance">
            {AQUACULTURE_PCIC_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select className={filterSelectCls} value={seasonFilter} onChange={e => changeFilter(setSeasonFilter)(e.target.value)}>
            <option value="">Season</option>
            <option value="Dry">Dry Season</option>
            <option value="Wet">Wet Season</option>
          </select>
          <select className={filterSelectCls} value={yearFilter} onChange={e => changeFilter(setYearFilter)(e.target.value)}>
            <option value="">Year</option>
            {Array.from({ length: 8 }, (_, i) => new Date().getFullYear() + 1 - i).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <DateRangeFields label="Stocked" from={stockedFrom} to={stockedTo} onFromChange={changeFilter(setStockedFrom)} onToChange={changeFilter(setStockedTo)} />
        </FilterPanel>
        )}

        {error && <ErrorMessage message={error} />}

        {/* Phones: cards instead of the wide table (the table returns at md and up). */}
        {(
          <div className="space-y-3 md:hidden" data-testid="stock-cards">
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-40 animate-pulse rounded-xl border border-[#E2E8E2] bg-white" />
              ))
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8E2] bg-white px-4 py-10 text-center">
                <p className="text-[14px] font-medium text-[#4A5E4A]">No stocking records found</p>
                <p className="mt-1 text-[13px] text-[#7A8E7A]">{isFisherfolk ? 'Tap Start Production Cycle to add one' : 'Start a production cycle in Aquaculture Records'}</p>
              </div>
            ) : rows.map(row => (
              <StockingMobileCard
                key={row.id}
                row={row}
                expanded={expandedId === row.id}
                unitsState={unitsState(row.id)}
                onToggle={() => toggleExpanded(row._rec)}
                onRetryUnits={() => retryUnits(row.id)}
                onLogActivity={(kind) => startLogActivity(row._rec, kind)}
                onOpenCycle={() => handleViewCycle(row._rec)}
                onViewDetails={() => setViewingRec(row._rec)}
                onEdit={() => setEditingRec(row._rec)}
                onPrint={() => printCycle(row._rec)}
                onRecordHarvest={() => setHarvestRec(row._rec)}
                onForceHarvest={() => setForceRec(row._rec)}
                onReportDisaster={canLogDisaster ? () => setDisasterRec(row._rec) : null}
              />
            ))}
          </div>
        )}

        {/* Table */}
        <div className={`overflow-x-auto rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] hidden md:block`}>
          <table className="min-w-full text-sm">
            <thead className="bg-[#1B4D2E] text-white">
              <tr>
                {columns.map(col => (
                  <th key={col.key} className="whitespace-nowrap px-3 py-[11px] text-left text-[11px] font-semibold uppercase tracking-[0.06em]">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-[#F0F4F0] animate-pulse">
                    {columns.map(col => (
                      <td key={col.key} className="px-3 py-[13px]">
                        <div className="h-4 bg-[#E8EEE8] rounded w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-[#C8D5C8]">
                      <svg width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 0 1 0 10h-2"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                      <p className="text-[14px] font-medium text-[#4A5E4A]">No stocking records found</p>
                      <p className="text-[13px] text-[#7A8E7A]">Try adjusting your filters or add a new stocking record</p>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map(row => {
                  const isExpanded = expandedId === row.id
                  return (
                    // The whole row expands/collapses this stock's ponds/cages underneath it; the Feeding / Health logs are
                    // entered from the Log Activity button of the expanded row.
                    // The badges and buttons inside the row keep their own actions.
                    <Fragment key={row.id}>
                      <tr className={`cursor-pointer border-b border-[#F0F4F0] transition-colors hover:bg-[#F9FAF9] ${isExpanded ? 'bg-[#F5F8F5]' : ''}`}
                        aria-expanded={isExpanded}
                        {...rowClickProps(() => toggleExpanded(row._rec), `${isExpanded ? 'Hide' : 'Show'} ponds/cages: ${row.species_name || 'stock'}${row.production_cycle_no ? ` #${row.production_cycle_no}` : ''}`)}>
                        {columns.map(col => (
                          <td key={col.key} className="whitespace-nowrap px-3 py-[13px] text-[13px] text-[#1A2B1A] align-middle">
                            {row[col.key]}
                          </td>
                        ))}
                      </tr>
                      {isExpanded && (
                        <tr className="border-b border-[#E2E8E2]">
                          <td colSpan={columns.length} className="p-0">
                            <ProductionUnitsTable state={unitsState(row.id)} speciesName={row.species_name} onRetry={() => retryUnits(row.id)}
                              headerAction={unitsState(row.id)?.status === 'ok' && unitsState(row.id).hasCycle ? <LogActivityButton onChoose={(kind) => startLogActivity(row._rec, kind)} /> : null} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          totalCount={totalCount}
          pageSize={10}
          onPageChange={p => setPage(p)}
        />
      </div>


      {editingRec && (
        <EditStockingModal
          record={editingRec}
          speciesList={speciesList}
          onClose={() => setEditingRec(null)}
          onSaved={() => { setEditingRec(null); fetchRecords(page) }}
        />
      )}


      {viewingRec && (
        <StockingDetailModal record={viewingRec} staffView={!isFisherfolk} onClose={closeViewingRec} />
      )}


      {forceRec && (
        <ForceHarvestModal
          stockingRecord={forceRec}
          onClose={() => setForceRec(null)}
          onRecorded={(harvests) => {
            showToast(`Force Harvest recorded for ${harvests.length} production cycle${harvests.length === 1 ? '' : 's'}.`, 'success')
            fetchRecords(page)
          }}
        />
      )}

      {linkedForcedId && (
        <ForcedHarvestDetailsModal harvestId={linkedForcedId} onClose={closeLinkedForced} />
      )}

      {harvestRec && (
        <RecordStockingHarvestModal
          record={harvestRec}
          onClose={() => setHarvestRec(null)}
          onSuccess={() => fetchRecords(page)}
        />
      )}

      {showStartCycle && (
        <StartProductionCycleModal
          onClose={() => setShowStartCycle(false)}
          onSuccess={() => { setShowStartCycle(false); setPage(1); fetchRecords(1) }}
        />
      )}

      {activityLogsRec && (
        <CycleActivityLogsModal record={activityLogsRec} onClose={() => setActivityLogsRec(null)}
          onLog={(kind) => { const rec = activityLogsRec; setActivityLogsRec(null); startLogActivity(rec, kind) }} />
      )}

      {disasterRec && (
        <MultiFisherfolkDisasterModal stockId={disasterRec.id} onClose={() => setDisasterRec(null)}
          onSaved={() => { setDisasterRec(null); fetchRecords(page) }} />
      )}

      {logging && (
        <LogActivityModal
          kind={logging.kind}
          cycle={logging.cycle}
          subtitle={logging.subtitle}
          onClose={() => setLogging(null)}
          // A saved Health Log can start Force Harvest: reloading the rows also reloads the open row's ponds/cages, so the status and the
          // fishing-net button follow it without a page reload.
          onSaved={() => { setLogging(null); fetchRecords(page) }}
        />
      )}

      {viewingCycle && (
        <AquacultureCycleDetailModal
          cycle={viewingCycle}
          onClose={closeViewingCycle}
          // A saved/deleted Health Log can start or clear Force Harvest: reload the rows so the
          // existing fishing-net button reflects it without a manual page reload.
          onHealthChanged={() => fetchRecords(page)}
        />
      )}
    </div>
  )

  if (asTab) return innerContent

  return (
    <PageLayout
      title="Fisheries Records"
      subtitle="Manage stocking records for aquaculture production."
    >
      {innerContent}
    </PageLayout>
  )
}
