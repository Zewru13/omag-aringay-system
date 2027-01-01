import { ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useAccountAuth } from '../../context/AuthContext.jsx'
import { accountKind, accountNav } from '../../pages/Account/accountNav.js'
import { backTarget, needsBack } from '../../utils/backTarget.js'
import { cameByLink, historyStep } from '../../utils/pageMemory.js'

// The round arrow at the top of a page on a phone (the two phone layouts draw it): back to the page you came from. Only where it is needed, see
// needsBack in utils/backTarget.js.
export default function BackButton() {
  const navigate = useNavigate()
  const arriving = useNavigationType()
  const { pathname, search, state } = useLocation()
  const kind = accountKind(useAccountAuth())
  const step = historyStep()
  if (!needsBack({ pathname, linked: cameByLink({ step, arriving, state }) })) return null

  const goBack = () => {
    const target = backTarget({ step: historyStep(), pathname, search, nav: kind ? accountNav(kind) : null })
    if (target === -1) navigate(-1)
    else navigate(target, { replace: true })
  }

  return (
    <button type="button" onClick={goBack} aria-label="Go back"
      className="press-scale relative mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-text-primary transition-colors after:absolute after:-inset-1 after:content-[''] hover:bg-surface-2 active:bg-surface-2">
      <ArrowLeft size={18} aria-hidden="true" />
    </button>
  )
}
