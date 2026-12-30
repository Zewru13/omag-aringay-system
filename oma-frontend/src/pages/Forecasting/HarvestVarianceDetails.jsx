import { useEffect, useState } from 'react'
import { BarChart2 } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { fmtShortDate } from '../../utils/forecastDates.js'
import { varianceLongLabel } from './cropForecastActuals.js'

const fmtKg2 = (v) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const vdTh = 'px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4A5E4A] whitespace-nowrap'
const vdTd = 'px-2.5 py-1.5 text-[12px] text-[#1A2B1A] align-top'

function VdSection({ title, children }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-semibold text-[#1B4D2E]">{title}</p>
      {children}
    </div>
  )
}

function VdTable({ head, children, foot }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#E2E8E2]">
      <table className="min-w-full">
        <thead className="bg-[#F5F7F5]"><tr>{head.map(h => <th key={h} className={vdTh}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#F0F4F0]">{children}</tbody>
        {foot}
      </table>
    </div>
  )
}

// Harvest Variance Details: summary + the harvest records, Health Log and Feeding Log entries of THIS
// record's production cycle, from GET /fisheries/stocking/<id>/variance-details/ (read-only). It only
// lists what was recorded; it does not attribute the variance to any activity.
export default function HarvestVarianceDetails({ record, onClose }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    api.get(`/fisheries/stocking/${record.id}/variance-details/`)
      .then(r => { if (!cancelled) setData(r.data) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [record.id])

  const v = data && data.variance_pct != null && data.difference_kg != null
    ? { pct: data.variance_pct, diff: Number(data.difference_kg) } : null
  // Partially harvested: some harvest recorded, cycle not closed. The variance is still shown, but it
  // compares the harvest recorded SO FAR - it is never presented as a final shortfall or a loss.
  const partial = Boolean(data && data.harvest_count > 0 && !data.is_fully_harvested)
  const stillStocked = (data?.production_units || []).filter(u => u.status === 'still_stocked')
  // "Pond 3, Pond 4, and Pond 5"
  const joinNames = (names) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`)
  const cycleStatusText = !data?.harvest_count ? 'Not yet harvested' : data.is_fully_harvested ? 'Fully Harvested' : 'Partially Harvested'

  // One row per harvested unit when the record has per-unit kg; an older combined record stays one row.
  const harvestRows = (data?.harvests || []).flatMap(h => {
    const perUnit = h.units.length > 0 && h.units.every(u => u.quantity_kg != null)
    const reasonFor = (u) => (h.harvest_type === 'Force' && u?.health_reasons?.length ? u.health_reasons.join('; ') : h.reason) || '—'
    if (perUnit) {
      return h.units.map(u => ({ key: `${h.id}-${u.production_unit}`, unit: u.label, type: h.harvest_type,
        kg: fmtKg2(u.quantity_kg), date: h.harvest_date, reason: reasonFor(u) }))
    }
    return [{ key: `${h.id}`, unit: h.units.length ? h.units.map(u => u.label).join(', ') : (h.area_or_units_harvested || '—'),
      type: h.harvest_type, kg: `${fmtKg2(h.quantity_kg)}${h.units.length > 1 ? ' (combined)' : ''}`, date: h.harvest_date,
      reason: reasonFor(h.units.length === 1 ? h.units[0] : null) }]
  })

  return (
    <ModalShell
      title="Harvest Variance Details"
      subtitle={`${record.species_name || ''}${record.fisherfolk_name ? ` · ${record.fisherfolk_name}` : ''}`}
      icon={BarChart2}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5" data-testid="harvest-variance-details">
        {failed && <p className="text-[12px] text-rose-600">Failed to load the variance details.</p>}
        {!data && !failed && <p className="text-[12px] text-[#7A8E7A]">Loading…</p>}
        {data && (<>
          <VdSection title="Summary">
            <VdTable head={['Detail', 'Value']}>
              <tr><td className={vdTd}>Estimated Harvest</td><td className={`${vdTd} font-semibold`}>{data.estimated_kg != null ? `${fmtKg2(data.estimated_kg)} kg` : '—'}</td></tr>
              <tr><td className={vdTd}>{partial ? 'Actual Harvest Recorded So Far' : 'Actual Harvest'}</td><td className={`${vdTd} font-semibold`}>{data.harvest_count ? `${fmtKg2(data.actual_total_kg)} kg` : '—'}</td></tr>
              <tr><td className={vdTd}>Difference</td><td className={`${vdTd} font-semibold`}>
                {data.difference_kg != null ? `${Number(data.difference_kg) > 0 ? '+' : ''}${fmtKg2(data.difference_kg)} kg` : '—'}
              </td></tr>
              <tr><td className={vdTd}>Variance</td><td className={`${vdTd} font-semibold`} data-testid="variance-text">
                {v ? `${varianceLongLabel(v)}${partial ? ' based on harvest recorded so far' : ''}`
                  : (data.harvest_count ? 'Not calculated (no estimated harvest)' : '—')}
              </td></tr>
              <tr><td className={vdTd}>Status</td><td className={`${vdTd} font-semibold`} data-testid="cycle-harvest-status">
                {partial ? <span className="text-amber-700">{cycleStatusText}</span> : cycleStatusText}
              </td></tr>
              {data.period?.from && (
                <tr><td className={vdTd}>Period</td><td className={vdTd}>{fmtShortDate(data.period.from)} – {data.period.to ? fmtShortDate(data.period.to) : '—'}</td></tr>
              )}
            </VdTable>
            {partial && (
              <p className="text-[11px] font-medium text-amber-700" data-testid="cycle-not-fully-harvested">
                Actual harvest recorded so far.
                {stillStocked.length > 0 && ` ${joinNames(stillStocked.map(u => u.name))} ${stillStocked.length === 1 ? 'is' : 'are'} still stocked.`}
              </p>
            )}
          </VdSection>

          {data.production_units.length > 0 && (
            // Every pond/cage of the cycle - harvested or not - with its own recorded kg.
            <VdSection title="Production Unit Status">
              <VdTable head={['Production Unit', 'Status', 'Actual Harvest (kg)']}>
                {data.production_units.map(u => (
                  <tr key={u.id} data-testid={`unit-status-${u.id}`}>
                    <td className={`${vdTd} font-medium`}>{u.name}</td>
                    <td className={vdTd}>
                      {u.status === 'force_harvested'
                        ? <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-[1px] text-[11px] font-semibold text-red-700">Force Harvested</span>
                        : u.status === 'harvested'
                          ? <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-[1px] text-[11px] font-semibold text-emerald-700">Harvested</span>
                          : <span className="text-[#7A8E7A]">Still Stocked</span>}
                    </td>
                    <td className={vdTd}>
                      {u.actual_harvest_kg != null
                        ? fmtKg2(u.actual_harvest_kg)
                        : u.in_combined_harvest
                          ? <span className="text-[#7A8E7A]">In a combined harvest record</span>
                          : '—'}
                    </td>
                  </tr>
                ))}
              </VdTable>
            </VdSection>
          )}

          {stillStocked.length > 0 && data.harvest_count > 0 && (
            // The ponds/cages with no harvest yet, listed explicitly (no harvest value - never 0).
            <VdSection title="Still Stocked / Not Yet Harvested">
              <VdTable head={['Production Unit', 'Status', 'Actual Harvest (kg)']}>
                {stillStocked.map(u => (
                  <tr key={u.id} data-testid={`still-stocked-${u.id}`}>
                    <td className={`${vdTd} font-medium`}>{u.name}</td>
                    <td className={`${vdTd} text-[#7A8E7A]`}>Still Stocked</td>
                    <td className={vdTd}>—</td>
                  </tr>
                ))}
              </VdTable>
            </VdSection>
          )}

          <VdSection title="Harvest Records">
            {harvestRows.length === 0 ? <p className="text-[12px] text-[#7A8E7A]">No harvest recorded yet.</p> : (
              <VdTable
                head={['Production Unit', 'Harvest Type', 'Actual kg', 'Harvest Date', 'Reason']}
                foot={<tfoot><tr className="border-t-2 border-[#E2E8E2] bg-[#F9FAF9]">
                  <td className={`${vdTd} font-semibold`} colSpan={2}>{partial ? 'Total Actual Harvest Recorded' : 'Total Actual Harvest'}</td>
                  <td className={`${vdTd} font-semibold`} colSpan={3}>{fmtKg2(data.actual_total_kg)} kg</td>
                </tr></tfoot>}
              >
                {harvestRows.map(r => (
                  <tr key={r.key}>
                    <td className={`${vdTd} font-medium`}>{r.unit}</td>
                    <td className={vdTd}>{r.type === 'Force'
                      ? <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-[1px] text-[11px] font-semibold text-red-700">Force Harvest</span>
                      : 'Normal'}</td>
                    <td className={vdTd}>{r.kg}</td>
                    <td className={`${vdTd} whitespace-nowrap`}>{fmtShortDate(r.date)}</td>
                    <td className={vdTd}>{r.reason}</td>
                  </tr>
                ))}
              </VdTable>
            )}
          </VdSection>

          <VdSection title="Health Log Activities">
            {data.health_logs.length === 0 ? <p className="text-[12px] text-[#7A8E7A]">No Health Log entries for this production cycle.</p> : (
              <VdTable head={['Date', 'Production Unit', 'Observation', 'Mortality', 'Force Harvest', 'Resulting Harvest']}>
                {data.health_logs.map(l => (
                  <tr key={l.id}>
                    <td className={`${vdTd} whitespace-nowrap`}>{fmtShortDate(l.log_date)}</td>
                    <td className={vdTd}>{l.unit_label || '—'}</td>
                    <td className={vdTd}>{l.observation}{l.treatment_applied ? <span className="block text-[11px] text-[#7A8E7A]">Treatment: {l.treatment_applied}</span> : null}</td>
                    <td className={vdTd}>{l.mortality_count > 0 ? l.mortality_count.toLocaleString() : '—'}</td>
                    <td className={vdTd}>{l.force_harvest ? <span className="font-semibold text-red-700">Yes</span> : 'No'}</td>
                    <td className={vdTd}>
                      {l.force_harvest_record
                        ? `Force Harvest${l.force_harvest_record.quantity_kg != null ? ` · ${fmtKg2(l.force_harvest_record.quantity_kg)} kg` : ''} · ${fmtShortDate(l.force_harvest_record.harvest_date)}`
                        : (l.force_harvest ? 'Not yet harvested' : '—')}
                    </td>
                  </tr>
                ))}
              </VdTable>
            )}
          </VdSection>

          <VdSection title="Feeding Log Activities">
            {data.feeding_logs.length === 0 ? <p className="text-[12px] text-[#7A8E7A]">No Feeding Log entries for this production cycle.</p> : (
              <VdTable head={['Date', 'Production Unit', 'Feed Type', 'Quantity']}>
                {data.feeding_logs.flatMap(f => (f.units.length > 0
                  ? f.units.map(u => (
                    <tr key={`${f.id}-${u.production_unit}`}>
                      <td className={`${vdTd} whitespace-nowrap`}>{fmtShortDate(f.feeding_date)}</td>
                      <td className={vdTd}>{u.label}</td>
                      <td className={vdTd}>{f.feed_type}</td>
                      <td className={vdTd}>{fmtKg2(u.quantity_kg)} kg</td>
                    </tr>
                  ))
                  : [(
                    <tr key={f.id}>
                      <td className={`${vdTd} whitespace-nowrap`}>{fmtShortDate(f.feeding_date)}</td>
                      <td className={vdTd}>—</td>
                      <td className={vdTd}>{f.feed_type}</td>
                      <td className={vdTd}>{fmtKg2(f.quantity_kg)} kg</td>
                    </tr>
                  )]))}
              </VdTable>
            )}
          </VdSection>

          <p className="text-[11px] italic text-[#A8BCA8]">
            Recorded activities are listed for reference only; they are not presented as the cause of the difference.
          </p>
        </>)}
      </div>
    </ModalShell>
  )
}
