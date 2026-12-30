import { useEffect, useMemo, useRef, useState } from 'react'
import { Zap } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import DecimalInput from '../../components/UI/DecimalInput.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import OtherSelect from '../../components/UI/OtherSelect.jsx'
import HarvestSavedWindow from '../../components/Harvest/HarvestSavedWindow.jsx'
import { ACTION_WINDOW } from '../../components/UI/modalSizes.js'
import useIsPhone from '../../hooks/useIsPhone.js'
import { useToast } from '../../context/ToastContext.jsx'
import { todayISO } from '../../utils/localDate.js'
import { FORCED_OTHER, FORCED_REASONS } from '../Monitoring/harvestReport.js'
import { needsTotalKg, unitPreview } from '../Monitoring/harvestUnits.js'
import useHarvestUnitWeights from '../Monitoring/useHarvestUnitWeights.js'
import { parcelLabel } from './parcelRecords.js'
import { applyLimits, buildRequest, countLine, formProblem, makeRow, rowKg, rowProblem, rowsTotalKg, rowWeight, serverMessage, splitCrops } from './forcedHarvest.js'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'

// Force Harvest, from a parcel's menu (Parcel Records: the crops on that parcel) or a crop's menu (Crop Monitoring: the crops of that crop's
// farmer, on every parcel): the crops that are not ready yet (more than 7 days before their expected harvest date) are harvested together
// because of something coming, such as a typhoon. Fill the event once (harvested date and reason), tick the crops and type each one's area
// and yield, then review it before it is saved. One forced harvest is saved per crop, all or nothing.

const listOf = (data) => (Array.isArray(data) ? data : data?.results || [])
const CELL = 'px-3 py-2.5 align-top'
const fmtTotal = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const TH = 'whitespace-nowrap px-3 py-[10px] text-left text-[11px] font-semibold uppercase tracking-[0.06em]'

