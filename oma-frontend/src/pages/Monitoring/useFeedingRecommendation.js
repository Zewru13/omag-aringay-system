import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'

// The Feeding Log's recommendation for one cycle and day, read from the server (monitoring/guidance.py). It is read again when the date changes or after a
// feeding is saved (`version`), and only while the form is open (`enabled`).
export function useFeedingRecommendation(cycleId, date, version = 0, enabled = true) {
  const [state, setState] = useState({ key: null, rec: null, failed: false })
  const key = `${cycleId}|${date}|${version}`
  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      api.get(`/monitoring/aquaculture-cycles/${cycleId}/feeding-recommendation/`, { params: { date } })
        .then((r) => { if (!cancelled) setState({ key, rec: r.data, failed: false }) })
        .catch(() => { if (!cancelled) setState({ key, rec: null, failed: true }) })
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled])
  return { rec: state.key === key ? state.rec : null, loading: state.key !== key, failed: state.key === key && state.failed }
}
