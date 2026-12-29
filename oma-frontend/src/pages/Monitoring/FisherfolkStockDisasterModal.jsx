import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Search, X } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import { EntryCell, EntryHead, EntryRow, EntryTable, EntryTh } from '../../components/UI/EntryTable.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import useRememberedChoices from '../../hooks/useRememberedChoices.js'
import { disasterFields, withAdded } from '../../utils/rememberedChoices.js'
import { fmtLong } from '../FisheriesRecords/stockingHelpers.js'
import {
  AQUACULTURE_EQUIPMENT_GROUPS, FISHERFOLK_DISASTER_TYPES, equipmentPayload, saveErrorMessage,
} from './fisheriesDisasterConstants.js'
import { DamagePhotosField, EquipmentChecklist } from './fisheriesDisasterShared.jsx'
import useDamagePhotos from './useDamagePhotos.js'
import { HARVESTED, autoFilled, effectiveLost, rowError, rowKey, stockOptionLabel, todayLocal } from './fisheriesStockLosses.js'
import { matchesSearch } from '../../utils/searchMatch.js'
import useConfirm from '../../components/UI/useConfirm.jsx'
import { summaryLines } from '../../utils/confirmGate.js'
import { formatDate } from '../../utils/dateFormat.js'

// Log Disaster - the ONE Fisheries disaster form, for a fisherfolk's own stocks and for Admin/Evaluator logging
// on behalf of a chosen fisherfolk (Admin > Disaster > Fisheries Disaster). Either:
//   - linked: one or more of the fisherfolk's active stocks, with the fingerlings lost and Total Loss per stock
//     and pond/cage -> POST /fisheries/disaster-reports/stocks/ (one report; the backend checks every stock
//     and pond belongs to this fisherfolk, recomputes totals and saves everything in one transaction), or
//   - not linked to a stock (pond, cage or equipment damage only) -> the existing
//     POST /monitoring/fisherfolk-disasters/, with no fingerling losses.
// A fisherfolk's log is submitted to Admin by that same save. onSaved(log) receives the saved log.
//
// Props: stocks = every eligible stock of the fisherfolk (null while loading); fisherfolk = {id, full_name}
// (required for staff; a fisherfolk account is always its own record on the backend).

const NOT_LINKED = 'unlinked'
const LINKED = 'stocks'

const stockOptionDetail = (s) => [
  s.culture_phase,
  s.date_stocked && `stocked ${fmtLong(s.date_stocked)}`,
  s.pond_location_barangay,
  s.number_of_units && `${s.number_of_units} ${(s.culture_type || 'unit').toLowerCase()}${s.number_of_units === 1 ? '' : 's'}`,
].filter(Boolean).join(' · ')

