import { CheckCircle2 } from 'lucide-react'
import Button from '../UI/Button.jsx'
import ModalShell from '../UI/ModalShell.jsx'
import HarvestReportButtons from './HarvestReportButtons.jsx'

// What a harvest window shows once the harvest is saved: what was recorded, then Download report, Print report and Close.
export default function HarvestSavedWindow({ title = 'Harvest Recorded', subtitle, kind, ids, onClose, children }) {
  return (
    <ModalShell
      title={title}
      subtitle={subtitle}
      icon={CheckCircle2}
      iconBg="bg-emerald-100"
      iconColor="text-emerald-600"
      onClose={onClose}
      maxWidth="max-w-lg"
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          <HarvestReportButtons kind={kind} ids={ids} />
        </>
      )}
    >
      <div className="space-y-3 text-sm text-slate-700" data-testid="harvest-saved">{children}</div>
    </ModalShell>
  )
}
