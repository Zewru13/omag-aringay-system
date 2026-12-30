import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ClipboardList, Pencil } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import ComboboxWithOther from '../../components/UI/ComboboxWithOther.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import DecimalInput from '../../components/UI/DecimalInput.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import SeasonCalendar from '../../components/UI/SeasonCalendar.jsx'
import { ACTION_WINDOW } from '../../components/UI/modalSizes.js'
import { useToast } from '../../context/ToastContext.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { formatDate } from '../../utils/dateFormat.js'
import { todayISO } from '../../utils/localDate.js'
import { dayNumber, seasonOf, stateOf } from '../../utils/seasonCalendar.js'
import {
  buildEntries, calendarDays, catchUpSteps, confirmLines, editPayload, editValues, entryProblem, isFertilizer, isPest, rowDefaults,
  suggestedDate,
} from './catchUpLog.js'

// Log several of one crop's scheduled activities together: a List of the ones that are due and not logged, and a Calendar showing
// what was logged and what was missed, where a saved log can be edited and a missed one added. Both views tick the same rows, and
// one Save sends them all (all or nothing). See catchUpLog.js.
const BOX = 'h-5 w-5 shrink-0 cursor-pointer rounded border-slate-300 accent-[#1B4D2E] focus:ring-[#1B4D2E]/30'
const STATUS = { overdue: 'Overdue', due_now: 'Due now', passed: 'Not recorded' }
const UNITS = ['kg', 'bags', 'sacks', 'liters', 'pieces']
const listOf = (data) => (Array.isArray(data) ? data : data?.results || [])
const words = (count) => `${count} activit${count === 1 ? 'y' : 'ies'}`
const logName = (log) => (log.activity_type === 'Other' ? (log.activity_type_other_specify || 'Other') : log.activity_type)

const Confirm = (props) => createPortal(<ConfirmDialog {...props} variant="default" icon={ClipboardList} iconBg="#E8F1EA" iconColor="#1B4D2E" />, document.body)

