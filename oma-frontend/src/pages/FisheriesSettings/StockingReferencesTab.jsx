import { useCallback, useEffect, useState } from 'react'
import { Fish, Pencil, Trash2 } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import CardHeader from '../../components/UI/CardHeader.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import DataTable from '../../components/UI/DataTable.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { AddRowFooter } from '../../components/UI/InlineAddRow.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import RowActions from '../../components/UI/RowActions.jsx'
import { SettingsField, SettingsFields } from '../../components/UI/SettingsFormTable.jsx'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { INTENSITY_OPTIONS, SYSTEM_OPTIONS, decimalOrNull, densityRange, refusalText, systemText, unitLabel, unitsFor } from './guidanceSettings.js'

// Fisheries Settings > Stocking References: the density range each species is stocked at, by culture system (and intensity where the source gives one). The
// Start Production Cycle stocking check compares a stocking with these. A range is a reference, not a guaranteed safe limit. Only the Admin changes them; a
// species or system with no row gets no verdict.
const COLUMNS = [
  { key: 'species_name', label: 'SPECIES' },
  { key: 'system_cell', label: 'CULTURE SYSTEM' },
  { key: 'intensity_cell', label: 'INTENSITY' },
  { key: 'range_cell', label: 'RECOMMENDED RANGE' },
  { key: 'source_cell', label: 'SOURCE' },
  { key: 'actions', label: 'ACTIONS' },
]

