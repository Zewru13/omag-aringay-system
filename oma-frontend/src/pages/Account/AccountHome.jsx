import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { formatDateWithWeekday } from '../../utils/dateFormat.js'
import fetchAllPages from '../Citizen/fetchAllPages.js'
import { FARMERS_ORG_DOMAIN, FISHERFOLK_ORG_DOMAIN } from '../Citizen/orgDomainConfig.js'
import { stockingHarvestGate } from '../FisheriesRecords/stockingHarvestGate.js'
import { harvestGateInfo } from '../Monitoring/harvestGateInfo.js'
import AccountPage from './AccountPage.jsx'
import { accountKind } from './accountNav.js'
import { failedText, greeting, homeActive, homeSources } from './homeData.js'
import { HomeBanner } from './HomeParts.jsx'
import { LoadFailed, LoadingRows } from './ListStates.jsx'
import { listOf, settleAll } from './loadState.js'
import OrgHome, { OrgBanner } from './OrgHome.jsx'
import { personActions, personLine } from './personHome.js'
import PersonHome from './PersonHome.jsx'
import TodoCard from './TodoCard.jsx'
import { capTodos, farmerTodos, fisherfolkTodos, orgTodos } from './todoRules.js'

// Home of a farmer, fisherfolk or organization account. In this order: what needs the person today (each with the button that
// opens the page where it is done), then what is growing and the figures (PersonHome.jsx; an organization's are in OrgHome.jsx). It only reads: the endpoints are the ones the
// account's own pages use, and the backend limits each to this account's records. Every part is loaded on its own (settleAll), so one
// failure is shown as a failure and never as "none" or as zero.

const ALL_CROPS = 'Planted,Near Harvest,Harvested,Total Loss'
const ALL_CYCLES = 'Stocked,Near Harvest,Late,Harvested,Total Loss'

// The windows a farmer's to-do buttons open here (Log Activity, Record Harvest).
const HomeWindows = lazy(() => import('./HomeWindows.jsx'))

// How each part is read. The member's loans come grouped by organization; Home only needs the loans.
function loaders(kind, orgId) {
  const org = kind === 'orgFish' ? FISHERFOLK_ORG_DOMAIN : FARMERS_ORG_DOMAIN
  const orgType = kind === 'orgFish' ? 'fisherfolk' : 'farmers'
  const memberLoans = () => api.get('/organizations/my-equipment/').then((res) => listOf(res).flatMap((group) => group.loans || []))
  if (kind === 'farmer') {
    return {
      assistance: () => api.get('/interventions/my-beneficiary-history/'),
      crops: () => fetchAllPages('/production/monitoring/', { status: ALL_CROPS }),
      parcels: () => api.get('/farmers/me/parcels/'),
      loans: memberLoans,
    }
  }
  if (kind === 'fisherfolk') {
    return {
      assistance: () => api.get('/interventions/my-fisherfolk-beneficiary-history/'),
      cycles: () => fetchAllPages('/fisheries/stocking/', { status: ALL_CYCLES }),
      loans: memberLoans,
    }
  }
  return {
    members: () => api.get(org.membersUrl(orgId)),
    loans: () => api.get(`/organizations/${orgType}/${orgId}/equipment-loans/`),
    records: () => api.get('/organizations/member-records/').then((res) => res.data.records),
    totals: () => api.get('/organizations/member-totals/').then((res) => res.data),
  }
}

// The activities each active crop suggests next ({ cropId: [...] }); null when any of them could not be read.
async function loadSuggestions(crops) {
  const active = homeActive('farmer', { crops })
  const { data, failed } = await settleAll(Object.fromEntries(active.map((crop) => [
    crop.id, () => api.get(`/production/monitoring/${crop.id}/suggestions/`).then((res) => res.data?.suggestions || []),
  ])))
  return failed.length ? null : data
}

async function loadHome(kind, { isMember, orgId }) {
  const all = loaders(kind, orgId)
  const wanted = homeSources(kind, { isMember })
  const { data: raw, failed } = await settleAll(Object.fromEntries(wanted.map((name) => [name, all[name]])))
  // The totals are one object of figures; every other part is a list.
  const data = Object.fromEntries(wanted.map((name) => [name, raw[name] === null || name === 'totals' ? raw[name] : listOf(raw[name])]))
  if (kind === 'farmer' && data.crops) {
    data.suggestions = await loadSuggestions(data.crops)
    if (data.suggestions === null) failed.push('suggestions')
  }
  return { data, failed }
}

