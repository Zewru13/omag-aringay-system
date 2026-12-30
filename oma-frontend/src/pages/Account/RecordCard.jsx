import { DateTile } from './HomeParts.jsx'
import { STATE_COLOR } from './homeStyles.js'

// The one card of a farmer's or fisherfolk's records, on Home and on every page (what it says is worked out in recordCards.js and
// personHome.js). `badge` is drawn beside the name; `children` are the buttons, at the bottom so they line up across a row of cards.
export default function RecordCard({ card, badge, year = false, children }) {
  const { tile, late, name, meta, dates, percent = null, line, aside, facts = [] } = card
  return (
    <div className="flex h-full flex-col px-4 py-3.5">
      <div className="flex items-start gap-3">
        {tile && <DateTile date={tile} late={late} year={year} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 break-words text-[15px] font-semibold leading-snug text-text-primary">{name}</p>
            {badge && <span className="flex shrink-0 items-center gap-1.5">{badge}</span>}
          </div>
          {meta && <p className="mt-0.5 break-words text-[13px] leading-snug text-text-secondary">{meta}</p>}
          {dates && <p className="mt-0.5 text-[13px] leading-snug text-text-secondary">{dates}</p>}
        </div>
      </div>
      {percent !== null && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <div className="h-full rounded-full" style={{ width: `${Math.max(3, percent)}%`, backgroundColor: late ? STATE_COLOR.due : STATE_COLOR.growing }} />
        </div>
      )}
      {(line || aside) && (
        <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-[13px] text-text-secondary">
          <span className={late ? 'font-semibold text-[#854F0B]' : ''}>{line}</span>
          {aside && <span>{aside}</span>}
        </p>
      )}
      {facts.length > 0 && (
        <dl className="mt-3 space-y-1 border-t border-border pt-3 text-[13px] leading-snug">
          {facts.map(([label, value]) => (
            <div key={label} className="flex gap-3">
              <dt className="w-[120px] shrink-0 text-text-secondary">{label}</dt>
              <dd className="min-w-0 break-words text-text-primary">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children && <div className="mt-auto flex gap-2 pt-3.5">{children}</div>}
    </div>
  )
}
