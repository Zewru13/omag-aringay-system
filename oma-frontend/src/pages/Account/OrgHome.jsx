import { ArrowRight, ClipboardList, TriangleAlert, UserPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, formatDateWithWeekday } from '../../utils/dateFormat.js'
import AccountIcon from './AccountIcon.jsx'
import { EmptyNote } from './ListStates.jsx'
import { workspacePath } from './memberRecords.js'
import { cropGroups, nextHarvests, orgFacts, recordStates, seasonLine } from './orgHome.js'
import OrgScene from './OrgScene.jsx'

// The parts of Home only an organization account has: the banner, its members' crops (or pond and cage stocks) by state, the next harvests
// and the organization in figures. What they say is worked out in orgHome.js; AccountHome.jsx loads the data and draws the to-do list.

const PANEL = 'rounded-[var(--radius-lg)] border border-border bg-surface'
const HEADING = 'text-[15px] font-semibold text-text-primary'
const MORE_LINK = 'inline-flex min-h-[44px] items-center gap-1 text-[13px] font-semibold text-primary hover:underline underline-offset-4'
const QUICK = 'press-scale inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-4 text-[14px] font-semibold transition-colors sm:max-lg:px-3'

// One colour for one state, on every bar of the page. Checked for colour-blind readers; each is also named with its number.
const STATE_COLOR = { growing: '#1F8A4C', due: '#E39A1E', harvested: '#1F7DB8', lost: '#B4271B' }

export function OrgBanner({ kind, title, records }) {
  const fish = kind === 'orgFish'
  const line = seasonLine(kind, records)
  return (
    <header className={`relative mb-6 overflow-hidden rounded-[var(--radius-lg)] ${fish ? 'bg-[#D6ECF3]' : 'bg-[#DCEFE0]'}`}>
      <OrgScene fish={fish} className="absolute bottom-0 right-0 h-[132px] w-full lg:h-full lg:w-[56%]" />
      <div className="relative px-5 pb-[128px] pt-5 md:px-7 md:pt-7 lg:px-8 lg:py-9">
        <p className="text-[13px] text-text-secondary md:hidden">{formatDateWithWeekday(new Date())}</p>
        <h1 className="break-words text-[24px] font-bold leading-tight text-text-primary max-md:mt-1 md:text-[30px] lg:max-w-[58%]">{title}</h1>
        <p className="mt-2 min-h-[22px] text-[15px] leading-snug text-text-primary">{line}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/my-organization?open=log" className={`${QUICK} bg-primary text-white hover:bg-primary-hover max-sm:w-full`}>
            <ClipboardList size={17} aria-hidden="true" />Log activity
          </Link>
          <Link to="/disaster?report=1" className={`${QUICK} bg-white text-text-primary hover:bg-surface-2 max-sm:flex-1 max-sm:px-2`}>
            <TriangleAlert size={17} aria-hidden="true" />Report disaster
          </Link>
          <Link to="/my-organization?open=add" className={`${QUICK} bg-white text-text-primary hover:bg-surface-2 max-sm:flex-1 max-sm:px-2`}>
            <UserPlus size={17} aria-hidden="true" />Add member
          </Link>
        </div>
      </div>
    </header>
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
          {shown.map((r) => {
            const [month, day] = formatDate(r.expected).replace(',', '').split(' ')
            return (
              <li key={r.id}>
                <Link to={workspacePath(r.member_id, { kind: recordKind, record: r })} className="-mx-2 flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2.5 transition-colors hover:bg-surface-2">
                  <span className={`flex w-12 shrink-0 flex-col items-center rounded-[var(--radius-sm)] py-1.5 ${r.late ? 'bg-semantic-warning-bg' : 'bg-primary-light'}`}>
                    <span className="text-[13px] leading-none text-text-secondary">{month}</span>
                    <span className="mt-1 text-[18px] font-bold leading-none text-text-primary">{day}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-text-primary">{r.name}</span>
                    <span className="block truncate text-[13px] text-text-secondary">{r.member_name}</span>
                  </span>
                  <span className={`shrink-0 text-[13px] ${r.late ? 'font-semibold text-[#854F0B]' : 'text-text-secondary'}`}>{r.when}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {more > 0 && <p className="border-t border-border py-3 text-[13px] text-text-secondary">and {more} more</p>}
    </section>
  )
}

function FactsStrip({ facts }) {
  return (
    <section aria-labelledby="org-facts">
      <h2 id="org-facts" className={`mb-2 ${HEADING}`}>Your organization</h2>
      {/* One panel with thin lines between the figures: the 1px gap shows the panel's border colour. */}
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-border bg-border lg:grid-cols-4">
        {facts.map((item) => (
          <li key={item.label} className="bg-surface">
            <Link to={item.to} className="flex h-full flex-col gap-3 px-4 py-4 transition-colors hover:bg-surface-2 sm:flex-row sm:items-center sm:px-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary"><AccountIcon name={item.icon} size={20} /></span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[24px] font-bold leading-none text-text-primary">{item.value === null ? '—' : item.value}</span>
                  {item.note && <span className="text-[13px] text-text-secondary">{item.note}</span>}
                </span>
                <span className="mt-1.5 block text-[13px] leading-snug text-text-secondary">{item.label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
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
      <FactsStrip facts={orgFacts(kind, data, { isActive })} />
    </>
  )
}
