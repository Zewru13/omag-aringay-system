import { ClipboardList, UserPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, formatDateWithWeekday } from '../../utils/dateFormat.js'
import AccountIcon from './AccountIcon.jsx'
import HomeScene from './HomeScene.jsx'
import { HEADING, QUICK } from './homeStyles.js'

// The parts every account's Home shares: the picture banner, the calendar tile of a harvest date and the strip of figures.

const ACTION_ICON = { log: ClipboardList, addMember: UserPlus }

// `actions` are { icon, label, to }, the first one the main button. On a phone it takes its own line when there are three.
export function HomeBanner({ fish, title, line, actions }) {
  return (
    <header className={`relative mb-6 overflow-hidden rounded-[var(--radius-lg)] ${fish ? 'bg-[#D6ECF3]' : 'bg-[#DCEFE0]'}`}>
      <HomeScene fish={fish} className="absolute bottom-0 right-0 h-[132px] w-full lg:h-full lg:w-[56%]" />
      <div className="relative px-5 pb-[128px] pt-5 md:px-7 md:pt-7 lg:px-8 lg:py-9">
        <p className="text-[13px] text-text-secondary md:hidden">{formatDateWithWeekday(new Date())}</p>
        <h1 className="break-words text-[24px] font-bold leading-tight text-text-primary max-md:mt-1 md:text-[30px] lg:max-w-[58%]">{title}</h1>
        <p className="mt-2 min-h-[22px] text-[15px] leading-snug text-text-primary">{line}</p>
        {actions.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {actions.map((action, i) => {
              const Icon = ACTION_ICON[action.icon]
              const look = i === 0 ? 'bg-primary text-white hover:bg-primary-hover' : 'bg-white text-text-primary hover:bg-surface-2'
              const phone = i === 0 && actions.length > 2 ? 'max-sm:w-full' : 'max-sm:flex-1 max-sm:px-2'
              return (
                <Link key={action.to} to={action.to} className={`${QUICK} ${look} ${phone}`}>
                  {Icon ? <Icon size={17} aria-hidden="true" /> : <AccountIcon name={action.icon} size={17} />}{action.label}
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </header>
  )
}

// `year` adds the year, for lists that go back further than this one.
export function DateTile({ date, late, year = false }) {
  const [month, day] = date ? formatDate(date).replace(',', '').split(' ') : ['Date', '—']
  return (
    <span className={`flex w-12 shrink-0 flex-col items-center rounded-[var(--radius-sm)] py-1.5 ${late ? 'bg-semantic-warning-bg' : 'bg-primary-light'}`}>
      <span className="text-[13px] leading-none text-text-secondary">{month}</span>
      <span className="mt-1 text-[18px] font-bold leading-none text-text-primary">{day}</span>
      {year && date && <span className="mt-1 text-[13px] leading-none text-text-secondary">{String(date).slice(0, 4)}</span>}
    </span>
  )
}

// `facts` are { icon, label, value, note, to }: a value that could not be loaded is null and shows as a dash, never zero.
export function FactsStrip({ id, heading, facts }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={`mb-2 ${HEADING}`}>{heading}</h2>
      {/* One panel with thin lines between the figures: the 1px gap shows the panel's border colour. */}
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-border bg-border lg:grid-cols-4">
        {facts.map((item) => {
          const Box = item.to ? Link : 'div'
          return (
            <li key={item.label} className="bg-surface">
              <Box {...(item.to ? { to: item.to } : {})} className={`flex h-full flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5 ${item.to ? 'transition-colors hover:bg-surface-2' : ''}`}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary"><AccountIcon name={item.icon} size={20} /></span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[24px] font-bold leading-none text-text-primary">{item.value === null ? '—' : item.value}</span>
                    {item.note && <span className="text-[13px] text-text-secondary">{item.note}</span>}
                  </span>
                  <span className="mt-1.5 block text-[13px] leading-snug text-text-secondary">{item.label}</span>
                </span>
              </Box>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
