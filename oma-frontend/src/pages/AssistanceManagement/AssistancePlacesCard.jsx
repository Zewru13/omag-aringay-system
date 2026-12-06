import { useEffect, useState } from 'react'
import { MapPin, Pencil, Trash2 } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import CardHeader from '../../components/UI/CardHeader.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import DataTable from '../../components/UI/DataTable.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { AddRowFooter, DraftActions, DraftInput, useAddRow } from '../../components/UI/InlineAddRow.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import RowActions from '../../components/UI/RowActions.jsx'
import { SettingsField, SettingsFields } from '../../components/UI/SettingsFormTable.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { newestFirst } from '../../utils/listOrder.js'
import { refreshAssistancePlaces } from './useAssistancePlaces.js'

// Assistance Settings: the places a distribution can be claimed at, the list behind the Distribution Place dropdown of every distribution form.
// A place typed under Other when a distribution is saved joins this list by itself. Renaming or deleting one never changes distributions that
// were already saved (they keep the place they were saved with). New places are added in the table itself; Edit renames one.
const COLUMNS = [
  { key: 'name', label: 'PLACE' },
  { key: 'actions', label: 'ACTIONS' },
]

function PlaceModal({ place, onClose, onSaved }) {
  const { showToast } = useToast()
  const original = { name: place.name }
  const draft = useDraftForm(`assistance-place-edit:${place.id}`)
  const [form, setForm] = useDraftField(draft, 'form', original)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const hasChanges = JSON.stringify(form) !== JSON.stringify(original)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) { showToast('Enter the place.', 'error'); return }
    setIsSubmitting(true)
    try {
      await api.patch(`/interventions/places/${place.id}/`, form)
      showToast('Place updated.', 'success')
      draft.clear()
      onSaved(); onClose()
    } catch (err) {
      showToast(err?.response?.data?.name?.[0] || 'Failed to save the place.', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ModalShell
      title="Edit Place"
      subtitle={`Update ${place.name}`}
      icon={MapPin}
      onClose={onClose}
      maxWidth="max-w-xl"
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="assistance-place-form" isLoading={isSubmitting} disabled={isSubmitting || !hasChanges}>Update Place</Button>
        </>
      )}
    >
      <form id="assistance-place-form" onSubmit={handleSubmit} className="space-y-3">
        <DraftBanner draft={draft} />
        <SettingsFields title="Place">
          <SettingsField label="Place Name" required>
            <input className={baseInputClasses} value={form.name} autoFocus maxLength={200} placeholder="e.g. Barangay Hall, Poblacion"
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </SettingsField>
        </SettingsFields>
      </form>
    </ModalShell>
  )
}

export default function AssistancePlacesCard() {
  const { showToast } = useToast()
  const [places, setPlaces] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const add = useAddRow({ name: '' }, 'assistance-place')
  const [version, setVersion] = useState(0)   // bumps after a save or delete, which loads the list again

  useEffect(() => {
    let alive = true
    api.get('/interventions/places/')
      .then((r) => { if (alive) { setPlaces(Array.isArray(r.data) ? r.data : (r.data.results || [])); setError('') } })
      .catch(() => { if (alive) setError('Failed to load the places.') })
      .finally(() => { if (alive) setIsLoading(false) })
    return () => { alive = false }
  }, [version])

  const refresh = () => { refreshAssistancePlaces(); setVersion((v) => v + 1) }

  const saveDraft = async () => {
    const name = add.draft.name.trim()
    if (!name) { showToast('Type the place first.', 'error'); return }
    add.setIsSaving(true)
    try {
      await api.post('/interventions/places/', { name })
      showToast('Place added.', 'success')
      add.close(); refresh()
    } catch (err) {
      showToast(err?.response?.data?.name?.[0] || 'Failed to save the place.', 'error')
    } finally {
      add.setIsSaving(false)
    }
  }

  const rows = newestFirst(places).map((p) => ({
    ...p,
    actions: (
      <RowActions actions={[
        { key: 'edit', label: 'Edit', icon: Pencil, onClick: () => setEditing(p) },
        { key: 'delete', label: 'Delete', icon: Trash2, onClick: () => setDeleting(p), tone: 'rose' },
      ]} />
    ),
  }))
  if (add.isOpen) {
    rows.unshift({
      id: 'new',
      name: <DraftInput value={add.draft.name} aria-label="New place" placeholder="e.g. Barangay Hall, Poblacion" maxLength={200}
        onChange={(e) => add.change({ name: e.target.value })} onSave={saveDraft} onCancel={add.close} />,
      actions: <DraftActions onSave={saveDraft} onCancel={add.close} isSaving={add.isSaving} />,
    })
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <CardHeader title="Distribution Places" count={places.length} />
        {error && <div className="p-3"><ErrorMessage message={error} /></div>}
        <DataTable bare columns={COLUMNS} data={rows} isLoading={isLoading} />
        {!isLoading && <AddRowFooter onClick={add.open} disabled={add.isOpen} label="Add Place" />}
      </div>

      {editing && <PlaceModal place={editing} onClose={() => setEditing(null)} onSaved={refresh} />}

      {deleting && (
        <ConfirmDialog
          title="Delete Place"
          message={`Delete "${deleting.name}" from the list? Distributions already saved keep the place.`}
          confirmLabel="Delete"
          variant="danger"
          requireTypedConfirmation
          typedConfirmationText="DELETE"
          onConfirm={async () => {
            try {
              await api.delete(`/interventions/places/${deleting.id}/`)
              showToast(`"${deleting.name}" deleted.`, 'success')
              setDeleting(null); refresh()
            } catch {
              showToast('Failed to delete the place.', 'error')
              setDeleting(null)
            }
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  )
}
