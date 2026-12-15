import { useSearchParams } from 'react-router-dom'
import PageLayout from '../../components/Layout/PageLayout.jsx'
import PillTabs from '../../components/UI/PillTabs.jsx'
import CropOptionPage from '../CropOption/CropOptionPage.jsx'
import CropCategoryPage from '../CropCategory/CropCategoryPage.jsx'
import SeedSourcePage from '../SeedSource/SeedSourcePage.jsx'
import CropVarietyPage from '../CropVariety/CropVarietyPage.jsx'
import CropInputTypePage from './CropInputTypePage.jsx'
import AddedNamesCard from '../../components/AddedNamesCard.jsx'
import AssistanceOptionsTab from '../AssistanceManagement/AssistanceOptionsTab.jsx'

const TABS = [
  { value: 'options',     label: 'Crop Options' },
  { value: 'categories',  label: 'Categories' },
  { value: 'seedsources', label: 'Seed Sources' },
  { value: 'varieties',   label: 'Varieties' },
  { value: 'input-types', label: 'Input Types' },
  { value: 'equipment-types', label: 'Equipment Types' },
  { value: 'added-names', label: 'Added Names' },
]

function CropSettingsHub() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') || 'options'

  const setTab = (tab) => setSearchParams({ tab }, { replace: true })

  return (
    <PageLayout
      title="Crop Settings"
      subtitle="Configure crop options, categories, activity suggestions, and the equipment types the assistance forms offer"
    >
      <div className="mb-4">
        <PillTabs
          ariaLabel="Settings sections"
          tabs={TABS.map(({ value, label }) => ({ id: value, label }))}
          value={activeTab}
          onChange={setTab}
        />
      </div>

      {activeTab === 'options'     && <CropOptionPage     asTab />}
      {activeTab === 'categories'  && <CropCategoryPage   asTab />}
      {activeTab === 'seedsources' && <SeedSourcePage     asTab />}
      {activeTab === 'varieties'   && <CropVarietyPage    asTab />}
      {activeTab === 'input-types' && <CropInputTypePage  asTab />}
      {activeTab === 'equipment-types' && <AssistanceOptionsTab domain="crop" kind="equipment" title="Equipment Types" singular="Equipment Type" example="Hand Tractor" />}
      {activeTab === 'added-names' && (
        <div className="space-y-4">
          <AddedNamesCard kind="farm_type" title="Farm Types" />
          <AddedNamesCard kind="crop_disaster" title="Disaster Types" />
          <AddedNamesCard kind="registration_agency" title="Registration Agencies" />
          <AddedNamesCard kind="land_status" title="Crop Status (Land Status)" />
          <AddedNamesCard kind="end_term_reason" title="Reasons a Term Ended" />
        </div>
      )}
    </PageLayout>
  )
}

export default CropSettingsHub
