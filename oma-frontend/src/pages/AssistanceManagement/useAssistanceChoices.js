import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import { onAddedName } from '../../hooks/useRememberedChoices.js'

// The dropdown lists of the assistance forms of one domain ('crop' or 'fisheries'): seed, fertilizer, equipment, unit (crop) and feed,
// fingerling, gear, equipment, unit (fisheries), from GET /interventions/assistance-choices/. Loaded once per domain per visit and shared;
// `null` while it loads (or if it cannot be loaded: a form then offers only what a record already has).
// refreshAssistanceChoices() loads them again for every form on screen: used after a distribution is saved, because names typed under
// Other were added to the lists.
const cache = {}
const pending = {}
const listeners = new Set()

export const resetAssistanceChoices = () => { Object.keys(cache).forEach((k) => delete cache[k]); Object.keys(pending).forEach((k) => delete pending[k]) }
export const refreshAssistanceChoices = () => { resetAssistanceChoices(); listeners.forEach((listener) => listener()) }

onAddedName((list) => { if (list === 'crop_fertilizer') refreshAssistanceChoices() })

export default function useAssistanceChoices(domain) {
  const [choices, setChoices] = useState(cache[domain] || null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const again = () => setVersion((v) => v + 1)
    listeners.add(again)
    return () => { listeners.delete(again) }
  }, [])
  useEffect(() => {
    if (cache[domain]) { setChoices(cache[domain]); return undefined }   // eslint-disable-line react-hooks/set-state-in-effect
    let alive = true
    pending[domain] = pending[domain] || api.get('/interventions/assistance-choices/', { params: { domain } })
      .then((r) => { cache[domain] = r.data; return cache[domain] })
      .catch(() => { delete pending[domain]; return null })
    pending[domain].then((data) => { if (alive && data) setChoices(data) })
    return () => { alive = false }
  }, [domain, version])
  return choices
}
