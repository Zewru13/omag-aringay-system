import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, X } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import { FormSection } from '../../components/UI/FormTable.jsx'
import SearchBar from '../../components/UI/SearchBar.jsx'
import { hasEnteredData, progressLabel } from './cycleBatch.js'

// Who the production cycles are for (Admin and Focal Person). Search by name or registration number and pick as many fisherfolk as needed: the
// ones picked are listed in the order they were picked, each gets a production cycle form of their own, and a fisherfolk can be taken out again.
// "+ Add Another Fisherfolk" stays here for as long as the form is open, so one more can be added half way through the forms: the new one goes to
// the end of the list and nothing typed for the others is touched (the forms live in the parent, see cycleBatch.js).
//
//   entries   the batch's entries, in order      step   the open form (0-based)      statusOf(entry)  'ready' | 'problem' | 'open'
//   onPick(ff) add a fisherfolk    onRemove(key)    onGo(index)    busy: a save is running, so nothing can be changed

function FisherfolkSearch({ entries, onPick, onClose, autoFocus }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [note, setNote] = useState('')
  const latest = useRef(0)
  const boxRef = useRef(null)

  useEffect(() => { if (autoFocus) boxRef.current?.querySelector('input')?.focus() }, [autoFocus])

  const search = async (q) => {
    setQuery(q)
    setNote('')
    const mine = ++latest.current           // an older answer that arrives late is ignored
    if (!q.trim()) { setResults([]); setLoading(false); return }
    setLoading(true)
    try {
      const r = await api.get('/fisheries/fisherfolk/', { params: { search: q } })
      if (mine === latest.current) setResults(Array.isArray(r.data) ? r.data : (r.data.results || []))
    } catch {
      if (mine === latest.current) setResults([])
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }

  const position = (ff) => entries.findIndex((e) => String(e.ff?.id) === String(ff.id)) + 1

  const choose = (ff) => {
    if (position(ff) > 0) return
    onPick(ff)
    setNote(`${ff.full_name} was added at the end of the list.`)
    setQuery('')
    setResults([])
    latest.current += 1
    boxRef.current?.querySelector('input')?.focus()
  }

  return (
    <div className="space-y-1" ref={boxRef}>
      <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white pr-1 focus-within:border-[#2F5233] focus-within:ring-2 focus-within:ring-[#2F5233]/20">
        <SearchBar value={query} onChange={search} placeholder="Search fisherfolk by name or registration number…" />
        {onClose && (
          <button type="button" onClick={onClose} className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close the search">
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      {loading && <p className="px-1 text-xs text-slate-500">Searching…</p>}
      {!loading && query.trim() && results.length === 0 && <p className="px-1 text-xs text-slate-500">No fisherfolk found.</p>}
      {results.length > 0 && (
        <ul className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg" aria-label="Search results">
          {results.map((ff) => {
            const at = position(ff)
            return (
              <li key={ff.id}>
                <button
                  type="button"
                  disabled={at > 0}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-[#f0f7f0] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                  onClick={() => choose(ff)}
                >
                  <span className="font-medium">{ff.full_name}</span>
                  <span className="text-slate-400">{ff.barangay}</span>
                  {at > 0 && <span className="ml-auto text-xs font-medium text-[#1E4620]">Already selected (Fisherfolk {at})</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {note && <p className="px-1 text-xs font-medium text-[#1E4620]" role="status">{note}</p>}
    </div>
  )
}

function CycleFisherfolkPicker({ entries, step, statusOf, onPick, onRemove, onGo, busy = false, limitReached = false }) {
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState(null)   // the key of the form whose removal is being confirmed
  const total = entries.length
  const current = entries[step]

  const remove = (entry) => {
    if (hasEnteredData(entry)) { setConfirming(entry.key); return }
    onRemove(entry.key)
  }

  return (
    <FormSection title={total > 1 ? 'Selected Fisherfolk' : 'Fisherfolk'}>
      <div className="space-y-3 p-3">
        {total === 0 ? (
          <>
            <p className="text-sm text-slate-600">
              Search for the fisherfolk to start a production cycle for. You can pick more than one: each fisherfolk gets a production cycle of their own.
            </p>
            <FisherfolkSearch entries={entries} onPick={onPick} />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2" role="status" aria-live="polite">
              <p className="text-sm text-slate-800">
                <strong className="text-[#1E4620]">{progressLabel(step, total)}</strong>
                {current && <span className="ml-2 text-slate-600">{current.ff?.full_name}</span>}
              </p>
              {total > 1 && (
                <div className="flex gap-1" aria-hidden="true">
                  {entries.map((e, i) => (
                    <span key={e.key} className={`h-1.5 w-6 rounded-full ${i === step ? 'bg-[#2F5233]' : i < step ? 'bg-[#9FC2A4]' : 'bg-slate-200'}`} />
                  ))}
                </div>
              )}
            </div>

            <ol className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white" aria-label="Selected fisherfolk, in the order they will be filled in">
              {entries.map((entry, i) => {
                const status = statusOf(entry)
                const isCurrent = i === step
                return (
                  <li key={entry.key} aria-current={isCurrent ? 'step' : undefined} className={`flex flex-wrap items-center gap-2 px-3 py-2 ${isCurrent ? 'bg-[#f0f7f0]' : ''}`}>
                    <span className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-semibold ${isCurrent ? 'bg-[#2F5233] text-white' : 'bg-slate-100 text-slate-600'}`}>{i + 1}</span>
                    {confirming === entry.key ? (
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                        <span className="text-slate-700">Remove {entry.ff?.full_name} and what was entered for them?</span>
                        <Button type="button" size="sm" variant="danger" onClick={() => { setConfirming(null); onRemove(entry.key) }}>Remove</Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(null)}>Keep</Button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onGo(i)}
                          disabled={busy}
                          className="min-w-0 flex-1 text-left text-sm hover:underline disabled:no-underline"
                          title={entry.problem || undefined}
                        >
                          <span className="font-medium text-slate-800">{entry.ff?.full_name}</span>
                          <span className="ml-2 text-slate-400">{entry.ff?.barangay}</span>
                          {status === 'problem' && entry.problem && <span className="mt-0.5 block text-xs text-red-600">{entry.problem}</span>}
                        </button>
                        {status === 'ready' && <span className="flex items-center gap-1 text-xs font-medium text-[#1E4620]"><Check size={14} aria-hidden="true" />Ready</span>}
                        {status === 'problem' && <span className="flex items-center gap-1 text-xs font-medium text-red-600"><AlertCircle size={14} aria-hidden="true" />Needs attention</span>}
                        {status === 'open' && <span className="text-xs text-slate-400">Not finished</span>}
                        <button
                          type="button"
                          onClick={() => remove(entry)}
                          disabled={busy}
                          className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          aria-label={`Remove ${entry.ff?.full_name}`}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </li>
                )
              })}
            </ol>

            {adding ? (
              <FisherfolkSearch entries={entries} onPick={onPick} onClose={() => setAdding(false)} autoFocus />
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" disabled={busy || limitReached} onClick={() => setAdding(true)}>
                  + Add Another Fisherfolk
                </Button>
                {limitReached && <span className="text-xs text-slate-500">That is the most that can be started at once.</span>}
              </div>
            )}
          </>
        )}
      </div>
    </FormSection>
  )
}

export default CycleFisherfolkPicker
