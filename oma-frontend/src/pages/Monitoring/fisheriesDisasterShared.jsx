import { useState } from 'react'
import AddNameModal from '../../components/AddOptions/AddNameModal.jsx'
import PhotoListField from '../../components/UI/PhotoListField.jsx'
import useRememberedChoices from '../../hooks/useRememberedChoices.js'
import { MAX_DAMAGE_PHOTOS, withAddedEquipment } from './fisheriesDisasterConstants.js'

// Shared by the fisherfolk disaster forms (Log Disaster, and Report Disaster on a stock): the Photo
// Documentation of Damage field with its live camera, and the Equipment Damaged checklist. Constants and
// helpers live in fisheriesDisasterConstants.js; the photo list state in useDamagePhotos.js.

// Photo Documentation of Damage (fisheries wording) on the shared photo list field (components/UI/PhotoListField.jsx).
export function DamagePhotosField(props) {
  return (
    <PhotoListField
      testId="damage-photos"
      title="Photo Documentation of Damage"
      hint={`Optional — up to ${MAX_DAMAGE_PHOTOS} photos. Add photos showing the damaged equipment, pond, cage, facility, or other affected aquaculture property.`}
      altPrefix="Damage photo"
      cameraSubtitle="Point the camera at the damage, then capture."
      {...props}
    />
  )
}

// Equipment Damaged checklist. `groups` = [{ label, options }]; a null label renders the options ungrouped.
// "+ Add equipment" ticks a name that is not listed; an Admin's or Focal Person's joins the list for the next report (kind disaster_equipment).
// An older draft that ticked Other shows the name typed there. `fill`: from lg up the list takes whatever height its (flex column) parent has,
// instead of a fixed maximum, so it can match a neighbouring column.
export function EquipmentChecklist({ groups: builtIn, selected, onToggle, otherValue, fill = false }) {
  const [adding, setAdding] = useState(false)
  const listed = withAddedEquipment(builtIn, useRememberedChoices('disaster_equipment'))
    .map((g) => ({ ...g, options: g.options.filter((o) => o !== 'Other') })).filter((g) => g.options.length > 0)
  const names = listed.flatMap((g) => g.options)
  const own = selected.filter((name) => name !== 'Other' && !names.includes(name))
  const groups = own.length > 0 ? [...listed, { label: 'Added here', options: own }] : listed
  const row = (option, label = option) => (
    <label key={option} className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={selected.includes(option)} onChange={() => onToggle(option)} />
      <span>{label}</span>
    </label>
  )
  return (
    <>
      <div className={`${groups.some(g => g.label) ? 'max-h-56' : 'max-h-44'} ${fill ? 'lg:max-h-none lg:min-h-0 lg:flex-1' : ''} overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 space-y-2`}>
        {groups.map((group, gi) => (
          <div key={group.label || `group-${gi}`} className="space-y-2">
            {group.label && (
              <p className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{group.label}</p>
            )}
            {group.options.map((option) => row(option))}
          </div>
        ))}
        {selected.includes('Other') && otherValue && row('Other', otherValue)}
        <button type="button" onClick={() => setAdding(true)} className="min-h-[36px] text-sm font-medium text-[#1B4D2E] hover:underline">+ Add equipment</button>
      </div>
      {adding && (
        <AddNameModal thing="equipment" listKey="disaster_equipment" existing={[...names, ...own]} onClose={() => setAdding(false)}
          onSaved={(name) => { if (!selected.includes(name)) onToggle(name) }} />
      )}
    </>
  )
}
