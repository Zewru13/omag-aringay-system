import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'

// The crop catalog, seed sources and varieties the rows choose from.
// A crop or variety added from a form ("+ Add") joins every list on screen at once.
const listeners = new Set()
const announce = (kind, entry) => listeners.forEach((listener) => listener(kind, entry))
export const announceCropType = (entry) => announce('cropType', entry)
export const announceVariety = (entry) => announce('variety', entry)

export function useCropFormLookups() {
  const [cropTypes, setCropTypes] = useState([])
  const [seedSources, setSeedSources] = useState([])
  const [varieties, setVarieties] = useState([])
  useEffect(() => {
    const list = (r) => (Array.isArray(r.data) ? r.data : (r.data.results || []))
    api.get('/production/crop-types/').then(r => setCropTypes(list(r).filter(ct => ct.is_active !== false)))
    api.get('/production/seed-sources/').then(r => setSeedSources(list(r)))
    api.get('/production/varieties/').then(r => setVarieties(list(r)))
  }, [])
  useEffect(() => {
    const join = (kind, entry) => (kind === 'cropType' ? setCropTypes : setVarieties)((rows) => [...rows.filter((r) => r.id !== entry.id), entry])
    listeners.add(join)
    return () => { listeners.delete(join) }
  }, [])
  return { cropTypes, seedSources, varieties }
}
