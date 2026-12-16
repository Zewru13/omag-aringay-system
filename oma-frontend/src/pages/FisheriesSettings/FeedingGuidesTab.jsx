import { useCallback, useEffect, useState } from 'react'
import { Pencil, Trash2, Wheat } from 'lucide-react'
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
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { SYSTEM_OPTIONS, decimalOrNull, rateRange, refusalText, systemText, weightBand } from './guidanceSettings.js'

// Fisheries Settings > Feeding Guides: for each species and culture system, the daily feed as a percentage of the fish's body weight for each weight band, the
// feed type and the feedings a day. The Feeding Log's recommendation reads these (fish alive x weight x rate). Only the Admin changes them. No rate is assumed: a
// species, system or weight with no row gets no recommendation. Two rows of the same species and system cannot cover the same weight.
const COLUMNS = [
  { key: 'species_name', label: 'SPECIES' },
  { key: 'system_cell', label: 'CULTURE SYSTEM' },
  { key: 'band_cell', label: 'FISH WEIGHT' },
  { key: 'rate_cell', label: 'FEEDING RATE' },
  { key: 'feed_cell', label: 'FEED TYPE' },
  { key: 'times_cell', label: 'FEEDINGS A DAY' },
  { key: 'source_cell', label: 'SOURCE' },
  { key: 'actions', label: 'ACTIONS' },
]
const dash = <span className="text-[12px] text-slate-400">—</span>