// `disabled`: shown but not usable (the report is not linked to a stock); choosing "One or more stocks" enables it again.
export function StockPicker({ stocks, selectedIds, onToggle, disabled = false }) {
  const [query, setQuery] = useState('')
  const shown = stocks.filter(s => matchesSearch(`${stockOptionLabel(s)} ${stockOptionDetail(s)}`, query))
  return (
    <div className={`space-y-2 ${disabled ? 'opacity-60' : ''}`} data-testid="stock-picker" aria-disabled={disabled}>
      {selectedIds.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected stocks">
          {selectedIds.map(id => {
            const s = stocks.find(x => x.id === id)
            return s && (
              <li key={id} className="inline-flex items-center gap-1 rounded-full border border-green-300 bg-[#f0f7f0] py-0.5 pl-2.5 pr-1 text-xs font-medium text-[#1E4620]">
                {stockOptionLabel(s)}
                <button type="button" onClick={() => onToggle(id)} className="rounded-full p-0.5 hover:bg-green-200" aria-label={`Remove ${stockOptionLabel(s)}`}>
                  <X size={12} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input type="search" className={`${baseInputClasses} pl-8 ${disabled ? 'cursor-not-allowed bg-slate-100' : ''}`} value={query} onChange={e => setQuery(e.target.value)} disabled={disabled}
          placeholder={disabled ? 'Select “One or more stocks” first' : `Search ${stocks.length} stock${stocks.length === 1 ? '' : 's'} by species, cycle or location`} aria-label="Search stocks" />
      </div>
      <ul className="max-h-56 min-h-[8rem] overflow-y-auto rounded-lg border border-slate-200" role="listbox" aria-multiselectable="true" aria-label="Affected stocks" aria-disabled={disabled}>
        {shown.length === 0 && <li className="px-3 py-3 text-xs text-slate-500">No stock matches “{query}”.</li>}
        {shown.map(s => {
          const checked = selectedIds.includes(s.id)
          return (
            <li key={s.id} role="option" aria-selected={checked} className="border-b border-slate-100 last:border-b-0">
              <label className={`flex min-h-[44px] items-start gap-2.5 px-3 py-2 ${disabled ? 'cursor-not-allowed' : `cursor-pointer ${checked ? '' : 'hover:bg-slate-50'}`} ${checked ? 'bg-[#f0f7f0]' : ''}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1E4620]" checked={checked} disabled={disabled} onChange={() => onToggle(s.id)} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-800">{stockOptionLabel(s)}</span>
                  <span className="block text-xs text-slate-500">{stockOptionDetail(s)}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// A row's Fingerlings Lost input. With Total Loss ticked and a known stocked count it shows that full count,
// read-only; the value typed before stays untouched underneath and comes back when Total Loss is unticked.
function LostInput({ row, value, name, err, onChange, className = '', placeholder = '0' }) {
  const auto = autoFilled(row, value)
  return (
    <div className={className}>
      <input type="number" inputMode="numeric" min="0" step="1" max={row.stocked ?? undefined}
        className={`${baseInputClasses} w-full ${auto ? 'cursor-not-allowed bg-slate-100 text-slate-600' : ''} ${err ? 'border-rose-400' : ''}`}
        aria-label={`Fingerlings lost for ${name}`} aria-invalid={Boolean(err)} readOnly={auto} aria-readonly={auto}
        value={auto ? row.stocked : (value.lost ?? '')}
        onChange={e => { if (!auto) onChange(row.key, { lost: e.target.value }) }} placeholder={placeholder} />
      {auto && <p className="mt-1 text-[11px] text-slate-500">All {row.stocked.toLocaleString()} stocked (Total Loss)</p>}
      {value.total && row.stocked == null && !err && <p className="mt-1 text-[11px] text-slate-500">No stocked count recorded — enter the number lost.</p>}
      {err && <p className="mt-1 text-xs text-rose-600" role="alert">{err}</p>}
    </div>
  )
}

// One table: a row per selected stock and pond/cage (or one "Whole stock" row for a stock without them), under a heading row per stock.
export function FingerlingsLostTable({ groups, values, onChange, showErrors }) {
  const fmt = (n) => Number(n).toLocaleString()
  const overall = groups.reduce((sum, g) => sum + g.total, 0)
  return (
    <div data-testid="fingerlings-lost">
      <FormSection title="Fingerlings Lost per Stock and Production Unit">
        <p className="border-b border-[#F0F4F0] px-3 py-2.5 text-[11.5px] leading-[1.5] text-[#7A8E7A]">
          Leave blank if not counted. Tick Total Loss when a pond/cage was completely destroyed: its Fingerlings Lost becomes the full stocked count automatically. A stock ends as Total Loss only when all of its remaining ponds/cages are.
        </p>
        <EntryTable bare label="Fingerlings lost per stock and production unit">
          <EntryHead>
            <EntryTh>Production Unit</EntryTh>
            <EntryTh className="md:text-right">Stocked</EntryTh>
            <EntryTh>Fingerlings Lost</EntryTh>
            <EntryTh className="md:text-center">Total Loss</EntryTh>
          </EntryHead>
          {groups.map(g => (
            <tbody key={g.stock.id} className="align-top max-md:block">
              <tr className="border-t border-[#E2E8E2] bg-[#F5F8F5] max-md:block">
                <td colSpan={4} className="px-3 py-2 text-[12px] font-semibold text-[#1B4D2E] max-md:block">{stockOptionLabel(g.stock)}</td>
              </tr>
              {g.state === 'loading' && <tr className="max-md:block"><td colSpan={4} className="px-3 py-2 text-xs text-[#7A8E7A] max-md:block">Loading ponds/cages…</td></tr>}
              {g.state === 'error' && <tr className="max-md:block"><td colSpan={4} className="px-3 py-2 text-xs text-rose-600 max-md:block">The ponds/cages could not be loaded. Remove and re-select the stock to retry.</td></tr>}
              {g.rows.map((r) => {
                const v = values[r.key] || {}
                const err = showErrors(r.key) ? rowError(r, v) : ''
                const name = `${stockOptionLabel(g.stock)}, ${r.unitLabel}`
                return (
                  <EntryRow key={r.key} data-testid="loss-row">
                    <EntryCell label="Production Unit" className="font-medium text-[#1A2B1A]">{r.unitLabel}</EntryCell>
                    <EntryCell label="Stocked" className="tabular-nums text-[#4A5E4A] md:text-right">{r.stocked != null ? fmt(r.stocked) : '—'}</EntryCell>
                    <EntryCell label="Fingerlings Lost">
                      <LostInput row={r} value={v} name={name} err={err} onChange={onChange} className="md:w-36" />
                    </EntryCell>
                    <EntryCell label="Total Loss" className="md:text-center">
                      <input type="checkbox" className="h-4 w-4 rounded border-rose-300 text-rose-600"
                        aria-label={`Total loss — ${name} completely destroyed`}
                        checked={Boolean(v.total)} onChange={e => onChange(r.key, { total: e.target.checked })} />
                    </EntryCell>
                  </EntryRow>
                )
              })}
              {g.skipped.length > 0 && <tr className="max-md:block"><td colSpan={4} className="px-3 pb-2 text-[11px] text-[#7A8E7A] max-md:block">Already harvested, not listed: {g.skipped.join(', ')}</td></tr>}
              {g.rows.length > 0 && (
                <tr className="bg-[#F9FAF9] text-xs font-semibold text-[#4A5E4A] max-md:block" data-testid="stock-total">
                  <td className="px-3 py-1.5 max-md:block" colSpan={4}>Total — {stockOptionLabel(g.stock)}: {fmt(g.total)} fingerlings</td>
                </tr>
              )}
            </tbody>
          ))}
          <tfoot className="max-md:block">
            <tr className="border-t-2 border-[#E2E8E2] bg-[#EBF5EE] text-xs font-bold text-[#1B4D2E] max-md:block" data-testid="overall-total">
              <td className="px-3 py-2 max-md:block" colSpan={4}>TOTAL FINGERLINGS LOST: {fmt(overall)}</td>
            </tr>
          </tfoot>
        </EntryTable>
      </FormSection>
    </div>
  )
}

// linkedOnly (a cooperative reporting for a member): stocks only, "Not linked to a stock" is not offered.
export default function FisherfolkStockDisasterModal({ stocks, fisherfolk = null, initialStockIds = [], onClose, onSaved, inline = false, linkedOnly = false }) {
  const [confirm, confirmDialog] = useConfirm()
  const { showToast } = useToast()
  const { isFisherfolk } = useAuth()
  const damagePhotos = useDamagePhotos()
  const [isSubmitting, setIsSubmitting] = useState(false)
  // What is typed is a draft (one per fisherfolk and starting stock): still here when the page is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`fisherfolk-stock-disaster:${fisherfolk?.id ?? 'self'}:${initialStockIds.join(',')}`)
  const [chosenMode, setMode] = useDraftField(draft, 'mode', LINKED)
  const mode = linkedOnly ? LINKED : chosenMode
  const [selectedIds, setSelectedIds] = useDraftField(draft, 'selectedIds', initialStockIds)
  // stockId -> {state: 'loading' | 'ok' | 'error', units}: each selected stock's own ponds/cages (those of a restored draft load again).
  const [unitsByStock, setUnitsByStock] = useState(() => Object.fromEntries(selectedIds.map(id => [id, { state: 'loading', units: [] }])))
  const [losses, setLosses] = useDraftField(draft, 'losses', {})               // rowKey -> {lost, total}
  const [touched, setTouched] = useState(new Set())
  const [submitted, setSubmitted] = useState(false)
  const addedTypes = useRememberedChoices('fisheries_disaster')
  const [form, setForm] = useDraftField(draft, 'form', {
    date_of_occurrence: todayLocal(),
    disaster_type: 'Typhoon',
    disaster_type_other_specify: '',
    volume_lost_kg: '',
    equipment_damaged: [],
    equipment_damaged_other: '',
    estimated_damage: '',
  })
  const set = (field, value) => setForm(f => ({ ...f, [field]: value }))
  const allStocks = stocks || []
  const selected = selectedIds.map(id => allStocks.find(s => s.id === id)).filter(Boolean)

  // A selected stock's own production units (with their stocked fingerlings), once per selection. A reply
  // for a stock deselected meanwhile is ignored.
  const loadUnits = (id) => {
    api.get(`/fisheries/stocking/${id}/production-units/`)
      .then(r => setUnitsByStock(prev => (prev[id] ? { ...prev, [id]: { state: 'ok', units: r.data.units || [] } } : prev)))
      .catch(() => setUnitsByStock(prev => (prev[id] ? { ...prev, [id]: { state: 'error', units: [] } } : prev)))
  }
  useEffect(() => { selectedIds.forEach(loadUnits) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleStock = (id) => {
    if (selectedIds.includes(id)) {
      // Deselected: its rows and entered values are cleared, so nothing stale can be submitted.
      setSelectedIds(ids => ids.filter(x => x !== id))
      setUnitsByStock(prev => { const n = { ...prev }; delete n[id]; return n })
      setLosses(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(`${id}:`))))
    } else {
      // Values of the stocks that stay selected are kept; the new stock is added once (never twice).
      setSelectedIds(ids => (ids.includes(id) ? ids : [...ids, id]))
      setUnitsByStock(prev => ({ ...prev, [id]: { state: 'loading', units: [] } }))
      loadUnits(id)
    }
  }

  const groups = useMemo(() => selected.map(stock => {
    const info = unitsByStock[stock.id] || { state: 'loading', units: [] }
    let rows = []
    let skipped = []
    if (info.state === 'ok') {
      const open = info.units.filter(u => !HARVESTED.has(u.status))
      skipped = info.units.filter(u => HARVESTED.has(u.status)).map(u => u.label)
      rows = info.units.length
        ? open.map(u => ({ key: rowKey(stock.id, u.id), unitId: u.id, unitLabel: u.label, stocked: u.fingerling_count ?? null }))
        : [{ key: rowKey(stock.id, null), unitId: null, unitLabel: 'Whole stock', stocked: stock.number_of_fingerlings ?? null }]
    }
    const total = rows.reduce((sum, r) => {
      const s = effectiveLost(r, losses[r.key])   // a Total Loss row counts its full stocked count at once
      return /^\d+$/.test(s) ? sum + Number(s) : sum
    }, 0)
    return { stock, state: info.state, rows, skipped, total }
  }), [selected, unitsByStock, losses])

  const changeLoss = (key, patch) => {
    setLosses(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }))
    setTouched(prev => new Set(prev).add(key))
  }
  const showErrors = (key) => submitted || touched.has(key)

  const toggleEquipment = (option) => setForm((prev) => {
    const next = prev.equipment_damaged.includes(option)
      ? prev.equipment_damaged.filter(item => item !== option)
      : [...prev.equipment_damaged, option]
    return { ...prev, equipment_damaged: next, equipment_damaged_other: next.includes('Other') ? prev.equipment_damaged_other : '' }
  })

  // The disaster cannot predate the stocking of any stock it affected.
  const latestStocked = mode === LINKED ? selected.map(s => s.date_stocked).filter(Boolean).sort().pop() || null : null

  const validate = () => {
    const today = todayLocal()
    if (!isFisherfolk && !fisherfolk?.id) return 'Select a fisherfolk.'
    if (!form.date_of_occurrence) return 'Date of occurrence is required.'
    if (form.date_of_occurrence > today) return 'Date of occurrence cannot be in the future.'
    if (form.disaster_type === 'Other' && !form.disaster_type_other_specify.trim()) return 'Please specify the disaster type.'
    if (mode === LINKED) {
      if (!selected.length) return linkedOnly ? 'Select at least one affected stock.' : 'Select at least one affected stock, or choose “Not linked to a stock”.'
      if (latestStocked && form.date_of_occurrence < latestStocked) return `Date of occurrence cannot be before a selected stock's stocking date (${fmtLong(latestStocked)}).`
      if (groups.some(g => g.state === 'loading')) return 'Still loading the ponds/cages of a selected stock.'
      if (groups.some(g => g.state === 'error')) return 'The ponds/cages of a selected stock could not be loaded.'
      if (groups.some(g => g.rows.length === 0)) return 'A selected stock has no pond/cage left to record (all harvested).'
      if (groups.some(g => g.rows.some(r => rowError(r, losses[r.key])))) return 'Fix the highlighted Fingerlings Lost entries.'
    }
    if (form.volume_lost_kg !== '' && parseFloat(form.volume_lost_kg) < 0) return 'Volume lost cannot be negative.'
    if (form.equipment_damaged.includes('Other') && !form.equipment_damaged_other.trim()) return 'Specify Equipment Damaged.'
    return ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isSubmitting) return
    setSubmitted(true)
    const problem = validate()
    if (problem) { showToast(problem, 'error'); return }
    if (!(await confirm({
      title: 'Log this disaster?',
      lines: summaryLines([['Fisherfolk', fisherfolk?.full_name], ['Disaster', form.disaster_type === 'Other' ? form.disaster_type_other_specify.trim() : form.disaster_type], ['Date', formatDate(form.date_of_occurrence)]]),
      confirmLabel: 'Log Disaster',
    }))) return
    setIsSubmitting(true)
    try {
      const fields = {
        ...disasterFields(form.disaster_type, form.disaster_type_other_specify, FISHERFOLK_DISASTER_TYPES),
        date_of_occurrence: form.date_of_occurrence,
        volume_lost_kg: form.volume_lost_kg === '' ? null : parseFloat(form.volume_lost_kg),
        equipment_damaged: equipmentPayload(form.equipment_damaged, form.equipment_damaged_other),
        estimated_damage: form.estimated_damage.trim(),
        ...(fisherfolk?.id ? { fisherfolk: fisherfolk.id } : {}),
      }
      // Every selected stock/pond is sent (blank = not recorded); totals are recomputed by the backend.
      const stockLosses = mode === LINKED ? groups.flatMap(g => g.rows.map(r => {
        const v = losses[r.key] || {}
        const lost = effectiveLost(r, v)
        return { stocking_record: g.stock.id, production_unit: r.unitId, fingerlings_lost: lost === '' ? null : Number(lost), is_total_loss: Boolean(v.total) }
      })) : null
      const url = mode === LINKED ? '/fisheries/disaster-reports/stocks/' : '/monitoring/fisherfolk-disasters/'
      let payload = stockLosses ? { ...fields, stock_losses: stockLosses } : fields
      if (damagePhotos.photos.length) {
        payload = new FormData()
        Object.entries(fields).forEach(([k, v]) => { if (v !== null && v !== undefined) payload.append(k, v) })
        if (stockLosses) payload.append('stock_losses', JSON.stringify(stockLosses))
        // Every damage photo as its own `photos` file - the backend stores each one separately.
        damagePhotos.photos.forEach(p => payload.append('photos', p.file, p.file.name))
      }
      const r = await api.post(url, payload)
      showToast(isFisherfolk ? 'Disaster logged and submitted to Admin successfully.'
        : `Disaster logged for ${fisherfolk?.full_name || 'the fisherfolk'}.`, 'success')
      draft.clear()
      onSaved(r.data)
    } catch (err) {
      // Never a false success; the form keeps everything entered so the user can fix it and retry.
      showToast(saveErrorMessage(err), 'error')
    } finally { setIsSubmitting(false) }
  }

  const radioCls = (on) => `flex h-full min-h-[44px] cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${on ? 'border-green-400 bg-[#f0f7f0]' : 'border-slate-200 hover:bg-slate-50'}`

  return (
    <ModalShell
      title="Log Disaster"
      subtitle={!isFisherfolk && fisherfolk ? fisherfolk.full_name : 'Fisheries disaster'}
      icon={AlertTriangle}
      iconBg="bg-rose-100"
      iconColor="text-rose-600"
      onClose={onClose}
      maxWidth="max-w-5xl"
      inline={inline}
      footer={<>
        {!inline && <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>}
        <Button type="submit" form="ff-stock-disaster-form" isLoading={isSubmitting} disabled={isSubmitting || stocks === null}>Log Disaster</Button>
      </>}
    >
      <form id="ff-stock-disaster-form" onSubmit={handleSubmit} className="space-y-3" noValidate>
        <DraftBanner draft={draft} />

        <FormSection title="Event">
          <FormRows label="Event">
            <FormRow>
              <FormCell label="Date of Occurrence" required>
                <input type="date" className={baseInputClasses} required value={form.date_of_occurrence}
                  max={todayLocal()} min={latestStocked || undefined}
                  onChange={e => set('date_of_occurrence', e.target.value)} />
              </FormCell>
              <FormCell label="Disaster Type" required>
                <select className={baseInputClasses} value={form.disaster_type} onChange={e => set('disaster_type', e.target.value)}>
                  {withAdded(FISHERFOLK_DISASTER_TYPES, addedTypes).map(d => <option key={d}>{d}</option>)}
                </select>
              </FormCell>
            </FormRow>
            {form.disaster_type === 'Other' && (
              <FormRow>
                <FormCell label="Specify Disaster Type" required wide>
                  <input className={baseInputClasses} value={form.disaster_type_other_specify}
                    onChange={e => set('disaster_type_other_specify', e.target.value)}
                    placeholder="Specify disaster type" maxLength={150} required />
                </FormCell>
              </FormRow>
            )}
            <FormRow>
              <FormCell label="Volume Lost (kg)" wide>
                <input type="number" step="0.01" min="0" className={baseInputClasses} value={form.volume_lost_kg}
                  onChange={e => set('volume_lost_kg', e.target.value)} placeholder="e.g. 150" />
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Description of Damage" wide>
                <textarea rows={3} className={`${baseInputClasses} min-h-[5rem] resize-none`}
                  value={form.estimated_damage}
                  onChange={e => set('estimated_damage', e.target.value)}
                  placeholder="Describe the damage to the stock, pond/cage and equipment" />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        <FormSection title="Stock and Equipment">
          <FormRows label="Stock and equipment">
            <FormRow>
              <FormCell label="Affected Stock" required wide>
                {!linkedOnly && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Affected stock">
                    <label className={radioCls(mode === LINKED)}>
                      <input type="radio" name="disaster-link" className="mt-0.5 shrink-0" checked={mode === LINKED} onChange={() => setMode(LINKED)} />
                      <span>
                        <span className="block font-medium text-slate-800">One or more stocks</span>
                        <span className="block text-xs text-slate-500">Choose the affected stocks below</span>
                      </span>
                    </label>
                    <label className={radioCls(mode === NOT_LINKED)}>
                      <input type="radio" name="disaster-link" className="mt-0.5 shrink-0" checked={mode === NOT_LINKED}
                        onChange={() => { setMode(NOT_LINKED); setSelectedIds([]); setUnitsByStock({}); setLosses({}) }} />
                      <span>
                        <span className="block font-medium text-slate-800">Not linked to a stock</span>
                        <span className="block text-xs text-slate-500">(pond, cage or equipment damage only)</span>
                      </span>
                    </label>
                  </div>
                )}
                {/* Always shown; greyed out and unusable while the report is not linked to a stock. */}
                <div className="mt-2">
                  {stocks === null ? <p className="text-xs text-slate-500">Loading stocks…</p>
                    : allStocks.length === 0 ? <p className="text-xs text-slate-500">No active stocks to choose from — choose “Not linked to a stock”.</p>
                      : <StockPicker stocks={allStocks} selectedIds={selectedIds} onToggle={toggleStock} disabled={mode === NOT_LINKED} />}
                </div>
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Equipment Damaged" wide>
                <EquipmentChecklist
                  groups={AQUACULTURE_EQUIPMENT_GROUPS}
                  selected={form.equipment_damaged}
                  onToggle={toggleEquipment}
                  otherValue={form.equipment_damaged_other}
                  onOtherChange={(v) => set('equipment_damaged_other', v)}
                  inputClassName={baseInputClasses}
                />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        {mode === LINKED && groups.length > 0 && (
          <FingerlingsLostTable groups={groups} values={losses} onChange={changeLoss} showErrors={showErrors} />
        )}

        <FormSection title="Photo Documentation of Damage">
          <div className="px-3 py-2.5"><DamagePhotosField photosState={damagePhotos} title="" /></div>
        </FormSection>
      </form>
      {confirmDialog}
    </ModalShell>
  )
}
