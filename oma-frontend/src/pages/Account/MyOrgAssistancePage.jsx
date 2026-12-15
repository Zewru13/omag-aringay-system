import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import OrgDistributionHistory from '../AssistanceManagement/OrgDistributionHistory.jsx'
import ConfirmedForMembersPanel from '../Organizations/ConfirmedForMembersPanel.jsx'
import AccountPage from './AccountPage.jsx'
import { orgAssistanceDomain, orgAssistanceTab, orgDomain } from './myOrganization.js'
import TabBar from './TabBar.jsx'

// An organization account's Assistance page (`kind` is 'orgFarm' or 'orgFish'), two tabs:
//   Scheduled   what its members can still claim, with its date, time and place
//   History     assistance received, the same list; under it, what was confirmed for members back when receipt was confirmed
// Read only: OMAg staff (Admin, Focal Person) are the ones who distribute assistance.
const TABS = [{ value: 'todo', label: 'Scheduled' }, { value: 'history', label: 'History' }]

export default function MyOrgAssistancePage({ kind }) {
  const navigate = useNavigate()
  const { search, pathname } = useLocation()
  const { user } = useAuth()
  const orgRecord = user?.linked_record
  const orgId = orgRecord?.id
  const org = orgDomain(kind)
  const { domain } = orgAssistanceDomain(kind)
  const tab = orgAssistanceTab(search)
  const switchTab = (next) => navigate(next === 'todo' ? pathname : `${pathname}?tab=${next}`, { replace: true })

  return (
    <AccountPage
      title="Assistance"
      helper="Assistance given to your organization's members by the Office of the Municipal Agriculturist."
    >
      <TabBar label="Assistance views" value={tab} onChange={switchTab} tabs={TABS} />

      <OrgDistributionHistory key={tab} domain={domain} group={tab === 'history' ? 'history' : 'current'} organizationName={orgRecord?.label || ''} />
      {tab === 'history' && orgId && (
        <ConfirmedForMembersPanel type={org.type} organizationId={orgId} organizationName={orgRecord?.name || ''} heading="Earlier confirmations" />
      )}
    </AccountPage>
  )
}
