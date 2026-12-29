import { useState } from 'react'
import { Waves } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import Button from '../../components/UI/Button.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import DecimalInput from '../../components/UI/DecimalInput.jsx'
import BARANGAYS from '../../constants/barangays.js'
import PcicInsuranceField from '../../components/UI/PcicInsuranceField.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { pcicError, pcicPayload, pcicStateFrom, uploadPcicForm } from '../../utils/pcic.js'
import useConfirm from '../../components/UI/useConfirm.jsx'
import { summaryLines } from '../../utils/confirmGate.js'

// Must match fisheries.models.WATER_SOURCE_CHOICES on the backend exactly.
const WATER_SOURCE_OPTIONS = ['River', 'Spring', 'Rain-fed', 'Deep Well', 'Other']

// Add / Edit Pond: one window for both, so the edit form is the add form filled in (name, barangay, area, water source, PCIC), laid out
// as a table form. is_active is toggled from the Ponds table row action, not here.
function PondModal({ fisherfolkId, pond, onClose, onSuccess }) {
  const [confirm, confirmDialog] = useConfirm()
  const isEdit = Boolean(pond)
  // What is typed is a draft (one per pond being edited, one for a new pond): still here when the window is opened again.
  const draft = useDraftForm(`pond:${fisherfolkId}:${pond?.id ?? 'new'}`)
  const [form, setForm] = useDraftField(draft, 'form', () => ({
    name: pond?.name || '',
    barangay: pond?.barangay || '',
    area_hectares: pond?.area_hectares != null ? String(pond.area_hectares) : '',
    water_source: pond?.water_source || '',
  }))
  const { showToast } = useToast()
  const [pcic, setPcic] = useState(() => pcicStateFrom(pond))
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const pcicProblem = pcicError(pcic)
    if (pcicProblem) { setError(pcicProblem); return }
    if (!(await confirm({
      title: isEdit ? 'Save the changes to this pond?' : 'Add this pond?',
      lines: summaryLines([['Name', form.name], ['Barangay', form.barangay], ['Area (ha)', form.area_hectares]]),
    }))) return
    setIsSubmitting(true)
    const payload = {
      name: form.name,
      barangay: form.barangay,
      area_hectares: form.area_hectares !== '' ? parseFloat(form.area_hectares) : null,
      water_source: form.water_source,
      ...pcicPayload(pcic),
    }
    try {
      const { data: saved } = isEdit
        ? await api.patch(`/fisheries/ponds/${pond.id}/`, payload)
        : await api.post(`/fisheries/fisherfolk/${fisherfolkId}/ponds/`, payload)
      try {
        await uploadPcicForm(api, 'pond', saved.id, pcic)
      } catch {
        showToast('The pond was saved, but the PCIC form photo could not be uploaded. Edit the pond to try again.', 'error')
      }
      draft.clear()
      onSuccess()
      onClose()
    } catch (err) {
      const data = err?.response?.data
      if (data && typeof data === 'object') {
        const msgs = Object.entries(data).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v[0] : v}`)
        setError(msgs.join(' · ') || 'Failed to save pond.')
      } else {
        setError('Failed to save pond.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ModalShell
      title={isEdit ? 'Edit Pond' : 'Add Pond'}
      subtitle={isEdit ? 'Update this pond\'s details.' : 'One pond or cage of this fisherfolk.'}
      icon={Waves}
      onClose={onClose}
      maxWidth="max-w-3xl"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="pond-form" isLoading={isSubmitting}>{isEdit ? 'Save Changes' : 'Add Pond'}</Button>
        </>
      }
    >
      <form id="pond-form" onSubmit={handleSubmit} className="space-y-3">
        <DraftBanner draft={draft} />
        <FormSection title="Pond Details">
          <FormRows label="Pond details">
            <FormRow>
              <FormCell label="Pond Name" hint={!isEdit && <p className="mt-1 text-[11.5px] text-[#7A8E7A]">Leave it blank to number it automatically (for example Pond 2).</p>}>
                <input
                  type="text"
                  className={baseInputClasses}
                  placeholder={isEdit ? pond.name : 'Auto-numbered if left blank'}
                  value={form.name}
                  aria-label="Pond Name"
                  onChange={(e) => set('name', e.target.value)}
                />
              </FormCell>
              <FormCell label="Barangay">
                <select className={baseInputClasses} value={form.barangay} aria-label="Barangay" onChange={(e) => set('barangay', e.target.value)}>
                  <option value="">Select barangay...</option>
                  {BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="Area (ha)">
                <DecimalInput
                  decimals={4}
                  className={baseInputClasses}
                  placeholder="0.0000"
                  value={form.area_hectares}
                  aria-label="Area (ha)"
                  onChange={(v) => set('area_hectares', v)}
                />
              </FormCell>
              <FormCell label="Water Source">
                <select className={baseInputClasses} value={form.water_source} aria-label="Water Source" onChange={(e) => set('water_source', e.target.value)}>
                  <option value="">Select…</option>
                  {WATER_SOURCE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </FormCell>
            </FormRow>
            <FormRow>
              <FormCell label="PCIC Insured" wide>
                <PcicInsuranceField compact value={pcic} onChange={setPcic} subject="pond" />
              </FormCell>
            </FormRow>
          </FormRows>
        </FormSection>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700">{error}</p>
        )}

      </form>
      {confirmDialog}
    </ModalShell>
  )
}

export default PondModal
