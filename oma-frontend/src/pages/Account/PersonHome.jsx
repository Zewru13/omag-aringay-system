import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DateTile, FactsStrip } from './HomeParts.jsx'
import { MORE_LINK, HEADING, PANEL, QUICK, STATE_COLOR } from './homeStyles.js'
import { EmptyNote } from './ListStates.jsx'
import { growthCards, personFacts } from './personHome.js'

// The parts of Home only a farmer or fisherfolk account has: each crop or cycle with its harvest date and how far it has grown, then the
// person's figures. What they say is worked out in personHome.js; AccountHome.jsx loads the data and draws the to-do list.

const TEXT = {
  farmer: { source: 'crops', heading: 'My crops', all: 'All crops', to: '/crop-monitoring', empty: 'No crops yet', hint: 'Your crops appear here once the office registers them.' },
  fisherfolk: { source: 'cycles', heading: 'My cycles', all: 'All cycles', to: '/fisheries-monitoring', empty: 'No cycles yet', hint: 'Start a production cycle to see it here.' },
}

function GrowthCard({ card }) {
  return (
    <Link to={card.to} className="block h-full rounded-[var(--radius-md)] border border-border px-4 py-3.5 transition-colors hover:bg-surface-2">
      <span className="flex items-center gap-3">
        <DateTile date={card.expected} late={card.due} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-text-primary">{card.name}</span>
          {card.meta && <span className="mt-0.5 block truncate text-[13px] text-text-secondary">{card.meta}</span>}
        </span>
      </span>
      {card.percent !== null && (
        <span className="mt-3 block h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <span className="block h-full rounded-full" style={{ width: `${Math.max(3, card.percent)}%`, backgroundColor: card.due ? STATE_COLOR.due : STATE_COLOR.growing }} />
        </span>
      )}
      <span className="mt-2 flex flex-wrap justify-between gap-x-3 text-[13px] text-text-secondary">
        <span className={card.due ? 'font-semibold text-[#854F0B]' : ''}>{card.when}</span>
        {card.growth && <span>{card.growth}</span>}
      </span>
    </Link>
  )
}

export default function PersonHome({ kind, data }) {
  const text = TEXT[kind]
  const rows = data[text.source]
  const { shown, more } = growthCards(kind, data)
  return (
    <>
      {rows && (shown.length === 0 ? (
        <EmptyNote title={rows.length ? `${kind === 'farmer' ? 'No crops' : 'No cycles'} growing now` : text.empty} hint={rows.length ? 'The harvested ones are still on your list.' : text.hint}>
          {rows.length > 0 && <Link to={text.to} className={`${QUICK} bg-primary text-white hover:bg-primary-hover`}>{text.all}</Link>}
        </EmptyNote>
      ) : (
        <section aria-labelledby="home-active" className={`${PANEL} px-5 pb-5 pt-2`}>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 id="home-active" className={HEADING}>{text.heading}</h2>
            <Link to={text.to} className={MORE_LINK}>{text.all}<ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          <ul className={`mt-1 grid gap-3 ${shown.length > 1 ? 'md:grid-cols-2' : ''} ${shown.length > 2 ? 'xl:grid-cols-3' : ''}`}>
            {shown.map((card) => <li key={card.id} className="min-w-0"><GrowthCard card={card} /></li>)}
          </ul>
          {more > 0 && <p className="mt-3 text-[13px] text-text-secondary">and {more} more</p>}
        </section>
      ))}
      <FactsStrip id="home-summary" heading="Summary" facts={personFacts(kind, data)} />
    </>
  )
}
