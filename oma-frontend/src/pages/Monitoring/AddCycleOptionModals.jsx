import { useEffect, useRef, useState } from 'react'
import { Fish, Waves } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import DecimalInput from '../../components/UI/DecimalInput.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { CULTURE_ENVIRONMENTS, EMPTY_SPECIES, refusalMessage, sameSource, sameSpecies, sourceProblem, speciesPayload, speciesProblem, tidySpaces } from './cycleAddOptions.js'

// The two small windows of Start Production Cycle's "+ Add Species" and "+ Add Fingerling Source" choices. They save to the same Fisheries
// Settings lists as Settings > Species and Settings > Fingerling Sources (same address, same body, same checks on the server), so the new option
// is in those lists at once. Each is its own form, rendered outside the production-cycle form: saving here can never submit that one.
// `existing` is the list as the cycle form already has it (every species, the one Admin does not see included), to name a repeat early.

function Notice({ children }) {
  return children ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{children}</p> : null
}

export function AddSpeciesModal({ existing, onClose, onSaved }) {
  const { showToast } = useToast()
  const [form, setForm] = useState(EMPTY_SPECIES)
  const [categories, setCategories] = useState(null)        // null while loading, undefined when it could not be read
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const lock = useRef(false)
  const set = (field, value) => { setForm((f) => ({ ...f, [field]: value })); setError('') }

  useEffect(() => {
    let alive = true
    api.get('/fisheries/species-categories/')
      .then((r) => { if (alive) setCategories(Array.isArray(r.data) ? r.data : (r.data.results || [])) })
      .catch(() => { if (alive) setCategories(undefined) })
    return () => { alive = false }
  }, [])

  const repeat = sameSpecies(form.species_name, existing)

  const save = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (lock.current) return
    const problem = speciesProblem(form, existing)
    if (problem) { if (!repeat) setError(problem); return }   // a repeat is already named under the box
    lock.current = true
    setIsSaving(true)
    try {
      const { data } = await api.post('/fisheries/species/', speciesPayload(form))
      showToast(`Species "${data.species_name}" added. It is also in Fisheries Settings > Species.`, 'success')
      onSaved(data)
    } catch (err) {
      setError(refusalMessage(err?.response?.data, 'Failed to save the species. Please try again.'))
    } finally {
      lock.current = false
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title="Add Species"
      subtitle="It is saved to Fisheries Settings > Species and selected in this production cycle."
      icon={Fish}
      onClose={() => { if (!isSaving) onClose() }}
      maxWidth="max-w-2xl"
      footer={(
        <>
          <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-species-form" isLoading={isSaving} disabled={isSaving}>Save Species</Button>
        </>
      )}
    >
      <form id="add-species-form" onSubmit={save} className="space-y-3" noValidate>
        <FormSection title="Species">
          <FormRows label="Species">
            <FormRow>
              <FormCell label="Species Name" required wide error={repeat ? `A species named '${repeat}' already exists. Pick it from the list.` : ''}>
                <input className={baseInputClasses} value={form.species_name} maxLength={150} autoFocus aria-label="Species Name" placeholder="e.g. Red Tilapia"
                  onChange={(e) => set('species_name', e.target.value)} />
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Category" required error={categories === undefined ? 'The categories could not be loaded. Close this window and try again.' : ''}>
                <select className={baseInputClasses} value={form.category} aria-label="Category" disabled={!categories} onChange={(e) => set('category', e.target.value)}>
                  <option value="">{categories === null ? 'Loading…' : 'Select category'}</option>
                  {(categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {categories && categories.length === 0 && (
                  <p className="mt-1 text-xs text-[#7A8E7A]">No category is set up yet. Add one in Fisheries Settings, Species Categories, first.</p>
                )}
              </FormCell>
              <FormCell label="Culture Environment" required>
                <select className={baseInputClasses} value={form.culture_environment} aria-label="Culture Environment" onChange={(e) => set('culture_environment', e.target.value)}>
                  {CULTURE_ENVIRONMENTS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        <FormSection title="Culture and Harvest">
          <FormRows label="Culture and harvest">
            <FormRow>
              <FormCell label="Culture Duration (Days)" required hint={<p className="mt-1 text-xs text-[#7A8E7A]">How many days it normally takes to mature. It sets the target harvest date.</p>}>
                <input className={baseInputClasses} type="number" min="1" max="3650" step="1" inputMode="numeric" value={form.culture_duration_days} aria-label="Culture Duration (Days)"
                  placeholder="e.g. 120" onChange={(e) => set('culture_duration_days', e.target.value.replace(/[^0-9]/g, ''))} />
              </FormCell>
              <FormCell label="Default Survival Rate (%)" required hint={<p className="mt-1 text-xs text-[#7A8E7A]">Used to estimate the harvest.</p>}>
                <DecimalInput decimals={2} max={100} className={baseInputClasses} value={form.default_survival_rate_pct} aria-label="Default Survival Rate (%)" placeholder="e.g. 80"
                  onChange={(v) => set('default_survival_rate_pct', v)} />
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Default Avg Body Weight (kg)" required wide hint={<p className="mt-1 text-xs text-[#7A8E7A]">Used to estimate the harvest.</p>}>
                <DecimalInput decimals={3} className={`${baseInputClasses} md:max-w-[16rem]`} value={form.default_avg_body_weight_kg} aria-label="Default Avg Body Weight (kg)" placeholder="e.g. 0.350"
                  onChange={(v) => set('default_avg_body_weight_kg', v)} />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>
        <Notice>{error}</Notice>
      </form>
    </ModalShell>
  )
}

export function AddFingerlingSourceModal({ existing, onClose, onSaved }) {
  const { showToast } = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const lock = useRef(false)
  const repeat = sameSource(name, existing)

  const save = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (lock.current) return
    const problem = sourceProblem(name, existing)
    if (problem) { if (!repeat) setError(problem); return }   // a repeat is already named under the box
    lock.current = true
    setIsSaving(true)
    try {
      const { data } = await api.post('/fisheries/fingerling-sources/', { name: tidySpaces(name) })
      showToast(`Fingerling source "${data.name}" added. It is also in Fisheries Settings > Fingerling Sources.`, 'success')
      onSaved(data)
    } catch (err) {
      setError(refusalMessage(err?.response?.data, 'Failed to save the fingerling source. Please try again.'))
    } finally {
      lock.current = false
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title="Add Fingerling Source"
      subtitle="It is saved to Fisheries Settings > Fingerling Sources and selected in this production cycle."
      icon={Waves}
      onClose={() => { if (!isSaving) onClose() }}
      maxWidth="max-w-lg"
      footer={(
        <>
          <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-fingerling-source-form" isLoading={isSaving} disabled={isSaving}>Save Fingerling Source</Button>
        </>
      )}
    >
      <form id="add-fingerling-source-form" onSubmit={save} className="space-y-3" noValidate>
        <FormSection title="Fingerling Source">
          <FormRows label="Fingerling source">
            <FormRow>
              <FormCell label="Source Name" required wide error={repeat ? `A fingerling source named '${repeat}' already exists. Pick it from the list.` : ''}>
                <input className={baseInputClasses} value={name} maxLength={100} autoFocus aria-label="Fingerling Source Name" placeholder="e.g. Provincial Hatchery"
                  onChange={(e) => { setName(e.target.value); setError('') }} />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>
        <Notice>{error}</Notice>
      </form>
    </ModalShell>
  )
}
