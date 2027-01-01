import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { barangayFromAddress } from '../Barangays/barangayManagement.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { allowedOf } from '../../utils/sectorAccess.js'
import api from '../../api/axiosInstance.js'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import DataTable from '../../components/UI/DataTable.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import PillTabs from '../../components/UI/PillTabs.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import NumberedPages from '../Admin/NumberedPages.jsx'
import { accountsQuery, statusOf, whenText } from './citizenAccounts.js'
import { cooperativePath } from './cooperativeAccounts.js'
import useBarangayChoices from '../../hooks/useBarangayChoices.js'
import useKeptState from '../../hooks/useKeptState.js'

// Cooperatives > Cooperative Accounts: the farmers' and fisherfolk cooperatives that already have an activated account. A row opens the
// cooperative, where its account actions are. Read only. Built like Citizen Accounts.

const PAGE_SIZE = 20
const NO_FILTERS = { barangay: '', status: '' }
const SELECT_LABEL = 'flex items-center gap-1.5 text-[13px] text-[#4A5E4A] max-md:grid max-md:w-full max-md:grid-cols-[7.5rem_minmax(0,1fr)]'
const COLUMNS = [
  { key: 'name', label: 'NAME' },
  { key: 'registration_number', label: 'Registration no.' },
  { key: 'barangay', label: 'Barangay' },
  { key: 'email', label: 'Sign-in email' },
  { key: 'status_cell', label: 'STATUS' },
  { key: 'when', label: 'SIGN-IN' },
]

export default function CooperativeAccountsPage() {
  const myBarangays = useBarangayChoices()
  const limit = useAuth().user?.sector_limit   // a Focal Person of one sector has that one kind of account
  const navigate = useNavigate()
  const [address, setAddress] = useSearchParams()
  const type = limit === 'FISHERFOLK' || (!limit && address.get('tab') === 'fisherfolk') ? 'FISHERFOLK_ORG' : 'FARMERS_ORG'
  const [typed, setTyped] = useKeptState('cooperative-accounts.typed', '')        // what is in the search box
  const [search, setSearch] = useKeptState('cooperative-accounts.search', '')      // what is asked for, once typing stops
  const [filters, setFilters] = useKeptState('cooperative-accounts.filters', () => ({ ...NO_FILTERS, barangay: barangayFromAddress(window.location.search) }))
  const [page, setPage] = useKeptState('cooperative-accounts.page', 1)
  const [attempt, setAttempt] = useState(0)     // Retry
  const [answer, setAnswer] = useState({ key: null, results: [], count: 0, totals: null, error: '' })

  useEffect(() => {
    if (typed.trim() === search) return undefined
    const timer = setTimeout(() => { setSearch(typed.trim()); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [typed, search, setSearch, setPage])

  const query = accountsQuery({ type, search, barangay: filters.barangay, status: filters.status, page })
  const key = `${query}#${attempt}`
  useEffect(() => {
    let current = true                          // a late answer to an older question is ignored
    api.get(`/accounts/cooperative-accounts/?${query}`)
      .then(({ data }) => { if (current) setAnswer({ key, results: data.results, count: data.count, totals: data.totals, error: '' }) })
      .catch(() => { if (current) setAnswer((a) => ({ ...a, key, results: [], count: 0, error: 'The accounts could not be loaded.' })) })
    return () => { current = false }
  }, [query, key])

  const isLoading = answer.key !== key
  const set = (name) => (e) => { const { value } = e.target; setFilters((f) => ({ ...f, [name]: value })); setPage(1) }
  const total = (kind) => (answer.totals ? ` (${answer.totals[kind].toLocaleString('en-US')})` : '')
  const tabs = allowedOf([{ id: 'farmers', label: `Farmers${total('FARMERS_ORG')}` }, { id: 'fisherfolk', label: `Fisherfolk${total('FISHERFOLK_ORG')}` }],
    limit, (t) => (t.id === 'farmers' ? 'FARMERS' : 'FISHERFOLK'))
  const rows = answer.results.map((row) => {
    const status = statusOf(row)
    return { ...row, id: row.account_id, status_cell: <StatusPill tone={status.tone}>{status.label}</StatusPill>, when: whenText(row) }
  })
  const filtered = Boolean(search || filters.barangay || filters.status)

  return (
    <PageLayout title="Organization Accounts" subtitle="The organizations that already have an activated account.">
      <div className="space-y-4">
        <PillTabs ariaLabel="Kind of account" tabs={tabs} value={type === 'FISHERFOLK_ORG' ? 'fisherfolk' : 'farmers'}
          onChange={(id) => { setAddress(id === 'fisherfolk' ? { tab: 'fisherfolk' } : {}); setPage(1) }} />
        <FilterPanel
          className=""
          search={typed}
          onSearchChange={setTyped}
          searchPlaceholder="Search an organization, registration number or email…"
          activeCount={Object.values(filters).filter(Boolean).length}
        >
          <label className={SELECT_LABEL}>
            Barangay
            <select className={baseInputClasses} value={filters.barangay} onChange={set('barangay')}>
              <option value="">All barangays</option>
              {myBarangays.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className={SELECT_LABEL}>
            Status
            <select className={baseInputClasses} value={filters.status} onChange={set('status')}>
              <option value="">All</option>
              <option value="signed_in">Signed in</option>
              <option value="waiting">Waiting to sign in</option>
            </select>
          </label>
        </FilterPanel>

        {!isLoading && answer.error ? <ErrorMessage message={answer.error} onRetry={() => setAttempt((v) => v + 1)} /> : (
          <>
            <div className="overflow-hidden rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <DataTable
                bare
                columns={COLUMNS}
                data={rows}
                isLoading={isLoading}
                onRowClick={(row) => navigate(cooperativePath(row))}
                rowClickLabel={(row) => `Open ${row.name}`}
                phoneTitleKey="name"
                phoneSubtitleKey="barangay"
                phoneOpenLabel="Open organization"
                emptyState={<p className="px-4 py-10 text-center text-[13px] text-[#7A8E7A]">{filtered ? 'No account matches.' : 'No account has been activated yet.'}</p>}
              />
            </div>
            {!isLoading && <NumberedPages page={page} pageSize={PAGE_SIZE} total={answer.count} onPage={setPage} />}
          </>
        )}
      </div>
    </PageLayout>
  )
}
