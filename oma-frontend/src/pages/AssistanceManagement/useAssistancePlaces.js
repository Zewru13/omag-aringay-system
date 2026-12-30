import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import { onAddedName } from '../../hooks/useRememberedChoices.js'

// The managed list of distribution places ([{ id, name }]), loaded once per visit and shared by every distribution form. `null` while it loads
// (or if it cannot be loaded: the form then offers only Other). refreshAssistancePlaces() loads it again for every form on screen: used after a
// distribution is saved (a place typed under Other joined the list) and after the list is changed in Assistance Settings.
let cached = null
let pending = null
const listeners = new Set()

export const resetAssistancePlaces = () => { cached = null; pending = null }
export const refreshAssistancePlaces = () => { resetAssistancePlaces(); listeners.forEach((listener) => listener()) }

onAddedName((list) => { if (list === 'distribution_place') refreshAssistancePlaces() })

export default function useAssistancePlaces() {
  const [places, setPlaces] = useState(cached)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const again = () => setVersion((v) => v + 1)
    listeners.add(again)
    return () => { listeners.delete(again) }
  }, [])
  useEffect(() => {
    if (cached) { setPlaces(cached); return undefined }   // eslint-disable-line react-hooks/set-state-in-effect
    let alive = true
    pending = pending || api.get('/interventions/places/').then((r) => {
      cached = Array.isArray(r.data) ? r.data : (r.data?.results || [])
      return cached
    }).catch(() => { pending = null; return null })
    pending.then((list) => { if (alive && list) setPlaces(list) })
    return () => { alive = false }
  }, [version])
  return places
}
