"""Registering a farmer or fisherfolk into more than one organization at once: the chosen one is Main, the others are ordinary memberships."""
from datetime import date

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from farmers.models import Farmer
from fisheries.models import Fisherfolk

from .models import FarmersOrganization, FisherfolkOrganization

DOMAINS = {
    'farmers': dict(url='/api/farmers/', org=FarmersOrganization, person=Farmer, memberships='farmer_organizations',
                    main='farmers_organization',
                    rsbsa='01-033-02-005-990777'),
    'fisherfolk': dict(url='/api/fisheries/fisherfolk/', org=FisherfolkOrganization, person=Fisherfolk, memberships='fisherfolk_organizations',
                       main='fisherfolk_organization', rsbsa='01-033-02-005-990778'),
}

class RegistrationOrganizationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(username='reg-org-adm', password='pw', role='ADMIN', email='ro@x.test')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def orgs(self, domain, count):
        return [DOMAINS[domain]['org'].objects.create(
            name=f'{domain} org {n}', barangay='Alaska', registration_number=f'RO-{domain}-{n}', date_organized=date(2020, 1, 1),
            date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='Pat Contact', contact_number='09171234567')
            for n in range(count)]

    def register(self, domain, **over):
        body = {'rsbsa_number': DOMAINS[domain]['rsbsa'], 'first_name': 'Multi', 'last_name': 'Member', 'gender': 'Male', 'birthdate': '1990-01-01',
                'barangay': 'Alaska', 'civil_status': 'Single', 'contact_number': '09171234567'}
        body.update(over)
        return self.client.post(DOMAINS[domain]['url'], body, format='json')

    def memberships(self, domain):
        person = DOMAINS[domain]['person'].objects.get(rsbsa_number=DOMAINS[domain]['rsbsa'])
        return sorted((m.organization_id, m.is_main) for m in getattr(person, DOMAINS[domain]['memberships']).all())

    def test_the_main_organization_and_the_others_are_all_joined(self):
        for domain in DOMAINS:
            with self.subTest(domain):
                a, b, c = self.orgs(domain, 3)
                r = self.register(domain, **{DOMAINS[domain]['main']: b.pk, 'other_organizations': [a.pk, c.pk]})
                self.assertEqual(r.status_code, 201, r.content)
                self.assertEqual(self.memberships(domain), [(a.pk, False), (b.pk, True), (c.pk, False)])

    def test_an_organization_named_twice_is_joined_once(self):
        for domain in DOMAINS:
            with self.subTest(domain):
                a, b = self.orgs(domain, 2)
                r = self.register(domain, **{DOMAINS[domain]['main']: a.pk, 'other_organizations': [a.pk, b.pk, b.pk]})
                self.assertEqual(r.status_code, 201, r.content)
                self.assertEqual(self.memberships(domain), [(a.pk, True), (b.pk, False)])

    def test_other_organizations_without_a_main_one_are_refused(self):
        for domain in DOMAINS:
            with self.subTest(domain):
                (a,) = self.orgs(domain, 1)
                r = self.register(domain, other_organizations=[a.pk])
                self.assertEqual(r.status_code, 400, r.content)
                self.assertIn('other_organizations', r.json())
                self.assertFalse(DOMAINS[domain]['person'].objects.filter(rsbsa_number=DOMAINS[domain]['rsbsa']).exists())

    def test_an_unknown_organization_saves_nobody(self):
        for domain in DOMAINS:
            with self.subTest(domain):
                (a,) = self.orgs(domain, 1)
                r = self.register(domain, **{DOMAINS[domain]['main']: a.pk, 'other_organizations': [999999]})
                self.assertEqual(r.status_code, 400, r.content)
                self.assertFalse(DOMAINS[domain]['person'].objects.filter(rsbsa_number=DOMAINS[domain]['rsbsa']).exists())
