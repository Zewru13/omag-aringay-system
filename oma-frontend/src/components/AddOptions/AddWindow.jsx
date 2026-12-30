import { useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext.jsx'
import { refusalMessage } from '../../pages/Monitoring/cycleAddOptions.js'
import Button from '../UI/Button.jsx'
import ModalShell from '../UI/ModalShell.jsx'

// The shell of every "+ Add ..." window. It is its own form, drawn over the one it came from: saving here never submits that one or clears it.
// `check()` gives the problem ('' when none); `save()` gives the message to show, or '' for none.
export default function AddWindow({ title, subtitle, icon, formId, saveLabel, onClose, check, save, children }) {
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
      const message = await save()
      if (message) showToast(message, 'success')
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
