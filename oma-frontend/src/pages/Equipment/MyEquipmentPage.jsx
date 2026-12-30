import { useCallback, useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import useConfirm from '../../components/UI/useConfirm.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { summaryLines } from '../../utils/confirmGate.js'
import { allocateUnits, apiMessage, loanStatusLabel } from '../../utils/equipmentLoans.js'
import { todayISO } from '../../utils/localDate.js'
import AccountPage from '../Account/AccountPage.jsx'
import { EmptyNote } from '../Account/ListStates.jsx'
import RecordList from '../Account/RecordList.jsx'
import StatusBadge from '../Account/StatusBadge.jsx'
import { ActionForm } from '../Organizations/EquipmentActionDialogs.jsx'
import { LOAN_SECTIONS, availableCards, loanCards } from './myEquipment.js'

// A farmer or fisherfolk account: the Good equipment of the organizations the person belongs to (ask to borrow it)
// and the person's own loans (cancel a request, say "I returned it"). The organization decides and confirms.

function RequestDialog({ item, onClose, onDone }) {
  const { showToast } = useToast()
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`request-equipment:${item.lines?.[0]?.id ?? item.name}`)
  const [units, setUnits] = useDraftField(draft, 'units', '1')
  const [due, setDue] = useDraftField(draft, 'due', '')
  const [note, setNote] = useDraftField(draft, 'note', '')
  return (
    <ActionForm
      draft={draft}
      title="Ask to borrow" subtitle={`${item.name}, ${item.available} available`} onClose={onClose} submitLabel="Send request"
      confirm={{ title: 'Send this request?', lines: summaryLines([['Equipment', item.name], ['Units', units]]), confirmLabel: 'Send' }}
      onSubmit={async () => {
        // The same equipment can be recorded in several batches; the request is split over them, one request per batch.
        const parts = allocateUnits(item.lines, Number(units))
        if (!parts) throw { response: { data: { detail: 'Enter a whole number of units, up to the number available.' } } }
        for (const part of parts) {
          await api.post('/organizations/my-equipment/request/', {
            equipment: part.id, quantity: part.quantity, due_date: due || null, note: note.trim(),
          })
        }
        showToast('Request sent. The organization will decide.', 'success')
        draft.clear()
        onDone()
      }}
    >
      <FormSection title="Request">
        <FormRows>
          <FormRow>
            <FormCell label="Units" required hint={<p className="mt-1 text-[13px] text-text-secondary">Up to {item.available}.</p>}>
              <input id="me-units" type="number" min={1} max={item.available} step={1} className={baseInputClasses} aria-label="Units" value={units} onChange={(e) => setUnits(e.target.value)} required />
            </FormCell>
            <FormCell label="Return by (optional)">
              <input id="me-due" type="date" className={baseInputClasses} aria-label="Return by" value={due} min={todayISO()} onChange={(e) => setDue(e.target.value)} />
            </FormCell>
          </FormRow>
          <FormRow>
            <FormCell label="Note (optional)" wide>
              <input id="me-note" className={baseInputClasses} aria-label="Note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </FormCell>
          </FormRow>
        </FormRows>
      </FormSection>
    </ActionForm>
  )
}

export default function MyEquipmentPage() {
  const { showToast } = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [groups, setGroups] = useState([])
  const [state, setState] = useState('loading')
  const [version, setVersion] = useState(0)
  const [requesting, setRequesting] = useState(null)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const retry = () => { setState('loading'); reload() }

  useEffect(() => {
    let cancelled = false
    api.get('/organizations/my-equipment/')
      .then((r) => { if (!cancelled) { setGroups(r.data); setState('ready') } })
      .catch(() => { if (!cancelled) setState('failed') })
    return () => { cancelled = true }
  }, [version])

  const act = async (path, success, question) => {
    if (!(await confirm(question))) return
    try {
      await api.post(path)
      showToast(success, 'success')
    } catch (err) {
      showToast(apiMessage(err, 'That could not be done.'), 'error')
    }
    reload()
  }
  const loanActions = (loan) => [
    loan.status === 'REQUESTED' && {
      label: 'Cancel request',
      onClick: () => act(`/organizations/my-equipment/loans/${loan.id}/cancel/`, 'Request cancelled.', { title: 'Cancel this request?', confirmLabel: 'Yes, cancel it', danger: true }),
    },
    loan.status === 'BORROWED' && {
      label: 'I returned it',
      primary: true,
      onClick: () => act(`/organizations/my-equipment/loans/${loan.id}/return/`, 'Thank you. The organization will confirm the return.', { title: 'Report this as returned?', message: 'The organization will check and confirm it.', confirmLabel: 'Yes, I returned it' }),
    },
  ].filter(Boolean)
  const badge = (loan) => <StatusBadge status={loan.overdue ? 'OVERDUE' : loan.status}>{loan.overdue ? 'Overdue' : loanStatusLabel(loan.status)}</StatusBadge>

  const free = availableCards(groups)
  const loans = loanCards(groups)
  const member = state !== 'ready' || groups.length > 0
  return (
    <AccountPage title="Borrow equipment" helper="Ask your organization for equipment, and say when you have returned it.">
      <div className="space-y-6">
        {!member ? <EmptyNote title="You are not in an organization yet" hint="Only members can borrow. The office or an organization can add you." /> : (
          <RecordList
            card={(row) => row.card}
            rows={free}
            sections={[{ key: 'free', label: 'Available to borrow', match: () => true }]}
            state={state}
            onRetry={retry}
            what="the equipment"
            actions={(row) => [{ label: 'Ask to borrow', primary: true, onClick: () => setRequesting(row) }]}
            empty={{ title: 'Nothing to borrow right now', hint: 'Equipment appears here when your organization has some free.' }}
          />
        )}
        {state === 'ready' && loans.length > 0 && (
          <RecordList card={(loan) => loan.card} badge={badge} rows={loans} sections={LOAN_SECTIONS} actions={loanActions} />
        )}
      </div>
      {requesting && (
        <RequestDialog item={requesting} onClose={() => setRequesting(null)} onDone={() => { setRequesting(null); reload() }} />
      )}
      {confirmDialog}
    </AccountPage>
  )
}
