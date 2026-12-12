import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { ActingAsMember } from '../../context/AuthContext.jsx'
import AccountPage from './AccountPage.jsx'
import { EmptyNote, LoadFailed, LoadingRows } from './ListStates.jsx'

// A cooperative inside one member's screens: the member's own Crops or Cycles and Disasters pages, working on that member's records. The
// requests say which member from this page's address (api/actingMember.js); the server checks it each time.

const MyCropsPage = lazy(() => import('./MyCropsPage.jsx'))
const MyCyclesPage = lazy(() => import('./MyCyclesPage.jsx'))
const MyDisastersPage = lazy(() => import('./MyDisastersPage.jsx'))
const MyFisheriesDisastersPage = lazy(() => import('./MyFisheriesDisastersPage.jsx'))

const PAGES = { FARMER: { records: MyCropsPage, disasters: MyDisastersPage }, FISHERFOLK: { records: MyCyclesPage, disasters: MyFisheriesDisastersPage } }

export default function MemberWorkspace({ view = 'records' }) {
  const { memberId } = useParams()
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState(0)
  const [found, setFound] = useState({ id: null, state: 'loading', member: null })

  useEffect(() => {
    let cancelled = false
    api.get('/organizations/member-records/')
      .then(({ data }) => {
        if (cancelled) return
        const member = data.members.find((m) => String(m.id) === memberId)
        setFound({ id: memberId, state: member ? 'ready' : 'gone', member: member ? { id: member.id, name: member.name, kind: data.kind } : null })
      })
      .catch(() => { if (!cancelled) setFound({ id: memberId, state: 'failed', member: null }) })
    return () => { cancelled = true }
  }, [memberId, attempt])

  const state = found.id === memberId ? found.state : 'loading'
  if (state !== 'ready') {
    return (
      <AccountPage title="Member records">
        {state === 'loading' && <LoadingRows />}
        {state === 'failed' && <LoadFailed what="this member" onRetry={() => { setFound({ id: null, state: 'loading', member: null }); setAttempt((v) => v + 1) }} />}
        {state === 'gone' && (
          <EmptyNote title="Not a current member" hint="Only your current members' records can be opened.">
            <Button onClick={() => navigate('/member-records')}>All members</Button>
          </EmptyNote>
        )}
      </AccountPage>
    )
  }

  const Page = PAGES[found.member.kind][view]
  return (
    <ActingAsMember member={found.member}>
      {/* its own boundary: loading the page's code must not blank the whole app */}
      <Suspense fallback={<div className="p-6"><LoadingRows /></div>}>
        <Page key={`${found.member.id}-${view}`} />
      </Suspense>
    </ActingAsMember>
  )
}
