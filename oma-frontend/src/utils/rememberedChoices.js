// Dropdowns whose "Other" is remembered (backend: core/remembered_choices.py): the built-in names plus the ones staff have added.
// No screen and no network.

export const OTHER = 'Other'

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase()

// The built-in names, then the added ones that are not among them; "Other" (when the list has it) stays last.
export function withAdded(builtIn, added) {
  const names = builtIn.filter((n) => n !== OTHER)
  for (const name of added || []) if (!names.some((n) => same(n, name))) names.push(name)
  return builtIn.includes(OTHER) ? [...names, OTHER] : names
}

// A dropdown's choices followed by the remembered names that are not among them (compared without regard to capitals or spacing), each marked
// `added` so the dropdown knows to send "Other" with that name. choices: [{ value, label }].
export function addedChoices(choices, added) {
  const out = [...choices]
  for (const name of added || []) {
    if (!out.some((c) => same(c.value, name) || same(c.label, name))) out.push({ value: name, label: name, added: true })
  }
  return out
}

// The server stores a fixed list of disaster types, so an added name is sent as Other with that name.
export function disasterFields(type, other, builtIn) {
  if (type === OTHER) return { disaster_type: OTHER, disaster_type_other_specify: String(other || '').trim() }
  if (!type || builtIn.includes(type)) return { disaster_type: type, disaster_type_other_specify: '' }
  return { disaster_type: OTHER, disaster_type_other_specify: type }
}

// A box whose stored value is one of the choices, or "Other" with the name in `otherValue`: the choices to list (the name always among them)
// and which one is selected. choices: [{ value, label, added? }], as addedChoices makes them.
export function namedState(choices, value, otherValue) {
  const list = choices.filter((c) => c.value !== OTHER)
  const name = String(otherValue || '').trim()
  if (value !== OTHER) return { selected: value || '', choices: list }
  if (!name) return { selected: '', choices: list }
  const known = list.find((c) => c.added && same(c.value, name))
  return known ? { selected: known.value, choices: list } : { selected: name, choices: [...list, { value: name, label: name, added: true }] }
}

// What a select shows for a stored name: the value, added to the choices if it is not one of them (a saved name that was since renamed or
// deleted stays selectable). options: [{ value, label }].
export function pickerState(value, options) {
  if (!value || options.some((o) => o.value === value)) return { selected: value || '', options }
  return { selected: value, options: [...options, { value, label: value }] }
}
