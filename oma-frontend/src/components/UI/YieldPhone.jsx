import { ChevronDown, ChevronRight } from 'lucide-react'

// The cards of the Yield analysis tabs (crop and fisheries). Everything here is built to stay inside the
// screen: each block is a plain stack with `min-w-0` / `break-words`, no tables and no fixed widths.

export function ActivityBreakdown({ items, emptyText, disclaimer }) {
  return (
    <div>
      <p className="mb-2 text-[12px] font-semibold text-[#1A2B1A]">Activity completion breakdown</p>
      {items.length === 0 ? (
        <p className="text-[12px] text-[#7A8E7A]">{emptyText}</p>
      ) : (
        <div className="grid gap-1 md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
          {items.map((b, i) => (
            <div
              key={i}
              className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[12px] ${
                b.completed ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <span className="shrink-0 font-medium">{b.completed ? '✓' : '✗'}</span>
              <span className="min-w-0 truncate">{b.activity} (Day {b.scheduled_day})</span>
              {b.priority === 'HIGH' && <span className="shrink-0 text-[10px] uppercase tracking-wide opacity-70">high</span>}
            </div>
          ))}
        </div>
      )}
      {disclaimer && <p className="mt-3 text-[11px] italic text-[#A8BCA8]">{disclaimer}</p>}
    </div>
  )
}

// One harvested crop / stocking: name and variance on top, who and where, three figures, tap for the rest.
export function PhoneYieldCard({ title, badge, subtitle, estimated, actual, activities, factors, expanded, onToggle, children }) {
  return (
    <div className="rounded-xl border border-[#E2E8E2] bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="block w-full min-w-0 text-left">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 break-words text-[15px] font-semibold leading-snug text-[#1A2B1A]">{title}</p>
          <span className="flex shrink-0 items-center gap-1">
            {badge}
            {expanded ? <ChevronDown size={16} className="text-[#7A8E7A]" /> : <ChevronRight size={16} className="text-[#7A8E7A]" />}
          </span>
        </div>
        {subtitle && <p className="mt-0.5 break-words text-[12px] leading-snug text-[#7A8E7A]">{subtitle}</p>}
        <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-[#F5F8F5] p-2.5">
          {[['Estimated', estimated], ['Actual', actual], ['Activities', activities]].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A8E7A]">{label}</p>
              <p className="mt-0.5 break-words text-[13px] font-semibold text-[#1A2B1A]">{value}</p>
            </div>
          ))}
        </div>
      </button>
      {expanded && (
        <div className="mt-3 space-y-3 border-t border-[#F0F4F0] pt-3">
          {factors && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A8E7A]">Possible factors</p>
              <p className="mt-0.5 break-words text-[12px] text-[#4A5E4A]">{factors}</p>
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  )
}
