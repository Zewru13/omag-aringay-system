import { useEffect, useMemo, useState } from 'react'
import { History, TrendingUp } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import api from '../../api/axiosInstance.js'
import ModalShell from '../../components/UI/ModalShell.jsx'
import PillTabs from '../../components/UI/PillTabs.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { formatDate } from '../../utils/dateFormat.js'
import AccountPage from './AccountPage.jsx'
import ForecastOutlook, { MonthChoice } from '../Forecasting/ForecastOutlook.jsx'
import { inMonth, outlook } from '../Forecasting/forecastOutlook.js'
import { comingGroups, comingRows, comingSections, harvestedGroups } from './memberForecast.js'
import { workspacePath } from './memberRecords.js'
import { countdown, kg, yieldDifference } from './myForecast.js'
import RecordList from './RecordList.jsx'
import StatusBadge from './StatusBadge.jsx'
import useKeptState from '../../hooks/useKeptState.js'

// A cooperative's Forecast page: what its current members are expected to harvest, month by month and crop or species, then what they have
// harvested against the estimate. View lists the members behind a line, and Open goes to that member's own record.

const WORDS = {
  FARMER: { group: 'Crop', what: 'your members\' crops', none: 'No crop of your members is waiting to be harvested' },
  FISHERFOLK: { group: 'Species', what: 'your members\' cycles', none: 'No pond or cage of your members is waiting to be harvested' },
}

const difference = (value) => (value ? <StatusBadge tone={value.tone}>{value.text}</StatusBadge> : null)
// The estimate of a group, saying how many of its records have none.
const estimate = (row) => (row.estimatedKg === null ? null : `${kg(row.estimatedKg)}${row.missing ? ` (${row.missing} without one)` : ''}`)

export default function MemberForecastPage() {
  const { isFisherfolkOrg } = useAuth()
  const navigate = useNavigate()
  const kind = isFisherfolkOrg ? 'FISHERFOLK' : 'FARMER'
  const words = WORDS[kind]
  const [tab, setTab] = useKeptState('member-forecast.tab', 'coming')
  const [version, setVersion] = useState(0)
  const [data, setData] = useState({ state: 'loading', records: [] })
  const [viewing, setViewing] = useState(null)     // the line whose members are listed
  const [month, setMonth] = useKeptState('member-forecast.month', '')           // the month chosen on the outlook

  useEffect(() => {
    let cancelled = false
    api.get('/organizations/member-records/')
      .then(({ data: got }) => { if (!cancelled) setData({ state: 'ready', records: got.records }) })
      .catch(() => { if (!cancelled) setData((d) => ({ ...d, state: 'failed' })) })
    return () => { cancelled = true }
  }, [version])

  const outlookKind = isFisherfolkOrg ? 'fish' : 'crop'
  const loaded = data.state === 'ready' || data.records.length > 0
  const ahead = useMemo(() => (loaded ? outlook(comingRows(data.records)) : null), [loaded, data.records])
  const coming = useMemo(() => comingGroups(data.records.filter((r) => inMonth(r.expected, month))), [data.records, month])
  const harvested = useMemo(() => harvestedGroups(data.records), [data.records])
  const retry = () => { setData((d) => ({ ...d, state: 'loading' })); setVersion((v) => v + 1) }
  const view = (row) => [{ label: 'View', onClick: () => setViewing({ tab, row }) }]
  const open = (r) => [{ label: 'Open', onClick: () => navigate(workspacePath(r.member_id, { kind, record: r })) }]
  const member = { key: 'member', label: 'Member', phone: 'title', render: (r) => r.member_name }

  return (
    <AccountPage title={kind === 'FISHERFOLK' ? 'Fisheries Forecasting' : 'Crop Forecasting'} helper="What your current members are expected to harvest, and how past harvests compared.">
      <div className="mb-4">
        <PillTabs
          ariaLabel="Forecast views"
          tabs={[{ id: 'coming', icon: TrendingUp, label: 'Coming harvests' }, { id: 'harvested', icon: History, label: 'Estimate and actual' }]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'coming' && data.state !== 'failed' && !(loaded && ahead.growing === 0) && (
        <div className="mb-6 space-y-4">
          <ForecastOutlook kind={outlookKind} data={ahead} month={month} onMonth={setMonth} />
          <MonthChoice month={month} onClear={() => setMonth('')} />
        </div>
      )}
      {tab === 'coming' ? (
        <RecordList
          columns={[
            { key: 'group', label: words.group, phone: 'title' },
            { key: 'members', label: 'Members', align: 'right' },
            { key: 'count', label: 'Records', align: 'right', phone: 'hide' },
            { key: 'estimate', label: 'Est. harvest', align: 'right', render: estimate },
          ]}
          rows={coming}
          sections={comingSections(coming)}
          state={data.state}
          onRetry={retry}
          what={words.what}
          actions={view}
          empty={{ title: 'Nothing to forecast yet', hint: words.none }}
        />
      ) : (
        <RecordList
          columns={[
            { key: 'group', label: words.group, phone: 'title' },
            { key: 'count', label: 'Records', align: 'right', phone: 'hide' },
            { key: 'estimate', label: 'Estimated', align: 'right', render: (r) => kg(r.estimatedKg) },
            { key: 'actual', label: 'Actual', align: 'right', render: (r) => kg(r.actualKg) },
            { key: 'difference', label: 'Difference', phone: 'badge', render: (r) => difference(r.difference) },
          ]}
          rows={harvested}
          state={data.state}
          onRetry={retry}
          what={words.what}
          actions={view}
          empty={{ title: 'Nothing harvested yet', hint: 'Harvests appear here once they are recorded.' }}
        />
      )}

      {viewing && (
        <ModalShell title={viewing.row.group} subtitle={viewing.tab === 'coming' ? 'Still to be harvested' : 'Harvested'}
          icon={viewing.tab === 'coming' ? TrendingUp : History} onClose={() => setViewing(null)} maxWidth="max-w-4xl">
          <div className="max-h-[65vh] overflow-y-auto">
            <RecordList
              columns={viewing.tab === 'coming' ? [
                member,
                { key: 'place', label: 'Location', phone: 'hide' },
                {
                  key: 'expected', label: 'Harvest date',
                  render: (r) => (r.expected ? `${formatDate(r.expected)} (${countdown(r.expected)})` : null),
                },
                { key: 'estimate', label: 'Est. harvest', align: 'right', render: (r) => kg(r.estimated_kg) },
              ] : [
                member,
                { key: 'harvested_on', label: 'Harvested on', render: (r) => formatDate(r.harvested_on) },
                { key: 'estimate', label: 'Estimated', align: 'right', phone: 'hide', render: (r) => kg(r.estimated_kg) },
                { key: 'actual', label: 'Actual', align: 'right', render: (r) => kg(r.actual_kg) },
                { key: 'difference', label: 'Difference', phone: 'badge', render: (r) => difference(yieldDifference(r.estimated_kg, r.actual_kg)) },
              ]}
              rows={viewing.row.records}
              actions={open}
            />
          </div>
        </ModalShell>
      )}
    </AccountPage>
  )
}
