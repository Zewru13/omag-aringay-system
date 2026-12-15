import { AlertTriangle } from 'lucide-react'

// Compact, icon-only — deliberately no text, so it costs almost no table width. Renders nothing when no disaster is on record.
// Shared between Crop Monitoring and Fisheries Monitoring.
function DisasterIndicator({ disastersCount }) {
  if (!(disastersCount > 0)) return null
  const label = `${disastersCount} disaster${disastersCount > 1 ? 's' : ''} recorded`
  return (
    <span title={label} aria-label={label} className="inline-flex flex-shrink-0">
      <AlertTriangle className="w-4 h-4 text-rose-600" aria-hidden="true" />
    </span>
  )
}

export default DisasterIndicator
