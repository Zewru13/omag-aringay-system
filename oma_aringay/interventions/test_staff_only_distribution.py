"""Only OMAg staff (Admin and Focal Person) distribute assistance. An organization account reads what its members were given and
cannot record, change or take off anything."""
from django.utils import timezone

from interventions.test_distribution_removal import DOMAINS, URL as REMOVALS, User, make_citizen, make_org, make_person
from interventions.test_helpers import SCHEDULE
from rest_framework.test import APITestCase

KINDS = {
    'crop': dict(ids='farmer_ids', adhoc='/api/interventions/beneficiaries/adhoc/', detail='/api/interventions/beneficiaries/{}/detail/'),
    'fisheries': dict(ids='fisherfolk_ids', adhoc='/api/interventions/fisherfolk-beneficiaries/adhoc/',
                      detail='/api/interventions/fisherfolk-beneficiaries/{}/detail/'),
}


class StaffOnlyDistributionTests(APITestCase):
    def setUp(self):
        self.made = {}
        for domain, cfg in DOMAINS.items():
            org = make_org(cfg['org'], f'Only {domain}')
            person = make_person(domain, 'Mem')
            cfg['member'].objects.create(organization=org, is_active=True, date_joined=timezone.localdate(), **{cfg['person_field']: person})
            account = make_citizen(f'only-{domain}', cfg['link'], org.id)
            record = cfg['record'].objects.create(
                assistance_type=cfg['type'], date_given=timezone.localdate(), year=timezone.localdate().year,
                recorded_by=account, **{cfg['person_field']: person})
            self.made[domain] = (org, person, account, record)

    def body(self, domain):
        cfg = DOMAINS[domain]
        return {'assistance_type': cfg['type'], 'quantity': '1 set', 'date_given': str(timezone.localdate()),
                'year': timezone.localdate().year, **SCHEDULE}

    def test_an_organization_account_cannot_give_change_or_remove_assistance(self):
        for domain, cfg in DOMAINS.items():
            org, person, account, record = self.made[domain]
            kind = KINDS[domain]
            self.client.force_authenticate(account)
            tries = [
                ('post', cfg['distribute'].format(org.id), self.body(domain)),
                ('post', kind['adhoc'] + 'bulk/', {**self.body(domain), kind['ids']: [person.id]}),
                ('post', kind['adhoc'], {**self.body(domain), cfg['person_field']: person.id}),
                ('patch', kind['detail'].format(record.id), {'quantity': '9 sets'}),
                ('post', REMOVALS, {'domain': domain, 'record_ids': [record.id]}),
            ]
            for method, url, data in tries:
                r = getattr(self.client, method)(url, data, format='json')
                self.assertEqual(r.status_code, 403, f'{domain} {method} {url}: {r.content[:200]}')
            self.assertEqual(cfg['record'].objects.filter(removed_at__isnull=True).count(), 1, domain)

    def test_an_organization_account_still_reads_what_its_members_were_given(self):
        for domain, cfg in DOMAINS.items():
            _, _, account, record = self.made[domain]
            self.client.force_authenticate(account)
            self.assertEqual(self.client.get(cfg['history']).status_code, 200, domain)
            self.assertEqual(self.client.get(KINDS[domain]['detail'].format(record.id)).status_code, 200, domain)

    def test_the_admin_and_a_focal_person_distribute(self):
        for role in ('ADMIN', 'EVALUATOR'):
            staff = User.objects.create_user(username=f'only-{role}', password='pw', role=role, email=f'only-{role}@x.test')
            self.client.force_authenticate(staff)
            for domain, cfg in DOMAINS.items():
                org, _, _, _ = self.made[domain]
                r = self.client.post(cfg['distribute'].format(org.id), {**self.body(domain), 'dry_run': True}, format='json')
                self.assertEqual(r.status_code, 200, f'{role} {domain}: {r.content[:200]}')

    def test_an_organization_sees_what_the_office_distributes_to_it(self):
        admin = User.objects.create_user(username='only-giver', password='pw', role='ADMIN', email='only-giver@x.test')
        for domain, cfg in DOMAINS.items():
            org, _, account, record = self.made[domain]
            self.client.force_authenticate(admin)
            r = self.client.post(cfg['distribute'].format(org.id), self.body(domain), format='json')
            self.assertEqual(r.status_code, 200, r.content[:200])
            given = {row['record_id'] for row in r.json()['results'] if row['status'] == 'created'}
            self.assertEqual(len(given), 1, r.content[:300])
            self.client.force_authenticate(account)
            listed = {m['record_id'] for group in self.client.get(cfg['history']).json() for m in group['members']}
            self.assertEqual(listed, given | {record.id}, domain)   # the office's, and what the account recorded before

    def test_another_organization_does_not_see_it(self):
        admin = User.objects.create_user(username='only-giver2', password='pw', role='ADMIN', email='only-giver2@x.test')
        for domain, cfg in DOMAINS.items():
            org, _, _, _ = self.made[domain]
            other = make_org(cfg['org'], f'Other {domain}')
            account = make_citizen(f'other-{domain}', cfg['link'], other.id)
            self.client.force_authenticate(admin)
            self.client.post(cfg['distribute'].format(org.id), self.body(domain), format='json')
            self.client.force_authenticate(account)
            self.assertEqual(self.client.get(cfg['history']).json(), [], domain)
