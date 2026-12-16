import { useState } from 'react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import DecimalInput from '../../components/UI/DecimalInput.jsx'
import { useToast } from '../../context/ToastContext.jsx'

// A cycle started before the average fingerling weight was asked has no feed limit until it is known (the limit follows the growth from that weight; nothing is
// assumed for it). This adds it to the cycle: it only ever fills an empty value, and no record is changed. A Sampled Weight typed in the feeding does the same for that day.
export default function MissingFingerlingWeight({ cycleId, onSaved }) {
  const { showToast } = useToast()
  const [weight, setWeight] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async () => {
    if (!(parseFloat(weight) >= 0.01)) { showToast('Enter the average fingerling weight in grams (at least 0.01).', 'error'); return }
    setSaving(true)
    try {
      await api.patch(`/monitoring/aquaculture-cycles/${cycleId}/`, { avg_fingerling_weight_g: parseFloat(weight) })
      showToast('Average fingerling weight saved. The feed limit now follows it.', 'success')
      setWeight('')
      onSaved?.()
    } catch (err) {
      const detail = err?.response?.data?.avg_fingerling_weight_g
      showToast(Array.isArray(detail) ? detail.join(' ') : 'Failed to save the fingerling weight.', 'error')
    } finally { setSaving(false) }
  }
  return (
    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3" data-testid="missing-fingerling-weight">
      <p className="text-[13px] text-amber-900">
        This cycle has no average fingerling weight, so no feed limit can be worked out yet and none is applied. Enter the weight of one fingerling when it was stocked (g),
        or a Sampled Weight with the feeding, and the limit follows.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <DecimalInput decimals={2} className={`${baseInputClasses} max-w-[10rem]`} aria-label="Average fingerling weight (g)" placeholder="g per fingerling"
          value={weight} onChange={setWeight} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save() } }} />
        <Button type="button" size="sm" variant="secondary" isLoading={saving} onClick={save}>Save fingerling weight</Button>
      </div>
    </div>
  )
}
