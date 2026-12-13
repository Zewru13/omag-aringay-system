import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { ARINGAY_BARANGAYS } from '../../constants/barangays.js'
import { matchingBarangays, takenBy, toggleBarangay, unsetHolders } from './focalBarangays.js'

// A Focal Person's barangays: a searchable list to tick several of, with the chosen ones as chips that can be removed. A barangay someone
// else already holds for the same sector cannot be ticked and says who holds it. The list opens in the page's flow, under its button, so the
// window never clips it.
//   chosen     the barangay names ticked          sector      what they monitor ('' until chosen: it decides what is free)
//   accountId  the account being edited, whose own barangays stay free     refreshKey  changes to ask again (a save was refused)
export default function BarangayPicker({ chosen = [], sector, accountId, refreshKey, onChange }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [holders, setHolders] = useState({ rows: null, failed: false })
  const box = useRef(null)

  const load = useCallback(() => {
    api.get('/accounts/focal-assignments/', { params: accountId ? { exclude: accountId } : {} })
      .then(({ data }) => setHolders({ rows: data.barangays, failed: false }))
      .catch(() => setHolders((current) => ({ ...current, failed: true })))
  }, [accountId])

  useEffect(() => { load() }, [load, refreshKey])

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  // Who holds what is asked again every time the list is opened.
  const toggleOpen = () => {
    if (!open) { load(); setSearch('') }
    setOpen((current) => !current)
  }

  const { rows, failed } = holders
  const clashing = chosen.filter((name) => takenBy(rows, name, sector))
  const listed = matchingBarangays(ARINGAY_BARANGAYS, search)

  return (
    <div ref={box} className="space-y-2">
      {chosen.length > 0 && (
        <ul aria-label="Chosen barangays" className="flex flex-wrap gap-1.5">
          {chosen.map((name) => {
            const holder = takenBy(rows, name, sector)
            return (
              <li key={name} title={holder ? `Assigned to ${holder}` : undefined}
                className={`flex items-center gap-1 rounded-full border py-0.5 pl-2.5 pr-1 text-[12.5px] ${holder ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-[#C8D5C8] bg-[#EBF5EE] text-[#1B4D2E]'}`}>
                {name}
                <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(toggleBarangay(chosen, name))}
                  className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5 max-md:h-8 max-md:w-8">
                  <X size={13} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {clashing.length > 0 && <p role="alert" className="text-[12px] text-rose-600">Remove the barangays in red: someone else already holds them for this sector.</p>}

      <button type="button" data-draft disabled={!sector} aria-haspopup="listbox" aria-expanded={open} aria-label="Assigned barangays" onClick={toggleOpen}
        className={`${baseInputClasses} flex min-h-[40px] w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}>
        <span className={chosen.length ? '' : 'text-[#7A8E7A]'}>{chosen.length ? `${chosen.length} chosen` : 'Choose barangays'}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#7A8E7A] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {!sector && <p className="text-[11.5px] text-[#7A8E7A]">Choose what they monitor first: it decides which barangays are free.</p>}

      {open && sector && (
        <div className="rounded-lg border border-[#E2E8E2] bg-white">
          <div className="border-b border-[#F0F4F0] p-2">
            <input autoFocus type="search" className={baseInputClasses} placeholder="Search barangay…" aria-label="Search barangays"
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {!rows && <p className="px-3 py-1.5 text-[12px] text-[#7A8E7A]">{failed ? 'Could not check who holds what. Close and open the list to try again.' : 'Checking who holds what…'}</p>}
          <ul role="listbox" aria-multiselectable="true" aria-label="Barangays of Aringay" className="max-h-56 overflow-auto py-1">
            {listed.length === 0 && <li className="px-3 py-2 text-[12.5px] italic text-[#7A8E7A]">No barangay matches.</li>}
            {listed.map((name) => {
              const ticked = chosen.includes(name)
              const holder = takenBy(rows, name, sector)
              const unset = unsetHolders(rows, name)
              const blocked = Boolean(holder) && !ticked
              return (
                <li key={name} role="option" aria-selected={ticked} aria-disabled={blocked}>
                  <label className={`flex min-h-[40px] items-center gap-2 px-3 py-1.5 text-[13px] ${blocked ? 'cursor-not-allowed text-[#9AAA9A]' : 'cursor-pointer text-[#1A2B1A] hover:bg-[#F5F7F5]'}`}>
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#1B4D2E]" checked={ticked} disabled={blocked}
                      onChange={() => onChange(toggleBarangay(chosen, name))} />
                    <span className="min-w-0 flex-1">{name}</span>
                    {holder
                      ? <span className="text-right text-[11.5px] font-medium text-rose-600">Assigned to {holder}</span>
                      : unset.length > 0 && <span className="text-right text-[11.5px] text-amber-700">Also: {unset.join(', ')} (sector not set)</span>}
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
