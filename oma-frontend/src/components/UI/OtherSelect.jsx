import { useState } from 'react'
import AddNameModal from '../AddOptions/AddNameModal.jsx'
import { baseInputClasses } from './FormField.jsx'
import useRememberedChoices from '../../hooks/useRememberedChoices.js'
import { ADD_NEW, addLabelOf } from '../../utils/addOptions.js'
import { OTHER, addedChoices, namedState } from '../../utils/rememberedChoices.js'

// A plain dropdown ending in "+ Add <thing>". Same contract as ComboboxWithOther: `value` is one of the options, or "Other" with the name in
// `otherValue`, which is then shown as the chosen name. With a `kind` (a list of core.RememberedChoice) the names staff added are offered too, and
// a new one joins that list.
//   options        names, or { value, label }; "Other" in it is ignored
//   placeholder    the first row; disabledPlaceholder makes it unselectable once something is chosen
export default function OtherSelect({
  options, value, otherValue = '', onChange, onOtherChange, thing, kind = null, ariaLabel, placeholder = 'Select…',
  required = false, disabledPlaceholder = false, className = baseInputClasses,
}) {
  const remembered = useRememberedChoices(kind)
  const [adding, setAdding] = useState(false)
  const base = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)).filter((o) => o.value !== OTHER)
  const { selected, choices } = namedState(addedChoices(base, remembered), value, otherValue)

  const change = (next) => {
    if (next === ADD_NEW) { setAdding(true); return }
    const choice = choices.find((c) => c.value === next)
    if (choice?.added) {
      onChange(OTHER)
      onOtherChange?.(choice.value)
    } else {
      onChange(next)
    }
  }
  const takeName = (name) => {
    const listed = base.find((c) => c.value.toLowerCase() === name.toLowerCase())
    if (listed) { onChange(listed.value); return }
    onChange(OTHER)
    onOtherChange?.(name)
  }

  return (
    <>
      <select className={className} required={required} value={selected} aria-label={ariaLabel} onChange={(e) => change(e.target.value)}>
        <option value="" disabled={disabledPlaceholder}>{placeholder}</option>
        {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        <option value={ADD_NEW}>{addLabelOf(thing)}</option>
      </select>
      {adding && <AddNameModal thing={thing} listKey={kind} existing={choices.map((c) => c.label)} onClose={() => setAdding(false)} onSaved={takeName} />}
    </>
  )
}
