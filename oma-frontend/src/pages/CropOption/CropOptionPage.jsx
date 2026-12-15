import { useCallback, useEffect, useMemo, useState } from 'react'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import { ChevronLeft, ChevronRight, Leaf, Pencil, X } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import Button from '../../components/UI/Button.jsx'
import ComboboxWithOther from '../../components/UI/ComboboxWithOther.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import { AddRowFooter, DraftActions, DraftInput, DraftSelect, useAddRow } from '../../components/UI/InlineAddRow.jsx'
import { newestFirst } from '../../utils/listOrder.js'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { SettingsFields, SettingsField, SettingsCell, FormRow } from '../../components/UI/SettingsFormTable.jsx'
import RowActions from '../../components/UI/RowActions.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { PLANTING_TYPES, plantingTypeLabel } from '../CropInformation/cropEntry.js'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { matchesSearch } from '../../utils/searchMatch.js'

const PAGE_SIZE = 10

const PRIORITY_BADGE = {
  HIGH:   'bg-rose-500 text-white',
  MEDIUM: 'bg-amber-500 text-white',
  LOW:    'bg-[#2D7A4F] text-white',
}

const COLUMNS = [
  { key: 'name',             label: 'CROP NAME',              sortable: true },
  { key: 'category_name',    label: 'CATEGORY',               sortable: true },
  { key: 'subcategory_name', label: 'SUBCATEGORY',            sortable: false },
  { key: 'days_to_harvest',  label: 'GROWTH DURATION (DAYS)', sortable: true },
  { key: 'planting_label',   label: 'PLANTED AS',             sortable: false },
  { key: 'yield_display',    label: 'YIELD PER HA (KG)',       sortable: true },
  { key: 'actions',          label: 'ACTIONS',                sortable: false },
]

const EMPTY_FORM = {
  name: '', days_to_harvest: '', yield_per_ha_kg: '', category: '', subcategory: '', allowed_units: [], planting_type: 'Seed', first_harvest_day: '',
  vegetative_start_day: '', flowering_start_day: '', fruiting_start_day: '', maturity_start_day: '',
}

