import StatusPill from '../../components/UI/StatusPill.jsx'
import { COVERAGE_TONE, coverageDetail } from './guidanceSettings.js'

// Which species still need their Feeding Guide: for each species, its pond and its cage setup (the server's coverage report, read only). A species with no growth-stage
// rule is marked "Needs configuration" and the Feeding Log shows no figure for it; "Partly configured" lists the days with no rule and the feed types with no rate.
const SYSTEM_NAME = { Fishpond: 'Pond', Fishcage: 'Cage' }

export default function FeedingGuideCoverage({ coverage }) {
  if (!coverage) return null
  const { summary, rows } = coverage
  return (
    <div className="space-y-3 p-4" data-testid="feeding-guide-coverage">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[13px] font-semibold text-[#1A2B1A]">Setup status</h4>
        <StatusPill tone="rose">{summary.needs_configuration} need configuration</StatusPill>
        <StatusPill tone="amber">{summary.partly_configured} partly configured</StatusPill>
        <StatusPill tone="green">{summary.configured} configured</StatusPill>
      </div>
      <div className="overflow-x-auto rounded-lg border border-[#E2E8E2]">
        <table className="w-full min-w-[560px] text-sm" aria-label="Feeding guide setup per species">
          <thead>
            <tr className="bg-[#EBF5EE] text-left text-xs font-semibold uppercase tracking-wide text-[#1B4D2E]">
              <th className="px-3 py-2">Species</th>
              {Object.values(SYSTEM_NAME).map((name) => <th key={name} className="px-3 py-2">{name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.species} className="border-t border-slate-100 align-top">
                <td className="px-3 py-2 font-medium text-slate-800">{row.species_name}</td>
                {row.systems.map((system) => (
                  <td key={system.culture_system} className="px-3 py-2">
                    <StatusPill tone={COVERAGE_TONE[system.status] || 'slate'}>{system.status}</StatusPill>
                    {coverageDetail(system) && <p className="mt-1 text-[11px] text-slate-500">{coverageDetail(system)}</p>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
