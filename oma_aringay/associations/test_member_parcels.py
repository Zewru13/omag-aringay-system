"""GET /api/organizations/member-parcels/: the farm parcels of a farmers' cooperative's current members, with the crops grown on them. Only that
cooperative's account; read only. Parcels of other farmers or other organizations never appear.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date

from farmers.models import FarmParcel
from associations.models import FarmersOrganization, FarmersOrganizationMember
from associations.test_acting_for_member import Setup
from core.test_support_scope import citizen

URL = '/api/organizations/member-parcels/'


class MemberParcelsTests(Setup):
    def get(self, account, query=''):
        self.as_(account)
        return self.client.get(URL + query)

    def test_a_farmers_cooperative_sees_its_current_members_parcels(self):
        response = self.get(self.farm_coop)
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        farmer, parcel = self.mine['farmer'], self.mine['parcel']
        self.assertEqual(data['kind'], 'FARMER')
        self.assertEqual(data['members'], [{'id': farmer.id, 'name': farmer.full_name, 'parcels': 1}])
        self.assertEqual([p['id'] for p in data['parcels']], [parcel.id])
        row = data['parcels'][0]
        self.assertEqual({k: row[k] for k in ('member_id', 'member_name', 'parcel_number', 'barangay', 'ownership')},
                         {'member_id': farmer.id, 'member_name': farmer.full_name, 'parcel_number': parcel.parcel_number,
                          'barangay': 'Samara', 'ownership': 'Owner'})
        self.assertEqual(float(row['area_hectares']), 5.0)

    def test_the_crops_grown_on_a_parcel_are_named(self):
        row = self.get(self.farm_coop).json()['parcels'][0]
        self.assertIn('Mine Greens', row['crops'])          # a crop recorded on the parcel itself
        self.assertIn('Scope Crop', row['crops'])           # a crop being monitored on it
        self.assertEqual(len(row['crops']), len(set(row['crops'])))
        self.assertEqual(row['crop_records'], 2)            # the planted one and the harvested one
        self.assertEqual(row['growing'], 1)                 # the harvested one is no longer growing

    def test_another_organizations_members_and_unrelated_farmers_are_never_listed(self):
        names = {p['parcel_number'] for p in self.get(self.farm_coop).json()['parcels']}
        self.assertEqual(names, {self.mine['parcel'].parcel_number})
        self.assertNotIn(self.other['parcel'].parcel_number, names)
        other_coop = citizen('FARMERS_ORG', self.other['farm_org'].id)
        theirs = {p['parcel_number'] for p in self.get(other_coop).json()['parcels']}
        self.assertEqual(theirs, {self.other['parcel'].parcel_number})

    def test_an_organization_with_no_members_sees_nothing(self):
        empty = FarmersOrganization.objects.create(name='Empty Coop', barangay='Samara', registration_number='EM-1', date_organized=date(2020, 1, 1),
                                                   date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='X', contact_number='09171234567')
        data = self.get(citizen('FARMERS_ORG', empty.id)).json()
        self.assertEqual((data['members'], data['parcels']), ([], []))

    def test_a_former_member_and_a_purged_parcel_are_not_listed(self):
        FarmersOrganizationMember.objects.filter(pk=self.mine['farm_member'].pk).update(is_active=False)
        data = self.get(self.farm_coop).json()
        self.assertEqual((data['members'], data['parcels']), ([], []))
        FarmersOrganizationMember.objects.filter(pk=self.mine['farm_member'].pk).update(is_active=True)
        FarmParcel.objects.filter(pk=self.mine['parcel'].pk).update(purged_at='2026-01-01T00:00:00Z')
        self.assertEqual(self.get(self.farm_coop).json()['parcels'], [])

    def test_only_a_farmers_cooperative_account_may_ask(self):
        for account in (self.fish_coop, self.admin, self.member_account):
            self.assertEqual(self.get(account).status_code, 403, account.username)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(URL).status_code, 401)
