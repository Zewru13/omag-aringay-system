import { useEffect, useState } from 'react'
import api from '../api/axiosInstance.js'

// The names staff have added under "Other" for one dropdown (a kind of core.RememberedChoice, e.g. farm_type or land_status).
// While it loads, or if it cannot be reached, the dropdown shows its built-in names only.
// With no kind there is nothing to ask (a dropdown that does not remember its Other).
export default function useRememberedChoices(kind) {
  const [names, setNames] = useState([])
  useEffect(() => {
    if (!kind) return undefined
    let alive = true
    api.get(`/remembered-choices/${kind}/`)
      .then((r) => { if (alive && Array.isArray(r.data)) setNames(r.data.map((x) => x.name)) })
      .catch(() => {})
    return () => { alive = false }
  }, [kind])
  return names
}
