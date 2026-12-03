import { useCallback, useEffect, useState } from 'react'
import CardHeader from '../../components/UI/CardHeader.jsx'
import { Pencil, Trash2, Wheat } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import Button from '../../components/UI/Button.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import DataTable from '../../components/UI/DataTable.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import { AddRowFooter, DraftActions, DraftInput, DraftSelect, useAddRow } from '../../components/UI/InlineAddRow.jsx'
import { newestFirst } from '../../utils/listOrder.js'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { SettingsFields, SettingsField } from '../../components/UI/SettingsFormTable.jsx'
import RowActions from '../../components/UI/RowActions.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'

const GROWTH_STAGE_OPTIONS = ['Fry', 'Fingerling', 'Juvenile', 'Adult']

const COLUMNS = [
  { key: 'name',            label: 'FEED TYPE' },
  { key: 'order_cell',      label: 'FEEDING ORDER' },
  { key: 'duration_cell',   label: 'DURATION (DAYS)' },
  { key: 'growth_stage_cell', label: 'GROWTH STAGE' },
  { key: 'actions',         label: 'ACTIONS' },
]

// A whole number typed in a box ('' = not set) as the API takes it: a number, or null to clear.
const wholeOrNull = (text) => (String(text ?? '').trim() === '' ? null : Number(text))
// Why the server refused, in one sentence.
const refusal = (err) => {
  const data = err?.response?.data || {}
  return [data.name, data.stage_order, data.duration_days].map(v => (Array.isArray(v) ? v[0] : v)).find(Boolean) || 'Failed to save.'
}
// What the Feeding Log does with the two numbers, shown under their boxes.
const ORDER_HINT = 'Position of this feed in the Feeding Log (1 = first). Leave blank for a feed used at any age, such as Natural Pond Food.'
const DURATION_HINT = 'How many days a cycle is fed this feed, counted from its stocking date. The Feeding Log then moves on to the next feed in the order.'

// Edit Feed Type. New feed types are added in the table itself (the Add button under it).
function FeedTypeModal({ feedType, onClose, onSaved }) {
  const { showToast } = useToast()
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`feed-type-edit:${feedType?.id}`)
  const [name,        setName]        = useDraftField(draft, 'name', feedType.name || '')
  const [description, setDescription] = useDraftField(draft, 'description', feedType.description || '')
  const [growthStage, setGrowthStage] = useDraftField(draft, 'growthStage', feedType.growth_stage || '')
  const [feedingOrder, setFeedingOrder] = useDraftField(draft, 'feedingOrder', feedType.stage_order ?? '')
  const [duration, setDuration] = useDraftField(draft, 'duration', feedType.duration_days ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) { showToast('Feed type name is required.', 'error'); return }
    setIsSubmitting(true)
    try {
      const payload = { name, description, growth_stage: growthStage, stage_order: wholeOrNull(feedingOrder), duration_days: wholeOrNull(duration) }
      await api.patch(`/fisheries/feed-types/${feedType.id}/`, payload)
      showToast('Feed type updated.', 'success')
      draft.clear()
      onSaved(); onClose()
    } catch (err) {
      showToast(refusal(err), 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ModalShell
      title="Edit Feed Type"
      subtitle="Generic feed category — not a per-species formulation."
      icon={Wheat}
      onClose={onClose}
      maxWidth="max-w-xl"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="feed-type-form" isLoading={isSubmitting}>Save Changes</Button>
        </>
      }
    >
      <form id="feed-type-form" onSubmit={handleSubmit} className="space-y-3">
        <DraftBanner draft={draft} />
        <SettingsFields title="Feed Type">
        <SettingsField label="Name *">
          <input className={baseInputClasses} value={name} onChange={e => setName(e.target.value)} autoFocus />
        </SettingsField>
        <SettingsField label="Description (optional)">
          <textarea rows={2} className={`${baseInputClasses} resize-none`} value={description} onChange={e => setDescription(e.target.value)} />
        </SettingsField>
        <SettingsField label="Feeding Order (optional)" hint={<p className="mt-1 text-[11px] text-slate-400">{ORDER_HINT}</p>}>
          <input type="number" min="1" step="1" inputMode="numeric" className={baseInputClasses} aria-label="Feeding Order" value={feedingOrder}
            onChange={e => setFeedingOrder(e.target.value.replace(/[^0-9]/g, ''))} placeholder="e.g. 1" />
        </SettingsField>
        <SettingsField label="Duration (days) (optional)" hint={<p className="mt-1 text-[11px] text-slate-400">{DURATION_HINT}</p>}>
          <input type="number" min="1" max="3650" step="1" inputMode="numeric" className={baseInputClasses} aria-label="Duration (days)" value={duration}
            onChange={e => setDuration(e.target.value.replace(/[^0-9]/g, ''))} placeholder="e.g. 31" />
        </SettingsField>
        <SettingsField label="Growth Stage (optional)">
          <select className={baseInputClasses} value={growthStage} onChange={e => setGrowthStage(e.target.value)}>
            <option value="">Any stage</option>
            {GROWTH_STAGE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <p className="mt-1 text-[11px] text-slate-400">
            Narrows this feed type to a specific growth stage for the automatic feed recommendation. Leave as "Any stage" for a general-purpose feed.
          </p>
        </SettingsField>
        </SettingsFields>
      </form>
    </ModalShell>
  )
}

