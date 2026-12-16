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
import FeedingGuideCoverage from './FeedingGuideCoverage.jsx'
import {
  METHOD_OPTIONS, STAGE_METHOD, SYSTEM_OPTIONS, daysToMonths, decimalOrNull, exampleFeed, guideMeasure, guideRate, isStageRow, monthsToDays, refusalText, systemText,
} from './guidanceSettings.js'

// Fisheries Settings > Feeding Guide (Admin only): for each species and culture system, how much to feed. The main rule is the growth stage: kg of feed per 1,000
// stocked fish per day for a stage given as the cycle's age (days or months from stocking), per feed type, with the feeding frequency and schedule and where the
// figure comes from. The Feeding Log reads it: daily feed = (stocked fish / 1,000) x the rate. The older percent-of-body-weight rows stay for cycles with an actual
// sampled fish weight. No rate is assumed: a species, system, stage or feed with no row gets no recommendation, and "Setup status" lists what still needs configuring.
const COLUMNS = [
  { key: 'species_name', label: 'SPECIES' },
  { key: 'system_cell', label: 'CULTURE SYSTEM' },
  { key: 'method_cell', label: 'METHOD' },
  { key: 'measure_cell', label: 'GROWTH STAGE / FISH WEIGHT' },
  { key: 'rate_cell', label: 'FEED QUANTITY' },
  { key: 'feed_cell', label: 'FEED TYPE' },
  { key: 'times_cell', label: 'FEEDINGS' },
  { key: 'source_cell', label: 'SOURCE' },
  { key: 'actions', label: 'ACTIONS' },
]
const dash = <span className="text-[12px] text-slate-400">—</span>

