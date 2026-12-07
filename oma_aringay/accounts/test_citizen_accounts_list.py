"""Registration > Citizen Accounts: the farmers and fisherfolk whose account has been activated, so staff can tell who already has one
(GET /api/accounts/citizen-accounts/). Never-activated shells are not listed, cooperatives are not listed, and no password or token is ever in
the answer. For the Admin and the Focal Person only.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import itertools
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import UserLinkedRecord
from farmers.models import Farmer
from fisheries.models import Fisherfolk

URL = '/api/accounts/citizen-accounts/'
User = get_user_model()
_N = itertools.count(1)


def farmer(first, last, barangay='Alaska'):
    return Farmer.objects.create(rsbsa_number='01-33-02-014-%06d' % (860000 + next(_N)), first_name=first, last_name=last, barangay=barangay,
                                 birthdate=date(1985, 1, 1), gender='Female')


def fisher(first, last, barangay='Alaska'):
    return Fisherfolk.objects.create(rsbsa_number='01-33-02-014-%06d' % (870000 + next(_N)), first_name=first, last_name=last, barangay=barangay,
                                     birthdate=date(1985, 1, 1), gender='Male', fisherfolk_type='Aquaculture')


def account(record_type, record, *, active=True, waiting=False, email=None, signed_in=None):
    n = next(_N)
    user = User.objects.create_user(username=f'cit-{n}', password='pw', role='CITIZEN', email=email or f'cit{n}@x.test', is_active=active)
    user.must_change_password = waiting
    user.temp_password_expires_at = timezone.now() + timedelta(days=2) if waiting else None
    user.last_login = signed_in
    if not active:
        user.set_unusable_password()
    user.save()
    UserLinkedRecord.objects.create(user=user, record_type=record_type, record_id=record.id, is_active=True)
    return user


class CitizenAccountsListTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='ca-admin', password='pw', role='ADMIN', email='ca-admin@x.test')
        cls.focal = User.objects.create_user(username='ca-focal', password='pw', role='EVALUATOR', email='ca-focal@x.test')
        cls.ana = farmer('Ana', 'Santos', 'Samara')
        cls.ben = farmer('Ben', 'Reyes', 'Dulao')
        cls.never = farmer('Never', 'Setup')
        cls.noshell = farmer('No', 'Account')
        cls.carl = fisher('Carlo', 'Dizon', 'Samara')
        cls.ana_user = account('FARMER', cls.ana, email='ana@x.test', signed_in=timezone.now() - timedelta(days=1))
        cls.ben_user = account('FARMER', cls.ben, waiting=True, email='ben@x.test')
        account('FARMER', cls.never, active=False)
        cls.carl_user = account('FISHERFOLK', cls.carl, email='carlo@x.test', signed_in=timezone.now())

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def get(self, **params):
        response = self.client.get(URL, params)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def names(self, **params):
        return [row['name'] for row in self.get(**params)['results']]

    def test_only_activated_farmers_are_listed_by_name_with_their_details(self):
        data = self.get()
        self.assertEqual([r['name'] for r in data['results']], [self.ben.full_name, self.ana.full_name])   # by last name
        self.assertEqual(data['count'], 2)
        self.assertEqual(data['totals'], {'FARMER': 2, 'FISHERFOLK': 1})
        ben, ana = data['results']
        self.assertEqual((ana['record_id'], ana['record_type'], ana['rsbsa_number'], ana['barangay'], ana['email'], ana['status']),
                         (self.ana.id, 'FARMER', self.ana.rsbsa_number, 'Samara', 'ana@x.test', 'signed_in'))
        self.assertTrue(ana['last_login'])
        self.assertIsNone(ana['sign_in_by'])
        self.assertEqual(ben['status'], 'waiting')
        self.assertTrue(ben['sign_in_by'])
        self.assertIsNone(ben['last_login'])

    def test_no_password_or_token_is_ever_answered(self):
        row = self.get()['results'][0]
        self.assertEqual(sorted(row), ['account_id', 'barangay', 'email', 'last_login', 'name', 'record_id', 'record_type', 'rsbsa_number', 'sign_in_by', 'status'])

    def test_the_fisherfolk_tab(self):
        self.assertEqual(self.names(type='FISHERFOLK'), [self.carl.full_name])

    def test_search_by_name_rsbsa_number_or_email_and_filters(self):
        self.assertEqual(self.names(search='santos ana'), [self.ana.full_name])
        self.assertEqual(self.names(search=self.ben.rsbsa_number.replace('-', '')), [self.ben.full_name])
        self.assertEqual(self.names(search='ana@x'), [self.ana.full_name])
        self.assertEqual(self.names(search='never'), [])
        self.assertEqual(self.names(barangay='Dulao'), [self.ben.full_name])
        self.assertEqual(self.names(status='waiting'), [self.ben.full_name])
        self.assertEqual(self.names(status='signed_in'), [self.ana.full_name])
        self.assertEqual(self.get(search='santos')['totals'], {'FARMER': 2, 'FISHERFOLK': 1})   # the tab numbers ignore the filters

    def test_a_setup_that_ran_out_is_no_longer_listed(self):
        self.ben_user.temp_password_expires_at = timezone.now() - timedelta(hours=1)
        self.ben_user.save(update_fields=['temp_password_expires_at'])
        self.assertEqual(self.names(), [self.ana.full_name])

    def test_pages_of_twenty(self):
        for i in range(21):
            account('FARMER', farmer(f'Page{i:02d}', 'Zulu'))
        first = self.get()
        self.assertEqual((first['count'], first['page'], first['page_size'], len(first['results'])), (23, 1, 20, 20))
        self.assertEqual(len(self.get(page=2)['results']), 3)
        self.assertEqual(self.get(page=99)['results'], [])
        self.assertEqual(self.get(page='abc')['page'], 1)

    def test_staff_only(self):
        self.client.force_authenticate(self.focal)
        self.assertEqual(len(self.get()['results']), 2)
        self.client.force_authenticate(self.ana_user)
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.client.force_authenticate(None)
        self.assertIn(self.client.get(URL).status_code, (401, 403))
