import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ClipboardCheck } from 'lucide-react'
import ConfirmDialog from './ConfirmDialog.jsx'
import { createConfirmGate } from '../../utils/confirmGate.js'

// The question asked before something is saved. Returns [confirm, confirmDialog]: render `confirmDialog`, then in the save handler
// `if (!(await confirm({ title, message, lines, confirmLabel, danger }))) return`.
export default function useConfirm() {
  const [request, setRequest] = useState(null)
  const [gate] = useState(() => createConfirmGate(setRequest))
  // Drawn on the page itself, over any open window; its clicks must not reach the window behind (a click outside one closes it).
  const dialog = request && createPortal(
    <div onClick={(e) => e.stopPropagation()}>
      <ConfirmDialog
        variant={request.danger ? 'danger' : 'primary'} title={request.title} message={request.message} summary={request.lines}
        confirmLabel={request.confirmLabel || 'Save'} onCancel={() => gate.answer(false)} onConfirm={() => gate.answer(true)}
        {...(request.danger ? {} : { icon: ClipboardCheck, iconBg: '#E8F3EC', iconColor: '#1B4D2E' })}
      />
    </div>,
    document.body,
  )
  return [gate.ask, dialog]
}
