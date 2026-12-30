import { useEffect, useState } from 'react'
import api from '../api/axiosInstance.js'

const listeners = new Set()

// A name just added with "+ Add": every open dropdown of that list offers it at once.
export const announceAddedName = (kind, name) => listeners.forEach((listener) => listener(kind, name))
export const onAddedName = (listener) => { listeners.add(listener) }

// The names staff have added to one dropdown (a kind of core.RememberedChoice, e.g. farm_type or land_status).
// While it loads, or if it cannot be reached, the dropdown shows its built-in names only.
// With no kind there is nothing to ask (a dropdown whose list comes from somewhere else).
export default function useRememberedChoices(kind) {
  const [names, setNames] = useState([])
  useEffect(() => {
    if (!kind) return undefined
    let alive = true
    const added = (list, name) => { if (list === kind) setNames((now) => (now.includes(name) ? now : [...now, name])) }
    listeners.add(added)
    api.get(`/remembered-choices/${kind}/`)
      .then((r) => { if (alive && Array.isArray(r.data)) setNames(r.data.map((x) => x.name)) })
      .catch(() => {})
    return () => { alive = false; listeners.delete(added) }
  }, [kind])
  return names
}