function GuideModal({ row, species, onClose, onSaved }) {
  const { showToast } = useToast()
  const draft = useDraftForm(`feeding-guide:${row?.id || 'new'}`)
  const [speciesId, setSpeciesId] = useDraftField(draft, 'species', row?.species ?? '')
  const [system, setSystem] = useDraftField(draft, 'system', row?.culture_system ?? '')
  const [minW, setMinW] = useDraftField(draft, 'minW', row?.min_weight_g ?? '')
  const [maxW, setMaxW] = useDraftField(draft, 'maxW', row?.max_weight_g ?? '')
  const [rateMin, setRateMin] = useDraftField(draft, 'rateMin', row?.rate_min_pct ?? '')
  const [rateMax, setRateMax] = useDraftField(draft, 'rateMax', row?.rate_max_pct ?? '')
  const [feed, setFeed] = useDraftField(draft, 'feed', row?.feed_type ?? '')
  const [times, setTimes] = useDraftField(draft, 'times', row?.feedings_per_day ?? '')
  const [source, setSource] = useDraftField(draft, 'source', row?.source ?? '')
  const [isSaving, setIsSaving] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!speciesId) { showToast('Choose the species.', 'error'); return }
    setIsSaving(true)
    try {
      const body = {
        species: Number(speciesId), culture_system: system, min_weight_g: decimalOrNull(minW), max_weight_g: decimalOrNull(maxW),
        rate_min_pct: decimalOrNull(rateMin), rate_max_pct: decimalOrNull(rateMax || rateMin), feed_type: feed.trim(),
        feedings_per_day: times === '' ? null : Number(times), source: source.trim(),
      }
      if (row) await api.patch(`/fisheries/feeding-guides/${row.id}/`, body)
      else await api.post('/fisheries/feeding-guides/', body)
      showToast(row ? 'Feeding guide updated.' : 'Feeding guide added.', 'success')
      draft.clear(); onSaved(); onClose()
    } catch (err) {
      showToast(refusalText(err), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title={row ? 'Edit Feeding Guide' : 'Add Feeding Guide'} subtitle="The daily feed for fish of one weight band." icon={Wheat} onClose={onClose} maxWidth="max-w-xl"
      footer={<><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="feeding-guide-form" isLoading={isSaving}>Save</Button></>}
    >
      <form id="feeding-guide-form" onSubmit={submit} className="space-y-3">
        <DraftBanner draft={draft} />
        <SettingsFields title="Feeding guide">
          <SettingsField label="Species *">
            <select className={baseInputClasses} value={speciesId} onChange={(e) => setSpeciesId(e.target.value)} aria-label="Species" required>
              <option value="">Select species</option>
              {species.map((s) => <option key={s.id} value={s.id}>{s.species_name}</option>)}
            </select>
          </SettingsField>
          <SettingsField label="Culture system" hint={<p className="mt-1 text-[11px] text-slate-400">A row for the very system is used before a row for any system.</p>}>
            <select className={baseInputClasses} value={system} onChange={(e) => setSystem(e.target.value)} aria-label="Culture system">
              <option value="">Any system</option>
              {SYSTEM_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </SettingsField>
          <SettingsField label="Fish weight from (g) *">
            <input type="number" min="0" step="any" className={baseInputClasses} value={minW} onChange={(e) => setMinW(e.target.value)} aria-label="Minimum fish weight (g)" required />
          </SettingsField>
          <SettingsField label="Up to (g)" hint={<p className="mt-1 text-[11px] text-slate-400">Not included. Leave blank for no upper limit.</p>}>
            <input type="number" min="0" step="any" className={baseInputClasses} value={maxW} onChange={(e) => setMaxW(e.target.value)} aria-label="Maximum fish weight (g)" />
          </SettingsField>
          <SettingsField label="Feeding rate from (% of body weight a day) *">
            <input type="number" min="0" step="any" className={baseInputClasses} value={rateMin} onChange={(e) => setRateMin(e.target.value)} aria-label="Minimum feeding rate (%)" required />
          </SettingsField>
          <SettingsField label="Feeding rate up to (%)" hint={<p className="mt-1 text-[11px] text-slate-400">Leave blank when the source gives one figure. A feeding above this upper rate is warned about.</p>}>
            <input type="number" min="0" step="any" className={baseInputClasses} value={rateMax} onChange={(e) => setRateMax(e.target.value)} aria-label="Maximum feeding rate (%)" />
          </SettingsField>
          <SettingsField label="Feed type">
            <input className={baseInputClasses} maxLength={100} value={feed} onChange={(e) => setFeed(e.target.value)} aria-label="Feed type" placeholder="e.g. Starter crumble" />
          </SettingsField>
          <SettingsField label="Feedings a day">
            <input type="number" min="1" max="24" step="1" className={baseInputClasses} value={times} onChange={(e) => setTimes(e.target.value.replace(/[^0-9]/g, ''))} aria-label="Feedings a day" />
          </SettingsField>
          <SettingsField label="Source" hint={<p className="mt-1 text-[11px] text-slate-400">Where the rate comes from (BFAR, SEAFDEC or another reference).</p>}>
            <input className={baseInputClasses} maxLength={300} value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source" />
          </SettingsField>
        </SettingsFields>
      </form>
    </ModalShell>
  )
}

export default function FeedingGuidesTab() {
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [species, setSpecies] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const [guides, sp] = await Promise.all([api.get('/fisheries/feeding-guides/'), api.get('/fisheries/species/')])
      setRows(Array.isArray(guides.data) ? guides.data : guides.data.results || [])
      setSpecies(Array.isArray(sp.data) ? sp.data : sp.data.results || [])
    } catch {
      setError('Failed to load the feeding guides.')
    } finally {
      setIsLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const data = rows.map((r) => ({
    ...r,
    system_cell: systemText(r.culture_system),
    band_cell: weightBand(r),
    rate_cell: <span className="font-medium text-[#1E4620]">{rateRange(r)}</span>,
    feed_cell: r.feed_type || dash,
    times_cell: r.feedings_per_day ?? dash,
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
        <CardHeader title="Feeding Guides" count={rows.length} markerClass="bg-[#1B4D2E]" />
        <p className="px-4 pb-2 text-[12px] text-slate-500">
          The Feeding Log recommends fish alive × average weight × the rate of the band the weight falls in. No rate is assumed: a species, system or weight with no row gets
          no recommendation. The Feed Types, Feeding Order and Duration tab is unchanged.
        </p>
        <DataTable bare columns={COLUMNS} data={data} isLoading={isLoading} />
        {!isLoading && <AddRowFooter onClick={() => setEditing({})} label="Add Feeding Guide" />}
      </div>
      {editing && <GuideModal row={editing.id ? editing : null} species={species} onClose={() => setEditing(null)} onSaved={load} />}
      {deleting && (
        <ConfirmDialog
          title="Delete Feeding Guide" message={`Delete the ${deleting.species_name} ${systemText(deleting.culture_system).toLowerCase()} guide for ${weightBand(deleting)}? Feeding logs already saved are not changed.`}
          confirmLabel="Delete" variant="danger"
          onConfirm={async () => {
            try { await api.delete(`/fisheries/feeding-guides/${deleting.id}/`); showToast('Feeding guide deleted.', 'success'); setDeleting(null); load() }
            catch { showToast('Failed to delete.', 'error'); setDeleting(null) }
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
