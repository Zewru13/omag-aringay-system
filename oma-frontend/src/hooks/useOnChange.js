import { useEffect, useRef } from 'react'

// Runs `then` when one of the values changes, but not when the page opens: a list goes back to page 1 for a new filter, and stays on the
// page it was on when you come back to it.
export default function useOnChange(values, then) {
  const now = JSON.stringify(values)
  const last = useRef(now)
  useEffect(() => {
    if (last.current === now) return
    last.current = now
    then()
  })
}
