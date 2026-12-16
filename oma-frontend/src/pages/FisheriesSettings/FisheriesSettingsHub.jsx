import { useSearchParams } from 'react-router-dom'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import PillTabs from '../../components/UI/PillTabs.jsx'
import SpeciesOptionPage from './SpeciesOptionPage.jsx'
import SpeciesCategoryPage from './SpeciesCategoryPage.jsx'
import FeedTypePage from './FeedTypePage.jsx'
import StockingReferencesTab from './StockingReferencesTab.jsx'
import FeedingGuidesTab from './FeedingGuidesTab.jsx'
import DiseaseSettingsPage from './DiseaseSettingsPage.jsx'
import FingerlingSourcePage from './FingerlingSourcePage.jsx'
import AddedNamesCard from '../../components/AddedNamesCard.jsx'
import AssistanceOptionsTab from '../AssistanceManagement/AssistanceOptionsTab.jsx'

const TABS = [
  { value: 'species',    label: 'Species' },
  { value: 'categories', label: 'Categories' },
  { value: 'feed-types', label: 'Feed Types' },
  { value: 'feeding-guides', label: 'Feeding Guides' },
  { value: 'stocking-references', label: 'Stocking References' },
  { value: 'diseases',   label: 'Diseases' },
  { value: 'fingerling-sources', label: 'Fingerling Sources' },
  { value: 'equipment-types', label: 'Equipment Types' },
  { value: 'fishing-gear', label: 'Fishing Gear' },
  { value: 'added-names', label: 'Added Names' },
]

function FisheriesSettingsHub() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') || 'species'

  const setTab = (tab) => setSearchParams({ tab }, { replace: true })

  return (
    <PageLayout
      title="Fisheries Settings"
      subtitle="Configure species options, categories, feed types, diseases, fingerling sources, and the equipment types and fishing gear the assistance forms offer"
    >
      <div className="mb-4">
        <PillTabs
          ariaLabel="Settings sections"
          tabs={TABS.map(({ value, label }) => ({ id: value, label }))}
          value={activeTab}
          onChange={setTab}
        />
      </div>

      {activeTab === 'species'    && <SpeciesOptionPage   asTab />}
      {activeTab === 'categories' && <SpeciesCategoryPage asTab />}
      {activeTab === 'feed-types' && <FeedTypePage        asTab />}
      {activeTab === 'feeding-guides' && <FeedingGuidesTab />}
      {activeTab === 'stocking-references' && <StockingReferencesTab />}
      {activeTab === 'diseases'   && <DiseaseSettingsPage asTab />}
      {activeTab === 'fingerling-sources' && <FingerlingSourcePage asTab />}
      {activeTab === 'equipment-types' && <AssistanceOptionsTab domain="fisheries" kind="equipment" title="Equipment Types" singular="Equipment Type" example="Aerator" />}
      {activeTab === 'fishing-gear' && <AssistanceOptionsTab domain="fisheries" kind="gear" title="Fishing Gear" singular="Fishing Gear" example="Gill Net" />}
      {activeTab === 'added-names' && (
        <div className="space-y-4">
          <AddedNamesCard kind="fisheries_disaster" title="Disaster Types" />
          <AddedNamesCard kind="land_status" title="Land Status" />
          <AddedNamesCard kind="fishing_ground" title="Fishing Grounds" />
          <AddedNamesCard kind="fishing_gear" title="Fishing Gear Used on Trips" />
          <AddedNamesCard kind="catch_species" title="Species Caught" />
          <AddedNamesCard kind="health_observation" title="Pond Health Observations" />
          <AddedNamesCard kind="feed_name" title="Feed Names (Custom Feed)" />
          <AddedNamesCard kind="culture_phase" title="Culture Phases" />
          <AddedNamesCard kind="water_source" title="Water Sources" />
          <AddedNamesCard kind="pond_location" title="Pond Locations" />
          <AddedNamesCard kind="disaster_equipment" title="Equipment Damaged (Disasters)" />
        </div>
      )}
    </PageLayout>
  )
}

export default FisheriesSettingsHub
