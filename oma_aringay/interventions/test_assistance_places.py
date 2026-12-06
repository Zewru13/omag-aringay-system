"""Distribution Places (Assistance Settings): the list behind the Distribution Place dropdown of the distribution forms. Everyone signed in reads
it; an Admin or Focal Person adds, renames and deletes. A place typed under Other joins the list when a distribution is saved by an Admin or
Focal Person (never by the review), a name already in the list is not added twice, and the list starts from the places already used in saved
distributions. Past distributions keep the place they were saved with.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import importlib
import itertools
from datetime import date

from django.apps import apps
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from associations.models import FarmersOrganization, FarmersOrganizationMember
from farmers.models import Farmer
from fisheries.models import Fisherfolk
from interventions.models import AssistancePlace, BeneficiaryRecord, FisherfolkBeneficiaryRecord
from interventions.test_distribution_members import make_citizen, make_org
from interventions.test_helpers import SCHEDULE

_N = itertools.count(1)
User = get_user_model()
PLACES = '/api/interventions/places/'
BULK = {'crop': ('/api/interventions/beneficiaries/adhoc/bulk/', 'farmer_ids'),
        'fisheries': ('/api/interventions/fisherfolk-beneficiaries/adhoc/bulk/', 'fisherfolk_ids')}


def make_people():
    n = next(_N)
    return {
        'crop': Farmer.objects.create(rsbsa_number='01-033-02-019-%06d' % (940000 + n), first_name='Pla', last_name='Ce', gender='Male',
                                      birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single'),
        'fisheries': Fisherfolk.objects.create(rsbsa_number='01-033-02-019-%06d' % (941000 + n), first_name='Pla', last_name='Fish',
                                               gender='Male', birthdate=date(1990, 1, 1), barangay='Alaska', fisherfolk_type='Inland'),
    }


class AssistancePlaceTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='ap-admin', password='pw', role='ADMIN', email='ap-admin@x.test')
        cls.focal = User.objects.create_user(username='ap-focal', password='pw', role='EVALUATOR', email='ap-focal@x.test')
        cls.citizen = User.objects.create_user(username='ap-cit', password='pw', role='CITIZEN', email='ap-cit@x.test')

    def setUp(self):
        self.client.force_authenticate(self.admin)
        self.today = timezone.localdate().isoformat()
        self.people = make_people()

    def names(self):
        return list(AssistancePlace.objects.order_by('name').values_list('name', flat=True))

    # ── the list itself
    def test_everyone_signed_in_reads_and_staff_change_the_list(self):
        AssistancePlace.objects.create(name='Barangay Hall')
        for user in (self.admin, self.focal, self.citizen):
            self.client.force_authenticate(user)
            self.assertEqual([p['name'] for p in self.client.get(PLACES).json()], ['Barangay Hall'], user.role)
        self.client.force_authenticate(self.citizen)
        self.assertEqual(self.client.post(PLACES, {'name': 'Gym'}, format='json').status_code, 403)
        self.client.force_authenticate(None)
        self.assertIn(self.client.get(PLACES).status_code, (401, 403))
        for user in (self.admin, self.focal):
            self.client.force_authenticate(user)
            r = self.client.post(PLACES, {'name': f'  Gym   of {user.role} '}, format='json')
            self.assertEqual(r.status_code, 201, r.content)
            self.assertEqual(r.json()['name'], f'Gym of {user.role}')

    def test_a_name_is_added_once_whatever_the_capitals_spaces_and_punctuation(self):
        self.assertEqual(self.client.post(PLACES, {'name': 'Municipal Gym'}, format='json').status_code, 201)
        r = self.client.post(PLACES, {'name': 'municipal-gym.'}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('name', r.json())
        self.assertEqual(self.client.post(PLACES, {'name': '  '}, format='json').status_code, 400)
        self.assertEqual(self.client.post(PLACES, {'name': 'X' * 201}, format='json').status_code, 400)

    def test_a_place_is_renamed_and_deleted_and_saved_distributions_keep_their_place(self):
        place = AssistancePlace.objects.create(name='Old Hall')
        bulk, ids = BULK['crop']
        self.client.post(bulk, {ids: [self.people['crop'].id], 'assistance_type': 'Seeds', 'seed_type': 'Local', 'source_agencies': ['DA'],
                                'quantity': '1 kg', **SCHEDULE, 'distribution_place': 'Old Hall', 'date_given': self.today}, format='json')
        self.assertEqual(self.client.patch(f'{PLACES}{place.id}/', {'name': 'New Hall'}, format='json').status_code, 200)
        self.assertEqual(self.names(), ['New Hall'])
        self.assertEqual(BeneficiaryRecord.objects.get().distribution_place, 'Old Hall')
        self.client.force_authenticate(self.citizen)
        self.assertEqual(self.client.delete(f'{PLACES}{place.id}/').status_code, 403)
        self.client.force_authenticate(self.focal)
        self.assertEqual(self.client.delete(f'{PLACES}{place.id}/').status_code, 204)
        self.assertEqual(self.names(), [])
        self.assertEqual(BeneficiaryRecord.objects.get().distribution_place, 'Old Hall')

    # ── the list starts from the places already used
    def test_the_list_starts_from_the_places_already_used_once_each(self):
        farmer, fisher = self.people['crop'], self.people['fisheries']
        base = dict(assistance_type='Seeds', quantity='1 kg', date_given=date(2026, 1, 5))
        for place in ('Barangay Hall', 'barangay  hall', 'Barangay Hall', 'Municipal Gym', '', '   '):
            BeneficiaryRecord.objects.create(farmer=farmer, distribution_place=place, **base)
        FisherfolkBeneficiaryRecord.objects.create(fisherfolk=fisher, distribution_place='Fish Port', **base)
        FisherfolkBeneficiaryRecord.objects.create(fisherfolk=fisher, distribution_place='MUNICIPAL GYM', **base)
        importlib.import_module('interventions.migrations.0029_assistance_place').places_already_used(apps, None)
        self.assertEqual(self.names(), ['Barangay Hall', 'Fish Port', 'Municipal Gym'])   # the spelling used most often wins

    # ── a place typed under Other joins the list when the distribution is saved
    def give(self, domain, dry_run=False, **over):
        bulk, ids = BULK[domain]
        body = {ids: [self.people[domain].id], 'assistance_type': 'Cash Assistance' if domain == 'crop' else 'Cash Assistance', 'source_agencies': ['DA'],
                'quantity': '500', **SCHEDULE, 'distribution_place': 'Barangay Hall', 'date_given': self.today, **over}
        if dry_run:
            body['dry_run'] = True
        return self.client.post(bulk, body, format='json')

    def test_a_typed_place_joins_the_list_only_when_a_distribution_is_saved(self):
        for domain in BULK:
            self.assertEqual(self.give(domain, dry_run=True, distribution_place='  Market  Hall ').status_code, 200)
            self.assertEqual(self.names(), [])
            r = self.give(domain, distribution_place='  Market  Hall ')
            self.assertEqual([x['status'] for x in r.json()['results']], ['created'], (domain, r.content))
            self.assertEqual(self.names(), ['Market Hall'])
            self.people = make_people()
            r = self.give(domain, distribution_place='market-hall')   # already there: not added twice
            self.assertEqual([x['status'] for x in r.json()['results']], ['created'])
            self.assertEqual(self.names(), ['Market Hall'])
            AssistancePlace.objects.all().delete()

    def test_nothing_is_added_when_nothing_was_saved_or_by_an_organization_account(self):
        r = self.give('crop', farmer_ids=[999999], distribution_place='Nowhere Hall')
        self.assertEqual([x['status'] for x in r.json()['results']], ['error'])
        self.assertEqual(self.names(), [])
        org = make_org(FarmersOrganization, 'Place Coop')
        FarmersOrganizationMember.objects.create(organization=org, farmer=self.people['crop'], date_joined=date(2025, 1, 1), is_main=True)
        self.client.force_authenticate(make_citizen('ap-coop', 'FARMERS_ORG', org.id))
        body = {'assistance_type': 'Cash Assistance', 'source_agencies': ['DA'], 'quantity': '500', **SCHEDULE, 'distribution_place': 'Coop Yard',
                'date_given': self.today}
        r = self.client.post(f'/api/organizations/farmers/{org.id}/distribute-assistance/', body, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(BeneficiaryRecord.objects.get().distribution_place, 'Coop Yard')
        self.assertEqual(self.names(), [])