function GuideModal({ row, species, onClose, onSaved }) {
  const { showToast } = useToast()
  const draft = useDraftForm(`feeding-guide:${row?.id || 'new'}`)
  const [method, setMethod] = useDraftField(draft, 'method', row?.method ?? STAGE_METHOD)
  const [speciesId, setSpeciesId] = useDraftField(draft, 'species', row?.species ?? '')
  const [system, setSystem] = useDraftField(draft, 'system', row?.culture_system ?? '')
  const [feed, setFeed] = useDraftField(draft, 'feed', row?.feed_type ?? '')
  const [times, setTimes] = useDraftField(draft, 'times', row?.feedings_per_day ?? '')
  const [schedule, setSchedule] = useDraftField(draft, 'schedule', row?.schedule ?? '')
  const [source, setSource] = useDraftField(draft, 'source', row?.source ?? '')
  // growth stage
  const [stageLabel, setStageLabel] = useDraftField(draft, 'stageLabel', row?.stage_label ?? '')
  const inMonths = row && isStageRow(row) ? daysToMonths(row.stage_start_day, row.stage_end_day) : null
  const [unit, setUnit] = useDraftField(draft, 'unit', inMonths ? 'months' : 'days')
  const [from, setFrom] = useDraftField(draft, 'from', row && isStageRow(row) ? (inMonths ? inMonths.from : row.stage_start_day) : '')
  const [to, setTo] = useDraftField(draft, 'to', row && isStageRow(row) ? (inMonths ? inMonths.to : row.stage_end_day ?? '') : '')
  const [perThousand, setPerThousand] = useDraftField(draft, 'perThousand', row?.kg_per_1000_fish ? String(Number(row.kg_per_1000_fish)) : '')
  // percent of body weight
  const [minW, setMinW] = useDraftField(draft, 'minW', row?.min_weight_g ?? '')
  const [maxW, setMaxW] = useDraftField(draft, 'maxW', row?.max_weight_g ?? '')
  const [rateMin, setRateMin] = useDraftField(draft, 'rateMin', row?.rate_min_pct ?? '')
  const [rateMax, setRateMax] = useDraftField(draft, 'rateMax', row?.rate_max_pct ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const stage = method === STAGE_METHOD

  const submit = async (e) => {
    e.preventDefault()
    if (!speciesId) { showToast('Choose the species.', 'error'); return }
    setIsSaving(true)
    try {
      const common = {
        species: Number(speciesId), culture_system: system, method, feed_type: feed.trim(), feedings_per_day: times === '' ? null : Number(times),
        schedule: schedule.trim(), source: source.trim(),
      }
      let body
      if (stage) {
        const span = unit === 'months' ? monthsToDays(from, to) : { start: Number(from), end: to === '' || to == null ? null : Number(to) }
        body = { ...common, stage_label: stageLabel.trim(), stage_start_day: span.start, stage_end_day: span.end, kg_per_1000_fish: decimalOrNull(perThousand) }
      } else {
        body = { ...common, min_weight_g: decimalOrNull(minW), max_weight_g: decimalOrNull(maxW), rate_min_pct: decimalOrNull(rateMin), rate_max_pct: decimalOrNull(rateMax || rateMin) }
      }
      if (row?.id) await api.patch(`/fisheries/feeding-guides/${row.id}/`, body)
      else await api.post('/fisheries/feeding-guides/', body)
      showToast(row?.id ? 'Feeding guide updated.' : 'Feeding guide added.', 'success')
      draft.clear(); onSaved(); onClose()
    } catch (err) {
      showToast(refusalText(err), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title={row?.id ? 'Edit Feeding Guide' : 'Add Feeding Guide'} subtitle="How much to feed one species in one culture system." icon={Wheat} onClose={onClose} maxWidth="max-w-xl"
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
          <SettingsField label="Method *">
            <select className={baseInputClasses} value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Method">
              {METHOD_OPTIONS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </SettingsField>
          {stage ? (
            <>
              <SettingsField label="Growth stage name" hint={<p className="mt-1 text-[11px] text-slate-400">Optional, e.g. Fingerling, Grower, Finisher.</p>}>
                <input className={baseInputClasses} maxLength={60} value={stageLabel} onChange={(e) => setStageLabel(e.target.value)} aria-label="Growth stage name" />
              </SettingsField>
              <SettingsField label="Age counted in *" hint={<p className="mt-1 text-[11px] text-slate-400">From the stocking date. Day 1 is the stocking day; a month is 30 days (month 3 is days 61–90).</p>}>
                <select className={baseInputClasses} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Age counted in">
                  <option value="days">Days</option>
                  <option value="months">Months</option>
                </select>
              </SettingsField>
              <SettingsField label={`From ${unit === 'months' ? 'month' : 'day'} *`}>
                <input type="number" min="1" step="1" className={baseInputClasses} value={from} onChange={(e) => setFrom(e.target.value.replace(/[^0-9]/g, ''))} aria-label="Stage starts" required />
              </SettingsField>
              <SettingsField label={`Up to ${unit === 'months' ? 'month' : 'day'}`} hint={<p className="mt-1 text-[11px] text-slate-400">Included. Leave blank for "from then onward".</p>}>
                <input type="number" min="1" step="1" className={baseInputClasses} value={to} onChange={(e) => setTo(e.target.value.replace(/[^0-9]/g, ''))} aria-label="Stage ends" />
              </SettingsField>
              <SettingsField label="Feed quantity (kg per 1,000 fish per day) *" hint={<p className="mt-1 text-[11px] text-slate-400" data-testid="stage-example">{exampleFeed(perThousand) || 'Daily feed = (stocked fish ÷ 1,000) × this figure.'}</p>}>
                <input type="number" min="0" step="any" className={baseInputClasses} value={perThousand} onChange={(e) => setPerThousand(e.target.value)} aria-label="Feed quantity (kg per 1,000 fish per day)" required />
              </SettingsField>
            </>
          ) : (
            <>
              <SettingsField label="Fish weight from (g) *">
                <input type="number" min="0" step="any" className={baseInputClasses} value={minW} onChange={(e) => setMinW(e.target.value)} aria-label="Minimum fish weight (g)" required />
              </SettingsField>
              <SettingsField label="Up to (g)" hint={<p className="mt-1 text-[11px] text-slate-400">Not included. Leave blank for no upper limit.</p>}>
                <input type="number" min="0" step="any" className={baseInputClasses} value={maxW} onChange={(e) => setMaxW(e.target.value)} aria-label="Maximum fish weight (g)" />
              </SettingsField>
              <SettingsField label="Feeding rate from (% of body weight a day) *">
                <input type="number" min="0" step="any" className={baseInputClasses} value={rateMin} onChange={(e) => setRateMin(e.target.value)} aria-label="Minimum feeding rate (%)" required />
              </SettingsField>
              <SettingsField label="Feeding rate up to (%)" hint={<p className="mt-1 text-[11px] text-slate-400">Leave blank when the source gives one figure. The most a pond may be fed is this upper rate.</p>}>
                <input type="number" min="0" step="any" className={baseInputClasses} value={rateMax} onChange={(e) => setRateMax(e.target.value)} aria-label="Maximum feeding rate (%)" />
              </SettingsField>
            </>
          )}
          <SettingsField label="Feed type" hint={<p className="mt-1 text-[11px] text-slate-400">The feed this rate is for. Leave blank for any feed.</p>}>
            <input className={baseInputClasses} maxLength={100} value={feed} onChange={(e) => setFeed(e.target.value)} aria-label="Feed type" placeholder="e.g. Starter crumble" list="feed-type-names" />
          </SettingsField>
          <SettingsField label="Feedings a day">
            <input type="number" min="1" max="24" step="1" className={baseInputClasses} value={times} onChange={(e) => setTimes(e.target.value.replace(/[^0-9]/g, ''))} aria-label="Feedings a day" />
          </SettingsField>
          <SettingsField label="Feeding schedule" hint={<p className="mt-1 text-[11px] text-slate-400">Optional, e.g. 6:00 AM, 12:00 NN, 5:00 PM.</p>}>
            <input className={baseInputClasses} maxLength={200} value={schedule} onChange={(e) => setSchedule(e.target.value)} aria-label="Feeding schedule" />
          </SettingsField>
          <SettingsField label="Source" hint={<p className="mt-1 text-[11px] text-slate-400">Where the figure comes from: BFAR, SEAFDEC, or a verified feed manufacturer's guide.</p>}>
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
  const [coverage, setCoverage] = useState(null)
  const [feedNames, setFeedNames] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const [guides, sp, cover, feeds] = await Promise.all([
        api.get('/fisheries/feeding-guides/'), api.get('/fisheries/species/'), api.get('/fisheries/feeding-guides/coverage/'), api.get('/fisheries/feed-types/'),
      ])
      setRows(Array.isArray(guides.data) ? guides.data : guides.data.results || [])
      setSpecies(Array.isArray(sp.data) ? sp.data : sp.data.results || [])
      setCoverage(cover.data)
      setFeedNames((Array.isArray(feeds.data) ? feeds.data : feeds.data.results || []).map((f) => f.name))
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
    method_cell: isStageRow(r) ? 'Growth stage' : 'Body weight %',
    measure_cell: <>{isStageRow(r) && r.stage_label ? <span className="block font-medium text-slate-800">{r.stage_label}</span> : null}{guideMeasure(r)}</>,
    rate_cell: <span className="font-medium text-[#1E4620]">{guideRate(r)}{isStageRow(r) ? ' a day' : ''}</span>,
    feed_cell: r.feed_type || dash,
    times_cell: r.feedings_per_day || r.schedule ? <>{r.feedings_per_day ? `${r.feedings_per_day} a day` : null}{r.schedule ? <span className="block text-[11px] text-slate-500">{r.schedule}</span> : null}</> : dash,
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
        <CardHeader title="Feeding Guide" count={rows.length} markerClass="bg-[#1B4D2E]" />
        <p className="px-4 pb-2 text-[12px] text-slate-500">
          The Feeding Log works out the daily feed as (stocked fish ÷ 1,000) × the kg per 1,000 fish per day of the growth stage the cycle's age puts it in, and a pond or cage
          cannot be fed more than that. Rows by fish weight (% of body weight) are used for a cycle that has a sampled fish weight. No rate is assumed: a species, system, stage or
          feed with no row gets no recommendation. The Feed Types, Feeding Order and Duration tab is unchanged.
        </p>
        <FeedingGuideCoverage coverage={coverage} />
        <DataTable bare columns={COLUMNS} data={data} isLoading={isLoading} />
        {!isLoading && <AddRowFooter onClick={() => setEditing({})} label="Add Feeding Guide" />}
      </div>
      <datalist id="feed-type-names">{feedNames.map((name) => <option key={name} value={name} />)}</datalist>
      {editing && <GuideModal row={editing} species={species} onClose={() => setEditing(null)} onSaved={load} />}
      {deleting && (
        <ConfirmDialog
          title="Delete Feeding Guide" message={`Delete the ${deleting.species_name} ${systemText(deleting.culture_system).toLowerCase()} guide for ${guideMeasure(deleting)}? Feeding logs already saved are not changed.`}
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
