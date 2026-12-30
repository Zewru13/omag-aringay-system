import { useState } from 'react'
import AddNameModal from '../AddOptions/AddNameModal.jsx'
import { baseInputClasses } from './FormField.jsx'
import { ADD_NEW, addLabelOf } from '../../utils/addOptions.js'
import { pickerState } from '../../utils/rememberedChoices.js'

// A dropdown ending in "+ Add <thing>" whose value is the name itself. `kind`: the list a new name joins (see AddNameModal).
// options: names, or { value, label } where the two differ.
export default function SelectWithOther({ value, onChange, options, thing, kind = null, ariaLabel, id, placeholder = 'Select…', className = baseInputClasses, ...rest }) {
  const [adding, setAdding] = useState(false)
  const choices = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  const shown = pickerState(value, choices)

  return (
    <>
      <select id={id} className={className} value={shown.selected} aria-label={ariaLabel} {...rest}
        onChange={(e) => (e.target.value === ADD_NEW ? setAdding(true) : onChange(e.target.value))}>
        <option value="">{placeholder}</option>
        {shown.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        <option value={ADD_NEW}>{addLabelOf(thing)}</option>
      </select>
      {adding && <AddNameModal thing={thing} listKey={kind} existing={shown.options.map((o) => o.label)} onClose={() => setAdding(false)} onSaved={onChange} />}
    </>
  )
}
