import { useState } from 'react'
import StatusPill from '../../components/UI/StatusPill.jsx'
import { statusTone } from '../../utils/statusTones.js'
import CropForcedHarvestDetails from './CropForcedHarvestDetails.jsx'
import { cropDisplayStatus } from './monitoringGroups.js'

// A crop's one status pill, the same words and colours as a pond's. "Forced Harvested" is a button (as on Aquaculture Monitoring)
// that opens the saved details of the forced harvest; hovering it says why.
export default function CropStatus({ record }) {
  const [open, setOpen] = useState(false)
  const label = cropDisplayStatus(record)
  const forced = label === 'Forced Harvested' ? record.forced_harvest : null
  // The words stay on one line in a narrow table column.
  const pill = <span className="whitespace-nowrap"><StatusPill tone={statusTone(label)}>{label}</StatusPill></span>
  if (!forced?.id) return pill
  return (
    // The wrapper stops the click from reaching a table row that would open or collapse.
    <span onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        data-testid="forced-harvested-status"
        title={`${forced.text || `Forced harvest: ${forced.label}`}. View details`}
        aria-label="Forced Harvested, view details"
        onClick={() => setOpen(true)}
        className="cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
      >
        {pill}
      </button>
      {open && <CropForcedHarvestDetails harvestId={forced.id} onClose={() => setOpen(false)} />}
    </span>
  )
}