// Real Philippine sources investigated for Corn (Mais)'s growth-stage day
// thresholds (2026-09-19) — they disagree with each other by variety/region,
// so no value is pre-filled anywhere in this form; a human with real local
// agronomic knowledge sets these deliberately per crop type.
const GROWTH_STAGE_SOURCES_NOTE = (
  <>
    Real sources checked for Corn (Mais) disagree by variety/region — don't copy a
    number from just one of these. DA Regional Field Office No. 2 (Cagayan Valley),
    <em> Corn Production Technoguide</em>, Rev. Ed. 2012: OPV varieties mature in
    92–101 days (closest match to this crop's own Growth Duration), but gives no
    flowering/fruiting day breakdown for that class. Transon et al. (2017),{' '}
    <em>Corn Crops in Bukidnon, Philippines</em> (citing Jamago 2017 &amp; Narreto
    2016): a Bukidnon DAP calendar — flowering at DAP 40–60 — but for a 110–120 DAP
    (full-season) crop, longer than this crop's own figure. Amba et al.,{' '}
    <em>Growth and Yield of Open Pollinated Young Corn... with Mykovam® Bio-fertilizer</em>
    {' '}(<em>IJSBAR</em>): a real OPV field trial showing tasseling/silking at DAP
    57–69 — later than Transon et al.'s own window. Set this value deliberately for
    your actual crop/variety, or leave it blank.
  </>
)

// ── Unit Chip Input ────────────────────────────────────────────────────────────

function UnitChipInput({ units, onChange }) {
  const [input, setInput] = useState('')

  const addUnit = () => {
    const value = input.trim()
    if (!value) return
    if (!units.includes(value)) onChange([...units, value])
    setInput('')
  }

  const removeUnit = (unit) => onChange(units.filter(u => u !== unit))

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5 min-h-[32px]">
        {units.map(u => (
          <span key={u} className="inline-flex items-center gap-1 bg-[#EBF5EE] text-[#1B4D2E] text-[12px] font-medium px-2 py-0.5 rounded-full">
            {u}
            <button type="button" onClick={() => removeUnit(u)} className="hover:text-rose-600 ml-0.5">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        {units.length === 0 && <span className="text-[12px] text-[#A8BCA8] italic self-center">No units added yet — will default to kg</span>}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Unit (e.g. Cavan (50kg))"
          className={`${baseInputClasses} flex-1`}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') { e.preventDefault(); addUnit() } }}
        />
        <button
          type="button"
          onClick={addUnit}
          className="px-3 py-1.5 text-[12px] font-medium bg-[#EBF5EE] text-[#1B4D2E] rounded-lg hover:bg-[#D4EDDA] transition-colors"
        >
          Add
        </button>
      </div>
      <p className="text-[11px] text-[#A8BCA8]">Type a unit and press Enter or click Add. These populate the Unit of Measure dropdown on Record Harvest for this crop.</p>
    </div>
  )
}

// ── Suggestions Section ────────────────────────────────────────────────────────

function DayChipInput({ days, onChange }) {
  const [input, setInput] = useState('')

  const addDay = () => {
    const num = parseInt(input.trim())
    if (!num || num < 1) { setInput(''); return }
    if (!days.includes(num)) onChange([...days, num].sort((a, b) => a - b))
    setInput('')
  }

  const removeDay = (day) => onChange(days.filter(d => d !== day))

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5 min-h-[32px]">
        {days.map(d => (
          <span key={d} className="inline-flex items-center gap-1 bg-[#EBF5EE] text-[#1B4D2E] text-[12px] font-medium px-2 py-0.5 rounded-full">
            Day {d}
            <button type="button" onClick={() => removeDay(d)} className="hover:text-rose-600 ml-0.5">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        {days.length === 0 && <span className="text-[12px] text-[#A8BCA8] italic self-center">No days added yet</span>}
      </div>
      <div className="flex gap-2">
        <input
          type="number"
          min="1"
          placeholder="Day # (e.g. 10)"
          className={`${baseInputClasses} flex-1`}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') { e.preventDefault(); addDay() } }}
        />
        <button
          type="button"
          onClick={addDay}
          className="px-3 py-1.5 text-[12px] font-medium bg-[#EBF5EE] text-[#1B4D2E] rounded-lg hover:bg-[#D4EDDA] transition-colors"
        >
          Add
        </button>
      </div>
      <p className="text-[11px] text-[#A8BCA8]">Type a day number and press Enter or click Add. At least one day required.</p>
    </div>
  )
}

function SuggestionsSection({ cropId }) {
  const { showToast } = useToast()
  const [stages,      setStages]      = useState([])
  const [isLoading,   setIsLoading]   = useState(true)
  const [stageForm,   setStageForm]   = useState({ stage_name: '', stage_name_other: '', priority: 'MEDIUM', recommendation: '' })
  const [appDays,     setAppDays]     = useState([])
  const [stageError,  setStageError]  = useState('')
  const [addingStage, setAddingStage] = useState(false)
  // Names already used across EVERY crop type (not just this one), each
  // with one representative recommendation — lets staff pick "Fertilizer
  // Application" etc. instead of retyping it per crop, and auto-fills a
  // starting-point recommendation on selection (real data: that name alone
  // is repeated 26 times across 20 crop types). "Other" reveals the same
  // free-text entry this field always was.
  const [nameSuggestions, setNameSuggestions] = useState([])

  const fetchStages = useCallback(async () => {
    setIsLoading(true)
    try {
      const r = await api.get(`/production/crop-types/${cropId}/stages/`)
      setStages(Array.isArray(r.data) ? r.data : (r.data.results || []))
    } catch { showToast('Failed to load stages.', 'error') }
    finally { setIsLoading(false) }
  }, [cropId])

  useEffect(() => { fetchStages() }, [fetchStages])

  useEffect(() => {
    api.get('/production/activity-stage-names/')
      .then(r => setNameSuggestions(Array.isArray(r.data) ? r.data : []))
      .catch(() => setNameSuggestions([]))
  }, [])

  const handleSelectStageName = (value) => {
    setStageForm(prev => {
      const next = { ...prev, stage_name: value }
      if (value !== 'Other') {
        // Autofill only — the textarea stays a normal, editable field
        // below; this just saves retyping recommendation text that's
        // often (not always) a reasonable starting point for another crop.
        const match = nameSuggestions.find(s => s.stage_name === value)
        if (match) next.recommendation = match.recommendation || ''
      }
      return next
    })
    setStageError('')
  }

  const handleAddStage = async () => {
    const resolvedName = stageForm.stage_name === 'Other'
      ? stageForm.stage_name_other.trim()
      : stageForm.stage_name.trim()
    if (!resolvedName)        { setStageError('Activity name is required.'); return }
    if (appDays.length === 0) { setStageError('At least one day is required.'); return }
    setAddingStage(true)
    setStageError('')
    try {
      const res = await api.post(`/production/crop-types/${cropId}/stages/`, {
        stage_name:      resolvedName,
        priority:        stageForm.priority,
        recommendation:  stageForm.recommendation.trim(),
        application_days: appDays,
      })
      setStages(prev => [...prev, res.data])
      setStageForm({ stage_name: '', stage_name_other: '', priority: 'MEDIUM', recommendation: '' })
      setAppDays([])
      // A brand-new name typed via "Other" is itself worth suggesting to
      // the next crop this session touches, without waiting on a refetch.
      if (!nameSuggestions.some(s => s.stage_name === resolvedName)) {
        setNameSuggestions(prev => [...prev, { stage_name: resolvedName, recommendation: res.data.recommendation }])
      }
    } catch {
      setStageError('Failed to add suggestion. Please try again.')
    } finally {
      setAddingStage(false)
    }
  }

  const handleDeleteStage = async (id) => {
    try {
      await api.delete(`/production/stages/${id}/`)
      setStages(prev => prev.filter(s => s.id !== id))
    } catch { showToast('Failed to delete stage.', 'error') }
  }

  return (
    <div className="border-t border-[#F0F4F0] pt-4 mt-4">
      <p className="text-[13px] font-semibold text-[#1A2B1A] mb-1">Activity Suggestions</p>
      <p className="text-[12px] text-[#7A8E7A] mb-3">
        The Log Activity form opens filled in from these when staff logs an activity on this crop.
      </p>

      {isLoading ? (
        <p className="text-[12px] text-[#7A8E7A]">Loading…</p>
      ) : stages.length > 0 ? (
        <div className="space-y-2 mb-3">
          {stages.map(stage => {
            const days = stage.application_days?.length ? stage.application_days : [stage.day_after_planting]
            return (
              <div key={stage.id}
                className="flex items-center justify-between bg-[#F9FAF9] border border-[#E2E8E2] rounded-lg px-3 py-2">
                <div className="flex items-center flex-wrap gap-2 flex-1">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${PRIORITY_BADGE[stage.priority] ?? 'bg-[#F1F5F9] text-[#4A5E4A]'}`}>
                    {stage.priority}
                  </span>
                  <span className="text-[13px] text-[#1A2B1A] font-medium">{stage.stage_name}</span>
                  <span className="flex gap-1 flex-wrap">
                    {days.map(d => (
                      <span key={d} className="text-[11px] bg-[#EBF5EE] text-[#1B4D2E] px-2 py-0.5 rounded-full">
                        Day {d}
                      </span>
                    ))}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteStage(stage.id)}
                  className="text-[#A8BCA8] hover:text-[#C0392B] p-1 rounded-lg hover:bg-[#FEE2E2] transition-colors flex-shrink-0 ml-2">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="text-[12px] text-[#7A8E7A] italic mb-3">No suggestions yet. Add one below.</p>
      )}

      {/* Inline add form */}
      <div className="bg-[#F9FAF9] border border-[#E2E8E2] rounded-lg p-3 space-y-2">
        <ComboboxWithOther
          options={nameSuggestions.map(s => s.stage_name)}
          value={stageForm.stage_name}
          otherValue={stageForm.stage_name_other}
          onChange={handleSelectStageName}
          onOtherChange={v => setStageForm(prev => ({ ...prev, stage_name_other: v }))}
          otherLabel="Other (type a new activity name)"
          placeholder="Activity Name (e.g. Apply Basal Fertilizer)"
        />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A8E7A] mb-1">Application Days</p>
          <DayChipInput days={appDays} onChange={setAppDays} />
        </div>
        <select
          value={stageForm.priority}
          onChange={e => setStageForm(prev => ({ ...prev, priority: e.target.value }))}
          className={baseInputClasses}
        >
          <option value="HIGH">High Priority</option>
          <option value="MEDIUM">Medium Priority</option>
          <option value="LOW">Low Priority</option>
        </select>
        <textarea
          value={stageForm.recommendation}
          onChange={e => setStageForm(prev => ({ ...prev, recommendation: e.target.value }))}
          placeholder="Recommendation text (optional)"
          rows={2}
          className={`${baseInputClasses} resize-none`}
        />
        <Button type="button" onClick={handleAddStage} disabled={addingStage} variant="primary" className="w-full">
          {addingStage ? 'Adding...' : '+ Add Stage'}
        </Button>
        {stageError && (
          <p className="text-xs text-rose-600">{stageError}</p>
        )}
      </div>
    </div>
  )
}

// ── Crop Type Modal ────────────────────────────────────────────────────────────

// Edit Crop (all its details, units and activity suggestions). A new crop is added in the table itself (the Add button under it) with
// its name, category, subcategory, growth duration, how it is planted and yield; the rest can be set afterwards with Edit.
function CropTypeModal({ crop, categories, subcategories, onClose, onSaved }) {
  const { showToast } = useToast()
  const originalForm = {
    name:            crop.name            || '',
    days_to_harvest: crop.days_to_harvest || '',
    yield_per_ha_kg: crop.yield_per_ha_kg || '',
    category:        crop.category        || '',
    subcategory:     crop.subcategory     || '',
    allowed_units:   crop.allowed_units    || [],
    planting_type:   crop.planting_type    || 'Seed',
    first_harvest_day: crop.first_harvest_day ?? '',
    vegetative_start_day: crop.vegetative_start_day ?? '',
    flowering_start_day:  crop.flowering_start_day  ?? '',
    fruiting_start_day:   crop.fruiting_start_day   ?? '',
    maturity_start_day:   crop.maturity_start_day   ?? '',
  }
  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`crop-type-edit:${crop?.id}`)
  const [form, setForm] = useDraftField(draft, 'form', originalForm)
  const [isSubmitting,   setIsSubmitting]   = useState(false)
  const [pendingPayload, setPendingPayload] = useState(null)
  const [nameError,      setNameError]      = useState('')
  const hasChanges = JSON.stringify(form) !== JSON.stringify(originalForm)

  const set = (field, value) => {
    setForm(f => ({ ...f, [field]: value }))
    if (field === 'name') setNameError('')
  }

  const filteredSubcats = subcategories.filter(
    s => !form.category || String(s.category) === String(form.category)
  )

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!form.name.trim())     { showToast('Crop name is required.', 'error'); return }
    if (!form.days_to_harvest) { showToast('Growth duration is required.', 'error'); return }
    if (form.first_harvest_day !== '' && (Number(form.first_harvest_day) < 1 || Number(form.first_harvest_day) > Number(form.days_to_harvest))) {
      showToast(`The first day it can give a harvest is from 1 to ${form.days_to_harvest}, or leave it blank.`, 'error'); return
    }
    const stageDays = [form.vegetative_start_day, form.flowering_start_day, form.fruiting_start_day, form.maturity_start_day]
    const stageDaysSet = stageDays.filter(d => d !== '')
    if (stageDaysSet.length > 0 && stageDaysSet.length < 4) {
      showToast('Set all four growth-stage days, or leave all four blank.', 'error'); return
    }
    if (stageDaysSet.length === 4) {
      const [veg, flo, fru, mat] = stageDaysSet.map(Number)
      if (!(veg < flo && flo < fru && fru < mat)) {
        showToast('Growth-stage days must increase: Vegetative < Flowering < Fruiting < Maturity.', 'error'); return
      }
    }
    setPendingPayload({
      ...form,
      category:        form.category        || null,
      subcategory:     form.subcategory     || null,
      yield_per_ha_kg: form.yield_per_ha_kg || null,
      allowed_units:   form.allowed_units,
      first_harvest_day: form.first_harvest_day === '' ? null : form.first_harvest_day,
      vegetative_start_day: form.vegetative_start_day === '' ? null : form.vegetative_start_day,
      flowering_start_day:  form.flowering_start_day  === '' ? null : form.flowering_start_day,
      fruiting_start_day:   form.fruiting_start_day   === '' ? null : form.fruiting_start_day,
      maturity_start_day:   form.maturity_start_day   === '' ? null : form.maturity_start_day,
    })
  }

  const handleConfirm = async () => {
    setIsSubmitting(true)
    try {
      await api.patch(`/production/crop-types/${crop.id}/`, pendingPayload)
      showToast('Crop type updated.', 'success')
      draft.clear()
      onSaved()
      onClose()
    } catch (err) {
      const nameErr = err?.response?.data?.name?.[0]
      if (nameErr) {
        setNameError(nameErr)
      } else {
        showToast(err?.response?.data?.detail || 'Failed to save crop type.', 'error')
      }
    } finally {
      setIsSubmitting(false)
      setPendingPayload(null)
    }
  }

  return (
    <>
      <ModalShell
        title="Edit Crop"
        subtitle={`Update details for ${crop.name}`}
        icon={Leaf}
        onClose={onClose}
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" form="crop-option-form" isLoading={isSubmitting} disabled={isSubmitting || !hasChanges}>
              Update Crop
            </Button>
          </>
        }
      >
        <form id="crop-option-form" onSubmit={handleSubmit} className="space-y-3">
          <DraftBanner draft={draft} />
          <SettingsFields title="Crop">
            <SettingsField label="Crop Name" required error={nameError}>
              <input
                className={baseInputClasses}
                placeholder="e.g. Palay (Rice)"
                value={form.name}
                onChange={e => set('name', e.target.value)}
                autoFocus
              />
            </SettingsField>
            <FormRow>
              <SettingsCell label="Category">
                <select
                  className={baseInputClasses}
                  aria-label="Category"
                  value={form.category}
                  onChange={e => { set('category', e.target.value); set('subcategory', '') }}
                >
                  <option value="">— None —</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </SettingsCell>
              <SettingsCell label="Subcategory">
                <select
                  className={baseInputClasses}
                  aria-label="Subcategory"
                  value={form.subcategory}
                  onChange={e => set('subcategory', e.target.value)}
                  disabled={!form.category}
                >
                  <option value="">— None —</option>
                  {filteredSubcats.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </SettingsCell>
            </FormRow>
            <FormRow>
              <SettingsCell label="Growth Duration (days)" required>
                <input
                  type="number"
                  min="1"
                  className={baseInputClasses}
                  aria-label="Growth Duration (days)"
                  placeholder="e.g. 120"
                  value={form.days_to_harvest}
                  onChange={e => set('days_to_harvest', e.target.value)}
                />
              </SettingsCell>
              <SettingsCell label="Yield Per Hectare (kg)">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={baseInputClasses}
                  aria-label="Yield Per Hectare (kg)"
                  placeholder="e.g. 4500"
                  value={form.yield_per_ha_kg}
                  onChange={e => set('yield_per_ha_kg', e.target.value)}
                />
              </SettingsCell>
            </FormRow>
            <SettingsField
              label="Planted As"
              required
              hint="Seed: Add Crop Records asks for the Qty of Seeds (kg). Tree: it asks for the Qty of Trees. Seed or Tree: the person adding the crop can switch between the two."
            >
              <select className={baseInputClasses} value={form.planting_type} onChange={e => set('planting_type', e.target.value)}>
                {PLANTING_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </SettingsField>
            <SettingsField
              label="First Day It Can Give a Harvest"
              hint="Days after planting. A forced harvest before this day records 0, because nothing has formed yet. Leave it blank to use half of the growing time."
            >
              <input
                type="number"
                min="1"
                className={baseInputClasses}
                aria-label="First day it can give a harvest"
                placeholder="Blank: half of the growing time"
                value={form.first_harvest_day}
                onChange={e => set('first_harvest_day', e.target.value)}
              />
            </SettingsField>
            <SettingsField label="Allowed Units of Measure">
              <UnitChipInput units={form.allowed_units} onChange={units => set('allowed_units', units)} />
            </SettingsField>
          </SettingsFields>

          <SettingsFields
            title="Growth Stage Days"
            note={(
              <>
                <p>
                  Day after planting each stage begins (used for the input recommendation). Leave all four blank if not yet known — growth-stage input
                  recommendation just won't be offered for this crop until they're set.
                </p>
                <p className="italic">{GROWTH_STAGE_SOURCES_NOTE}</p>
              </>
            )}
          >
            <FormRow>
              <SettingsCell label="Vegetative">
                <input type="number" min="0" className={baseInputClasses} placeholder="e.g. 10" aria-label="Vegetative"
                  value={form.vegetative_start_day} onChange={e => set('vegetative_start_day', e.target.value)} />
              </SettingsCell>
              <SettingsCell label="Flowering">
                <input type="number" min="0" className={baseInputClasses} placeholder="e.g. 40" aria-label="Flowering"
                  value={form.flowering_start_day} onChange={e => set('flowering_start_day', e.target.value)} />
              </SettingsCell>
            </FormRow>
            <FormRow>
              <SettingsCell label="Fruiting">
                <input type="number" min="0" className={baseInputClasses} placeholder="e.g. 60" aria-label="Fruiting"
                  value={form.fruiting_start_day} onChange={e => set('fruiting_start_day', e.target.value)} />
              </SettingsCell>
              <SettingsCell label="Maturity">
                <input type="number" min="0" className={baseInputClasses} placeholder="e.g. 80" aria-label="Maturity"
                  value={form.maturity_start_day} onChange={e => set('maturity_start_day', e.target.value)} />
              </SettingsCell>
            </FormRow>
          </SettingsFields>
        </form>

        <SuggestionsSection cropId={crop.id} />
      </ModalShell>

      {pendingPayload && (
        <ConfirmDialog variant="primary"
          title="Confirm Action"
          message={`Save changes to "${pendingPayload.name}"?`}
          confirmLabel="Confirm"
          onConfirm={handleConfirm}
          onCancel={() => setPendingPayload(null)}
        />
      )}
    </>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function CropOptionPage({ asTab = false }) {
  const { showToast } = useToast()
  const [crops,        setCrops]         = useState([])
  const [categories,    setCategories]    = useState([])
  const [subcategories, setSubcategories] = useState([])
  const [isLoading,     setIsLoading]     = useState(true)
  const [error,         setError]         = useState('')
  const [search,        setSearch]        = useState('')
  const [editCrop,      setEditCrop]      = useState(null)
  const add = useAddRow({ name: '', category: '', subcategory: '', days_to_harvest: '', planting_type: 'Seed', yield_per_ha_kg: '' }, 'crop-type')
  // No default sort key — until staff click a column header, the table
  // shows the backend's own order (newest-first, matching every other list
  // in this app). Defaulting this to 'name' used to force alphabetical
  // order on every load, silently defeating that newest-first ordering.
  const [sortKey,       setSortKey]       = useState(null)
  const [sortAsc,       setSortAsc]       = useState(true)
  const [page,          setPage]          = useState(1)

  const fetchAll = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const [cropsRes, catsRes, subcatsRes] = await Promise.all([
        api.get('/production/crop-types/'),
        api.get('/production/crop-categories/'),
        api.get('/production/crop-subcategories/'),
      ])
      setCrops(Array.isArray(cropsRes.data) ? cropsRes.data : (cropsRes.data.results || []))
      setCategories(Array.isArray(catsRes.data) ? catsRes.data : (catsRes.data.results || []))
      setSubcategories(Array.isArray(subcatsRes.data) ? subcatsRes.data : (subcatsRes.data.results || []))
    } catch {
      setError('Failed to load crop options.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const handleSort = (key) => {
    if (sortKey === key) { setSortAsc(a => !a) } else { setSortKey(key); setSortAsc(true) }
    setPage(1)
  }

  const filteredCrops = useMemo(() => {
    return search
      ? crops.filter(c => matchesSearch(`${c.name} ${c.category_name || ''} ${c.subcategory_name || ''}`, search))
      : crops
  }, [crops, search])

  const sortedCrops = useMemo(() => {
    if (!sortKey) return newestFirst(filteredCrops)
    return [...filteredCrops].sort((a, b) => {
      let aVal = a[sortKey] ?? ''
      let bVal = b[sortKey] ?? ''
      if (sortKey === 'days_to_harvest') { aVal = a.days_to_harvest || 0; bVal = b.days_to_harvest || 0 }
      if (sortKey === 'yield_display')   { aVal = parseFloat(a.yield_per_ha_kg || 0); bVal = parseFloat(b.yield_per_ha_kg || 0) }
      if (aVal < bVal) return sortAsc ? -1 : 1
      if (aVal > bVal) return sortAsc ? 1 : -1
      return 0
    })
  }, [filteredCrops, sortKey, sortAsc])

  const totalPages = Math.max(1, Math.ceil(sortedCrops.length / PAGE_SIZE))
  const paginated  = sortedCrops.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const saveDraft = async () => {
    const d = add.draft
    if (!d.name.trim()) { showToast('Type the crop name first.', 'error'); return }
    if (!d.days_to_harvest) { showToast('Growth duration is required.', 'error'); return }
    add.setIsSaving(true)
    try {
      await api.post('/production/crop-types/', {
        ...EMPTY_FORM, name: d.name.trim(), days_to_harvest: d.days_to_harvest, yield_per_ha_kg: d.yield_per_ha_kg || null,
        category: d.category || null, subcategory: d.subcategory || null, planting_type: d.planting_type,
        vegetative_start_day: null, flowering_start_day: null, fruiting_start_day: null, maturity_start_day: null,
      })
      showToast('Crop type added.', 'success')
      add.close()
      await fetchAll()
    } catch (err) {
      showToast(err?.response?.data?.name?.[0] || err?.response?.data?.detail || 'Failed to save crop type.', 'error')
    } finally {
      add.setIsSaving(false)
    }
  }

  const rows = paginated.map(c => {
    return {
      ...c,
      category_name:    c.category_name    || '—',
      subcategory_name: c.subcategory_name || '—',
      planting_label:   plantingTypeLabel(c),
      yield_display:    c.yield_per_ha_kg  ? `${Number(c.yield_per_ha_kg).toLocaleString()} kg/ha` : '—',
      actions: (
        <RowActions actions={[
          { key: 'edit', label: 'Edit', icon: Pencil, onClick: () => setEditCrop(c) },
        ]} />
      ),
    }
  })

  // The new row sits at the top of the table, on the first page (newest first).
  if (add.isOpen && page === 1) {
    const subcats = subcategories.filter(s => !add.draft.category || String(s.category) === String(add.draft.category))
    rows.unshift({
      id: 'new',
      name: <DraftInput value={add.draft.name} aria-label="New crop name" placeholder="e.g. Palay (Rice)"
        onChange={e => add.change({ name: e.target.value })} onSave={saveDraft} onCancel={add.close} />,
      category_name: (
        <DraftSelect value={add.draft.category} aria-label="Category" onChange={e => add.change({ category: e.target.value, subcategory: '' })}>
          <option value="">— None —</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </DraftSelect>
      ),
      subcategory_name: (
        <DraftSelect value={add.draft.subcategory} aria-label="Subcategory" onChange={e => add.change({ subcategory: e.target.value })}>
          <option value="">— None —</option>
          {subcats.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </DraftSelect>
      ),
      days_to_harvest: <DraftInput type="number" min="1" value={add.draft.days_to_harvest} aria-label="Growth duration in days" placeholder="e.g. 110"
        onChange={e => add.change({ days_to_harvest: e.target.value })} onSave={saveDraft} onCancel={add.close} />,
      planting_label: (
        <DraftSelect value={add.draft.planting_type} aria-label="Planted as" onChange={e => add.change({ planting_type: e.target.value })}>
          {PLANTING_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </DraftSelect>
      ),
      yield_display: <DraftInput type="number" min="0" step="any" value={add.draft.yield_per_ha_kg} aria-label="Yield per hectare in kg" placeholder="optional"
        onChange={e => add.change({ yield_per_ha_kg: e.target.value })} onSave={saveDraft} onCancel={add.close} />,
      actions: <DraftActions onSave={saveDraft} onCancel={add.close} isSaving={add.isSaving} />,
    })
  }
  const startRow = () => { setPage(1); add.open() }

  const innerContent = (
    <div className="space-y-4">
      <FilterPanel
        className=""
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1) }}
        searchPlaceholder="Search crops by name, category, or subcategory..."
      />

      {error && <ErrorMessage message={error} />}

      <div className="overflow-x-auto rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <table className="min-w-full text-sm max-md:block">
          <thead className="bg-[#1B4D2E] text-white max-md:hidden">
            <tr>
              {COLUMNS.map(col => (
                <th
                  key={col.key}
                  className={`px-4 py-[11px] text-left text-[11px] font-semibold uppercase tracking-[0.06em] ${col.sortable ? 'cursor-pointer select-none hover:bg-[#235E38]' : ''}`}
                  onClick={col.sortable ? () => handleSort(col.key) : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    {col.sortable && sortKey === col.key && (
                      <span className="text-[10px]">{sortAsc ? '▲' : '▼'}</span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="max-md:block">
            {isLoading ? (
              <tr><td colSpan={COLUMNS.length} className="max-md:block py-10 text-center text-[13px] text-[#7A8E7A]">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={COLUMNS.length} className="max-md:block py-12 text-center">
                <div className="flex flex-col items-center gap-2 text-[#C8D5C8]">
                  <svg width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 4v4m0 4h.01"/></svg>
                  <p className="text-[14px] font-medium text-[#4A5E4A]">No crop types found</p>
                  <p className="text-[13px] text-[#7A8E7A]">Add your first crop type to get started</p>
                </div>
              </td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className={`border-b border-[#F0F4F0] transition-colors hover:bg-[#F9FAF9] max-md:block max-md:px-3 max-md:py-2 ${row._rowClassName}`}>
                  {COLUMNS.map(col => (
                    <td key={col.key} data-label={col.key === 'name' || col.key === 'actions' ? undefined : col.label} className="px-4 py-[13px] text-[13px] text-[#1A2B1A] align-middle max-md:block max-md:w-full max-md:px-0 max-md:py-1 max-md:text-left max-md:before:mb-0.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-wide max-md:before:text-[#7A8E7A] max-md:before:content-[attr(data-label)]">{row[col.key]}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
        {!isLoading && <AddRowFooter onClick={startRow} disabled={add.isOpen} label="Add Crop" />}
      </div>

      {!isLoading && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-[12px] text-[#7A8E7A]">
            Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, sortedCrops.length)} of {sortedCrops.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8E2] text-[#4A5E4A] hover:bg-[#F5F7F5] disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <span className="px-3 text-[13px] font-medium text-[#1A2B1A]">{page} / {totalPages}</span>
            <button
              type="button"
              aria-label="Next page"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8E2] text-[#4A5E4A] hover:bg-[#F5F7F5] disabled:opacity-40"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {editCrop && (
        <CropTypeModal
          crop={editCrop}
          categories={categories}
          subcategories={subcategories}
          onClose={() => setEditCrop(null)}
          onSaved={fetchAll}
        />
      )}
    </div>
  )

  if (asTab) return innerContent

  return (
    <PageLayout
      title="Crop Option Management"
      subtitle="Add, edit, or remove crops and their details used across the system."
    >
      {innerContent}
    </PageLayout>
  )
}
