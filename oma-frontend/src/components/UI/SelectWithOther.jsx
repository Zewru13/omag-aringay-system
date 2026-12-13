import { useState } from 'react'
import { baseInputClasses } from './FormField.jsx'
import { OTHER, pickerState } from '../../utils/rememberedChoices.js'

// A dropdown ending in "Other", which opens a box under it to type the name. The value is the name itself, so it is stored as typed.
// options: names, or { value, label } where the two differ.
export default function SelectWithOther({ value, onChange, options, ariaLabel, id, placeholder = 'Select…', className = baseInputClasses, maxLength = 100 }) {
  const [typing, setTyping] = useState(false)
  const choices = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  const shown = pickerState(value, choices, typing)

  return (
    <>
      <select id={id} className={className} value={shown.selected} aria-label={ariaLabel}
        onChange={(e) => {
          const next = e.target.value
          setTyping(next === OTHER)
          onChange(next === OTHER ? '' : next)
        }}>
        <option value="">{placeholder}</option>
        {shown.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        <option value={OTHER}>{OTHER}</option>
      </select>
      {typing && (
        <input type="text" className={`${baseInputClasses} mt-2`} value={value} maxLength={maxLength} autoFocus
          placeholder="Type the name" aria-label={`${ariaLabel}: other name`} onChange={(e) => onChange(e.target.value)} />
      )}
    </>
  )
}