const SECTION = 'mb-2 text-[14px] font-semibold text-text-primary'
export default function AccountHome() {
  const auth = useAuth()
  const { user } = auth
  const kind = accountKind(auth)
  const orgId = user?.linked_record?.id
  const isMember = (user?.linked_record?.organization_names?.length || 0) > 0
  const isOrg = kind === 'orgFarm' || kind === 'orgFish'
  const isPerson = kind === 'farmer' || kind === 'fisherfolk'
  const [home, setHome] = useState({ state: 'loading', data: {}, failed: [] })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setHome({ state: 'loading', data: {}, failed: [] }); setAttempt((n) => n + 1) }, [])
  // After a window saves: read Home again, keeping what is on screen until the new answer is in.
  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const { showToast } = useToast()
  const [open, setOpen] = useState(null)     // the window a to-do button opened: { kind, record }
  // Record Harvest opens only when the crop may be harvested; otherwise the reason is shown.
  const act = (action) => {
    // A crop and a fisheries cycle each have their own harvest rule.
    const gateOf = action.domain === 'fisheries' ? stockingHarvestGate : harvestGateInfo
    const gate = action.kind === 'harvest' ? gateOf(action.record) : null
    if (gate?.gated) showToast(gate.message, 'error')
    else setOpen(action)
  }

  useEffect(() => {
    let cancelled = false
    loadHome(kind, { isMember, orgId }).then((loaded) => { if (!cancelled) setHome({ state: 'ready', ...loaded }) })
    return () => { cancelled = true }
  }, [kind, isMember, orgId, attempt])

  const { data, failed } = home
  const hello = greeting(kind, user?.linked_record?.label || user?.full_name)
  const todos = kind === 'farmer' ? farmerTodos(data)
    : kind === 'fisherfolk' ? fisherfolkTodos(data)
      : orgTodos(data, { kind })
  const { shown, more } = capTodos(todos)
  const orgDomain = kind === 'orgFish' ? FISHERFOLK_ORG_DOMAIN : FARMERS_ORG_DOMAIN

  return (
    <AccountPage
      title={hello.title}
      helper={`${hello.line} · ${formatDateWithWeekday(new Date())}`}
      banner={isOrg ? <OrgBanner kind={kind} title={hello.title} records={data.records} />
        : isPerson ? <HomeBanner fish={kind === 'fisherfolk'} title={hello.title} line={personLine(kind, data)} actions={personActions(kind, data)} /> : null}
    >
      {home.state === 'loading' ? <LoadingRows count={4} /> : (
        <div className="space-y-6">
          {failed.length > 0 && <LoadFailed what={failedText(failed)} onRetry={retry} />}

          <section aria-labelledby="home-todo">
            <h2 id="home-todo" className={SECTION}>To do today{todos.length > 0 ? ` (${todos.length})` : ''}</h2>
            {shown.length > 0 ? (
              <>
                <ul className="space-y-2">{shown.map((todo) => <TodoCard key={todo.key} todo={todo} onAct={act} />)}</ul>
                {more > 0 && <p className="mt-2 px-1 text-[13px] text-text-secondary">and {more} more</p>}
              </>
            ) : failed.length === 0 ? (
              <p className="flex items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface px-4 py-4 text-[14px] text-text-primary">
                <CircleCheck size={18} className="shrink-0 text-primary" aria-hidden="true" />
                Nothing needs you today.
              </p>
            ) : (
              <p className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-4 text-[14px] text-text-secondary">Nothing to show from what could be loaded.</p>
            )}
          </section>

          {isOrg && <OrgHome kind={kind} data={data} isActive={orgDomain.rowIsActive} />}
          {isPerson && <PersonHome kind={kind} data={data} />}
        </div>
      )}
      {open && (
        <Suspense fallback={null}>
          <HomeWindows open={open} onClose={() => setOpen(null)} onDone={reload} />
        </Suspense>
      )}
    </AccountPage>
  )
}
