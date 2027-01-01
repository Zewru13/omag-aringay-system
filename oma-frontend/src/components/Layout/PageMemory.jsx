import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { cameByLink, clearKept, historyStep, rememberArrival, scrollMove } from '../../utils/pageMemory.js'

const GIVE_UP_AFTER = 8000   // the live server can take a few seconds to send a list
const TOUCHES = ['wheel', 'touchstart', 'pointerdown', 'keydown']

// The scroll position of every page: a page you open starts at its top, and one you come back to is where you left it, once its list has loaded.
// It also notes how each page was opened, for the back button. Draws nothing. The filters and tabs are remembered by useKeptState.
export default function PageMemory() {
  const { key, pathname, search, state } = useLocation()
  const arriving = useNavigationType()
  const positions = useRef(new Map())
  const showing = useRef({ step: historyStep(), address: '', restoring: false })

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    const onScroll = () => {
      const { step, restoring } = showing.current
      if (!restoring && step === historyStep()) positions.current.set(step, window.scrollY)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const step = historyStep()
    const address = pathname + search
    const moved = showing.current.address !== address
    showing.current = { step, address, restoring: false }
    if (pathname === '/login') { clearKept(); positions.current.clear() }

    if (arriving === 'PUSH') rememberArrival(step, cameByLink({ step, arriving, state }))
    if (arriving !== 'POP') {
      if (arriving === 'PUSH' && moved) {
        window.scrollTo(0, 0)
        positions.current.set(step, 0)
      }
      return undefined
    }

    // Back: the list may still be loading, and the page is short until it has. Hold the place until then, and stop as soon as the person moves it.
    const target = positions.current.get(step) ?? 0
    if (target === 0) { window.scrollTo(0, 0); return undefined }
    const started = Date.now()
    let held = false
    let timer = 0
    showing.current.restoring = true
    const stop = () => {
      clearInterval(timer)
      TOUCHES.forEach((type) => window.removeEventListener(type, stop))
      showing.current.restoring = false
    }
    const settle = () => {
      const furthest = document.documentElement.scrollHeight - window.innerHeight
      const move = scrollMove({ now: window.scrollY, target, furthest, held })
      if (move === 'stop' || Date.now() - started >= GIVE_UP_AFTER) { stop(); return }
      if (move === 'go') window.scrollTo(0, target)
      held = furthest >= target
    }
    TOUCHES.forEach((type) => window.addEventListener(type, stop, { passive: true }))
    timer = setInterval(settle, 50)
    settle()
    return stop
  }, [key, pathname, search, state, arriving])

  return null
}
