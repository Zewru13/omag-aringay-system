import { useEffect, useRef, useState } from 'react'
import { Fish } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import DecimalInput from '../../components/UI/DecimalInput.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import OtherSelect from '../../components/UI/OtherSelect.jsx'
import PcicInsuranceField from '../../components/UI/PcicInsuranceField.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { detectSeason } from '../FisheriesRecords/stockingHelpers.js'
import { EMPTY_PCIC, uploadPcicForm } from '../../utils/pcic.js'
import { EMPTY_OWNERSHIP, OWNERSHIP_OPTIONS, chooseOwnership, needsOwnerDetails } from '../../utils/ownership.js'
import { CycleField, CycleRow, CycleRows, CycleSection } from './CycleFormTable.jsx'
import CycleFisherfolkPicker from './CycleFisherfolkPicker.jsx'
import { AddFingerlingSourceModal, AddSpeciesModal } from './AddCycleOptionModals.jsx'
import StockingCheckPanel from './StockingCheckPanel.jsx'
import { useStockingCheck } from './useStockingCheck.js'
import { clampCount, fingerlingLimitNote, fingerlingMax, fingerlingProblem, lateClamp, rowSize } from './aquacultureGuidance.js'
import { ADD_SOURCE, ADD_SPECIES, canAddOptions, withSource, withSpecies } from './cycleAddOptions.js'
import { organizationChoice, organizationHint, organizationPlaceholder } from './cycleOrganization.js'
import {
  BATCH_MAX, CULTURE_PHASE_OPTIONS, CULTURE_SYSTEMS, EMPTY_FORM, EMPTY_UNIT, MAX_UNITS, addFisherfolk, batchProblems, buildCyclePayload,
  bulkFailures, canSelectMany, cycleErrorMessage, defaultLocation, entryProblem, footerAction, goTo, newEntry, progressLabel, removeEntry,
  submitLabel, unitLabelOf, unitRows, updateEntry,
} from './cycleBatch.js'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import useConfirm from '../../components/UI/useConfirm.jsx'
import { summaryLines } from '../../utils/confirmGate.js'

const fmtInt = (n) => n.toLocaleString()

// Plain calendar arithmetic on YYYY-MM-DD strings (UTC, so no timezone/DST drift).
function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

