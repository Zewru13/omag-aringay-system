import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import { TABLE_HEAD_CELL, TABLE_HEAD_ROW } from '../../components/UI/tableStyles.js'
import { columnsFor, listLinks } from './barangayManagement.js'

// Barangay Management: the barangays a Focal Person looks after, one row each, with the people, cooperatives and accounts of their sector.
// A count opens its list on that barangay, where they register, import and edit as before. The Admin sees every barangay.

const COUNT = 'flex min-h-[36px] items-center justify-end font-semibold tabular-nums text-primary hover:underline'

export default function BarangayManagementPage() {
  const [answer, setAnswer] = useState({ state: 'loading', sectors: [], barangays: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    api.get('/accounts/my-barangays/')
      .then(({ data }) => { if (current) setAnswer({ state: 'ready', sectors: data.sectors, barangays: data.barangays }) })
      .catch(() => { if (current) setAnswer((a) => ({ ...a, state: 'failed' })) })
    return () => { current = false }
  }, [attempt])

  const columns = columnsFor(answer.sectors)
  const retry = () => { setAnswer((a) => ({ ...a, state: 'loading' })); setAttempt((n) => n + 1) }

  return (
    <PageLayout title="Barangay Management" subtitle="The barangays you look after. Open a count to see, register or update those records.">
      <div className="space-y-4">
        {answer.sectors.length > 0 && (
          <nav aria-label="Whole lists" className="flex flex-wrap gap-2">
            {listLinks(answer.sectors).map((l) => (
              <Link key={l.key} to={l.to}
                className="flex min-h-[40px] items-center rounded-lg border border-[#E2E8E2] bg-white px-4 text-[13px] font-medium text-[#1B4D2E] hover:bg-[#F5F7F5]">
                {l.label}
              </Link>
            ))}
          </nav>
        )}

        {answer.state === 'failed' && (
          <div className="rounded-xl border border-[#E2E8E2] bg-white p-6 text-center text-[13px] text-[#4A5E4A]">
            Your barangays could not be loaded.{' '}
            <button type="button" onClick={retry} className="font-semibold text-primary underline">Try again</button>
          </div>
        )}
        {answer.state === 'loading' && <p className="py-8 text-center text-[13px] text-[#7A8E7A]">Loading…</p>}
        {answer.state === 'ready' && answer.barangays.length === 0 && (
          <p className="rounded-xl border border-[#E2E8E2] bg-white p-6 text-center text-[13px] text-[#4A5E4A]">
            No barangay is assigned to you yet. Ask the Admin to assign them.
          </p>
        )}

        {answer.state === 'ready' && answer.barangays.length > 0 && (
          <>
            {/* Phone: a card per barangay */}
            <ul className="space-y-3 md:hidden">
              {answer.barangays.map((row) => (
                <li key={row.name} className="rounded-xl border border-[#E2E8E2] bg-white px-4 py-3">
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-[#1A2B1A]"><MapPin size={15} aria-hidden="true" />{row.name}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4">
                    {columns.map((c) => (
                      <div key={c.key} className="flex items-center justify-between gap-2 border-b border-[#F0F4F0]">
                        <dt className="text-[12.5px] text-[#4A5E4A]">{c.label}</dt>
                        <dd><Link to={c.to(row.name)} className={COUNT} aria-label={`${c.label} in ${row.name}: ${row[c.key]}`}>{row[c.key]}</Link></dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>

            {/* Computer: one table */}
            <div className="hidden overflow-x-auto rounded-xl border border-[#E2E8E2] bg-white shadow-sm md:block">
              <table className="min-w-full text-left">
                <thead>
                  <tr className={TABLE_HEAD_ROW}>
                    <th scope="col" className={TABLE_HEAD_CELL}>Barangay</th>
                    {columns.map((c) => <th key={c.key} scope="col" className={`${TABLE_HEAD_CELL} !text-right`}>{c.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {answer.barangays.map((row) => (
                    <tr key={row.name} className="border-b border-[#F0F4F0] last:border-b-0">
                      <th scope="row" className="px-4 py-2 text-[13px] font-semibold text-[#1A2B1A]">{row.name}</th>
                      {columns.map((c) => (
                        <td key={c.key} className="px-4 py-1 text-[13px]">
                          <Link to={c.to(row.name)} className={COUNT} aria-label={`${c.label} in ${row.name}: ${row[c.key]}`}>{row[c.key]}</Link>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}
