import { useState } from 'react'
import BarangaySelect from '../../components/UI/BarangaySelect.jsx'
import FilterPanel from '../../components/UI/FilterPanel.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import DocumentReport from './DocumentReport.jsx'
import { labelCls } from './ReportParts.jsx'
import { ACCOUNTS_PATH, ACCOUNT_STATES, ACCOUNT_WHO, NO_ACCOUNT_FILTERS, activeAccountFilterCount } from './registeredAccountsReport.js'

// The Registered Accounts report: the registered farmers and fisherfolk with an activated account, and those without one, in tables of their
// own. The preview and the PDF (Print Report / Download Report) come from the same backend document.
export default function RegisteredAccountsReportTab() {
  const [filters, setFilters] = useState(NO_ACCOUNT_FILTERS)
  const set = (k, v) => setFilters(f => ({ ...f, [k]: v }))

  return (
    <DocumentReport
      reportId="registered_accounts"
      path={ACCOUNTS_PATH}
      params={filters}
      stem="registered_accounts"
      emptyText="No registered people match these filters."
      filters={(
        <div className="print:hidden">
          <FilterPanel
            search={filters.search}
            onSearchChange={v => set('search', v)}
            searchPlaceholder="Search name or RSBSA no..."
            activeCount={activeAccountFilterCount(filters)}
            className=""
          >
            <div className="max-md:w-full">
              <label className={labelCls}>Who</label>
              <select className={baseInputClasses} value={filters.who} onChange={e => set('who', e.target.value)}>
                {ACCOUNT_WHO.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="max-md:w-full">
              <label className={labelCls}>Account</label>
              <select className={baseInputClasses} value={filters.account} onChange={e => set('account', e.target.value)}>
                {ACCOUNT_STATES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="max-md:w-full">
              <label className={labelCls}>Barangay</label>
              <BarangaySelect value={filters.barangay} onChange={e => set('barangay', e.target.value)} includeAllOption />
            </div>
          </FilterPanel>
        </div>
      )}
    />
  )
}
