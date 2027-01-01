import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { formatDate } from '../../utils/dateFormat.js'
import DisasterLogDetailsModal from '../Monitoring/DisasterLogDetailsModal.jsx'
import FisherfolkStockDisasterModal from '../Monitoring/FisherfolkStockDisasterModal.jsx'
import { ChooseCropsModal, MultiCropDisasterModal } from '../Monitoring/MultiCropDisaster.jsx'
import AccountPage from './AccountPage.jsx'
import { searchRows } from './accountSearch.js'
import ChooseMemberWindow from './ChooseMemberWindow.jsx'
import ListTools from './ListTools.jsx'
import { listOf, settleAll } from './loadState.js'
import { membersWithRecords, nothingToReportText, recordsOf, reportedText } from './memberDisasters.js'
import { cropChoiceLabel, sortDisasters, stockLabel } from './myDisasters.js'
import RecordList from './RecordList.jsx'
import StatusBadge from './StatusBadge.jsx'
import useKeptState from '../../hooks/useKeptState.js'

// A cooperative's Crop / Fisheries Disaster Reports page: the damage on its members (whoever logged it), ongoing first.
// Report a disaster asks whose it is, then opens the farmer's own two steps (or the fisherfolk's own form, ponds and cages only), so the
// fields, photos and rules are the same. Details also prints and downloads. The server limits everything here to those members.

const lossColumn = {
  key: 'loss', label: 'Total loss', phone: 'badge',
  render: (r) => (r.is_total_loss ? <StatusBadge tone="red">Total loss</StatusBadge> : null) }
const dateColumn = { key: 'date', label: 'Date', render: (r) => formatDate(r.date_of_occurrence) }

const COOPERATIVES = {
  FARMERS_ORG: {
    logsUrl: '/production/disaster-logs/', targetsUrl: '/production/monitoring/member-crops/', targetsKey: 'records',
    noun: 'crop', what: 'a growing crop', detailsKind: 'farmer',
    columns: [{ key: 'farmer_name', label: 'Member', phone: 'title' }, { key: 'disaster_type_label', label: 'Disaster' }, { key: 'crop', label: 'Crop' }, dateColumn, lossColumn],
  },
  FISHERFOLK_ORG: {
    logsUrl: '/fisheries/disaster-reports/', targetsUrl: '/fisheries/disaster-reports/member-targets/', targetsKey: 'stocks',
    noun: 'stock', what: 'a stocked pond or cage', detailsKind: 'fisheries',
    columns: [{ key: 'fisherfolk_name', label: 'Member', phone: 'title' }, { key: 'disaster_type_label', label: 'Disaster' }, { key: 'stock', label: 'Stock', render: stockLabel }, dateColumn, lossColumn],
  },
}

export default function MemberDisastersPage() {
  const { orgType } = useAuth()
  const coop = COOPERATIVES[orgType] || COOPERATIVES.FARMERS_ORG
  const fish = coop === COOPERATIVES.FISHERFOLK_ORG
  const [searchParams, setSearchParams] = useSearchParams()
  const [reports, setReports] = useState([])
  const [targets, setTargets] = useState(null)       // { memberCount, records } (null while loading, or when it could not be read)
  const [state, setState] = useState('loading')
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useKeptState('member-disasters.search', '')
  const [open, setOpen] = useState(null)             // { kind: 'member' | 'crops' | 'form' | 'details', ... }

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const retry = () => { setState('loading'); reload() }
  useEffect(() => {
    let cancelled = false
    settleAll({
      reports: () => api.get(coop.logsUrl),
      targets: () => api.get(coop.targetsUrl),
    }).then(({ data, failed }) => {
      if (cancelled) return
      setTargets(data.targets ? { memberCount: data.targets.data.member_count, records: data.targets.data[coop.targetsKey] || [] } : null)
      if (failed.includes('reports')) { setState('failed'); return }
      setReports(listOf(data.reports))
      setState('ready')
    })
    return () => { cancelled = true }
  }, [coop, version])

  // ?report=1 (the Members page's Report disaster button): the first step opens at once; closing it uses the link up.
  const linked = searchParams.get('report') === '1'
  const close = () => { if (linked) setSearchParams({}, { replace: true }); setOpen(null) }
  const step = open || (linked ? { kind: 'member' } : null)

  const members = useMemo(() => (targets ? membersWithRecords(targets.records) : null), [targets])
  const rows = useMemo(() => sortDisasters(searchRows(reports, search, reportedText)), [reports, search])
  const actions = (row) => [
    { label: 'Details', onClick: () => setOpen({ kind: 'details', id: row.id }) },
  ].filter(Boolean)
  const cropsOf = (member) => recordsOf(targets?.records, member.id).map((crop) => ({ ...crop, label: cropChoiceLabel(crop) }))

  return (
    <AccountPage
      title={fish ? 'Fisheries Disaster Reports' : 'Crop Disaster Reports'}
      helper="Damage on your members."
      action={<Button icon={AlertTriangle} onClick={() => setOpen({ kind: 'member' })}>Report a disaster</Button>}
    >
      {state === 'ready' && reports.length > 0 && <ListTools search={search} onSearch={setSearch} placeholder="Search member, disaster or crop" />}
      <RecordList
        columns={coop.columns}
        rows={rows}
        state={state}
        onRetry={retry}
        what="your members' disaster reports"
        actions={actions}
        empty={search.trim()
          ? { title: 'No report matches', hint: 'Try another word.' }
          : { title: 'No disasters reported', hint: 'When a member tells you about damage, report it here so the office knows.' }}
      />

      {step?.kind === 'member' && (
        <ChooseMemberWindow
          members={members}
          noun={coop.noun}
          emptyText={nothingToReportText(targets?.memberCount ?? 0, coop.what)}
          onClose={close}
          onChoose={(member) => setOpen({ kind: fish ? 'form' : 'crops', member })}
        />
      )}
      {step?.kind === 'crops' && (
        <ChooseCropsModal
          title="Report a disaster"
          subtitle={`${step.member.name}: choose the affected crops`}
          crops={cropsOf(step.member)}
          onBack={() => setOpen({ kind: 'member' })}
          onClose={close}
          onContinue={(chosen) => setOpen({ kind: 'form', member: step.member, crops: chosen })}
        />
      )}
      {step?.kind === 'form' && !fish && (
        <MultiCropDisasterModal crops={step.crops} onBack={() => setOpen({ kind: 'crops', member: step.member })} onClose={close} onSuccess={reload} />
      )}
      {step?.kind === 'form' && fish && (
        <FisherfolkStockDisasterModal
          linkedOnly
          stocks={recordsOf(targets?.records, step.member.id)}
          fisherfolk={{ id: step.member.id, full_name: step.member.name }}
          onClose={close}
          onSaved={(log) => { if (linked) setSearchParams({}, { replace: true }); reload(); setOpen(log?.id ? { kind: 'details', id: log.id } : null) }}
        />
      )}
      {open?.kind === 'details' && <DisasterLogDetailsModal key={open.id} kind={coop.detailsKind} logId={open.id} onClose={close} />}
    </AccountPage>
  )
}