// `parcel` OR `farmer` ({ id, name }) says whose crops are offered; `preselectId` ticks that crop when it is offered.
export default function ForceHarvestCropsModal({ parcel = null, farmer = null, preselectId = null, onClose, onDone }) {
  const { showToast } = useToast()
  const isPhone = useIsPhone()
  const today = todayISO()
  const [records, setRecords] = useState(null)         // null while loading, false when it failed
  const weights = useHarvestUnitWeights()                // the kg one unit weighs (Settings > Harvest Units)
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`force-harvest-crops:${parcel ? `p${parcel.id}` : `f${farmer.id}`}`)
  const [date, setDate] = useDraftField(draft, 'date', today)
  const [code, setCode] = useDraftField(draft, 'code', '')
  const [detail, setDetail] = useDraftField(draft, 'detail', '')
  const [remarks, setRemarks] = useDraftField(draft, 'remarks', '')
  const [picked, setPicked] = useDraftField(draft, 'picked', {})             // { [recordId]: row }
  const [showErrors, setShowErrors] = useState(false)
  const [step, setStep] = useState('form')            // 'form' | 'review'
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [saved, setSaved] = useState(null)             // the harvest records, once saved
  const title = parcel ? parcelLabel(parcel) : farmer.name
  const where = parcel ? 'this parcel' : 'this farmer'
  const ownerName = parcel ? parcel.farmer_name : farmer.name

  useEffect(() => {
    let alive = true
    const scope = parcel ? { farm_parcel: parcel.id } : { farmer: farmer.id }
    Promise.all(['Planted', 'Near Harvest'].map((status) => api.get('/production/monitoring/', { params: { ...scope, status, page_size: 200 } })))
      .then((responses) => alive && setRecords(responses.flatMap((r) => listOf(r.data))))
      .catch(() => alive && setRecords(false))
    return () => { alive = false }
  }, [parcel, farmer])

  const { offered, skipped } = useMemo(() => splitCrops(records || [], date), [records, date])
  const offeredIds = new Set(offered.map((o) => o.record.id))
  // The crop whose ⋮ menu opened this window starts ticked (once, when its crops have loaded).
  const preselected = useRef(false)
  useEffect(() => {
    if (preselectId === null || preselected.current || !Array.isArray(records)) return
    preselected.current = true
    const hit = offered.find((o) => o.record.id === preselectId)
    if (hit) setPicked((p) => ({ ...p, [hit.record.id]: p[hit.record.id] || makeRow(hit.record) }))
  }, [records, offered, preselectId, setPicked])
  // A crop that stops being early when the date moves is taken off the selection.
  const rows = Object.values(picked).filter((r) => offeredIds.has(r.id)).map((r) => applyLimits(r, date))
  const shownRow = (id) => (picked[id] ? applyLimits(picked[id], date) : undefined)   // the row as the date makes it (locked at 0, or limited)
  const allTicked = offered.length > 0 && offered.every((o) => picked[o.record.id])
  const problem = formProblem({ date, code, detail, rows }, today)

  const toggle = (record, on) => setPicked((p) => {
    const next = { ...p }
    if (on) next[record.id] = next[record.id] || makeRow(record)
    else delete next[record.id]
    return next
  })
  const toggleAll = (on) => setPicked(on ? Object.fromEntries(offered.map((o) => [o.record.id, picked[o.record.id] || makeRow(o.record)])) : {})
  const change = (id, patch) => setPicked((p) => (p[id] ? { ...p, [id]: { ...p[id], ...patch } } : p))

  const submitClick = () => {
    setShowErrors(true)
    setError('')
    if (problem) { setError(problem); return }
    if (rows.some((r) => rowProblem(r, weights))) { setError('Fix the marked crops first.'); return }
    setStep('review')
  }

  const confirmed = async () => {
    setIsSubmitting(true)
    try {
      const res = await api.post('/production/forced-harvest/', buildRequest({ date, code, detail, remarks }, rows, weights))
      showToast(`Forced harvest recorded on ${rows.length} crop${rows.length === 1 ? '' : 's'}.`, 'success')
      draft.clear()
      setSaved(res.data)
      onDone()   // refreshes the list behind this window; it stays open for the report
    } catch (err) {
      setError(serverMessage(err.response?.data))
      setStep('form')   // back to the form with everything typed, to fix what the server refused
    } finally {
      setIsSubmitting(false)
    }
  }

  const rowError = (row) => (showErrors ? rowProblem(row, weights) : '')
  const input = (row, field, extra = {}) => (
    <DecimalInput decimals={field === 'area' ? 4 : 2} className={`${baseInputClasses} ${rowError(row) && !String(row[field]).trim() ? 'border-rose-400' : ''}`}
      value={row[field]} onChange={(v) => change(row.id, { [field]: v })} {...extra} />
  )
  // What the quantity comes to in kg (a line), or the total kg box for a unit with no standard weight.
  const kgCell = (row) => {
    const weight = rowWeight(row, weights)
    if (needsTotalKg(weight)) return input(row, 'total', { placeholder: 'Total kg', title: unitPreview(row.quantity, row.unit, weight) })
    return <span className="text-[12.5px] text-[#4A5E4A]">{unitPreview(row.quantity, row.unit, weight) || '—'}</span>
  }
  // Qty / Unit: one cell, the quantity and the unit it was counted in (kg, sacks, cavan... whatever the crop allows); the kg it comes to sits
  // under them, so the total harvest follows from the quantity and the unit picked.
  const qtyUnitCell = (row) => (row.locked ? lockedCell(row) : (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <div className="w-24 shrink-0">{input(row, 'quantity', { placeholder: 'e.g. 1500', 'aria-label': `Quantity of ${row.label}` })}</div>
        <div className="w-36 shrink-0">{unitSelect(row)}</div>
      </div>
      {kgCell(row)}
      {row.limitKg !== null && row.limitKg !== undefined && (
        <span className="block text-[11.5px] text-[#7A8E7A]">Up to {fmtTotal(row.limitKg)} kg: the estimate for this area</span>
      )}
    </div>
  ))
  // Before the crop's first harvest day nothing has formed yet: the box is locked at 0 and 0 is what is recorded.
  const lockedCell = (row) => (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <div className="w-24 shrink-0"><input className={`${baseInputClasses} bg-slate-50`} value="0" disabled aria-label={`Quantity of ${row.label}: nothing to harvest yet`} /></div>
        <div className="w-36 shrink-0">{unitSelect(row)}</div>
      </div>
      <span className="block text-[11.5px] text-amber-700">Nothing to harvest yet: it can first give a harvest from {row.firstHarvestDate}. 0 is recorded.</span>
    </div>
  )
  const unitSelect = (row) => (
    <select className={baseInputClasses} value={row.unit} onChange={(e) => change(row.id, { unit: e.target.value })} aria-label={`Unit for ${row.label}`}>
      {row.units.map((u) => <option key={u} value={u}>{u}</option>)}
    </select>
  )

  if (saved) {
    return (
      <HarvestSavedWindow title="Forced Harvest Recorded" subtitle={title} kind="crop" ids={saved.map((h) => h.id)} onClose={onClose}>
        <p>The forced harvest of {saved.length} crop{saved.length === 1 ? '' : 's'} was recorded. You can download or print its report now.</p>
      </HarvestSavedWindow>
    )
  }

  return (
    <>
      <ModalShell
        title="Force Harvest"
        subtitle={`${parcel ? `${title} · ${ownerName}` : `${title} · every parcel`} · crops that are not ready yet, harvested because of something coming`}
        icon={Zap}
        iconBg="bg-rose-100"
        iconColor="text-rose-600"
        onClose={onClose}
        maxWidth={ACTION_WINDOW}
        footer={step === 'review' ? (
          <>
            <p className="mr-auto self-center text-[12.5px] text-[#4A5E4A]" role="status">{countLine(rows.length)} · {fmtTotal(rowsTotalKg(rows, weights))} kg in all</p>
            <Button type="button" variant="outline" onClick={() => setStep('form')} disabled={isSubmitting}>Back</Button>
            <Button type="button" variant="danger" onClick={confirmed} isLoading={isSubmitting} disabled={isSubmitting}>Confirm Force Harvest</Button>
          </>
        ) : (
          <>
            <p className="mr-auto self-center text-[12.5px] text-[#4A5E4A]" role="status">{countLine(rows.length)}</p>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" variant="danger" onClick={submitClick} disabled={isSubmitting || records === null}>
              Review Force Harvest{rows.length > 1 ? ` (${rows.length} crops)` : ''}
            </Button>
          </>
        )}
      >
        {step === 'review' ? (
          <div className="space-y-4" data-testid="force-harvest-review">
            {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{error}</p>}
            <p className="text-[13px] text-[#4A5E4A]">Check everything, then confirm. Each crop below is recorded as a forced harvest and its production cycle ends.</p>
            <div className="overflow-x-auto rounded-xl border border-[#E2E8E2]">
              <table className="min-w-full text-[13px]">
                <thead className="bg-[#1B4D2E] text-white"><tr><th className={TH}>Detail</th><th className={TH}>Entry</th></tr></thead>
                <tbody>
                  {[
                    [parcel ? 'Parcel' : 'Farmer', parcel ? `${title} · ${ownerName}` : ownerName],
                    ['Harvested date', date],
                    ['Reason for Forced Harvest', `${FORCED_REASONS.find((r) => r.value === code)?.label || code}${detail.trim() ? ` (${detail.trim()})` : ''}`],
                    ['Remarks', remarks.trim() || '—'],
                  ].map(([label, value]) => (
                    <tr key={label} className="border-t border-[#F0F4F0] align-top">
                      <th scope="row" className="w-1/3 whitespace-nowrap px-3 py-2 text-left font-medium text-[#4A5E4A]">{label}</th>
                      <td className="px-3 py-2 font-semibold text-[#1A2B1A]">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E2E8E2]">
              <table className="min-w-full text-[13px]" aria-label="Crops to force harvest">
                <thead className="bg-[#1B4D2E] text-white">
                  <tr>
                    <th className={TH}>Crop</th><th className={TH}>Parcel</th><th className={`${TH} text-right`}>Area (ha)</th>
                    <th className={`${TH} text-right`}>Quantity</th><th className={`${TH} text-right`}>Weight (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const record = records.find((r) => r.id === row.id)
                    const kg = rowKg(row, weights)
                    return (
                      <tr key={row.id} className="border-t border-[#F0F4F0]">
                        <td className="px-3 py-2 font-semibold text-[#1A2B1A]">{row.label}</td>
                        <td className="px-3 py-2">{record?.parcel_number || '—'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(row.area)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(row.quantity).toLocaleString('en-US')} {row.unit}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{kg === null ? '—' : fmtTotal(kg)}</td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#E2E8E2] bg-[#F9FAF9] font-bold">
                    <td className="px-3 py-2" colSpan={4}>Total weight (kg)</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmtTotal(rowsTotalKg(rows, weights))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ) : (
        <div className="space-y-4">
          <DraftBanner draft={draft} />
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{error}</p>}

          <FormSection title="Force Harvest Details">
            <FormRows label="Force harvest details">
              <FormRow>
                <FormCell label="Harvested Date" required>
                  <input id="force-date" type="date" className={baseInputClasses} value={date} max={today} aria-label="Harvested Date" onChange={(e) => setDate(e.target.value)} />
                </FormCell>
                <FormCell label="Reason" required>
                  <OtherSelect thing="reason" options={FORCED_REASONS.filter((r) => r.value !== FORCED_OTHER)} className={`${baseInputClasses} ${showErrors && !code ? 'border-rose-400' : ''}`}
                    value={code === FORCED_OTHER ? 'Other' : code} otherValue={detail} ariaLabel="Reason for forced harvest" placeholder="Choose a reason"
                    onChange={(v) => { if (v === 'Other' || code === FORCED_OTHER) setDetail(''); setCode(v === 'Other' ? FORCED_OTHER : v); setError('') }} onOtherChange={setDetail} />
                </FormCell>
              </FormRow>
              <FormRow>
                {code && code !== FORCED_OTHER ? (
                  <FormCell label="Reason Details">
                    <input id="force-detail" type="text" className={baseInputClasses} value={detail} maxLength={200} aria-label="Reason details" onChange={(e) => setDetail(e.target.value)}
                      placeholder="e.g. signal no. 3 expected on Friday" />
                  </FormCell>
                ) : null}
                <FormCell label="Remarks" wide={!code || code === FORCED_OTHER}>
                  <input id="force-remarks" type="text" className={baseInputClasses} value={remarks} aria-label="Remarks" onChange={(e) => setRemarks(e.target.value)} />
                </FormCell>
              </FormRow>
            </FormRows>
          </FormSection>

          {records === null ? <p className="text-sm text-slate-500">Loading the crops of {where}…</p>
            : records === false ? <p className="text-sm text-rose-600">Could not load the crops of {where}. Close this window and try again.</p>
            : offered.length === 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">
                No crop of {where} can be force harvested{date === today ? ' today' : ' on that date'}. A crop is offered when it is still growing and more than 7 days
                before its expected harvest date; a crop that is ready is recorded with Record Harvest in Crop Monitoring.
              </p>
            ) : isPhone ? (
              <ul className="space-y-2" aria-label="Crops that can be force harvested">
                {offered.map(({ record, daysEarly }) => {
                  const row = shownRow(record.id)
                  return (
                    <li key={record.id} className={`rounded-xl border p-3 ${row ? 'border-[#1B4D2E]/40 bg-[#F6FAF7]' : 'border-[#E2E8E2] bg-white'}`}>
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input type="checkbox" className="mt-0.5 h-4 w-4 flex-none accent-[#1B4D2E]" checked={Boolean(row)} onChange={(e) => toggle(record, e.target.checked)} />
                        <span className="min-w-0">
                          <span className="block break-words text-[13px] font-semibold text-[#1A2B1A]">{row?.label || record.crop_type_name}</span>
                          <span className="block text-[12px] text-[#7A8E7A]">{!parcel && record.parcel_number ? `Parcel ${record.parcel_number} · ` : ''}Expected {record.expected_harvest_date} · {daysEarly} days early · {Number(record.area_planted_ha)} ha planted</span>
                        </span>
                      </label>
                      {row && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <div><span className="mb-0.5 block text-[11px] font-medium text-slate-600">Area harvested (ha)</span>{input(row, 'area')}</div>
                          <div><span className="mb-0.5 block text-[11px] font-medium text-slate-600">Unit</span>{unitSelect(row)}</div>
                          {row.locked ? (
                            <div className="col-span-2">{lockedCell(row)}</div>
                          ) : (
                            <>
                              <div className="col-span-2"><span className="mb-0.5 block text-[11px] font-medium text-slate-600">Quantity harvested</span>{input(row, 'quantity', { placeholder: 'e.g. 1500' })}</div>
                              <div className="col-span-2">
                                <span className="mb-0.5 block text-[11px] font-medium text-slate-600">{needsTotalKg(rowWeight(row, weights)) ? 'Total weight (kg)' : 'Weight in kg'}</span>
                                {kgCell(row)}
                                {needsTotalKg(rowWeight(row, weights)) && <span className="mt-1 block text-[11px] text-amber-700">{unitPreview(row.quantity, row.unit, null)}</span>}
                                {row.limitKg !== null && row.limitKg !== undefined && <span className="mt-1 block text-[11px] text-[#7A8E7A]">Up to {fmtTotal(row.limitKg)} kg: the estimate for this area</span>}
                              </div>
                            </>
                          )}
                          {rowError(row) && <p className="col-span-2 text-xs text-rose-600">{rowError(row)}</p>}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2E8E2] bg-white">
                <table className="min-w-full text-sm" aria-label="Crops that can be force harvested">
                  <thead className="bg-[#1B4D2E] text-white">
                    <tr>
                      <th className="w-10 px-3 py-[10px]">
                        <input type="checkbox" className="h-4 w-4 accent-white" checked={allTicked} onChange={(e) => toggleAll(e.target.checked)} aria-label="Select all crops" />
                      </th>
                      <th className={TH}>Crop</th>
                      {!parcel && <th className={TH}>Parcel</th>}
                      <th className={TH}>Planted</th>
                      <th className={TH}>Expected harvest</th>
                      <th className={TH}>Days early</th>
                      <th className={TH}>Area planted (ha)</th>
                      <th className={TH}>Area harvested (ha)</th>
                      <th className={TH}>Qty / Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offered.map(({ record, daysEarly }) => {
                      const row = shownRow(record.id)
                      return (
                        <tr key={record.id} className={`border-b border-[#F0F4F0] ${row ? 'bg-[#F6FAF7]' : ''}`}>
                          <td className={CELL}>
                            <input type="checkbox" className="h-4 w-4 accent-[#1B4D2E]" checked={Boolean(row)} onChange={(e) => toggle(record, e.target.checked)}
                              aria-label={`Select ${record.crop_type_name}`} />
                          </td>
                          <td className={`${CELL} text-[13px] font-medium text-[#1A2B1A]`}>
                            {record.crop_type_name}{record.variety_used && <span className="block text-[11.5px] font-normal text-[#7A8E7A]">{record.variety_used}</span>}
                            {row && rowError(row) && <span className="mt-1 block text-[11.5px] font-normal text-rose-600">{rowError(row)}</span>}
                          </td>
                          {!parcel && <td className={`${CELL} whitespace-nowrap text-[13px] text-[#4A5E4A]`}>{record.parcel_number || '—'}</td>}
                          <td className={`${CELL} whitespace-nowrap text-[13px] text-[#4A5E4A]`}>{record.date_planted}</td>
                          <td className={`${CELL} whitespace-nowrap text-[13px] text-[#4A5E4A]`}>{record.expected_harvest_date}</td>
                          <td className={`${CELL} whitespace-nowrap text-[13px] font-medium text-rose-700`}>{daysEarly} days</td>
                          <td className={`${CELL} text-[13px] text-[#4A5E4A]`}>{Number(record.area_planted_ha)}</td>
                          <td className={`${CELL} w-36`}>{row ? input(row, 'area') : <span className="text-[#A8BCA8]">—</span>}</td>
                          <td className={`${CELL} w-72`}>{row ? qtyUnitCell(row) : <span className="text-[#A8BCA8]">—</span>}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

          {skipped.length > 0 && (
            <p className="text-[12.5px] text-[#7A8E7A]">
              Not offered: {skipped.map(({ record, why }) => `${record.crop_type_name} (${why})`).join(', ')}. Record these with Record Harvest in Crop Monitoring.
            </p>
          )}
        </div>
        )}
      </ModalShell>
    </>
  )
}
