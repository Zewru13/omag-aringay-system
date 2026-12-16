import { AlertTriangle } from 'lucide-react'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { basisWord, feedRange, notesOf, rateText } from './aquacultureGuidance.js'

// The Feeding Log's recommendation. The growth-stage guide (the Admin's kg per 1,000 fish per day for the stage the cycle's age puts it in): for each pond or cage the
// stocked fish, the stage, the rate and the daily feed (stocked fish / 1,000 x rate). For a cycle with a sampled weight the body-weight guide: fish alive, weight, biomass,
// feeding rate and daily feed. It is read again when the date, the feed or a typed weight changes, or after a feeding is saved. The server (monitoring/guidance.py)
// chooses ONE method and says what is missing or still has to be configured by the Admin.
const BASIS_TONE = { recorded: 'green', sampled: 'green', estimated: 'amber' }
const Basis = ({ basis }) => (basisWord(basis) ? <StatusPill tone={BASIS_TONE[basis] || 'slate'}>{basisWord(basis)}</StatusPill> : null)

const kg = (v, places = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })

// The growth-stage plan: one row per pond or cage (or the whole cycle for a cycle made before ponds and cages were recorded).
function StagePanel({ rec }) {
  const rows = rec.units.length ? rec.units : [{ unit: 'cycle', label: 'Whole cycle', stocked: rec.total.stocked, daily_max_kg: rec.total.daily_max_kg, feedings_per_day: rec.feedings_per_day, per_feeding_max_kg: rec.feedings_per_day ? Math.round((rec.total.daily_max_kg / rec.feedings_per_day) * 1000) / 1000 : null, feed_type: rec.feed_type, schedule: rec.schedule }]
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm" aria-label="Recommended feed per pond or cage">
        <thead>
          <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <th className="px-2 py-1.5">Pond/Cage</th>
            <th className="px-2 py-1.5">Stocked fish</th>
            <th className="px-2 py-1.5">Growth stage</th>
            <th className="px-2 py-1.5">kg per 1,000 fish a day</th>
            <th className="px-2 py-1.5">Daily feed</th>
            <th className="px-2 py-1.5">Per feeding</th>
            <th className="px-2 py-1.5">Feed type</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.unit} className="border-t border-slate-100 align-top">
              <td className="px-2 py-1.5 font-medium text-slate-800">{u.label}</td>
              <td className="px-2 py-1.5">{Number(u.stocked).toLocaleString('en-US')}</td>
              <td className="px-2 py-1.5">{rec.stage}</td>
              <td className="px-2 py-1.5">{kg(rec.rate_kg_per_1000, 3).replace(/\.?0+$/, '')}</td>
              <td className="px-2 py-1.5 font-medium text-[#1E4620]">{kg(u.daily_max_kg)} kg</td>
              <td className="px-2 py-1.5">{u.feedings_per_day ? `${kg(u.per_feeding_max_kg, 3)} kg × ${u.feedings_per_day}` : '—'}</td>
              <td className="px-2 py-1.5">{u.feed_type || '—'}{u.schedule && <span className="block text-[11px] text-slate-500">{u.schedule}</span>}</td>
            </tr>
          ))}
        </tbody>
        {rec.units.length > 1 && (
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-[#EBF5EE] font-semibold text-[#1B4D2E]">
              <td className="px-2 py-1.5">Total</td>
              <td className="px-2 py-1.5">{Number(rec.total.stocked).toLocaleString('en-US')}</td>
              <td className="px-2 py-1.5" colSpan={2} />
              <td className="px-2 py-1.5">{kg(rec.total.daily_max_kg)} kg</td>
              <td className="px-2 py-1.5" colSpan={2} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

export default function FeedingRecommendation({ rec, loading, failed }) {
  if (failed) return <p className="px-1 text-xs text-rose-700">The feeding recommendation could not be loaded. You can still log the feeding.</p>
  if (loading && !rec) return <p className="px-1 text-xs text-[#4A5E4A]">Working out the recommendation…</p>
  if (!rec) return null
  const notes = notesOf(rec)
  const warnings = rec.warnings || []
  return (
    <div className="space-y-2 rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] p-3" data-testid="feeding-recommendation">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[13px] font-semibold text-[#1A2B1A]">Feeding recommendation</h4>
        {rec.method === 'stage' && <StatusPill tone="green">Growth-stage guide</StatusPill>}
        {rec.method === 'biomass' && <StatusPill tone="slate">Body-weight guide</StatusPill>}
        {rec.units.length > 0 && rec.estimated && <StatusPill tone="amber">Estimated</StatusPill>}
      </div>
      {rec.method === 'stage' && <StagePanel rec={rec} />}
      {rec.method !== 'stage' && rec.units.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm" aria-label="Recommended feed per pond or cage">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-2 py-1.5">Pond/Cage</th>
                <th className="px-2 py-1.5">Fish alive</th>
                <th className="px-2 py-1.5">Avg weight</th>
                <th className="px-2 py-1.5">Biomass</th>
                <th className="px-2 py-1.5">Feeding rate</th>
                <th className="px-2 py-1.5">Daily feed</th>
                <th className="px-2 py-1.5">Per feeding</th>
                <th className="px-2 py-1.5">Feed type</th>
              </tr>
            </thead>
            <tbody>
              {rec.units.map((u) => (
                <tr key={u.unit} className="border-t border-slate-100 align-top">
                  <td className="px-2 py-1.5 font-medium text-slate-800">{u.label}</td>
                  <td className="px-2 py-1.5">{Number(u.alive).toLocaleString('en-US')} <Basis basis={u.alive_basis} />{u.recorded_deaths > 0 && <span className="block text-[11px] text-slate-500">{u.recorded_deaths.toLocaleString('en-US')} recorded deaths</span>}</td>
                  <td className="px-2 py-1.5">{u.weight_g} g <Basis basis={u.weight_basis} /></td>
                  <td className="px-2 py-1.5">{u.biomass_kg} kg</td>
                  <td className="px-2 py-1.5">{rateText(u.rate_min_pct, u.rate_max_pct)}</td>
                  <td className="px-2 py-1.5 font-medium text-[#1E4620]">{feedRange(u.daily_min_kg, u.daily_max_kg)}</td>
                  <td className="px-2 py-1.5">{u.feedings_per_day ? `${feedRange(u.per_feeding_min_kg, u.per_feeding_max_kg, 3)} × ${u.feedings_per_day}` : '—'}</td>
                  <td className="px-2 py-1.5">{u.feed_type || '—'}</td>
                </tr>
              ))}
            </tbody>
            {rec.total && rec.units.length > 1 && (
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-[#EBF5EE] font-semibold text-[#1B4D2E]">
                  <td className="px-2 py-1.5">Total</td>
                  <td className="px-2 py-1.5">{Number(rec.total.alive).toLocaleString('en-US')}</td>
                  <td className="px-2 py-1.5">{rec.total.weight_g} g</td>
                  <td className="px-2 py-1.5">{rec.total.biomass_kg} kg</td>
                  <td className="px-2 py-1.5" />
                  <td className="px-2 py-1.5">{feedRange(rec.total.daily_min_kg, rec.total.daily_max_kg)}</td>
                  <td className="px-2 py-1.5" colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {rec.needs_configuration && rec.missing?.length > 0 && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900" role="alert" data-testid="needs-configuration">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> No feed amount can be recommended yet: the Feeding Guide needs {rec.missing.join('; ')}.
        </p>
      )}
      {warnings.map((w, i) => (
        <p key={i} className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900" role="alert">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {w.message}
        </p>
      ))}
      {notes.map((note) => <p key={note} className="text-xs text-[#4A5E4A]" data-testid="feeding-recommendation-note">{note}</p>)}
      {rec.method === 'stage' ? (
        <p className="text-xs text-[#4A5E4A]">
          Daily feed = (stocked fish ÷ 1,000) × the kg per 1,000 fish per day of the growth stage (day {rec.age_day} of the cycle). It is counted on the fish stocked: recorded deaths are not
          subtracted. The guide is a reference, not a guaranteed safe limit: water quality, aeration and water exchange decide how much the fish can take.
        </p>
      ) : (
        <p className="text-xs text-[#4A5E4A]">
          {rec.method === 'biomass' ? 'Daily feed = fish alive × average weight × feeding rate. ' : ''}The guide's range is a reference, not a guaranteed safe limit: water quality, aeration, water exchange and
          the culture intensity decide how much the fish can take. Check the water, and weigh a sample to follow the real growth.
        </p>
      )}
    </div>
  )
}
