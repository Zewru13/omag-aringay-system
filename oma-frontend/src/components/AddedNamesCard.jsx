import { useEffect, useState } from 'react'
import { ListPlus, Pencil, Trash2 } from 'lucide-react'
import api from '../api/axiosInstance.js'
import Button from './UI/Button.jsx'
import CardHeader from './UI/CardHeader.jsx'
import ConfirmDialog from './UI/ConfirmDialog.jsx'
import DataTable from './UI/DataTable.jsx'
import ErrorMessage from './UI/ErrorMessage.jsx'
import { baseInputClasses } from './UI/FormField.jsx'
import ModalShell from './UI/ModalShell.jsx'
import RowActions from './UI/RowActions.jsx'
import { SettingsField, SettingsFields } from './UI/SettingsFormTable.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'

// The names staff have typed under "Other" for one dropdown, as a card of a Settings page. There is nothing to add here: a name joins
// by being typed on a record. An Admin can rename or delete one (to clear a misspelling); records keep the name they were saved with.

function RenameModal({ entry, onClose, onSaved }) {
  const { showToast } = useToast()
  const [name, setName] = useState(entry.name)
  const [busy, setBusy] = useState(false)

  const save = async (e) => {
    e.preventDefault()
    if (!name.trim()) { showToast('Enter the name.', 'error'); return }
    setBusy(true)
    try {
      await api.patch(`/remembered-choices/entry/${entry.id}/`, { name })
      showToast('Name updated.', 'success')
      onSaved()
      onClose()
    } catch (err) {
      showToast(err?.response?.data?.name?.[0] || 'Failed to save the name.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalShell title="Rename" subtitle={`Update ${entry.name}`} icon={ListPlus} onClose={onClose} maxWidth="max-w-xl"
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="added-name-form" isLoading={busy} disabled={busy || name === entry.name}>Save</Button>
        </>
      )}>
      <form id="added-name-form" onSubmit={save}>
        <SettingsFields title="Name">
          <SettingsField label="Name" required>
            <input className={baseInputClasses} value={name} autoFocus maxLength={100} aria-label="Name" onChange={(e) => setName(e.target.value)} />
          </SettingsField>
        </SettingsFields>
      </form>
    </ModalShell>
  )
}

export default function AddedNamesCard({ kind, title }) {
  const { showToast } = useToast()
  const { isAdmin } = useAuth()
  const [entries, setEntries] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [renaming, setRenaming] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let alive = true
    api.get(`/remembered-choices/${kind}/`)
      .then((r) => { if (alive) { setEntries(Array.isArray(r.data) ? r.data : []); setError('') } })
      .catch(() => { if (alive) setError(`Failed to load the ${title.toLowerCase()}.`) })
      .finally(() => { if (alive) setIsLoading(false) })
    return () => { alive = false }
  }, [kind, title, version])

  const refresh = () => setVersion((v) => v + 1)
  const columns = [{ key: 'name', label: 'NAME' }, ...(isAdmin ? [{ key: 'actions', label: 'ACTIONS' }] : [])]
  const rows = entries.map((entry) => ({
    ...entry,
    actions: (
      <RowActions actions={[
        { key: 'edit', label: 'Edit', icon: Pencil, onClick: () => setRenaming(entry) },
        { key: 'delete', label: 'Delete', icon: Trash2, onClick: () => setDeleting(entry), tone: 'rose' },
      ]} />
    ),
  }))

  return (
    <div className="space-y-2">
      {error && <ErrorMessage message={error} />}
      <div className="overflow-hidden rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <CardHeader title={title} count={entries.length} />
        {!isLoading && entries.length === 0
          ? <p className="px-4 py-4 text-[13px] text-[#7A8E7A]">None yet. A name typed under Other on a record appears here.</p>
          : <DataTable bare columns={columns} data={rows} isLoading={isLoading} />}
      </div>

      {renaming && <RenameModal entry={renaming} onClose={() => setRenaming(null)} onSaved={refresh} />}
      {deleting && (
        <ConfirmDialog
          title="Delete name"
          message={`Delete "${deleting.name}" from the list? Records already saved with it keep the name.`}
          confirmLabel="Delete"
          variant="danger"
          onConfirm={async () => {
            try {
              await api.delete(`/remembered-choices/entry/${deleting.id}/`)
              showToast(`"${deleting.name}" deleted.`, 'success')
              refresh()
            } catch {
              showToast('Failed to delete the name.', 'error')
            }
            setDeleting(null)
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
