import { useRef, useState } from 'react'
import { Leaf, Sprout, Wrench } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import { useToast } from '../../context/ToastContext.jsx'
import { refreshAssistanceChoices } from '../../pages/AssistanceManagement/useAssistanceChoices.js'
import { PLANTING_TYPES } from '../../pages/CropInformation/cropEntry.js'
import { refusalMessage } from '../../pages/Monitoring/cycleAddOptions.js'
import { announceCropType, announceVariety } from '../../pages/Monitoring/useCropFormLookups.js'
import { cropPayload, cropProblem, equipmentPayload, nameProblem, varietyPayload } from '../../utils/addOptions.js'
import Button from '../UI/Button.jsx'
import { baseInputClasses } from '../UI/FormField.jsx'
import ModalShell from '../UI/ModalShell.jsx'
import { SettingsField, SettingsFields } from '../UI/SettingsFormTable.jsx'

// The small windows of a form's "+ Add crop", "+ Add variety" and "+ Add machinery" choices. They save to the same Settings lists, so the
// new entry is there at once. Each is its own form, drawn over the one it came from: saving here never submits that one or clears it.

function AddWindow({ title, subtitle, icon, formId, saveLabel, onClose, check, save, children }) {
  const { showToast } = useToast()
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const lock = useRef(false)

  const submit = async (e) => {
    e.preventDefault()
    e.stopPropagation()   // the window is drawn over another form, which must not be submitted with it
    if (lock.current) return
    const problem = check()
    if (problem) { setError(problem); return }
    lock.current = true
    setIsSaving(true)
    try {
      showToast(await save(), 'success')
      onClose()
    } catch (err) {
      setError(refusalMessage(err?.response?.data, 'It could not be saved. Please try again.'))
      lock.current = false
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title={title}
      subtitle={subtitle}
      icon={icon}
      onClose={() => { if (!isSaving) onClose() }}
      maxWidth="max-w-xl"
      footer={(
        <>
          <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} isLoading={isSaving} disabled={isSaving}>{saveLabel}</Button>
        </>
      )}
    >
      <form id={formId} onSubmit={submit} onChange={() => setError('')} className="space-y-3" noValidate>
        {children}
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{error}</p>}
      </form>
    </ModalShell>
  )
}

// `existing`: the names the list already has, to name a repeat before anything is sent. `onSaved(entry)` gets what the server saved.
export function AddCropModal({ existing, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', days_to_harvest: '', planting_type: 'Seed', yield_per_ha_kg: '' })
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  const save = async () => {
    const { data } = await api.post('/production/crop-types/', cropPayload(form))
    announceCropType(data)
    onSaved(data)
    return `Crop "${data.name}" added. It is also in Crop Settings.`
  }
  return (
    <AddWindow title="Add Crop" subtitle="It is saved to Crop Settings and chosen in your form." icon={Sprout} formId="add-crop-option-form" saveLabel="Save Crop"
      onClose={onClose} check={() => cropProblem(form, existing)} save={save}>
      <SettingsFields title="Crop" note={<p>Its category and growth stages can be set later in Crop Settings.</p>}>
        <SettingsField label="Crop Name *">
          <input className={baseInputClasses} aria-label="Crop Name" value={form.name} maxLength={100} autoFocus onChange={set('name')} />
        </SettingsField>
        <SettingsField label="Days to Harvest *">
          <input className={baseInputClasses} type="number" min="1" aria-label="Days to Harvest" value={form.days_to_harvest} onChange={set('days_to_harvest')} />
        </SettingsField>
        <SettingsField label="Planted As">
          <select className={baseInputClasses} aria-label="Planted As" value={form.planting_type} onChange={set('planting_type')}>
            {PLANTING_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </SettingsField>
        <SettingsField label="Yield (kg per ha)">
          <input className={baseInputClasses} type="number" min="0" step="0.01" aria-label="Yield per hectare" value={form.yield_per_ha_kg} onChange={set('yield_per_ha_kg')} />
        </SettingsField>
      </SettingsFields>
    </AddWindow>
  )
}

export function AddVarietyModal({ cropTypeId, cropName, existing, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', days_to_harvest: '' })
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  const save = async () => {
    const { data } = await api.post('/production/varieties/', varietyPayload(form, cropTypeId))
    announceVariety(data)
    onSaved(data)
    return `Variety "${data.name}" added. It is also in Crop Settings.`
  }
  return (
    <AddWindow title="Add Variety" subtitle={cropName ? `A variety of ${cropName}, saved to Crop Settings.` : 'Saved to Crop Settings and chosen in your form.'}
      icon={Leaf} formId="add-variety-option-form" saveLabel="Save Variety" onClose={onClose} check={() => nameProblem(form.name, existing, 'variety')} save={save}>
      <SettingsFields title="Variety">
        <SettingsField label="Variety Name *">
          <input className={baseInputClasses} aria-label="Variety Name" value={form.name} maxLength={100} autoFocus onChange={set('name')} />
        </SettingsField>
        <SettingsField label="Days to Harvest">
          <input className={baseInputClasses} type="number" min="1" aria-label="Days to Harvest" value={form.days_to_harvest} onChange={set('days_to_harvest')} />
        </SettingsField>
      </SettingsFields>
    </AddWindow>
  )
}

// `domain`: 'crop' (farmers) or 'fisheries' (fisherfolk). The list is the machinery of a farmer and the equipment of an organization. `onSaved(name)`.
export function AddEquipmentModal({ domain, existing, onClose, onSaved }) {
  const [name, setName] = useState('')
  const save = async () => {
    const { data } = await api.post('/interventions/options/', equipmentPayload(domain, name))
    refreshAssistanceChoices()
    onSaved(data.name)
    return `"${data.name}" added. It is also in ${domain === 'crop' ? 'Crop' : 'Fisheries'} Settings > Equipment Types.`
  }
  return (
    <AddWindow title="Add Machinery or Equipment" subtitle="It is saved to the Equipment Types list and chosen in your form." icon={Wrench}
      formId="add-equipment-option-form" saveLabel="Save" onClose={onClose} check={() => nameProblem(name, existing, 'machinery')} save={save}>
      <SettingsFields title="Machinery or equipment">
        <SettingsField label="Name *">
          <input className={baseInputClasses} aria-label="Machinery or equipment name" value={name} maxLength={100} autoFocus onChange={(e) => setName(e.target.value)} />
        </SettingsField>
      </SettingsFields>
    </AddWindow>
  )
}