// Start Production Cycle. A fisherfolk account starts a cycle for THEMSELVES (their own record, fixed). The Admin and the Focal Person pick one OR MORE
// fisherfolk: each gets a production cycle form of their own, filled in one after the other (Next / Back), and they can add another fisherfolk at any
// time before saving. Every fisherfolk's form is an `entry` of the batch (see cycleBatch.js); the form on screen reads and writes only its own entry,
// so adding, removing or moving between fisherfolk never loses or mixes what was typed. Saving checks every form first, then saves all the cycles in
// one go (nothing is saved if any is refused).
function StartProductionCycleModal({ onClose, onSuccess, fisherfolk: prefilledFf = null }) {
  const [confirm, confirmDialog] = useConfirm()
  const { showToast } = useToast()
  const { isFisherfolk, user } = useAuth()
  const many = canSelectMany(user?.role) && !isFisherfolk
  // Oyster is not offered when starting a production cycle (Admin and fisherfolk accounts). Only this form's
  // list is filtered: the Oyster SpeciesOption, the shared species API and existing records are untouched.
  const hideOyster = isFisherfolk || user?.role === 'ADMIN'
  // Admin and Focal Person can add a species or a fingerling source from the dropdowns (never a fisherfolk account): the choice at the end of
  // each list opens a small window that saves to Fisheries Settings, then selects the new one in the form that was open.
  const canAdd = canAddOptions(user?.role) && !isFisherfolk
  const [adding, setAdding] = useState(null)   // { kind: 'species' | 'source', key }: the window open, and the fisherfolk's form it was opened from
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js). The whole batch is the draft.
  const draft = useDraftForm(`start-production-cycle:${prefilledFf?.id ?? 'any'}`)
  const [batch, setBatch] = useDraftField(draft, 'batch', () => ({ entries: prefilledFf ? [newEntry(prefilledFf)] : [], step: 0 }))
  const entries = batch.entries
  const total = entries.length
  const step = Math.min(batch.step, Math.max(total - 1, 0))
  const current = entries[step] || null
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLock = useRef(false)          // a second press while a save is running is ignored
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  // A fisherfolk account always starts a cycle for THEMSELVES: their own record (the only one the fisherfolk API returns to them) is fixed here,
  // and the backend forces it again on save.
  useEffect(() => {
    if (!isFisherfolk || prefilledFf) return
    api.get('/fisheries/fisherfolk/')
      .then(r => {
        const mine = (Array.isArray(r.data) ? r.data : (r.data.results || []))[0] || null
        if (!mine) return
        setBatch(b => (b.entries.length ? { ...b, entries: b.entries.map((e, i) => (i === 0 ? { ...e, ff: mine } : e)) } : { entries: [newEntry(mine)], step: 0 }))
      })
      .catch(() => showToast('Failed to load your fisherfolk record.', 'error'))
  }, [isFisherfolk, prefilledFf, showToast, setBatch])

  // The lists every form uses.
  const [speciesList, setSpeciesList] = useState([])
  const [isLoadingSpecies, setIsLoadingSpecies] = useState(true)
  // Pond Location / Water Source options come from the backend's own lists (the same values it validates).
  // Fingerling sources come from Fisheries Settings > Fingerling Sources; choosing one is required.
  const [sourceOptions, setSourceOptions] = useState([])
  useEffect(() => {
    api.get('/fisheries/fingerling-sources/')
      .then(r => setSourceOptions((Array.isArray(r.data) ? r.data : (r.data.results || [])).map(s => s.name)))
      .catch(() => showToast('Failed to load fingerling sources.', 'error'))
  }, [])
  const [barangayOptions, setBarangayOptions] = useState([])
  const [waterSourceOptions, setWaterSourceOptions] = useState([])
  useEffect(() => {
    api.get('/fisheries/stocking/form-options/')
      .then(r => { setBarangayOptions(r.data.barangays || []); setWaterSourceOptions(r.data.water_sources || []) })
      .catch(() => showToast('Failed to load pond location / water source options.', 'error'))
  }, [])
  useEffect(() => {
    api.get('/fisheries/species/?aquaculture_only=true')
      .then(r => setSpeciesList(Array.isArray(r.data) ? r.data : (r.data.results || [])))
      .catch(() => showToast('Failed to load species list.', 'error'))
      .finally(() => setIsLoadingSpecies(false))
  }, [])

  // Default Pond Location = the fisherfolk's registered barangay (Fisherfolk.barangay, from the fisherfolk API), applied ONCE to each fisherfolk's form
  // when the list is loaded: a barangay picked by hand afterwards is never overwritten, and a restored draft keeps its own. A fisherfolk with no
  // barangay, or one that is not among the options, leaves the field empty for manual selection - nothing is guessed.
  useEffect(() => {
    if (barangayOptions.length === 0 || !entries.some(e => !e.locationInit)) return
    setBatch(b => ({
      ...b,
      entries: b.entries.map(e => (e.locationInit ? e : {
        ...e, locationInit: true, form: { ...e.form, pond_location_barangay: e.form.pond_location_barangay || defaultLocation(e.ff, barangayOptions) },
      })),
    }))
  }, [barangayOptions, entries, setBatch])

  // Cooperative options = only the cooperatives THAT fisherfolk is registered with (their active memberships, the records Add Member creates), loaded
  // once per fisherfolk. A fisherfolk's form can therefore never offer, or keep, the cooperative of another fisherfolk. Then the only cooperative of a
  // fisherfolk is filled in by itself, once (see cycleOrganization.js): with none the box stays blank, with several the Admin chooses; a restored draft
  // keeps the cooperative it had.
  const [orgs, setOrgs] = useState({})             // fisherfolk id -> { loading, options }
  const asked = useRef(new Set())
  useEffect(() => {
    entries.forEach((entry) => {
      const id = entry.ff?.id
      if (id == null || asked.current.has(id)) return
      asked.current.add(id)
      setOrgs(o => ({ ...o, [id]: { loading: true, options: [] } }))
      ;(async () => {
        try {
          const all = []
          for (let page = 1; page <= 20; page++) {
            const r = await api.get('/organizations/fisherfolk/', { params: { fisherfolk: id, page } })
            if (Array.isArray(r.data)) { all.push(...r.data); break }
            all.push(...(r.data.results || []))
            if (!r.data.next) break
          }
          if (alive.current) setOrgs(o => ({ ...o, [id]: { loading: false, options: all } }))
        } catch {
          if (alive.current) { setOrgs(o => ({ ...o, [id]: { loading: false, options: [] } })); showToast('Failed to load organizations.', 'error') }
        }
      })()
    })
  }, [entries, showToast])
  useEffect(() => {
    const ready = (e) => !e.orgInit && orgs[e.ff?.id] && !orgs[e.ff.id].loading
    if (!entries.some(ready)) return
    setBatch(b => ({
      ...b,
      entries: b.entries.map(e => (ready(e)
        ? { ...e, orgInit: true, form: { ...e.form, organization: e.form.organization || organizationChoice(orgs[e.ff.id].options) } }
        : e)),
    }))
  }, [entries, orgs, setBatch])

  // ── the open form: its own values, and setters that change only it
  const form = current?.form || EMPTY_FORM
  const owner = current?.owner || EMPTY_OWNERSHIP
  const pcic = current?.pcic || EMPTY_PCIC
  const units = current?.units || []
  const targetTouched = current?.targetTouched || false
  const orgInfo = (current && orgs[current.ff?.id]) || { loading: Boolean(current), options: [] }
  const orgOptions = orgInfo.options
  const isLoadingOrgs = orgInfo.loading
  // Changing anything clears the "needs attention" mark of that form.
  const patch = (change) => current && setBatch(b => updateEntry(b, current.key, (e) => ({ ...(typeof change === 'function' ? change(e) : { ...e, ...change }), problem: '' })))
  const set = (field, value) => patch(e => ({ ...e, form: { ...e.form, [field]: value } }))
  const setOwner = (next) => patch({ owner: next })
  const setPcic = (next) => patch({ pcic: next })

  // Target Harvest Date = stocking date + the selected species' own culture_duration_days
  // (SpeciesOption, from the species API). No duration -> no automatic date, never a fallback.
  // `targetTouched` marks a user-entered date so species/date changes don't overwrite it.
  const selectedSpecies = speciesList.find(sp => String(sp.id) === String(form.species_option))
  const speciesDays = selectedSpecies && Number(selectedSpecies.culture_duration_days) > 0 ? Number(selectedSpecies.culture_duration_days) : null
  const autoTarget = (species, stockingDate) => {
    const days = species && Number(species.culture_duration_days) > 0 ? Number(species.culture_duration_days) : null
    return days && stockingDate ? addDays(stockingDate, days) : ''
  }
  const handleSpeciesChange = (speciesId) => {
    const species = speciesList.find(sp => String(sp.id) === String(speciesId))
    patch(e => ({ ...e, form: { ...e.form, species_option: speciesId, ...(e.targetTouched ? {} : { target_harvest_date: autoTarget(species, e.form.stocking_date) }) } }))
  }
  const handleStockingDateChange = (value) => {
    patch(e => ({ ...e, form: { ...e.form, stocking_date: value, ...(e.targetTouched ? {} : { target_harvest_date: autoTarget(selectedSpecies, value) }) } }))
  }
  // The choice at the end of the list opens its window and leaves the box as it was; any other choice is picked as before.
  const selectSpecies = (value) => {
    if (value === ADD_SPECIES) { setAdding({ kind: 'species', key: current.key }); return }
    handleSpeciesChange(value)
  }
  const selectSource = (value) => {
    if (value === ADD_SOURCE) { setAdding({ kind: 'source', key: current.key }); return }
    set('fingerling_source', value)
  }
  // The new species joins the list and is selected in the form the window was opened from (and only there: the other fisherfolk's forms keep
  // what they have and can pick it themselves); the target harvest date follows its culture duration unless one was typed.
  const speciesAdded = (added) => {
    setSpeciesList(list => withSpecies(list, added))
    setBatch(b => updateEntry(b, adding.key, (e) => ({
      ...e, problem: '',
      form: { ...e.form, species_option: String(added.id), ...(e.targetTouched ? {} : { target_harvest_date: autoTarget(added, e.form.stocking_date) }) },
    })))
    setAdding(null)
  }
  const sourceAdded = (added) => {
    setSourceOptions(names => withSource(names, added.name))
    setBatch(b => updateEntry(b, adding.key, (e) => ({ ...e, problem: '', form: { ...e.form, fingerling_source: added.name } })))
    setAdding(null)
  }
  const handleTargetChange = (value) => patch(e => ({ ...e, targetTouched: true, form: { ...e.form, target_harvest_date: value } }))
  const resumeAutoTarget = () => patch(e => ({ ...e, targetTouched: false, form: { ...e.form, target_harvest_date: autoTarget(selectedSpecies, e.form.stocking_date) } }))

  // Fishpond / Fishcage: one table row per pond/cage. `units` may hold more entries than
  // are shown (so 5 -> 2 -> 5 keeps what was typed); only the first `unitCount` are shown/sent.
  const unitLabel = unitLabelOf(form)
  const shownUnits = unitRows(form, units)
  const unitCount = shownUnits.length
  const totalFingerlings = shownUnits.reduce((s, u) => s + (parseInt(u.actual) > 0 ? parseInt(u.actual) : 0), 0)
  const totalArea = shownUnits.reduce((s, u) => s + u.area, 0)
  // The stocking check, and the limit it works out for each pond or cage: the most fingerlings it may hold. The field stops typing at it and the server refuses more.
  const stockingCheck = useStockingCheck({ species: form.species_option, system: form.culture_system, weight: form.avg_fingerling_weight_g, rows: shownUnits })
  const limitProblem = shownUnits.map((u, i) => fingerlingProblem(`${unitLabel} ${i + 1}`, u.actual, fingerlingMax(stockingCheck.limits, i))).find(Boolean) || null
  // Estimated Harvest Biomass (kg): read-only preview from the backend, which applies the same
  // formula as StockingRecord.estimated_harvest_kg (fingerlings x survival % x avg body weight).
  // The submitted cycle never carries this value - the backend recalculates it on create.
  const [biomass, setBiomass] = useState(null)
  const [isEstimating, setIsEstimating] = useState(false)
  const [estimateFailed, setEstimateFailed] = useState(false)
  useEffect(() => {
    if (!unitLabel || !form.species_option || totalFingerlings < 1) { setBiomass(null); setEstimateFailed(false); setIsEstimating(false); return }
    let cancelled = false
    setIsEstimating(true)
    const timer = setTimeout(() => {
      api.get('/monitoring/aquaculture-cycles/estimate-harvest/', { params: { species: form.species_option, fingerlings: totalFingerlings } })
        .then(r => { if (!cancelled) { setBiomass(r.data); setEstimateFailed(false) } })
        .catch(() => { if (!cancelled) { setBiomass(null); setEstimateFailed(true) } })
        .finally(() => { if (!cancelled) setIsEstimating(false) })
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [unitLabel, form.species_option, totalFingerlings])

  const setUnitCount = (value) => {
    const n = Math.min(parseInt(value) || 0, MAX_UNITS)
    patch(e => ({
      ...e,
      form: { ...e.form, unit_count: value },
      units: e.units.length >= n ? e.units : [...e.units, ...Array.from({ length: n - e.units.length }, () => ({ ...EMPTY_UNIT }))],
    }))
  }
  const setUnitFields = (index, changes) => {
    patch(e => {
      const next = e.units.slice()
      while (next.length <= index) next.push({ ...EMPTY_UNIT })
      next[index] = { ...next[index], ...changes }
      return { ...e, units: next }
    })
  }
  const setUnitField = (index, field, value) => setUnitFields(index, { [field]: value })
  // Counts typed while the limit of their row was not known yet, by fisherfolk and row: the size each was typed for.
  const earlyCounts = useRef({})
  const sizeOf = (row) => rowSize(form.species_option, form.culture_system, row)
  const typeCount = (index, text) => {
    const max = fingerlingMax(stockingCheck.limits, index)
    if (stockingCheck.limits) delete earlyCounts.current[`${current?.key}:${index}`]
    else earlyCounts.current[`${current?.key}:${index}`] = sizeOf(shownUnits[index])
    setUnitField(index, 'fingerling_count', clampCount(text, max))
  }
  useEffect(() => {
    if (!stockingCheck.limits) return
    shownUnits.forEach((u, i) => {
      const key = `${current?.key}:${i}`
      const held = lateClamp(earlyCounts.current[key], sizeOf(u), u.actual, fingerlingMax(stockingCheck.limits, i))
      delete earlyCounts.current[key]
      if (held != null) setUnitField(i, 'fingerling_count', held)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockingCheck.limits, current?.key])
  // Changing the culture system discards pond/cage data so it can never be submitted for another system.
  const handleCultureSystemChange = (value) => patch(e => ({ ...e, form: { ...e.form, culture_system: value, unit_count: '', stocking_count: '', area_sqm: '' }, units: [] }))

  // ── choosing the fisherfolk (Admin and Focal Person)
  const topRef = useRef(null)
  const pick = (ff) => {
    if (entries.some(e => String(e.ff?.id) === String(ff.id))) { showToast(`${ff.full_name} is already selected.`, 'error'); return }
    if (entries.length >= BATCH_MAX) { showToast(`At most ${BATCH_MAX} fisherfolk can be started at once.`, 'error'); return }
    // Always at the END of the list, and the open form stays open: nothing typed so far is touched.
    setBatch(b => { const r = addFisherfolk(b.entries, ff, { barangayOptions }); return r.added ? { ...b, entries: r.entries } : b })
  }
  const remove = (key) => setBatch(b => removeEntry(b, key))
  const goStep = (index) => {
    setBatch(b => goTo(b, index))
    topRef.current?.scrollIntoView?.({ block: 'nearest' })
  }
  const statusOf = (entry) => (entry.problem ? 'problem' : entryProblem(entry, speciesList) ? 'open' : 'ready')
  const markProblems = (list, openIndex) => setBatch(b => ({
    ...b,
    entries: b.entries.map(e => { const p = list.find(x => x.key === e.key); return p ? { ...e, problem: p.message } : { ...e, problem: '' } }),
    step: openIndex ?? b.step,
  }))
  const where = (index, name) => (total > 1 ? `${progressLabel(index, total)} (${name}): ` : '')

  // ── saving: every form is checked first, then all the cycles are saved together
  const submitAll = async () => {
    const problems = batchProblems(entries, speciesList)
    if (problems.length) {
      markProblems(problems, problems[0].index)
      const first = problems[0]
      showToast(`${where(first.index, first.name)}${first.message}${problems.length > 1 ? ` (${problems.length - 1} more fisherfolk need attention.)` : ''}`, 'error')
      return
    }
    if (!(await confirm({
      title: total === 1 ? 'Start this production cycle?' : `Start ${total} production cycles?`,
      lines: summaryLines([['Fisherfolk', entries.map((e) => e.ff?.full_name).filter(Boolean).join(', ')]]),
      confirmLabel: 'Start',
    }))) return
    if (submitLock.current) return
    submitLock.current = true
    setIsSubmitting(true)
    try {
      const payloads = entries.map(e => buildCyclePayload(e, speciesList))
      let created
      if (total === 1) {
        const res = await api.post('/monitoring/aquaculture-cycles/', payloads[0])
        created = [res.data]
      } else {
        const res = await api.post('/monitoring/aquaculture-cycles/bulk-start/', { cycles: payloads })
        created = res.data.cycles
      }
      // The cycles exist now; a failed document upload must not read as a failed cycle. Each fisherfolk's one document belongs to their own cycle
      // (its stocking record).
      const failedDocuments = []
      for (let i = 0; i < entries.length; i++) {
        try {
          await uploadPcicForm(api, 'stocking', created[i].stocking_record_id, entries[i].pcic)
        } catch {
          failedDocuments.push(entries[i].ff?.full_name)
        }
      }
      if (failedDocuments.length) {
        showToast(total === 1
          ? 'Production cycle started, but the PCIC document could not be uploaded. Edit the cycle to add it again.'
          : `Production cycles started, but the PCIC document of ${failedDocuments.join(', ')} could not be uploaded. Edit those cycles to add it again.`, 'error')
      } else {
        showToast(total === 1 ? 'Production cycle started.' : `${total} production cycles started.`, 'success')
      }
      draft.clear()
      onSuccess(total === 1 ? created[0] : created)
      onClose()
    } catch (err) {
      const data = err?.response?.data
      if (total > 1 && err?.response?.status === 400 && Array.isArray(data?.errors)) {
        // Nothing was saved. Mark the forms the server refused, open the first of them and keep everything typed.
        const failures = bulkFailures(data, entries)
        if (failures.length) markProblems(failures, failures[0].index)
        showToast(cycleErrorMessage(data), 'error')
      } else if (total > 1 && !err?.response) {
        showToast('The connection was lost, so it is not known whether the cycles were saved. Check Aquaculture Records before saving again.', 'error')
      } else {
        showToast(cycleErrorMessage(data), 'error')
      }
    } finally {
      submitLock.current = false
      if (alive.current) setIsSubmitting(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!current || submitLock.current) return
    // The form on screen is checked first (and says what is missing); only then does Next move on, or Start Cycles save.
    const problem = entryProblem(current, speciesList) || limitProblem
    if (problem) {
      setBatch(b => updateEntry(b, current.key, { problem }))
      showToast(`${where(step, current.ff?.full_name)}${problem}`, 'error')
      return
    }
    if (footerAction(step, total) === 'next') { goStep(step + 1); return }
    await submitAll()
  }

  const action = footerAction(step, total)

  return (
    <ModalShell
      title="Start Production Cycle"
      subtitle={many ? 'Begin aquaculture production cycles for one or more fisherfolk' : 'Begin a new aquaculture production cycle'}
      icon={Fish} onClose={onClose} maxWidth="max-w-4xl"
    >
      <div className="space-y-3">
        <DraftBanner draft={draft} />

        {many && (
          <div ref={topRef}>
            <CycleFisherfolkPicker
              entries={entries} step={step} statusOf={statusOf} busy={isSubmitting} limitReached={total >= BATCH_MAX}
              onPick={pick} onRemove={remove} onGo={goStep}
            />
          </div>
        )}

        {!current ? (
          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-sm text-slate-500">{many ? 'Pick at least one fisherfolk to fill in a production cycle.' : 'Loading your fisherfolk record…'}</p>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          </div>
        ) : (
          <form key={current.key} onSubmit={handleSubmit} className="space-y-3">
            <CycleSection title="Fisherfolk Information">
              <CycleRows label="Fisherfolk information">
                <CycleRow>
                  <CycleField label="Fisherfolk" required wide>
                    {/* This form belongs to this fisherfolk alone: chosen above (staff) or the signed-in fisherfolk. */}
                    <p className="rounded-xl border border-green-200 bg-[#f0f7f0] px-3 py-2 text-sm font-medium text-slate-800">
                      {current.ff.full_name} <span className="ml-2 text-xs text-slate-400">{current.ff.barangay}</span>
                    </p>
                  </CycleField>
                </CycleRow>
                <CycleRow>
                  <CycleField label="Organization" wide>
                    <select
                      className={baseInputClasses}
                      value={form.organization}
                      disabled={isLoadingOrgs || orgOptions.length === 0}
                      onChange={e => set('organization', e.target.value)}
                      aria-label="Organization"
                    >
                      <option value="">
                        {organizationPlaceholder({ hasFisherfolk: true, loading: isLoadingOrgs, count: orgOptions.length })}
                      </option>
                      {orgOptions.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {!isLoadingOrgs && organizationHint(orgOptions.length) && (
                      <p className="mt-1 text-xs text-[#4A5E4A]" data-testid="organization-hint">{organizationHint(orgOptions.length)}</p>
                    )}
                  </CycleField>
                </CycleRow>
              </CycleRows>
            </CycleSection>

            <CycleSection title="Culture Details">
              <CycleRows label="Culture details">
                <CycleRow>
                  <CycleField label="Culture Phase" required>
                    <OtherSelect
                      kind="culture_phase" options={CULTURE_PHASE_OPTIONS} value={form.cycle_name} otherValue={form.cycle_name_other} required
                      ariaLabel="Culture Phase" placeholder="Select Culture Phase" otherPlaceholder="Specify Culture Phase"
                      onChange={value => patch(c => ({ ...c, form: { ...c.form, cycle_name: value, ...(value !== 'Other' ? { cycle_name_other: '' } : {}) } }))}
                      onOtherChange={v => set('cycle_name_other', v)}
                    />
                  </CycleField>
                  <CycleField label="Species Farmed" required>
                    <select
                      className={baseInputClasses}
                      required
                      value={form.species_option}
                      aria-label="Species Farmed"
                      onChange={e => selectSpecies(e.target.value)}
                    >
                      <option value="">{isLoadingSpecies ? 'Loading species…' : 'Select Species'}</option>
                      {speciesList
                        .filter(sp => !hideOyster || (sp.species_name || '').trim().toLowerCase() !== 'oyster')
                        .map(sp => <option key={sp.id} value={sp.id}>{sp.species_name}</option>)}
                      {canAdd && <option value={ADD_SPECIES}>+ Add Species</option>}
                    </select>
                  </CycleField>
                </CycleRow>
                <CycleRow>
                  <CycleField label="Culture System" required>
                    <select className={baseInputClasses} required value={form.culture_system} aria-label="Culture System" onChange={e => handleCultureSystemChange(e.target.value)}>
                      {CULTURE_SYSTEMS.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </CycleField>
                  <CycleField label="Water Source" required>
                    <OtherSelect
                      kind="water_source" options={waterSourceOptions} value={form.water_source} otherValue={form.water_source_other_specify} required
                      ariaLabel="Water Source" placeholder="Select Water Source" otherPlaceholder="Specify Water Source" disabledPlaceholder
                      onChange={value => patch(c => ({ ...c, form: { ...c.form, water_source: value, ...(value !== 'Other' ? { water_source_other_specify: '' } : {}) } }))}
                      onOtherChange={v => set('water_source_other_specify', v)}
                    />
                  </CycleField>
                </CycleRow>
                <CycleRow>
                  <CycleField label="Fingerling Source" required>
                    <select className={baseInputClasses} required value={form.fingerling_source} aria-label="Fingerling Source" onChange={e => selectSource(e.target.value)}>
                      <option value="" disabled>Select Fingerling Source</option>
                      {sourceOptions.map(o => <option key={o} value={o}>{o}</option>)}
                      {canAdd && <option value={ADD_SOURCE}>+ Add Fingerling Source</option>}
                    </select>
                  </CycleField>
                  <CycleField label="Pond Location" required>
                    <OtherSelect
                      kind="pond_location" options={barangayOptions} value={form.pond_location_barangay} otherValue={form.pond_location_other_specify}
                      required maxLength={100} ariaLabel="Pond Location" otherAriaLabel="Specify Pond Location" placeholder="Select Barangay"
                      otherPlaceholder="Enter pond location" disabledPlaceholder
                      onChange={value => patch(c => ({ ...c, form: { ...c.form, pond_location_barangay: value, ...(value !== 'Other' ? { pond_location_other_specify: '' } : {}) } }))}
                      onOtherChange={v => set('pond_location_other_specify', v)}
                    />
                  </CycleField>
                </CycleRow>
              </CycleRows>
            </CycleSection>

            <CycleSection title="Stocking Information">
              <CycleRows label="Stocking information">
                <CycleRow>
                  <CycleField label="Stocking Date" required>
                    <input type="date" className={baseInputClasses} required value={form.stocking_date} aria-label="Stocking Date" onChange={e => handleStockingDateChange(e.target.value)} />
                  </CycleField>
                  <CycleField label="Season" required>
                    <input
                      type="text" readOnly tabIndex={-1} required data-testid="detected-season" aria-label="Season"
                      className={`${baseInputClasses} cursor-not-allowed bg-slate-50 text-slate-700`}
                      value={form.stocking_date ? `${detectSeason(form.stocking_date)} Season` : ''}
                      placeholder="Detected from Stocking Date"
                    />
                  </CycleField>
                </CycleRow>
                <CycleRow>
                  <CycleField
                    label="Target Harvest Date" required wide
                    hint={form.species_option && (
                      <p className="mt-1 text-xs text-slate-500">
                        {speciesDays
                          ? (targetTouched
                            ? <>Custom date. <button type="button" className="font-medium text-[#1E4620] underline" onClick={resumeAutoTarget}>Use automatic estimate</button> ({speciesDays} days after stocking)</>
                            : `Automatically estimated from species (${speciesDays} days) and stocking date. You may adjust this date.`)
                          : 'No estimated harvest period is configured for this species. Enter a target date if known.'}
                      </p>
                    )}
                  >
                    <input
                      type="date" className={`${baseInputClasses} md:max-w-[16rem]`} required min={form.stocking_date || undefined} aria-label="Target Harvest Date"
                      value={form.target_harvest_date} onChange={e => handleTargetChange(e.target.value)}
                    />
                  </CycleField>
                </CycleRow>
                {!unitLabel && (
                  <CycleRow>
                    <CycleField label="Stocking Count (pieces)" required>
                      <input type="number" className={baseInputClasses} required min="1" value={form.stocking_count} aria-label="Stocking Count (pieces)" onChange={e => set('stocking_count', e.target.value)} />
                    </CycleField>
                    <CycleField label="Area (sq.m.)">
                      <DecimalInput decimals={2} className={baseInputClasses} value={form.area_sqm} aria-label="Area (sq.m.)" onChange={v => set('area_sqm', v)} />
                    </CycleField>
                  </CycleRow>
                )}
              </CycleRows>
            </CycleSection>

            <CycleSection title="Ownership">
              <CycleRows label="Ownership">
                <CycleRow>
                  <CycleField label="Ownership" required wide={!needsOwnerDetails(owner.ownership)}>
                    <select className={baseInputClasses} required value={owner.ownership} aria-label="Ownership" onChange={(e) => setOwner(chooseOwnership(owner, e.target.value))}>
                      <option value="" disabled>Select Ownership</option>
                      {OWNERSHIP_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </CycleField>
                  {needsOwnerDetails(owner.ownership) && (
                    <CycleField label="Owner Name" required>
                      <input type="text" className={baseInputClasses} required maxLength={150} value={owner.ownerName} aria-label="Owner Name"
                        onChange={(e) => setOwner({ ...owner, ownerName: e.target.value })} placeholder="Full name of the owner" />
                    </CycleField>
                  )}
                </CycleRow>
                {needsOwnerDetails(owner.ownership) && (
                  <CycleRow>
                    <CycleField label="RSBSA / FishR No. of Owner" required wide>
                      <input type="text" className={`${baseInputClasses} md:max-w-[24rem]`} required maxLength={50} inputMode="text" value={owner.ownerNo} aria-label="RSBSA / FishR No. of Owner"
                        onChange={(e) => setOwner({ ...owner, ownerNo: e.target.value })} placeholder="Registration number of the owner" />
                    </CycleField>
                  </CycleRow>
                )}
              </CycleRows>
            </CycleSection>

            <CycleSection title="Pond/Cage Details">
              <CycleRows label="Pond or cage details">
                <CycleRow>
                  {unitLabel ? (
                    <CycleField label={`Number of ${unitLabel}s`} required>
                      <input
                        type="number" className={baseInputClasses} required min="1" max={MAX_UNITS} step="1" aria-label={`Number of ${unitLabel}s`}
                        value={form.unit_count} onChange={e => setUnitCount(e.target.value)}
                      />
                    </CycleField>
                  ) : <CycleField label="Ponds / cages" wide><span className="text-sm text-slate-500">Not used for this culture system.</span></CycleField>}
                  {/* PCIC insurance is recorded once for the whole cycle, beside the number of ponds/cages: the box and the document to upload. */}
                  <CycleField label="PCIC Insured">
                    <PcicInsuranceField compact value={pcic} onChange={setPcic} subject="production cycle" uploadLabel="Upload document" />
                  </CycleField>
                </CycleRow>
                {unitLabel && (
                  <CycleRow>
                    <CycleField label="Average Fingerling Weight (g)" hint={<p className="mt-1 text-[11px] text-[#7A8E7A]">Optional. Used for the stocking check and to start the Feeding Log's recommendation.</p>}>
                      <input
                        type="number" className={baseInputClasses} min="0.01" max="5000" step="0.01" aria-label="Average Fingerling Weight (g)" placeholder="e.g. 5"
                        value={form.avg_fingerling_weight_g || ''} onChange={e => set('avg_fingerling_weight_g', e.target.value)}
                      />
                    </CycleField>
                  </CycleRow>
                )}
              </CycleRows>

              {unitLabel && unitCount > 0 && (
                <div className="space-y-3 border-t border-[#E2E8E2] p-3">
                  {/* One table for all ponds/cages: one row per unit, numbered by its unit number (1..N). */}
                  {/* A table from sm up; on a phone each pond/cage is its own card with labelled fields. */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent">
                    <table className="w-full min-w-[560px] text-sm max-sm:block max-sm:min-w-0" data-testid="unit-table">
                      <thead className="max-sm:hidden">
                        <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-3 py-2">{unitLabel} No.</th>
                          <th className="px-3 py-2">Length (m) <span className="text-red-500">*</span></th>
                          <th className="px-3 py-2">Width (m) <span className="text-red-500">*</span></th>
                          <th className="px-3 py-2">Area (m²)</th>
                          {unitLabel === 'Cage' && <th className="px-3 py-2">Depth (m)</th>}
                          <th className="px-3 py-2">Number of Fingerlings <span className="text-red-500">*</span></th>
                        </tr>
                      </thead>
                      <tbody className="max-sm:block">
                        {shownUnits.map((u, i) => (
                          <tr key={i} className="border-t border-slate-100 max-sm:mb-2 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:rounded-xl max-sm:border max-sm:border-slate-200 max-sm:bg-white max-sm:p-3">
                            <td className="px-3 py-2 font-medium text-slate-800 max-sm:col-span-2 max-sm:p-0">{unitLabel} {i + 1}</td>
                            <td data-label="Length (m) *" className="px-3 py-1.5 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]">
                              <input
                                type="number" className={baseInputClasses} required min="0.01" step="0.01" aria-label={`${unitLabel} ${i + 1} length (m)`}
                                value={u.length_m} onChange={e => setUnitField(i, 'length_m', e.target.value)}
                              />
                            </td>
                            <td data-label="Width (m) *" className="px-3 py-1.5 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]">
                              <input
                                type="number" className={baseInputClasses} required min="0.01" step="0.01" aria-label={`${unitLabel} ${i + 1} width (m)`}
                                value={u.width_m} onChange={e => setUnitField(i, 'width_m', e.target.value)}
                              />
                            </td>
                            <td data-label="Area (m²)" className="px-3 py-2 font-medium text-slate-800 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]" data-testid="unit-area">{u.area > 0 ? u.area.toFixed(2) : '—'}</td>
                            {unitLabel === 'Cage' && (
                              <td data-label="Depth (m)" className="px-3 py-1.5 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]">
                                <input
                                  type="number" className={baseInputClasses} min="0.1" max="100" step="0.1" aria-label={`${unitLabel} ${i + 1} depth (m)`} placeholder="m"
                                  value={u.depth_m || ''} onChange={e => setUnitField(i, 'depth_m', e.target.value)}
                                />
                              </td>
                            )}
                            <td data-label="Number of fingerlings *" className="px-3 py-1.5 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)] max-sm:col-span-2">
                              <input
                                type="number" className={baseInputClasses} required min="1" step="1" aria-label={`${unitLabel} ${i + 1} number of fingerlings`}
                                max={fingerlingMax(stockingCheck.limits, i) ?? undefined}
                                value={u.actual} onChange={e => typeCount(i, e.target.value)}
                              />
                              {fingerlingLimitNote(stockingCheck.limits, i) && (
                                <p className="mt-1 text-[11px] font-medium text-[#1E4620]" data-testid="fingerling-limit">{fingerlingLimitNote(stockingCheck.limits, i)}</p>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="max-sm:block">
                        <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-800 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:rounded-xl max-sm:border max-sm:border-slate-200 max-sm:p-3" data-testid="unit-total-row">
                          <td className="px-3 py-2 max-sm:col-span-2 max-sm:p-0">TOTAL</td>
                          <td className="px-3 py-2 max-sm:hidden">—</td>
                          <td className="px-3 py-2 max-sm:hidden">—</td>
                          {unitLabel === 'Cage' && <td className="px-3 py-2 max-sm:hidden">—</td>}
                          <td data-label="Total area (m²)" className="px-3 py-2 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]" data-testid="total-area">{totalArea.toFixed(2)}</td>
                          <td data-label="Total fingerlings" className="px-3 py-2 max-sm:block max-sm:p-0 max-sm:before:mb-1 max-sm:before:block max-sm:before:text-[11px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:tracking-wide max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]" data-testid="total-fingerlings">{fmtInt(totalFingerlings)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <StockingCheckPanel check={stockingCheck} unitLabel={unitLabel} />
                  <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-slate-800">
                    <span data-testid="estimated-biomass">
                      Estimated Harvest Biomass:{' '}
                      <strong className="text-[#1E4620]">
                        {isEstimating ? '…' : biomass?.estimated_harvest_kg != null
                          ? `${Number(biomass.estimated_harvest_kg).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg`
                          : totalFingerlings < 1 ? '—' : estimateFailed ? 'Unavailable' : 'Not configured'}
                      </strong>
                    </span>
                    {!isEstimating && biomass?.estimated_harvest_kg != null && (
                      <span className="basis-full text-xs text-slate-500">
                        Forecast: {fmtInt(totalFingerlings)} fingerlings × {Number(biomass.survival_rate_pct)}% survival × {Number(biomass.avg_body_weight_kg)} kg average weight (species settings).
                      </span>
                    )}
                  </div>
                </div>
              )}
            </CycleSection>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              {step > 0 && <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => goStep(step - 1)}>Back</Button>}
              {action === 'next'
                ? <Button type="submit">Next</Button>
                : <Button type="submit" isLoading={isSubmitting}>{submitLabel(total)}</Button>}
            </div>
          </form>
        )}
        {/* Outside the production-cycle form: their Save buttons can never submit it. */}
        {adding?.kind === 'species' && (
          <AddSpeciesModal existing={speciesList} onClose={() => setAdding(null)} onSaved={speciesAdded} />
        )}
        {adding?.kind === 'source' && (
          <AddFingerlingSourceModal existing={sourceOptions} onClose={() => setAdding(null)} onSaved={sourceAdded} />
        )}
      </div>
      {confirmDialog}
    </ModalShell>
  )
}

export default StartProductionCycleModal
