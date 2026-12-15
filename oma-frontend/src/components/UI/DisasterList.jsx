import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import { formatDate } from '../../utils/dateFormat.js'

// The disasters on record for one parcel or one stock, newest first, read-only. `url` and `params` say which (the disaster log lists,
// which apply their own access rules).
export default function DisasterList({ url, params }) {
  const [rows, setRows] = useState(null)   // null while loading, false when it could not be read
  const key = JSON.stringify([url, params])

  useEffect(() => {
    let alive = true
    api.get(url, { params })
      .then((r) => { if (alive) setRows(Array.isArray(r.data) ? r.data : (r.data?.results || [])) })
      .catch(() => { if (alive) setRows(false) })
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  if (rows === null) return <p className="text-[13px] text-[#7A8E7A]">Loading…</p>
  if (rows === false) return <p role="alert" className="text-[13px] text-rose-700">The disasters could not be loaded.</p>
  if (rows.length === 0) return <p className="text-[13px] text-[#7A8E7A]">No disaster recorded.</p>
  return (
    <ul className="divide-y divide-[#F0F4F0] rounded-lg border border-[#E2E8E2]">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-[13px]">
          <span className="font-medium text-[#1A2B1A]">{r.disaster_type_label}{r.is_total_loss ? ' · total loss' : ''}</span>
          <span className="text-[#4A5E4A]">{[r.crop || r.affected_stock, formatDate(r.date_of_occurrence)].filter(Boolean).join(' · ')}</span>
        </li>
      ))}
    </ul>
  )
}
