import { useRef, useState } from 'react'
import { Wheat } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { refusalMessage, sameSource } from './cycleAddOptions.js'
import { EMPTY_FEED_TYPE, GROWTH_STAGE_OPTIONS, feedTypePayload, feedTypeProblem } from './feedTypeAdd.js'

// The small window of the Feeding Log's "+ Add Feed Type" choice (Admin only). It saves to the same Fisheries Settings list as
// Settings > Feed Types (same address, same body, same checks on the server), so the new feed is in that list at once. It is its own form,
// rendered outside the Feeding Log form: saving here can never submit that one or touch what was typed in it.
// `existing` is the Feed Types list as the Feeding Log already has it, to name a repeated name or a taken Feeding Order early.

function Notice({ children }) {
  return children ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{children}</p> : null
}

const Hint = ({ children }) => <p className="mt-1 text-xs text-[#7A8E7A]">{children}</p>

export default function AddFeedTypeModal({ existing, onClose, onSaved }) {
  const { showToast } = useToast()
  const [form, setForm] = useState(EMPTY_FEED_TYPE)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const lock = useRef(false)
  const set = (field, value) => { setForm((f) => ({ ...f, [field]: value })); setError('') }
  const repeat = sameSource(form.name, existing.map((f) => f.name))

  const save = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (lock.current) return
    const problem = feedTypeProblem(form, existing)
    if (problem) { if (!repeat) setError(problem); return }   // a repeat is already named under the box
    lock.current = true
    setIsSaving(true)
    try {
      const { data } = await api.post('/fisheries/feed-types/', feedTypePayload(form))
      showToast(`Feed type "${data.name}" added. It is also in Fisheries Settings > Feed Types.`, 'success')
      onSaved(data)
    } catch (err) {
      setError(refusalMessage(err?.response?.data, 'Failed to save the feed type. Please try again.'))
    } finally {
      lock.current = false
      setIsSaving(false)
    }
  }

  return (
    <ModalShell
      title="Add Feed Type"
      subtitle="It is saved to Fisheries Settings > Feed Types and selected in this Feeding Log."
      icon={Wheat}
      onClose={() => { if (!isSaving) onClose() }}
      maxWidth="max-w-xl"
      footer={(
        <>
          <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-feed-type-form" isLoading={isSaving} disabled={isSaving}>Save Feed Type</Button>
        </>
      )}
    >
      <form id="add-feed-type-form" onSubmit={save} className="space-y-3" noValidate>
        <FormSection title="Feed Type">
          <FormRows label="Feed type">
            <FormRow>
              <FormCell label="Feed Type Name" required wide error={repeat ? `A feed type named '${repeat}' already exists. Pick it from the list.` : ''}>
                <input className={baseInputClasses} value={form.name} maxLength={100} autoFocus aria-label="Feed Type Name" placeholder="e.g. Breeder Feed"
                  onChange={(e) => set('name', e.target.value)} />
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Growth Stage" wide hint={<Hint>The growth stage the feed is recommended for. Any stage means it suits all of them.</Hint>}>
                <select className={`${baseInputClasses} md:max-w-[16rem]`} value={form.growth_stage} aria-label="Growth Stage" onChange={(e) => set('growth_stage', e.target.value)}>
                  <option value="">Any stage</option>
                  {GROWTH_STAGE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        <FormSection title="Feeding Stage">
          <FormRows label="Feeding stage">
            <FormRow>
              <FormCell label="Feeding Order" hint={<Hint>1 is used first, then 2, and so on. No two feeds share a number.</Hint>}>
                <input className={baseInputClasses} type="number" min="1" max="32000" step="1" inputMode="numeric" value={form.stage_order} aria-label="Feeding Order"
                  placeholder="e.g. 5" onChange={(e) => set('stage_order', e.target.value.replace(/[^0-9]/g, ''))} />
              </FormCell>
              <FormCell label="Duration (Days)" hint={<Hint>How many days a cycle is fed this feed, counted from the end of the stage before it.</Hint>}>
                <input className={baseInputClasses} type="number" min="1" max="3650" step="1" inputMode="numeric" value={form.duration_days} aria-label="Duration (Days)"
                  placeholder="e.g. 45" onChange={(e) => set('duration_days', e.target.value.replace(/[^0-9]/g, ''))} />
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Any age" wide>
                <p className="py-2 text-xs text-[#7A8E7A]">Leave the Feeding Order and the Duration both blank for a feed that can be used at any age. It is then never completed.</p>
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>
        <Notice>{error}</Notice>
      </form>
    </ModalShell>
  )
}
