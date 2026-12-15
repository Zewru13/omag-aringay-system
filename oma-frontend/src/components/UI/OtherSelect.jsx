import { useState } from 'react'
import { baseInputClasses } from './FormField.jsx'
import useRememberedChoices from '../../hooks/useRememberedChoices.js'
import { OTHER, addedChoices } from '../../utils/rememberedChoices.js'

// A plain dropdown ending in "Other", with a box under it for the name typed there. Same contract as ComboboxWithOther: `value` is one of
// the options or "Other", `otherValue` the typed name. With a `kind` (a list of core.RememberedChoice) the names staff typed before are offered
// before "Other"; picking one sets value to "Other" and otherValue to that name, so the form saves it exactly as if it had been typed, and a
// record that holds such a name shows it selected.
//   options        names, or { value, label }; "Other" in it is ignored (the dropdown adds its own, last)
//   placeholder    the first row; disabledPlaceholder makes it unselectable once something is chosen
export default function OtherSelect({
  options, value, otherValue = '', onChange, onOtherChange, kind = null, ariaLabel, otherAriaLabel, placeholder = 'Select…',
  otherPlaceholder = 'Specify', required = false, disabledPlaceholder = false, maxLength = 150, className = baseInputClasses,
}) {
  const remembered = useRememberedChoices(kind)
  const [typing, setTyping] = useState(false)
  const base = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)).filter((o) => o.value !== OTHER)
  const choices = addedChoices(base, remembered)
  const picked = value === OTHER && !typing
    ? choices.find((c) => c.added && c.value.trim().toLowerCase() === String(otherValue || '').trim().toLowerCase())
    : undefined
  const shown = picked ? picked.value : value
  const showBox = value === OTHER && !picked

  const change = (next) => {
    const added = choices.find((c) => c.added && c.value === next)
    if (next === OTHER) {
      setTyping(true)
      onChange(OTHER)
    } else if (added) {
      setTyping(false)
      onChange(OTHER)
      onOtherChange?.(added.value)
    } else {
      setTyping(false)
      onChange(next)
    }
  }

  return (
    <>
      <select className={className} required={required} value={shown || ''} aria-label={ariaLabel} onChange={(e) => change(e.target.value)}>
        <option value="" disabled={disabledPlaceholder}>{placeholder}</option>
        {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        <option value={OTHER}>{OTHER}</option>
      </select>
      {showBox && (
        <input className={`${baseInputClasses} mt-2`} required={required} maxLength={maxLength} value={otherValue}
          aria-label={otherAriaLabel || (ariaLabel ? `Specify ${ariaLabel}` : undefined)} placeholder={otherPlaceholder}
          onChange={(e) => onOtherChange?.(e.target.value)} />
      )}
    </>
  )
}
