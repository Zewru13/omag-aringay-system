import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../../api/axiosInstance.js'
import ErrorMessage from '../../components/UI/ErrorMessage.jsx'
import { GroupColumnsHeader, GroupColumnsRow } from '../../components/UI/GroupColumns.jsx'
import PaginationBar from '../../components/UI/PaginationBar.jsx'
import { groupRowButtonClass } from '../../utils/groupColumns.js'
import { groupChildParams } from './parcelRecords.js'

// Parcel Records grouped by farmer or land ownership. The groups come from the server (GET /farmers/parcels/directory/groups/,
// ten per page, with the page's filters and sort); opening a group loads that group's own parcels from the ordinary parcel list
// (ten at a time, with page numbers). The page supplies renderRows(parcels) so a group's parcels look and act exactly like
// the ones in the plain list (open for crops, the ⋮ menu).
//   groupBy: 'farmer' | 'ownership'    filters: the list's filters and sort without the page (groupFilterParams)
//   version: bump to reload after an action

const GROUP_PAGE_SIZE = 10

export default function GroupedParcelsTable({ groupBy, filters, version, renderRows, emptyText = 'No farm parcels found' }) {
  const kind = `parcels:${groupBy}`
  const [page, setPage] = useState(1)
  // What the last answer was for: while it differs from what is asked now, the table is loading.
  const [result, setResult] = useState({ key: null, groups: [], total: 0, error: '' })
  const [open, setOpen] = useState(() => new Set())
  const [children, setChildren] = useState({})   // group key -> { rows, count, page, loading, error }
  const seq = useRef(0)

  // The page gives this component a new `key` when the grouping or a filter changes, so it starts again from the first page
  // with every group closed.
  const filtersKey = JSON.stringify(filters)
  const askedKey = `${groupBy}|${filtersKey}|${page}|${version}`
  const { groups, total, error } = result
  const isLoading = result.key !== askedKey

  useEffect(() => {
    const mine = ++seq.current
    api.get('/farmers/parcels/directory/groups/', { params: { ...JSON.parse(filtersKey), group_by: groupBy, page } })
      .then((r) => { if (mine === seq.current) setResult({ key: askedKey, groups: r.data.results || [], total: r.data.count || 0, error: '' }) })
      .catch(() => { if (mine === seq.current) setResult({ key: askedKey, groups: [], total: 0, error: 'Failed to load farm parcels.' }) })
  }, [groupBy, filtersKey, page, version, askedKey])

  const loadChildren = useCallback(async (group, asked = 1) => {
    const extra = groupChildParams(groupBy, group)
    if (!extra) return
    setChildren((prev) => ({ ...prev, [group.key]: { ...(prev[group.key] || { rows: [], count: 0, page: 1 }), loading: true, error: '' } }))
    const get = (page) => api.get('/farmers/parcels/directory/', { params: { ...filters, ...extra, page } })
    try {
      let pageNumber = asked
      const r = await get(pageNumber).catch((err) => {
        if (pageNumber === 1 || err?.response?.status !== 404) throw err
        pageNumber = 1   // the page is gone (a parcel left this group)
        return get(pageNumber)
      })
      const rows = Array.isArray(r.data) ? r.data : (r.data.results || [])
      const count = Array.isArray(r.data) ? rows.length : (r.data.count ?? rows.length)
      setChildren((prev) => ({ ...prev, [group.key]: { rows, count, page: pageNumber, loading: false, error: '' } }))
    } catch {
      setChildren((prev) => ({ ...prev, [group.key]: { ...(prev[group.key] || { rows: [], count: 0, page: 1 }), loading: false, error: 'Could not load these parcels.' } }))
    }
  }, [groupBy, filters])

  // After an action (a parcel edited, purged, forced to harvest, ...) the open groups load again so their rows are current.
  useEffect(() => {
    if (version === 0) return
    groups.filter((g) => open.has(g.key)).forEach((g) => loadChildren(g, children[g.key]?.page || 1))
  }, [version]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (group) => {
    const willOpen = !open.has(group.key)
    setOpen((prev) => { const next = new Set(prev); if (willOpen) next.add(group.key); else next.delete(group.key); return next })
    if (willOpen && !children[group.key]) loadChildren(group, 1)
  }

  return (
    <div className="space-y-4">
      {error && <ErrorMessage message={error} />}
      <div className="overflow-hidden rounded-xl border border-[#E2E8E2] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]" data-testid="grouped-parcels-table">
        <GroupColumnsHeader kind={kind} />
        {isLoading && <p className="px-4 py-8 text-center text-sm text-slate-500">Loading…</p>}
        {!isLoading && !error && groups.length === 0 && (
          <div className="px-4 py-12 text-center">
            <p className="text-[14px] font-medium text-[#4A5E4A]">{emptyText}</p>
            <p className="text-[13px] text-[#7A8E7A]">Try adjusting your search or filters.</p>
          </div>
        )}
        <ul className="divide-y divide-[#E2E8E2]">
          {!isLoading && groups.map((group) => {
            const isOpen = open.has(group.key)
            const child = children[group.key]
            const canOpen = Boolean(groupChildParams(groupBy, group))
            return (
              <li key={group.key}>
                <button
                  type="button"
                  disabled={!canOpen}
                  onClick={() => toggle(group)}
                  aria-expanded={isOpen}
                  className={groupRowButtonClass(kind)}
                >
                  <GroupColumnsRow kind={kind} group={group} isOpen={isOpen} />
                </button>
                {isOpen && (
                  <div className="border-t border-[#E2E8E2] bg-[#F9FAF9] px-2 py-2 sm:px-4" data-testid="group-parcels">
                    {child?.error && <p className="px-2 py-3 text-sm text-rose-600">{child.error}</p>}
                    {(!child || (child.loading && !child.rows.length))
                      ? <p className="px-4 py-6 text-center text-sm text-slate-500">Loading parcels…</p>
                      : child.rows.length === 0
                        ? <p className="px-4 py-6 text-center text-sm text-slate-500">No parcels.</p>
                        : renderRows(child.rows)}
                    {child && child.count > GROUP_PAGE_SIZE && (
                      <PaginationBar page={child.page} totalCount={child.count} pageSize={GROUP_PAGE_SIZE} onPageChange={(next) => loadChildren(group, next)} />
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <PaginationBar page={page} totalCount={total} pageSize={GROUP_PAGE_SIZE} onPageChange={setPage} />
    </div>
  )
}
