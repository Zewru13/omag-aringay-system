"""A farmers' cooperative reports disasters for its members: one member's crops at a time, saved under the member, with the cooperative as the one
who logged it. It can then open those members' disaster logs and mark them recovered. Every current member counts, with or without an account of
their own; once a member leaves, the cooperative can no longer see or change anything of theirs.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from accounts.models import UserLinkedRecord
from associations.models import FarmersOrganization, FarmersOrganizationMember, FisherfolkOrganization
from core.models import Notification
from production.models import CropDisasterReport, CropMonitoringRecord
from production.test_crop_disaster_multi import make_citizen, make_farmer, make_record

MULTI = '/api/production/disasters/multi/'
LOGS = '/api/production/disaster-logs/'


def make_org(model, name, number):
    return model.objects.create(
        name=name, barangay='Alaska', registration_number=number, date_organized=date(2020, 1, 1), date_registered=date(2020, 2, 1),
        registration_agency='SEC', contact_person='Pat Contact', contact_number='09171234567')


def activate(farmer, username):
    return make_citizen(username, 'FARMER', farmer.id)


class CooperativeCropDisasterTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(username='cd-admin', password='pw', role='ADMIN', email='cd-admin@x.test')
        cls.org = make_org(FarmersOrganization, 'Disaster Farmers', 'CD-00001')
        cls.other_org = make_org(FarmersOrganization, 'Other Farmers', 'CD-00002')
        cls.fish_org = make_org(FisherfolkOrganization, 'Disaster Fishers', 'CD-00003')
        cls.ana, cls.ben, cls.cora = make_farmer('Ana'), make_farmer('Ben'), make_farmer('Cora')   # Cora also has an account of her own
        cls.out, cls.gone = make_farmer('Outsider'), make_farmer('Gone')
        for farmer in (cls.ana, cls.ben, cls.cora):
            FarmersOrganizationMember.objects.create(organization=cls.org, farmer=farmer, date_joined=date(2025, 1, 1), is_main=True)
        FarmersOrganizationMember.objects.create(organization=cls.other_org, farmer=cls.out, date_joined=date(2025, 1, 1), is_main=True)
        FarmersOrganizationMember.objects.create(organization=cls.org, farmer=cls.gone, date_joined=date(2025, 1, 1), is_main=True, is_active=False)
        cls.a1, cls.a2 = make_record(cls.ana, '2.00'), make_record(cls.ana, '1.00')
        cls.a_harvested = make_record(cls.ana, '1.00', status='Harvested')
        cls.b1, cls.c1 = make_record(cls.ben, '1.00'), make_record(cls.cora, '1.00')
        cls.o1, cls.g1 = make_record(cls.out, '1.00'), make_record(cls.gone, '1.00')
        cls.cora_user = activate(cls.cora, 'cd-cora')
        cls.coop = make_citizen('cd-coop', 'FARMERS_ORG', cls.org.id)
        cls.fish_coop = make_citizen('cd-fishcoop', 'FISHERFOLK_ORG', cls.fish_org.id)

    def setUp(self):
        self.client.force_authenticate(self.coop)

    def report(self, *records, **over):
        body = {'disaster_type': 'Typhoon', 'date_of_occurrence': '2026-09-01', 'estimated_damage': 'Flattened by wind',
                'crops': [{'monitoring_record': r.id, 'area_affected_ha': '0.50'} for r in records]}
        body.update(over)
        return self.client.post(MULTI, body, format='json')

    def office_log(self, record):
        return CropDisasterReport.objects.create(monitoring_record=record, disaster_type='Flood', date_of_occurrence=date(2026, 9, 2),
                                                 area_affected_ha='0.50', reported_by=self.admin)

    def listed(self):
        r = self.client.get(LOGS)
        self.assertEqual(r.status_code, 200, r.content)
        rows = r.json()
        return sorted(row['id'] for row in (rows['results'] if isinstance(rows, dict) else rows))

    # ── reporting
    def test_a_cooperative_reports_a_disaster_on_one_members_crops(self):
        r = self.report(self.a1, self.a2)
        self.assertEqual(r.status_code, 201, r.content)
        reports = CropDisasterReport.objects.order_by('id')
        self.assertEqual([x.monitoring_record_id for x in reports], [self.a1.id, self.a2.id])
        self.assertEqual({x.reported_by_id for x in reports}, {self.coop.id})
        self.assertTrue(Notification.objects.filter(recipient=self.admin).exists())

    def test_refused_for_an_outsider_a_former_member_and_the_other_kind_of_cooperative(self):
        for record in (self.o1, self.g1):
            r = self.report(record)
            self.assertEqual(r.status_code, 403, r.content)
        self.client.force_authenticate(self.fish_coop)
        self.assertEqual(self.report(self.a1).status_code, 403)
        self.assertEqual(CropDisasterReport.objects.count(), 0)

    def test_a_member_with_an_account_of_their_own_counts_too(self):
        self.assertEqual(self.report(self.c1).status_code, 201)

    def test_crops_of_two_members_in_one_report_are_refused(self):
        r = self.report(self.a1, self.b1)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(CropDisasterReport.objects.count(), 0)

    def test_a_harvested_crop_is_refused(self):
        r = self.report(self.a_harvested)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(CropDisasterReport.objects.count(), 0)

    # ── seeing and recovering
    def test_the_cooperative_lists_and_opens_the_disasters_of_those_members_only(self):
        mine, office, hers = self.office_log(self.b1), self.office_log(self.a1), self.office_log(self.c1)
        self.office_log(self.o1)
        self.office_log(self.g1)
        self.assertEqual(self.listed(), sorted([mine.id, office.id, hers.id]))
        self.assertEqual(self.client.get(f'{LOGS}{office.id}/').status_code, 200)
        self.assertEqual(self.client.get(f'{LOGS}{hers.id}/').status_code, 200)

    def test_the_cooperative_marks_a_members_disaster_recovered(self):
        log = self.office_log(self.a1)
        r = self.client.post(f'/api/production/disasters/{log.id}/resolve/', {'recovery_note': 'Replanted'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        log.refresh_from_db()
        self.assertEqual((log.status, log.recovered_by_id), ('Recovered', self.coop.id))
        hers = self.office_log(self.o1)
        r = self.client.post(f'/api/production/disasters/{hers.id}/resolve/', {'recovery_note': 'No'}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.client.force_authenticate(self.fish_coop)
        r = self.client.post(f'/api/production/disasters/{self.office_log(self.a2).id}/resolve/', {'recovery_note': 'No'}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(self.client.get(LOGS).status_code, 403)

    def test_access_ends_when_the_member_leaves(self):
        self.office_log(self.a1)
        FarmersOrganizationMember.objects.filter(farmer=self.ana).update(is_active=False)
        self.assertEqual(self.listed(), [])
        r = self.report(self.a1)
        self.assertEqual(r.status_code, 403, r.content)

    def test_a_farmer_account_still_sees_and_reports_only_their_own(self):
        own = self.office_log(self.c1)
        self.office_log(self.a1)
        self.client.force_authenticate(self.cora_user)
        self.assertEqual(self.listed(), [own.id])
        self.assertEqual(self.report(self.a1).status_code, 403)
        self.assertEqual(self.report(self.c1).status_code, 201)
