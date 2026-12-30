import { useEffect, useState } from 'react'
import api from '../../api/axiosInstance.js'
import DateRangeFields from '../../components/UI/DateRangeFields.jsx'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import { FILTER_SELECT } from '../../components/UI/tableStyles.js'
import useBarangayChoices from '../../hooks/useBarangayChoices.js'
import { FORECAST_KINDS } from './forecastKinds.js'

function Choice({ label, value, onChange, children }) {
  return <select className={FILTER_SELECT} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>{children}</select>
}

// The one toolbar of both tabs: search, crop or species, barangay, season (the crop analysis), Group by, status (the forecast) and the planting or
// stocking dates. `status` is left out by the analysis, `withSeason` by the forecast.
export default function ForecastFilters({ kind, search, onSearch, placeholder, filters, onFilters, grouped, onGrouped, status, onStatus, withSeason = false, actions }) {
  const words = FORECAST_KINDS[kind]
  const barangays = useBarangayChoices()
  const [groups, setGroups] = useState([])
  useEffect(() => {
    let cancelled = false
    api.get(words.groupsUrl, { params: words.groupsParams }).then(({ data }) => { if (!cancelled) setGroups(Array.isArray(data) ? data : data.results || []) }).catch(() => {})
    return () => { cancelled = true }
  }, [words])
  const set = (key) => (value) => onFilters({ ...filters, [key]: value })
  const season = withSeason && words.season

  return (
    <FilterPanel className="" search={search} onSearchChange={onSearch} searchPlaceholder={placeholder} actions={actions}
      activeCount={[filters.group, filters.barangay, season && filters.season, grouped, status, filters.from || filters.to].filter(Boolean).length}>
      <Choice label={words.groupLabel} value={filters.group} onChange={set('group')}>
        <option value="">{words.allGroups}</option>
        {groups.map((g) => <option key={g.id} value={g.id}>{g[words.groupName]}</option>)}
      </Choice>
      <Choice label="Barangay" value={filters.barangay} onChange={set('barangay')}>
        <option value="">All barangays</option>
        {barangays.map((b) => <option key={b} value={b}>{b}</option>)}
      </Choice>
      {season && (
        <Choice label="Season" value={filters.season} onChange={set('season')}>
          <option value="">All seasons</option><option value="Dry">Dry season</option><option value="Wet">Wet season</option>
        </Choice>
      )}
      <Choice label="Group by" value={grouped ? 'grouped' : ''} onChange={(value) => onGrouped(value === 'grouped')}>
        <option value="">Group by: none</option><option value="grouped">{words.groupBy}</option>
      </Choice>
      {onStatus && (
        <Choice label="Status" value={status} onChange={onStatus}>
          <option value="">All statuses</option>
          {words.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
        </Choice>
      )}
      <DateRangeFields label={words.dateLabel} from={filters.from} to={filters.to} onFromChange={set('from')} onToChange={set('to')} />
    </FilterPanel>
  )
}