function Field({ label, children, wide = false }) {
  return (
    <label className={`block min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1 block text-[11px] font-semibold text-[#4A5E4A]">{label}</span>
      {children}
    </label>
  )
}

// The boxes a log of this activity has, besides its date.
function Details({ activity, values, set, fertilizerNames }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {isFertilizer(activity) && (
        <>
          <div className="min-w-0">
            <span className="mb-1 block text-[11px] font-semibold text-[#4A5E4A]">Type of Fertilizer</span>
            <ComboboxWithOther thing="fertilizer" listKey="crop_fertilizer" options={fertilizerNames} value={values.fertilizer} otherValue={values.fertilizerOther}
              onChange={(v) => set({ fertilizer: v, ...(v === 'Other' ? {} : { fertilizerOther: '' }) })}
              onOtherChange={(v) => set({ fertilizerOther: v })} placeholder="Select Fertilizer" />
          </div>
          <Field label="Quantity Applied">
            <DecimalInput decimals={2} value={values.quantity} onChange={(v) => set({ quantity: v })} placeholder="e.g. 50" className={baseInputClasses} />
          </Field>
          <Field label="Unit">
            <select className={baseInputClasses} value={values.unit} onChange={(e) => set({ unit: e.target.value })}>
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </Field>
        </>
      )}
      {isPest(activity) && (
        <>
          <Field label="Pest / Disease Name">
            <input type="text" className={baseInputClasses} value={values.pestName} onChange={(e) => set({ pestName: e.target.value })} />
          </Field>
          <Field label="Severity *">
            <select className={baseInputClasses} value={values.severity} onChange={(e) => set({ severity: e.target.value })}>
              <option value="">Select</option><option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option>
            </select>
          </Field>
        </>
      )}
      <Field label="Plant Condition">
        <select className={baseInputClasses} value={values.plantCondition} onChange={(e) => set({ plantCondition: e.target.value })}>
          <option value="">Select condition</option><option value="Good">Good</option><option value="Fair">Fair</option><option value="Poor">Poor</option>
        </select>
      </Field>
      <Field label="Recommendations" wide>
        <textarea rows={1} className={`${baseInputClasses} h-auto py-2`} value={values.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </div>
  )
}

// One step: tick it, pick its date, and fill in what it needs.
function StepRow({ step, values, set, record, fertilizerNames, today, marked, problem }) {
  return (
    <li className={`rounded-xl border p-3 ${marked ? 'border-rose-400 bg-rose-50' : values.ticked ? 'border-[#1B4D2E]/40 bg-[#F6FAF7]' : 'border-[#E2E8E2] bg-white'}`} data-testid="catch-up-row">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex min-h-[44px] min-w-[14rem] flex-1 cursor-pointer items-center gap-3">
          <input type="checkbox" className={BOX} checked={values.ticked} onChange={(e) => set({ ticked: e.target.checked })} aria-label={`Tick ${step.activity}, day ${step.day}`} />
          <span className="min-w-0">
            <span className="block break-words text-[14px] font-semibold text-[#1A2B1A]">{step.activity}</span>
            <span className="block text-[12px] text-[#4A5E4A]">
              Day {step.day} · {STATUS[step.status]} · scheduled {formatDate(suggestedDate(record.date_planted, step.day, today))}
            </span>
          </span>
        </label>
        <input type="date" className={`${baseInputClasses} w-44! shrink-0`} aria-label={`Date of ${step.activity}, day ${step.day}`}
          value={values.date} max={today} min={step.status === 'passed' ? undefined : (record.date_planted || undefined)}
          onChange={(e) => set({ date: e.target.value })} />
      </div>
      {values.ticked && (
        <div className="mt-3 border-t border-[#E2E8E2] pt-3">
          <Details activity={step.activity} values={values} set={set} fertilizerNames={fertilizerNames} />
          {problem && <p role="alert" className="mt-2 text-[12px] font-medium text-rose-700">{problem}</p>}
        </div>
      )}
    </li>
  )
}

// A saved log, changed from the calendar. Saved on its own, after a confirmation.
function LogEditor({ log, fertilizerNames, record, today, onSaved, onCancel }) {
  const { showToast } = useToast()
  const [values, setValues] = useState(() => editValues(log, fertilizerNames))
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (patch) => setValues((v) => ({ ...v, ...patch }))

  const ask = () => {
    const problem = entryProblem({ activity: log.activity_type }, { ...values, severity: values.severity || (log.area_affected_ha ? 'kept' : '') }, today)
    if (problem) { showToast(problem, 'error'); return }
    setAsking(true)
  }
  const save = async () => {
    setAsking(false)
    setBusy(true)
    try {
      await api.patch(`/production/monitoring/logs/${log.id}/detail/`, editPayload(log, values))
      showToast('Activity log updated.', 'success')
      onSaved()
    } catch (err) {
      const data = err?.response?.data
      showToast(data?.detail || Object.values(data || {}).flat()[0] || 'Failed to save log.', 'error')
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 space-y-3 rounded-lg border border-[#E2E8E2] bg-white p-3">
      <Field label="Date">
        <input type="date" className={`${baseInputClasses} w-44!`} value={values.date} max={today} onChange={(e) => set({ date: e.target.value })} />
      </Field>
      <Details activity={log.activity_type} values={values} set={set} fertilizerNames={fertilizerNames} />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="button" size="sm" isLoading={busy} onClick={ask}>Save Change</Button>
      </div>
      {asking && (
        <Confirm title="Save this change?" message={`${logName(log)} on ${formatDate(values.date)} of ${record.crop_type_name || 'this crop'}.`}
          confirmLabel="Save Change" onConfirm={save} onCancel={() => setAsking(false)} />
      )}
    </div>
  )
}

const LEGEND = [{ tone: 'done', label: 'Logged' }, { tone: 'pending', label: 'Ticked, not saved yet' }, { tone: 'missed', label: 'Scheduled, not logged' }]
const chipsOf = (day) => (day ? [
  ...day.logged.map((log) => ({ key: `l${log.id}`, label: logName(log), tone: 'done' })),
  ...day.planned.map((s) => ({ key: `p${s.key}`, label: s.activity, tone: 'pending' })),
  ...day.missed.map((s) => ({ key: `m${s.key}`, label: s.activity, tone: 'missed' })),
] : [])

const seasonOfCrop = (record, today) => seasonOf({
  start: record.date_planted, expected: record.expected_harvest_date, actual: record.actual_harvest_date, state: stateOf(record.status), today,
  startWord: record.date_planted_is_estimated ? 'Planted (estimated)' : 'Planted',
})

// The calendar of a crop that can no longer be logged (harvested or lost): its dates, day numbers and saved logs, to look at only.
export function CropHistoryCalendar({ record, logs }) {
  const season = seasonOfCrop(record, todayISO())
  const [month, setMonth] = useState((season?.last || todayISO()).slice(0, 7))
  const [selected, setSelected] = useState('')
  const on = (iso) => logs.filter((log) => log.date_of_activity === iso)
  const number = dayNumber(season, selected)
  return (
    <div className="space-y-2">
      <SeasonCalendar testId="crop-history-calendar" season={season} month={month} onMonth={setMonth} selected={selected} onSelect={setSelected}
        chips={(iso) => chipsOf({ logged: on(iso), planned: [], missed: [] })} legend={LEGEND.slice(0, 1)} />
      {selected && (
        <p className="text-[13px] text-[#1A2B1A]">
          <span className="font-semibold">{formatDate(selected)}{number !== null ? ` · Day ${number}` : ''}:</span> {on(selected).map(logName).join(', ') || 'nothing logged on this day.'}
        </p>
      )}
    </div>
  )
}

export default function CatchUpPanel({ record, view, onSaved, onLogsChanged }) {
  const { showToast } = useToast()
  const today = todayISO()
  // What is ticked and typed is a draft: still here when the window is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`crop-catch-up:${record.id}`)
  const [picks, setPicks] = useDraftField(draft, 'picks', {})   // { [stepKey]: the changes over the row's defaults }
  const [data, setData] = useState(null)                        // { logs, suggestions, fertilizerNames }; false when it failed
  const [month, setMonth] = useState('')                        // '' until the person moves: the month of the first open step
  const [selected, setSelected] = useState('')
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [refused, setRefused] = useState('')
  const [tried, setTried] = useState(false)
  const [asking, setAsking] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const load = useCallback(async () => {
    try {
      const [logs, schedule, inputs] = await Promise.all([
        api.get(`/production/monitoring/${record.id}/logs/`),
        api.get(`/production/monitoring/${record.id}/suggestions/`),
        api.get('/production/input-types/').catch(() => ({ data: [] })),
      ])
      setData({
        logs: listOf(logs.data),
        suggestions: schedule.data?.suggestions || [],
        fertilizerNames: listOf(inputs.data).filter((t) => t.input_type === 'Fertilizer' && t.is_active).map((t) => t.name),
      })
    } catch {
      setData(false)
    }
  }, [record.id])
  useEffect(() => { load() }, [load])

  if (data === null) return <p className="py-8 text-center text-sm text-[#7A8E7A]">Loading the schedule…</p>
  if (data === false) return <p role="alert" className="py-8 text-center text-sm text-rose-600">The schedule could not be loaded. Close this window and try again.</p>

  const { logs, suggestions, fertilizerNames } = data
  const steps = catchUpSteps(suggestions)
  const rows = Object.fromEntries(steps.map((s) => [s.key, { ...rowDefaults(s, record, fertilizerNames, today), ...picks[s.key] }]))
  const ticked = steps.filter((s) => rows[s.key].ticked)
  const setRow = (key, patch) => { setError(''); setRefused(''); setPicks((p) => ({ ...p, [key]: { ...p[key], ...patch } })) }
  const setEvery = (list, patch) => { setError(''); setRefused(''); setPicks((p) => Object.fromEntries([...Object.entries(p), ...list.map((s) => [s.key, { ...p[s.key], ...patch }])])) }
  const rowProps = (step) => ({
    step, record, fertilizerNames, today, values: rows[step.key], set: (patch) => setRow(step.key, patch),
    marked: refused === step.key, problem: tried && rows[step.key].ticked ? entryProblem(step, rows[step.key], today) : '',
  })

  const askToSave = () => {
    setTried(true)
    const bad = ticked.find((s) => entryProblem(s, rows[s.key], today))
    if (bad) { setError(`${bad.activity} (Day ${bad.day}): ${entryProblem(bad, rows[bad.key], today)}`); return }
    setError('')
    setAsking(true)
  }
  const save = async () => {
    setAsking(false)
    setIsSubmitting(true)
    try {
      const r = await api.post(`/production/monitoring/${record.id}/logs/catch-up/`, { entries: buildEntries(steps, rows) })
      showToast(`${words(r.data?.logged ?? ticked.length)} logged.`, 'success')
      draft.clear()
      onSaved()
    } catch (err) {
      const answer = err?.response?.data
      setError(answer?.detail || 'The activities could not be saved. Please try again.')
      setRefused(ticked[answer?.errors?.[0]?.index]?.key || '')
      setIsSubmitting(false)
    }
  }

  const days = calendarDays({ logs, steps, picks: rows, datePlanted: record.date_planted, today })
  const day = days[selected] || { logged: [], planned: [], missed: [] }
  const shownMonth = month || (steps[0] ? suggestedDate(record.date_planted, steps[0].day, today) : today).slice(0, 7)
  const season = seasonOfCrop(record, today)
  const selectedDay = dayNumber(season, selected)
  const otherSteps = steps.filter((s) => !rows[s.key].ticked && !day.missed.includes(s))

  return (
    <div className="space-y-3" data-testid="catch-up-panel">
      <DraftBanner draft={draft} />

      {view === 'list' ? (
        steps.length === 0 ? (
          <p className="rounded-xl bg-[#F0F4F0] px-3 py-6 text-center text-[13px] text-[#4A5E4A]">
            {record.date_planted_is_estimated
              ? 'The planting date of this crop is an estimate, so no schedule is suggested.'
              : 'Every scheduled activity that is due has been logged.'}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F0F4F0] px-3 py-2">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[13px] font-semibold text-[#1A2B1A]">
                <input type="checkbox" className={BOX} checked={ticked.length === steps.length} onChange={(e) => setEvery(steps, { ticked: e.target.checked })} />
                Tick all ({steps.length})
              </label>
              <label className="flex items-center gap-2 text-[13px] text-[#1A2B1A]">
                Set one date for all ticked
                <input type="date" className={`${baseInputClasses} w-44!`} max={today} min={record.date_planted || undefined} disabled={ticked.length === 0}
                  value={ticked.length && ticked.every((s) => rows[s.key].date === rows[ticked[0].key].date) ? rows[ticked[0].key].date : ''}
                  onChange={(e) => e.target.value && setEvery(ticked, { date: e.target.value })} />
              </label>
            </div>
            <ul className="space-y-2">
              {steps.map((step) => <StepRow key={step.key} {...rowProps(step)} />)}
            </ul>
          </>
        )
      ) : (
        <>
          <SeasonCalendar testId="catch-up-calendar" season={season} month={shownMonth} onMonth={setMonth} selected={selected}
            onSelect={(iso) => { setSelected(iso); setEditing(null) }} chips={(iso) => chipsOf(days[iso])} legend={LEGEND} />
          {!selected ? (
            <p className="px-1 text-[12.5px] text-[#4A5E4A]">Choose a day to see or edit its logs, or to add one.</p>
          ) : (
            <div className="space-y-3 rounded-xl border border-[#E2E8E2] bg-[#FAFCFA] p-3" data-testid="catch-up-day">
              <p className="text-sm font-semibold text-[#1A2B1A]">{formatDate(selected)}{selectedDay !== null ? ` · Day ${selectedDay}` : ''}</p>
              {day.logged.map((log) => (
                <div key={log.id} className="rounded-lg border border-emerald-200 bg-white p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-[13px] font-medium text-[#1A2B1A]">
                      {logName(log)}
                      {log.fertilizer_type ? ` · ${log.fertilizer_type}` : ''}
                      {log.quantity_applied ? ` · ${log.quantity_applied} ${log.quantity_unit}` : ''}
                    </span>
                    {editing !== log.id && (
                      <button type="button" className="inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-medium text-[#1B4D2E] hover:underline" onClick={() => setEditing(log.id)}>
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                    )}
                  </div>
                  {editing === log.id && (
                    <LogEditor log={log} fertilizerNames={fertilizerNames} record={record} today={today} onCancel={() => setEditing(null)}
                      onSaved={() => { setEditing(null); load(); onLogsChanged?.() }} />
                  )}
                </div>
              ))}
              {day.planned.length + day.missed.length > 0 && (
                <ul className="space-y-2">
                  {[...day.planned, ...day.missed].map((step) => <StepRow key={step.key} {...rowProps(step)} />)}
                </ul>
              )}
              {selected <= today && otherSteps.length > 0 && (
                <div>
                  <p className="mb-1 text-[12px] font-semibold text-[#4A5E4A]">Log on this day</p>
                  <div className="flex flex-wrap gap-2">
                    {otherSteps.map((s) => (
                      <button key={s.key} type="button" onClick={() => setRow(s.key, { ticked: true, date: selected })}
                        className="min-h-[40px] rounded-lg border border-[#C8D5C8] bg-white px-3 text-[12.5px] text-[#1A2B1A] hover:bg-[#F0F4F0]">
                        + {s.activity} (Day {s.day})
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {day.logged.length + day.planned.length + day.missed.length === 0 && (selected > today || otherSteps.length === 0) && (
                <p className="text-[12.5px] text-[#7A8E7A]">Nothing on this day.</p>
              )}
            </div>
          )}
        </>
      )}

      {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{error}</p>}
      {steps.length > 0 && (
        <div className="sticky -bottom-4 z-10 -mb-4 flex justify-end border-t border-[#E2E8E2] bg-white py-3 sm:-bottom-5 sm:-mb-5">
          <Button type="button" size="sm" isLoading={isSubmitting} disabled={ticked.length === 0} onClick={askToSave}>
            {ticked.length === 0 ? 'Save Activities' : `Save ${words(ticked.length).replace(/\b\w/g, (c) => c.toUpperCase())}`}
          </Button>
        </div>
      )}

      {asking && (
        <Confirm title={`Save ${words(ticked.length)}?`} message={`They are added to the log of ${record.crop_type_name || 'this crop'}.`}
          summary={confirmLines(steps, rows)} confirmLabel="Save" onConfirm={save} onCancel={() => setAsking(false)} />
      )}
    </div>
  )
}

// The same, as its own window (from Record Harvest, before the crop can no longer take a log).
export function CatchUpWindow({ record, onClose, onSaved }) {
  const [view, setView] = useState('list')
  return (
    <ModalShell title="Log Activities" subtitle={`${record.crop_type_name ?? 'Crop'} · Planted: ${formatDate(record.date_planted)}`}
      icon={ClipboardList} onClose={onClose} maxWidth={ACTION_WINDOW}>
      <div className="mb-3"><ViewTabs views={[['list', 'List'], ['calendar', 'Calendar']]} view={view} setView={setView} /></div>
      <CatchUpPanel record={record} view={view} onSaved={onSaved} />
    </ModalShell>
  )
}

export function ViewTabs({ views, view, setView }) {
  return (
    <div className="inline-flex rounded-lg border border-[#C8D5C8] p-0.5" role="group" aria-label="View">
      {views.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
          className={`min-h-[36px] rounded-md px-3 text-[13px] font-medium ${view === id ? 'bg-[#1B4D2E] text-white' : 'text-[#4A5E4A] hover:bg-[#F0F4F0]'}`}>
          {label}
        </button>
      ))}
    </div>
  )
}
