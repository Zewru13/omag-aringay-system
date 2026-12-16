import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { densityText, fingerlingRangeText, recommendedText, statusTone, stockingCheckBody } from './aquacultureGuidance.js'

// The stocking check of Start Production Cycle: for each pond or cage typed, its actual density (per m² for a pond, per m³ for a cage), the reference range
// for the species and culture system, the fingerling quantity that range allows, and whether the stocking is below, within or above it. The server works
// it out from the Admin's Stocking References. A verdict never stops the cycle being saved; above the range it warns of possible overcrowding.
export default function StockingCheckPanel({ species, system, weight, rows, unitLabel }) {
  const body = useMemo(() => stockingCheckBody({ species, system, weight, rows }), [species, system, weight, rows])
  const key = JSON.stringify(body)
  const [state, setState] = useState({ key: null, data: null, failed: false })

  useEffect(() => {
    if (!body) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      api.post('/monitoring/aquaculture-cycles/stocking-check/', body)
        .then((r) => { if (!cancelled) setState({ key, data: r.data, failed: false }) })
        .catch(() => { if (!cancelled) setState({ key, data: null, failed: true }) })
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!body) {
    return <p className="px-1 text-xs text-[#4A5E4A]" data-testid="stocking-check-idle">Choose the species and type the size and the number of fingerlings to see how the stocking compares with the recommended range.</p>
  }
  if (state.key !== key) return <p className="px-1 text-xs text-[#4A5E4A]">Checking the stocking…</p>
  if (state.failed || !state.data) return <p className="px-1 text-xs text-rose-700">The stocking check could not be loaded. You can still save the cycle.</p>

  const { units, summary } = state.data
  const caution = units.find((u) => u.caution)?.caution
  const missing = [...new Set(units.flatMap((u) => u.missing || []))]
  const warnings = [...new Set(units.flatMap((u) => u.warnings || []))]
  return (
    <div className="space-y-2 rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] p-3" data-testid="stocking-check">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[13px] font-semibold text-[#1A2B1A]">Stocking check</h4>
        {summary && <StatusPill tone={statusTone(summary)}>{summary}</StatusPill>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm" aria-label="Stocking check per pond or cage">
          <thead>
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-2 py-1.5">{unitLabel}</th>
              <th className="px-2 py-1.5">Actual density</th>
              <th className="px-2 py-1.5">Recommended density</th>
              <th className="px-2 py-1.5">Recommended quantity</th>
              <th className="px-2 py-1.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.unit} className="border-t border-slate-100">
                <td className="px-2 py-1.5 font-medium text-slate-800">{unitLabel} {u.unit}</td>
                <td className="px-2 py-1.5">{densityText(u.actual_density, u.basis)}</td>
                <td className="px-2 py-1.5">{recommendedText(u.recommended)}</td>
                <td className="px-2 py-1.5">{fingerlingRangeText(u.fingerling_range)}</td>
                <td className="px-2 py-1.5">{u.status ? <StatusPill tone={statusTone(u.status)}>{u.status}</StatusPill> : <span className="text-slate-400">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {units.some((u) => u.references?.length > 1) && (
        <p className="text-xs text-[#4A5E4A]">
          By intensity: {units.find((u) => u.references?.length > 1).references.map((r) => `${r.intensity || 'General'} ${r.min}–${r.max}`).join(' · ')}. The range is for the culture
          intensity: more fish need aeration, water exchange and complete feed.
        </p>
      )}
      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900" role="alert">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {w}
        </p>
      ))}
      {missing.length > 0 && (
        <p className="text-xs text-[#4A5E4A]" data-testid="stocking-check-missing">The check is incomplete. Missing: {missing.join('; ')}.</p>
      )}
      {caution && <p className="text-xs text-[#4A5E4A]">{caution}</p>}
    </div>
  )
}
