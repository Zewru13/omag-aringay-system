import { useEffect, useState } from 'react'

// Loads something again whenever `key` changes and ignores an answer that arrives after a newer question. `key` is null while there is nothing to
// load. The last good answer stays in `data` while the next one is on its way.
export default function useLoaded(key, load) {
  const [got, setGot] = useState({ key: null, data: null, failed: false })
  useEffect(() => {
    if (key === null) return undefined
    let cancelled = false
    load()
      .then((data) => { if (!cancelled) setGot({ key, data, failed: false }) })
      .catch(() => { if (!cancelled) setGot((before) => ({ key, data: before.data, failed: true })) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return { data: got.data, state: got.key !== key ? 'loading' : got.failed ? 'failed' : 'ready' }
}
