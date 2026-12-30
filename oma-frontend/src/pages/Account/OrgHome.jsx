import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DateTile, FactsStrip, HomeBanner } from './HomeParts.jsx'
import { HEADING, MORE_LINK, PANEL, QUICK, STATE_COLOR } from './homeStyles.js'
import { EmptyNote } from './ListStates.jsx'
import { workspacePath } from './memberRecords.js'
import { cropGroups, nextHarvests, orgFacts, recordStates, seasonLine } from './orgHome.js'

// The parts of Home only an organization account has: the banner, its members' crops (or pond and cage stocks) by state, the next harvests
// and the organization in figures. What they say is worked out in orgHome.js; AccountHome.jsx loads the data and draws the to-do list.

export function OrgBanner({ kind, title, records }) {
  return (
    <HomeBanner
      fish={kind === 'orgFish'}
      title={title}
      line={seasonLine(kind, records)}
      actions={[
        { icon: 'log', label: 'Log activity', to: '/my-organization?open=log' },
        { icon: 'disaster', label: 'Report disaster', to: '/disaster?report=1' },
        { icon: 'addMember', label: 'Add member', to: '/my-organization?open=add' },
      ]}
    />
  )
}

// One bar for a whole, split by state. The numbers stand beside it as text, so the bar itself is a picture of them.
function StateBar({ states, className = 'h-3' }) {
  return (
    <div className={`flex gap-0.5 overflow-hidden rounded-full ${className}`} role="img" aria-label={states.map((s) => `${s.label} ${s.count}`).join(', ')}>
      {states.filter((s) => s.count > 0).map((s) => (
        <span key={s.key} title={`${s.label}: ${s.count}`} style={{ flexGrow: s.count, flexBasis: 0, backgroundColor: STATE_COLOR[s.key] }} />
      ))}
    </div>
  )
}

const GROUPS_SHOWN = 4

function MemberRecordsPanel({ fish, records }) {
  const states = recordStates(records)
  const groups = cropGroups(records)
  const largest = groups[0]?.count || 1
  return (
    <section aria-labelledby="org-records" className={`${PANEL} px-5 pb-5 pt-2`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="org-records" className={HEADING}>{fish ? "Members' ponds and cages" : "Members' crops"}</h2>
        <Link to="/member-records" className={MORE_LINK}>All records<ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
      <StateBar states={states} className="mt-2 h-3.5" />
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {states.map((s) => (
          <li key={s.key}>
            <p className="text-[24px] font-bold leading-none text-text-primary">{s.count}</p>
            <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-text-secondary">
              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: STATE_COLOR[s.key] }} aria-hidden="true" />{s.label}
            </p>
          </li>
        ))}
      </ul>
      {groups.length > 1 && (
        <ul className="mt-5 space-y-3 border-t border-border pt-4">
          {groups.slice(0, GROUPS_SHOWN).map((g) => (
            <li key={g.group} className="grid grid-cols-[minmax(0,38%)_1fr_auto] items-center gap-3 text-[14px] text-text-primary">
              <span className="truncate" title={g.group}>{g.group}</span>
              <span style={{ width: `${Math.max(6, (g.count / largest) * 100)}%` }}><StateBar states={g.states} className="h-2" /></span>
              <span className="min-w-6 text-right font-semibold tabular-nums">{g.count}</span>
            </li>
          ))}
          {groups.length > GROUPS_SHOWN && <li className="text-[13px] text-text-secondary">and {groups.length - GROUPS_SHOWN} more</li>}
        </ul>
      )}
    </section>
  )
}

function HarvestsPanel({ kind, records }) {
  const { shown, more } = nextHarvests(records)
  const recordKind = kind === 'orgFish' ? 'FISHERFOLK' : 'FARMER'
  return (
    <section aria-labelledby="org-harvests" className={`${PANEL} px-5 pb-3 pt-2`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="org-harvests" className={HEADING}>Next harvests</h2>
        <Link to="/member-forecast" className={MORE_LINK}>Forecast<ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
      {shown.length === 0 ? <p className="py-4 text-[14px] text-text-secondary">Nothing waiting for harvest.</p> : (
        <ul className="divide-y divide-border">
          {shown.map((r) => (
              <li key={r.id}>
                <Link to={workspacePath(r.member_id, { kind: recordKind, record: r })} className="-mx-2 flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2.5 transition-colors hover:bg-surface-2">
                  <DateTile date={r.expected} late={r.late} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-text-primary">{r.name}</span>
                    <span className="block truncate text-[13px] text-text-secondary">{r.member_name}</span>
                  </span>
                  <span className={`shrink-0 text-[13px] ${r.late ? 'font-semibold text-[#854F0B]' : 'text-text-secondary'}`}>{r.when}</span>
                </Link>
              </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="border-t border-border py-3 text-[13px] text-text-secondary">and {more} more</p>}
    </section>
  )
}

export default function OrgHome({ kind, data, isActive }) {
  const fish = kind === 'orgFish'
  const { members, records } = data
  return (
    <>
      {members && members.length === 0 ? (
        <EmptyNote title="No members yet" hint="Add your first member to start recording assistance and lending equipment.">
          <Link to="/my-organization?open=add" className={`${QUICK} bg-primary text-white hover:bg-primary-hover`}>Add a member</Link>
        </EmptyNote>
      ) : records && (records.length === 0 ? (
        <EmptyNote title={fish ? 'No ponds or cages yet' : 'No crops yet'} hint="Your members' records appear here once the office registers them." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          <MemberRecordsPanel fish={fish} records={records} />
          <HarvestsPanel kind={kind} records={records} />
        </div>
      ))}
      <FactsStrip id="org-facts" heading="Your organization" facts={orgFacts(kind, data, { isActive })} />
    </>
  )
}
