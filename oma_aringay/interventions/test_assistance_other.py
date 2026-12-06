"""Other in the distribution form: a type of assistance typed by hand, and a type of item typed by hand (equipment, seed, fertilizer, training, feed,
fishing gear, fingerlings), are accepted and then added to the Assistance Settings lists when the distribution is saved (never by the review, which
only checks), so they are in the dropdowns next time. An Admin or Focal Person adds to the lists; an organization account's distribution is saved
with what it typed and the lists stay as they are.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import itertools
from datetime import date

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from associations.models import FarmersOrganization, FarmersOrganizationMember
from farmers.models import Farmer
from fisheries.models import Fisherfolk
from interventions.models import AssistanceCustomType, AssistanceOption, BeneficiaryRecord, FisherfolkBeneficiaryRecord
from interventions.test_distribution_members import make_citizen, make_org
from interventions.test_helpers import SCHEDULE

_N = itertools.count(1)
User = get_user_model()
CHOICES = '/api/interventions/assistance-choices/'

DOMAINS = {
    'crop': dict(bulk='/api/interventions/beneficiaries/adhoc/bulk/', ids='farmer_ids', record=BeneficiaryRecord),
    'fisheries': dict(bulk='/api/interventions/fisherfolk-beneficiaries/adhoc/bulk/', ids='fisherfolk_ids', record=FisherfolkBeneficiaryRecord),
}


def make_people():
    n = next(_N)
    return {
        'crop': Farmer.objects.create(rsbsa_number='01-033-02-019-%06d' % (960000 + n), first_name='Oth', last_name='Er', gender='Male',
                                      birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single'),
        'fisheries': Fisherfolk.objects.create(rsbsa_number='01-033-02-019-%06d' % (961000 + n), first_name='Oth', last_name='Fish',
                                               gender='Male', birthdate=date(1990, 1, 1), barangay='Alaska', fisherfolk_type='Inland'),
    }


class AssistanceOtherTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='ao-admin', password='pw', role='ADMIN', email='ao-admin@x.test')
        cls.focal = User.objects.create_user(username='ao-focal', password='pw', role='EVALUATOR', email='ao-focal@x.test')

    def setUp(self):
        self.client.force_authenticate(self.admin)
        self.today = timezone.localdate().isoformat()
        self.people = make_people()

    def give(self, domain, dry_run=False, **over):
        cfg = DOMAINS[domain]
        body = {cfg['ids']: [self.people[domain].id], 'assistance_type': 'Pesticide', 'new_assistance_type': True, 'source_agencies': ['DA'],
                'quantity': '2 box', **SCHEDULE, 'date_given': self.today, **over}
        if dry_run:
            body['dry_run'] = True
        return self.client.post(cfg['bulk'], body, format='json')

    def types(self, domain):
        return list(AssistanceCustomType.objects.filter(domain=domain).order_by('name').values_list('name', flat=True))

    def items(self, domain, kind):
        return list(AssistanceOption.objects.filter(domain=domain, kind=kind).order_by('name').values_list('name', flat=True))

    # ── a type typed under Other
    def test_a_new_type_is_refused_unless_the_form_says_it_was_typed_under_other(self):
        for domain in DOMAINS:
            r = self.give(domain, new_assistance_type=False)
            self.assertEqual(r.status_code, 400, (domain, r.content))
            self.assertIn('assistance_type', r.json())
            self.assertEqual(self.types(domain), [])

    def test_the_review_accepts_a_new_type_but_adds_nothing(self):
        for domain in DOMAINS:
            r = self.give(domain, dry_run=True)
            self.assertEqual(r.status_code, 200, (domain, r.content))
            self.assertEqual([x['status'] for x in r.json()['results']], ['would_create'])
            self.assertEqual(self.types(domain), [])
            self.assertEqual(DOMAINS[domain]['record'].objects.count(), 0)

    def test_saving_adds_the_type_to_the_list_for_that_domain_only_and_it_is_offered_next_time(self):
        for domain in DOMAINS:
            r = self.give(domain, assistance_type='  Pesticide   Spray ')
            self.assertEqual(r.status_code, 200, (domain, r.content))
            self.assertEqual([x['status'] for x in r.json()['results']], ['created'])
            self.assertEqual(DOMAINS[domain]['record'].objects.get().assistance_type, 'Pesticide Spray')
            self.assertEqual(self.types(domain), ['Pesticide Spray'])
            self.assertEqual(self.client.get(CHOICES, {'domain': domain}).json()['types'], ['Pesticide Spray'])
            other = 'fisheries' if domain == 'crop' else 'crop'
            self.assertEqual(self.types(other), [] if domain == 'crop' else ['Pesticide Spray'])   # the other domain's list is its own

    def test_a_focal_person_adds_to_the_lists_too(self):
        self.client.force_authenticate(self.focal)
        self.assertEqual(self.give('crop').status_code, 200)
        self.assertEqual(self.types('crop'), ['Pesticide'])

    def test_a_type_already_in_the_list_is_used_as_it_is_spelled_there_and_not_added_twice(self):
        AssistanceCustomType.objects.create(domain='crop', name='Pesticide')
        r = self.give('crop', assistance_type='pesti-cide')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(BeneficiaryRecord.objects.get().assistance_type, 'Pesticide')
        self.assertEqual(self.types('crop'), ['Pesticide'])

    def test_a_built_in_type_typed_by_hand_is_that_type(self):
        r = self.give('crop', assistance_type='seeds', seed_type='Local')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(BeneficiaryRecord.objects.get().assistance_type, 'Seeds')
        self.assertEqual(self.types('crop'), [])

    def test_a_name_longer_than_a_record_can_hold_is_refused_and_nothing_is_saved(self):
        r = self.give('crop', assistance_type='X' * 31)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual((self.types('crop'), BeneficiaryRecord.objects.count()), ([], 0))

    def test_nothing_is_added_when_no_record_was_saved(self):
        # the person does not exist, so the only answer is an error row
        r = self.give('crop', farmer_ids=[999999])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([x['status'] for x in r.json()['results']], ['error'])
        self.assertEqual(self.types('crop'), [])

    # ── a type of item typed under Other
    def test_a_new_type_of_item_joins_the_list_of_its_assistance_type(self):
        cases = (
            ('crop', 'Equipment', 'equipment_type', 'equipment', 'Zed Tractor'),
            ('crop', 'Seeds', 'seed_type', 'seed', 'Zed Corn'),
            ('crop', 'Fertilizer', 'fertilizer_type', 'fertilizer', 'Zed 99-99-99'),
            ('crop', 'Training', 'training_type', 'training', 'Zed Farming'),
            ('fisheries', 'Feed', 'item_type', 'feed', 'Zed Pellet'),
            ('fisheries', 'Fishing Gear', 'item_type', 'gear', 'Zed Net'),
            ('fisheries', 'Fingerlings/Seeds', 'item_type', 'fingerling', 'Zed Fish'),
            ('fisheries', 'Equipment', 'equipment_type', 'equipment', 'Zed Aerator'),
        )
        for domain, kind, field, list_kind, name in cases:
            with self.subTest(domain=domain, kind=kind):
                extra = {'training_duration_days': 1} if kind == 'Training' else {}
                r = self.give(domain, assistance_type=kind, new_assistance_type=False, **{field: f'  {name} '}, **extra)
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual([x['status'] for x in r.json()['results']], ['created'])
                self.assertEqual(self.items(domain, list_kind).count(name), 1)
                self.assertEqual(self.client.get(CHOICES, {'domain': domain}).json()[list_kind].count(name), 1)
                self.people = make_people()   # a new person, so the 30-day repeat warning does not ask

    def test_a_type_of_item_already_in_the_list_is_not_added_twice_and_the_review_adds_nothing(self):
        AssistanceOption.objects.create(domain='crop', kind='equipment', name='Zed Tractor')
        before = self.items('crop', 'equipment')
        self.assertEqual(self.give('crop', assistance_type='Equipment', new_assistance_type=False, equipment_type='zed-tractor').status_code, 200)
        self.assertEqual(self.items('crop', 'equipment'), before)
        self.people = make_people()
        self.assertEqual(self.give('crop', dry_run=True, assistance_type='Equipment', new_assistance_type=False, equipment_type='Brand New').status_code, 200)
        self.assertEqual(self.items('crop', 'equipment'), before)

    def test_a_new_type_and_a_new_item_are_added_together(self):
        # a new type of assistance has no list of items, so only the type is added
        before = self.items('crop', 'equipment')
        r = self.give('crop', equipment_type='Ignored')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((self.types('crop'), self.items('crop', 'equipment')), (['Pesticide'], before))

    # ── a cooperative's own account
    def test_an_organization_account_may_type_a_name_but_does_not_change_the_lists(self):
        org = make_org(FarmersOrganization, 'Other Coop')
        person = Farmer.objects.create(rsbsa_number='01-033-02-019-%06d' % (962000 + next(_N)), first_name='Mem', last_name='Ber',
                                       gender='Male', birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single')
        FarmersOrganizationMember.objects.create(organization=org, farmer=person, date_joined=date(2025, 1, 1), is_main=True)
        self.client.force_authenticate(make_citizen('ao-coop', 'FARMERS_ORG', org.id))
        body = {'assistance_type': 'Pesticide', 'new_assistance_type': True, 'source_agencies': ['DA'], 'quantity': '2 box', **SCHEDULE,
                'date_given': self.today}
        r = self.client.post(f'/api/organizations/farmers/{org.id}/distribute-assistance/', body, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([x['status'] for x in r.json()['results']], ['created'])
        self.assertEqual(BeneficiaryRecord.objects.get().assistance_type, 'Pesticide')
        self.assertEqual(self.types('crop'), [])

    def test_a_staff_distribution_to_an_organization_adds_the_names(self):
        org = make_org(FarmersOrganization, 'Staff Coop')
        person = Farmer.objects.create(rsbsa_number='01-033-02-019-%06d' % (963000 + next(_N)), first_name='Mem', last_name='Ber',
                                       gender='Male', birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single')
        FarmersOrganizationMember.objects.create(organization=org, farmer=person, date_joined=date(2025, 1, 1), is_main=True)
        url = f'/api/organizations/farmers/{org.id}/distribute-assistance/'
        body = {'assistance_type': 'Pesticide', 'new_assistance_type': True, 'source_agencies': ['DA'], 'quantity': '2 box', **SCHEDULE,
                'date_given': self.today}
        self.assertEqual(self.client.post(url, {**body, 'dry_run': True}, format='json').status_code, 200)
        self.assertEqual(self.types('crop'), [])
        self.assertEqual(self.client.post(url, body, format='json').status_code, 200)
        self.assertEqual(self.types('crop'), ['Pesticide'])
        refused = self.client.post(url, {**body, 'assistance_type': 'Fungicide', 'new_assistance_type': False}, format='json')
        self.assertEqual(refused.status_code, 400, refused.content)
