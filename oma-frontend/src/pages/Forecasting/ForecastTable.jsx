import { ChevronDown, ChevronRight } from 'lucide-react'
import DataTable from '../../components/UI/DataTable.jsx'
import { ForecastCard } from '../../components/UI/ForecastCard.jsx'
import { countdownText, fmtShortDate } from '../../utils/forecastDates.js'
import { ProductionUnitsCards, ProductionUnitsTable } from '../FisheriesRecords/ProductionUnitsPanel.jsx'
import useExpandableProductionUnits from '../FisheriesRecords/useExpandableProductionUnits.js'
import { ActualDateCell, ActualYieldCell, ExpectedCell, ForecastStatus } from './ForecastCells.jsx'
import { forecastColumns } from './forecastKinds.js'
import { estimateText, isLate } from './forecastRecord.js'

const NONE = []

function TwoLines({ first, second, width = '', strong = false }) {
  return (
    <span className={`block ${width}`}>
      <span className={`block truncate text-[#1A2B1A] ${strong ? 'font-medium' : ''}`} title={first || ''}>{first || '—'}</span>
      {second && <span className="block truncate text-[11px] text-[#7A8E7A]" title={second}>{second}</span>}
    </span>
  )
}

// The office's Forecast list, crops and stocks alike: a table on a computer, a card for each on a phone. A stock's row opens to its ponds and cages.
export default function ForecastTable({ kind, records, isLoading, onOpen }) {
  const fish = kind === 'fish'
  const units = useExpandableProductionUnits(fish ? records : NONE)
  const unitProps = (rec) => ({ forecast: true, state: units.unitsState(rec.id), speciesName: rec.name, estimatedHarvestDate: rec.expected_harvest_date, onRetry: () => units.retry(rec.id) })
  const who = (rec) => [rec.place, rec.organization_name].filter(Boolean).join(' · ')
  const arrow = (id) => (units.expandedId === id ? <ChevronDown size={15} className="shrink-0 text-[#1B4D2E]" aria-hidden="true" /> : <ChevronRight size={15} className="shrink-0 text-[#7A8E7A]" aria-hidden="true" />)

  const rows = records.map((rec) => {
    const open = () => onOpen(rec)
    const name = <TwoLines strong first={rec.name} second={fish ? rec.culture_type : rec.variety_used} width="max-w-[150px]" />
    return {
      ...rec,
      name_cell: fish ? <span className="flex items-center gap-1.5">{arrow(rec.id)}{name}</span> : name,
      person_cell: <TwoLines first={rec.person} second={who(rec) || '—'} width="w-[168px]" />,
      size_cell: rec.size.split(' ')[0] || '—',
      yield_cell: <span className="font-semibold text-[#1B4D2E]">{estimateText(rec)}</span>,
      actual_yield_cell: <ActualYieldCell rec={rec} onOpen={open} />,
      expected_cell: <ExpectedCell rec={rec} />,
      actual_date_cell: <ActualDateCell rec={rec} onOpen={open} />,
      status_cell: <ForecastStatus rec={rec} />,
      actions: <button type="button" className="text-sm font-medium text-[#1B4D2E] hover:underline" onClick={(e) => { e.stopPropagation(); open() }}>View</button>,
    }
  })
  const showCards = !isLoading && rows.length > 0

  return (
    <>
      {showCards && (
        <div className="space-y-3 md:hidden" data-testid="forecast-cards">
          {records.map((rec) => (
            <ForecastCard
              key={rec.id}
              title={rec.name}
              status={<ForecastStatus rec={rec} />}
              subtitle={[rec.person, who(rec)].filter(Boolean).join(' · ')}
              stats={[
                { label: fish ? 'Fingerlings' : 'Area (ha)', value: rec.size.split(' ')[0] || '—' },
                { label: 'Est. yield', value: rec.estimated_yield_kg ? `${estimateText(rec)} kg` : '—' },
                { label: 'Expected', value: fmtShortDate(rec.expected_harvest_date), sub: rec.growing ? countdownText(rec.expected_harvest_date) : undefined, subTone: isLate(rec) ? 'rose' : 'muted' },
              ]}
              onOpen={() => onOpen(rec)}
            >
              {rec.latest_harvest_date && (
                <dl className="mt-3 grid grid-cols-1 gap-2 text-[13px] min-[400px]:grid-cols-2">
                  <div><dt className="text-[11px] text-[#7A8E7A]">Act. yield (kg)</dt><dd className="mt-0.5"><ActualYieldCell rec={rec} /></dd></div>
                  <div><dt className="text-[11px] text-[#7A8E7A]">Actual harvest date</dt><dd className="mt-0.5"><ActualDateCell rec={rec} /></dd></div>
                </dl>
              )}
              {fish && (
                <button type="button" aria-expanded={units.expandedId === rec.id} onClick={() => units.toggle(rec)} className="mt-1 flex min-h-[44px] w-full items-center justify-center text-[13px] font-medium text-[#1B4D2E]">
                  {units.expandedId === rec.id ? 'Hide ponds / cages' : 'Show ponds / cages'}
                </button>
              )}
              {units.expandedId === rec.id && <div className="border-t border-[#F0F4F0] pt-3"><ProductionUnitsCards {...unitProps(rec)} /></div>}
            </ForecastCard>
          ))}
        </div>
      )}
      <div className={showCards ? 'max-md:hidden' : ''}>
        <DataTable
          columns={forecastColumns(kind)}
          data={rows}
          isLoading={isLoading}
          {...(fish ? {
            onRowClick: units.toggle,
            rowClickLabel: (row) => `${units.expandedId === row.id ? 'Hide' : 'Show'} ponds/cages: ${row.name || 'stock'}`,
            expandedRowId: units.expandedId,
            // As wide as the table, never wider: the ponds scroll inside their own box.
            renderExpanded: (row) => <div className="w-0 min-w-full"><ProductionUnitsTable {...unitProps(row)} /></div>,
          } : {})}
        />
      </div>
    </>
  )
}
