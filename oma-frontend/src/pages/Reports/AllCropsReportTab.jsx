import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import BarangaySelect from '../../components/UI/BarangaySelect.jsx'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import DocumentReport from './DocumentReport.jsx'
import { labelCls } from './ReportParts.jsx'
import {
  ALL_CROPS_PATH, CROP_STATUS_OPTIONS, CROP_TYPES_PATH, NO_ALL_CROPS_FILTERS, activeAllCropsFilterCount, cropTypesOf,
} from './allCropsReport.js'

// The All Crops report: every crop record on file (farmer, RSBSA no., barangay, crop, variety, area, dates, status), narrowed by the search and
// the filters. The preview and the PDF (Print Report / Download Report) come from the same backend document.
export default function AllCropsReportTab() {
  const [filters, setFilters] = useState(NO_ALL_CROPS_FILTERS)
  const [cropTypes, setCropTypes] = useState([])
  const set = (k, v) => setFilters(f => ({ ...f, [k]: v }))

  useEffect(() => {
    let alive = true
    api.get(CROP_TYPES_PATH).then(res => { if (alive) setCropTypes(cropTypesOf(res.data)) }).catch(() => {})
    return () => { alive = false }
  }, [])

  return (
    <DocumentReport
      reportId="all_crops"
      path={ALL_CROPS_PATH}
      params={filters}
      stem="all_crops"
      emptyText="No crop records match these filters."
      filters={(
        <div className="print:hidden">
          <FilterPanel
            search={filters.search}
            onSearchChange={v => set('search', v)}
            searchPlaceholder="Search farmer, RSBSA no., crop, or barangay..."
            activeCount={activeAllCropsFilterCount(filters)}
            className=""
          >
            <div className="max-md:w-full">
              <label className={labelCls}>Barangay</label>
              <BarangaySelect value={filters.barangay} onChange={e => set('barangay', e.target.value)} includeAllOption />
            </div>
            <div className="max-md:w-full">
              <label className={labelCls}>Crop</label>
              <select className={baseInputClasses} value={filters.crop} onChange={e => set('crop', e.target.value)}>
                <option value="">All Crops</option>
                {cropTypes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="max-md:w-full">
              <label className={labelCls}>Status</label>
              <select className={baseInputClasses} value={filters.status} onChange={e => set('status', e.target.value)}>
                <option value="">All Statuses</option>
                {CROP_STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="max-md:w-full">
              <label className={labelCls}>Planted From</label>
              <input type="date" className={`${baseInputClasses} min-w-[9.5rem]`} value={filters.planted_from} max={filters.planted_to || undefined} onChange={e => set('planted_from', e.target.value)} />
            </div>
            <div className="max-md:w-full">
              <label className={labelCls}>Planted To</label>
              <input type="date" className={`${baseInputClasses} min-w-[9.5rem]`} value={filters.planted_to} min={filters.planted_from || undefined} onChange={e => set('planted_to', e.target.value)} />
            </div>
          </FilterPanel>
        </div>
      )}
    />
  )
}
