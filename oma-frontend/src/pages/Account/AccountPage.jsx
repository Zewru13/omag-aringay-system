import { Link, useLocation } from 'react-router-dom'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { workspacePath } from './memberRecords.js'

// A page of a farmer, fisherfolk or organization account: the shared layout, then a heading and one helper line (on a computer; a phone keeps them for screen readers only), and the
// page's main button (at the right on a computer, full-width at the top on a phone). Every account page starts the same way.
// `banner` takes the place of the heading (an organization's Home). Inside a member's screens a cooperative also sees whom it is working for, and the way back.
export default function AccountPage({ title, helper, action, banner, children }) {
  const { actingFor } = useAuth()
  const { pathname } = useLocation()
  return (
    <PageLayout>
      <div className="mx-auto w-full max-w-[1100px]">
        {actingFor && <ActingBar member={actingFor} pathname={pathname} />}
        {banner || <header className={`flex flex-col gap-3 md:mb-4 md:flex-row md:items-start md:justify-between ${action ? 'max-md:mb-4' : ''}`}>
          <div className="min-w-0 max-md:sr-only">
            <h1 className="break-words text-[20px] font-bold leading-tight text-text-primary">{title}</h1>
            {helper && <p className="mt-1 text-[13px] leading-snug text-text-secondary">{helper}</p>}
          </div>
          {action && <div className="shrink-0 max-md:[&>*]:w-full">{action}</div>}
        </header>}
        {children}
      </div>
    </PageLayout>
  )
}

function ActingBar({ member, pathname }) {
  const views = [
    { to: workspacePath(member.id), label: member.kind === 'FISHERFOLK' ? 'Ponds and cages' : 'Crops' },
    { to: workspacePath(member.id, { disasters: true }), label: 'Disasters' },
  ]
  return (
    <nav aria-label="Working for a member" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[var(--radius-md)] border border-amber-300 bg-amber-50 px-4 py-2 text-[13px] text-amber-900">
      <span className="min-w-0 basis-full break-words pt-1 md:basis-auto md:pt-0">Working for <strong>{member.name}</strong></span>
      {views.map((view) => (
        <Link key={view.to} to={view.to} aria-current={pathname === view.to ? 'page' : undefined}
          className={`flex min-h-[36px] items-center ${pathname === view.to ? 'font-semibold underline underline-offset-4' : ''}`}>{view.label}</Link>
      ))}
      <Link to="/member-records" className="ml-auto flex min-h-[36px] items-center font-medium">All members</Link>
    </nav>
  )
}