function ReferenceModal({ row, species, onClose, onSaved }) {
  const { showToast } = useToast()
  const draft = useDraftForm(`stocking-reference:${row?.id || 'new'}`)
  const [speciesId, setSpeciesId] = useDraftField(draft, 'species', row?.species ?? '')
  const [system, setSystem] = useDraftField(draft, 'system', row?.culture_system ?? 'Fishpond')
  const [intensity, setIntensity] = useDraftField(draft, 'intensity', row?.intensity ?? '')
  const [unit, setUnit] = useDraftField(draft, 'unit', row?.unit ?? 'per_m2')
  const [min, setMin] = useDraftField(draft, 'min', row?.min_density ?? '')
  const [max, setMax] = useDraftField(draft, 'max', row?.max_density ?? '')
  const [source, setSource] = useDraftField(draft, 'source', row?.source ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const units = unitsFor(system)

  const changeSystem = (value) => { setSystem(value); if (!unitsFor(value).some((u) => u.value === unit)) setUnit(unitsFor(value)[0].value) }
  const submit = async (e) => {
    e.preventDefault()
    if (!speciesId) { showToast('Choose the species.', 'error'); return }
    setIsSaving(true)
    try {
      const body = { species: Number(speciesId), culture_system: system, intensity, unit, min_density: decimalOrNull(min), max_density: decimalOrNull(max), source: source.trim() }
      if (row) await api.patch(`/fisheries/stocking-references/${row.id}/`, body)
      else await api.post('/fisheries/stocking-references/', body)
      showToast(row ? 'Stocking reference updated.' : 'Stocking reference added.', 'success')
      draft.clear(); onSaved(); onClose()
    } catch (err) {
      showToast(refusalText(err), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title={row ? 'Edit Stocking Reference' : 'Add Stocking Reference'} subtitle="The range a species is stocked at in one culture system." icon={Fish} onClose={onClose} maxWidth="max-w-xl"
      footer={<><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="stocking-reference-form" isLoading={isSaving}>Save</Button></>}
    >
      <form id="stocking-reference-form" onSubmit={submit} className="space-y-3">
        <DraftBanner draft={draft} />
        <SettingsFields title="Stocking reference">
          <SettingsField label="Species *">
            <select className={baseInputClasses} value={speciesId} onChange={(e) => setSpeciesId(e.target.value)} aria-label="Species" required>
              <option value="">Select species</option>
              {species.map((s) => <option key={s.id} value={s.id}>{s.species_name}</option>)}
            </select>
          </SettingsField>
          <SettingsField label="Culture system" hint={<p className="mt-1 text-[11px] text-slate-400">A pond or pen is counted by area, a cage by volume.</p>}>
            <select className={baseInputClasses} value={system} onChange={(e) => changeSystem(e.target.value)} aria-label="Culture system">
              <option value="">Any system</option>
              {SYSTEM_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </SettingsField>
          <SettingsField label="Intensity (optional)" hint={<p className="mt-1 text-[11px] text-slate-400">Only when the source gives a range for each intensity.</p>}>
            <select className={baseInputClasses} value={intensity} onChange={(e) => setIntensity(e.target.value)} aria-label="Intensity">
              <option value="">Not specified</option>
              {INTENSITY_OPTIONS.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </SettingsField>
          <SettingsField label="Counted as *">
            <select className={baseInputClasses} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unit">
              {units.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
            </select>
          </SettingsField>
          <SettingsField label="Minimum *">
            <input type="number" min="0" step="any" className={baseInputClasses} value={min} onChange={(e) => setMin(e.target.value)} aria-label="Minimum" required />
          </SettingsField>
          <SettingsField label="Maximum *">
            <input type="number" min="0" step="any" className={baseInputClasses} value={max} onChange={(e) => setMax(e.target.value)} aria-label="Maximum" required />
          </SettingsField>
          <SettingsField label="Source" hint={<p className="mt-1 text-[11px] text-slate-400">Where the range comes from (BFAR, SEAFDEC or another reference).</p>}>
            <input className={baseInputClasses} maxLength={300} value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source" />
          </SettingsField>
        </SettingsFields>
      </form>
    </ModalShell>
  )
}

export default function StockingReferencesTab() {
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [species, setSpecies] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)     // a row, or {} for a new one
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const [refs, sp] = await Promise.all([api.get('/fisheries/stocking-references/'), api.get('/fisheries/species/')])
      setRows(Array.isArray(refs.data) ? refs.data : refs.data.results || [])
      setSpecies(Array.isArray(sp.data) ? sp.data : sp.data.results || [])
    } catch {
      setError('Failed to load the stocking references.')
    } finally {
      setIsLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const data = rows.map((r) => ({
    ...r,
    system_cell: systemText(r.culture_system),
    intensity_cell: r.intensity ? <StatusPill tone="slate">{r.intensity}</StatusPill> : <span className="text-[12px] text-slate-400">—</span>,
    range_cell: <span>{densityRange(r)} <span className="text-[12px] text-slate-500">{unitLabel(r.unit)}</span></span>,
    source_cell: r.source ? <span className="text-[12px] text-slate-600">{r.source}</span> : <span className="text-[12px] text-slate-400">Not stated</span>,
    actions: <RowActions actions={[
      { key: 'edit', label: 'Edit', icon: Pencil, onClick: () => setEditing(r) },
      { key: 'delete', label: 'Delete', icon: Trash2, onClick: () => setDeleting(r), tone: 'rose' },
    ]} />,
  }))

  return (
    <div className="space-y-4">
      {error && <ErrorMessage message={error} />}
      <div className="overflow-hidden rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <CardHeader title="Stocking References" count={rows.length} markerClass="bg-[#1B4D2E]" />
        <p className="px-4 pb-2 text-[12px] text-slate-500">
          The Start Production Cycle stocking check compares a stocking with these ranges. A range is a reference, not a guaranteed safe limit. A species or system with no row
          gets no verdict.
        </p>
        <DataTable bare columns={COLUMNS} data={data} isLoading={isLoading} />
        {!isLoading && <AddRowFooter onClick={() => setEditing({})} label="Add Stocking Reference" />}
      </div>
      {editing && <ReferenceModal row={editing.id ? editing : null} species={species} onClose={() => setEditing(null)} onSaved={load} />}
      {deleting && (
        <ConfirmDialog
          title="Delete Stocking Reference" message={`Delete the ${deleting.species_name} ${systemText(deleting.culture_system).toLowerCase()} range ${densityRange(deleting)}? Cycles already saved are not changed.`}
          confirmLabel="Delete" variant="danger"
          onConfirm={async () => {
            try { await api.delete(`/fisheries/stocking-references/${deleting.id}/`); showToast('Stocking reference deleted.', 'success'); setDeleting(null); load() }
            catch { showToast('Failed to delete.', 'error'); setDeleting(null) }
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
