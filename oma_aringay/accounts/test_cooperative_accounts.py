"""Cooperatives > Cooperative Accounts: the farmers' and fisherfolk cooperatives whose account has been activated, so staff can tell which have
one (GET /api/accounts/cooperative-accounts/). Never-activated shells are not listed, no password or token is ever in the answer, and a Focal
Person sees only the cooperatives of their barangays.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import itertools
from datetime import date

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.test_citizen_accounts_list import User, account, farmer
from associations.models import FarmersOrganization, FisherfolkOrganization

URL = '/api/accounts/cooperative-accounts/'
_N = itertools.count(1)


def cooperative(model, name, barangay='Alaska'):
    n = next(_N)
    return model.objects.create(name=name, barangay=barangay, registration_number=f'CA-{n:03d}', date_organized=date(2020, 1, 1),
                                date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='Pat', contact_number='09171234567')


class CooperativeAccountListTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='co-admin', password='pw', role='ADMIN', email='co-admin@x.test')
        cls.focal = User.objects.create_user(username='co-focal', password='pw', role='EVALUATOR', email='co-focal@x.test')
        cls.focal.barangays = ['Samara']
        cls.focal.monitoring_sector = 'BOTH'   # a Focal Person with no sector assigned sees neither sector
        cls.focal.save(update_fields=['barangays', 'monitoring_sector'])
        cls.rice = cooperative(FarmersOrganization, 'Rice Growers', 'Samara')
        cls.corn = cooperative(FarmersOrganization, 'Corn Growers', 'Dulao')
        cls.never = cooperative(FarmersOrganization, 'Never Set Up')
        cls.none = cooperative(FarmersOrganization, 'No Account At All')
        cls.fish = cooperative(FisherfolkOrganization, 'Fish Pond Workers', 'Samara')
        cls.rice_user = account('FARMERS_ORG', cls.rice, email='rice@x.test', signed_in=timezone.now())
        account('FARMERS_ORG', cls.corn, waiting=True, email='corn@x.test')
        account('FARMERS_ORG', cls.never, active=False)
        account('FISHERFOLK_ORG', cls.fish, email='fish@x.test', signed_in=timezone.now())
        account('FARMER', farmer('Ana', 'Santos'))   # a person's account is not a cooperative's

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def get(self, **params):
        response = self.client.get(URL, params)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def names(self, **params):
        return [row['name'] for row in self.get(**params)['results']]

    def test_the_farmers_cooperatives_with_an_account_in_name_order(self):
        data = self.get()
        self.assertEqual([r['name'] for r in data['results']], ['Corn Growers', 'Rice Growers'])
        self.assertEqual(data['totals'], {'FARMERS_ORG': 2, 'FISHERFOLK_ORG': 1})
        self.assertEqual(data['count'], 2)

    def test_the_fisherfolk_cooperatives(self):
        self.assertEqual(self.names(type='FISHERFOLK_ORG'), ['Fish Pond Workers'])

    def test_a_row_says_which_cooperative_how_it_signs_in_and_nothing_secret(self):
        row = self.get()['results'][1]
        self.assertEqual({k: row[k] for k in ('account_id', 'record_id', 'record_type', 'name', 'barangay', 'email', 'status', 'registration_number')}, {
            'account_id': self.rice_user.id, 'record_id': self.rice.id, 'record_type': 'FARMERS_ORG', 'name': 'Rice Growers', 'barangay': 'Samara',
            'email': 'rice@x.test', 'status': 'signed_in', 'registration_number': self.rice.registration_number})
        self.assertIsNotNone(row['last_login'])
        self.assertEqual({k for k in row if 'password' in k or 'token' in k}, set())
        waiting = self.get()['results'][0]
        self.assertEqual((waiting['status'], waiting['sign_in_by'] is not None), ('waiting', True))

    def test_search_barangay_and_status_narrow_the_list(self):
        self.assertEqual(self.names(search='rice'), ['Rice Growers'])
        self.assertEqual(self.names(search=self.corn.registration_number), ['Corn Growers'])
        self.assertEqual(self.names(search='rice@x'), ['Rice Growers'])
        self.assertEqual(self.names(barangay='Dulao'), ['Corn Growers'])
        self.assertEqual(self.names(status='waiting'), ['Corn Growers'])
        self.assertEqual(self.names(status='signed_in'), ['Rice Growers'])

    def test_only_staff(self):
        self.client.force_authenticate(self.rice_user)
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(URL).status_code, 401)

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_a_focal_person_sees_the_cooperatives_of_their_barangays(self):
        self.client.force_authenticate(self.focal)
        data = self.get()
        self.assertEqual([r['name'] for r in data['results']], ['Rice Growers'])
        self.assertEqual(data['totals'], {'FARMERS_ORG': 1, 'FISHERFOLK_ORG': 1})
