import { useMemo, useState } from 'react'
import { AlertTriangle, ChevronRight } from 'lucide-react'
import ModalShell from '../../components/UI/ModalShell.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { searchRows } from './accountSearch.js'

// The first step of a cooperative's disaster report: whose damage is it? One member per report, so the form and its photos are that
// member's. `members` is [{ id, name, count }] (null while loading); `noun` names what is counted ("crop", "stock").
export default function ChooseMemberWindow({ members, noun, emptyText, onChoose, onClose }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => searchRows(members || [], query, (m) => m.name), [members, query])
  return (
    <ModalShell title="Report a disaster" subtitle="Whose damage is it? Only members without an activated account are listed." icon={AlertTriangle}
      onClose={onClose} maxWidth="max-w-md">
      {members === null ? <p className="text-[14px] text-text-secondary">Loading…</p> : members.length === 0 ? (
        <p className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-[14px] leading-snug text-amber-900">{emptyText}</p>
      ) : (
        <div className="space-y-2">
          {members.length > 6 && (
            <input type="search" className={baseInputClasses} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search member" aria-label="Search member" />
          )}
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {shown.map((member) => (
              <li key={member.id}>
                <button type="button" onClick={() => onChoose(member)}
                  className="press-scale flex min-h-[56px] w-full items-center gap-3 rounded-[var(--radius-md)] border border-border-strong bg-surface px-4 py-2 text-left transition-colors hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-text-primary">{member.name}</span>
                    <span className="block text-[13px] text-text-secondary">{member.count} {noun}{member.count === 1 ? '' : 's'}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-text-secondary" aria-hidden="true" />
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-1 py-2 text-[14px] text-text-secondary">No member matches.</li>}
          </ul>
        </div>
      )}
    </ModalShell>
  )
}
