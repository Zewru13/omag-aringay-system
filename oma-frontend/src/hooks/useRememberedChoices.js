import { useEffect, useState } from 'react'
import api from '../api/axiosInstance.js'

// The names staff have added under "Other" for one dropdown (kind: farm_type | registration_agency | crop_disaster | fisheries_disaster).
// While it loads, or if it cannot be reached, the dropdown shows its built-in names only.
export default function useRememberedChoices(kind) {
  const [names, setNames] = useState([])
  useEffect(() => {
    let alive = true
    api.get(`/remembered-choices/${kind}/`)
      .then((r) => { if (alive && Array.isArray(r.data)) setNames(r.data.map((x) => x.name)) })
      .catch(() => {})
    return () => { alive = false }
  }, [kind])
  return names
}