export default function FeedTypePage({ asTab = false }) {
  const { showToast } = useToast()
  const [feedTypes, setFeedTypes] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error,     setError]     = useState('')
  const [editing,   setEditing]   = useState(null)
  const add = useAddRow({ name: '', growth_stage: '', stage_order: '', duration_days: '' }, 'feed-type')
  const [deleting,  setDeleting]  = useState(null)

  const fetchAll = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const r = await api.get('/fisheries/feed-types/')
      setFeedTypes(Array.isArray(r.data) ? r.data : (r.data.results || []))
    } catch {
      setError('Failed to load feed types.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const saveDraft = async () => {
    const name = add.draft.name.trim()
    if (!name) { showToast('Type the feed type name first.', 'error'); return }
    add.setIsSaving(true)
    try {
      await api.post('/fisheries/feed-types/', {
        name, description: '', growth_stage: add.draft.growth_stage,
        stage_order: wholeOrNull(add.draft.stage_order), duration_days: wholeOrNull(add.draft.duration_days),
      })
      showToast('Feed type added.', 'success')
      add.close()
      await fetchAll()
    } catch (err) {
      showToast(refusal(err), 'error')
    } finally {
      add.setIsSaving(false)
    }
  }

  const rows = newestFirst(feedTypes).map(ft => ({
    ...ft,
    order_cell: ft.stage_order ?? <span className="text-[12px] text-slate-400">Any age</span>,
    duration_cell: ft.duration_days ?? <span className="text-[12px] text-slate-400">Not set</span>,
    growth_stage_cell: ft.growth_stage
      ? <StatusPill tone="slate">{ft.growth_stage}</StatusPill>
      : <span className="text-[12px] text-slate-400">Any stage</span>,
    actions: (
      <RowActions actions={[
        { key: 'edit', label: 'Edit', icon: Pencil, onClick: () => setEditing(ft) },
        { key: 'delete', label: 'Delete', icon: Trash2, onClick: () => setDeleting(ft), tone: 'rose' },
      ]} />
    ),
  }))
  if (add.isOpen) {
    rows.unshift({
      id: 'new',
      name: <DraftInput value={add.draft.name} aria-label="New feed type" placeholder="e.g. Starter feed"
        onChange={e => add.change({ name: e.target.value })} onSave={saveDraft} onCancel={add.close} />,
      order_cell: (
        <DraftInput type="number" min="1" step="1" inputMode="numeric" value={add.draft.stage_order} aria-label="Feeding order" placeholder="e.g. 1"
          onChange={e => add.change({ stage_order: e.target.value.replace(/[^0-9]/g, '') })} onSave={saveDraft} onCancel={add.close} />
      ),
      duration_cell: (
        <DraftInput type="number" min="1" max="3650" step="1" inputMode="numeric" value={add.draft.duration_days} aria-label="Duration (days)" placeholder="e.g. 31"
          onChange={e => add.change({ duration_days: e.target.value.replace(/[^0-9]/g, '') })} onSave={saveDraft} onCancel={add.close} />
      ),
      growth_stage_cell: (
        <DraftSelect value={add.draft.growth_stage} aria-label="Growth stage" onChange={e => add.change({ growth_stage: e.target.value })}>
          <option value="">Any stage</option>
          {GROWTH_STAGE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </DraftSelect>
      ),
      actions: <DraftActions onSave={saveDraft} onCancel={add.close} isSaving={add.isSaving} />,
    })
  }

  const innerContent = (
    <div className="space-y-4">
      {error && <ErrorMessage message={error} />}
      <div className="bg-white rounded-xl border border-[#E2E8E2] shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <CardHeader title="Feed Types" count={feedTypes.length} markerClass="bg-[#1B4D2E]" />
        <DataTable bare columns={COLUMNS} data={rows} isLoading={isLoading} />
        {!isLoading && <AddRowFooter onClick={add.open} disabled={add.isOpen} label="Add Feed Type" />}
      </div>

      {editing && (
        <FeedTypeModal feedType={editing} onClose={() => setEditing(null)} onSaved={fetchAll} />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete Feed Type"
          message={`Delete "${deleting.name}"? This may affect activity logs referencing it.`}
          confirmLabel="Delete"
          variant="danger"
          onConfirm={async () => {
            try {
              await api.delete(`/fisheries/feed-types/${deleting.id}/`)
              showToast(`"${deleting.name}" deleted.`, 'success')
              setDeleting(null); fetchAll()
            } catch {
              showToast('Failed to delete.', 'error')
              setDeleting(null)
            }
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )

  if (asTab) return innerContent

  return (
    <PageLayout title="Feed Type Management" subtitle="Manage feed type reference data used in activity logs.">
      {innerContent}
    </PageLayout>
  )
}
