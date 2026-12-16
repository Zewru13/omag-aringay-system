import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import { stockingCheckBody } from './aquacultureGuidance.js'

// The stocking check of Start Production Cycle for the ponds or cages typed so far, read from the server (monitoring/guidance.py) a moment after the typing stops.
// `data` is the answer for exactly what is typed. `limits` is the last answer for the same species, system and sizes: the most fingerlings a row may hold does not depend on
// the count, so the typing keeps being held to it while the next answer is on its way.
export function useStockingCheck({ species, system, weight, rows }) {
  const body = stockingCheckBody({ species, system, weight, rows })
  const key = JSON.stringify(body)
  const limitKey = JSON.stringify(body && { ...body, units: body.units.map(({ fingerlings, ...size }) => size) })     // eslint-disable-line no-unused-vars
  const [state, setState] = useState({ key: null, limitKey: null, data: null, failed: false })
  useEffect(() => {
    if (!body) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      api.post('/monitoring/aquaculture-cycles/stocking-check/', body)
        .then((r) => { if (!cancelled) setState({ key, limitKey, data: r.data, failed: false }) })
        .catch(() => { if (!cancelled) setState({ key, limitKey, data: null, failed: true }) })
    }, 400)
    return () => { cancelled = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return {
    idle: !body,
    pending: Boolean(body) && state.key !== key,
    failed: Boolean(body) && state.key === key && state.failed,
    data: body && state.key === key ? state.data : null,
    limits: body && state.limitKey === limitKey ? state.data : null,
  }
}
