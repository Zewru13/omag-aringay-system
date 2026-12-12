"""A fisherfolk cooperative reports disasters for its members: the ponds/cages of one member's stocks at a time, saved under the member, with the
cooperative as the one who logged it, and submitted to the Admin like a fisherfolk's own report. It can then open those members' reports and mark
them recovered. Every current member counts, with or without an account of their own; once a member leaves, the cooperative can no longer see or
change anything of theirs.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import UserLinkedRecord
from associations.models import FarmersOrganization, FisherfolkOrganization, FisherfolkOrganizationMember
from fisheries.models import FisheriesDisasterReport, Fisherfolk, SpeciesCategory, SpeciesOption, StockingRecord
from monitoring.models import AquacultureProductionCycle, AquacultureProductionUnit

BASE = '/api/fisheries/disaster-reports/'
TARGETS = BASE + 'member-targets/'
CREATE = BASE + 'stocks/'
_N = itertools.count(1)
User = get_user_model()


def make_fisher(first):
    return Fisherfolk.objects.create(
        first_name=first, last_name='Coop', gender='Male', birthdate=date(1990, 1, 1), barangay='Poblacion', fisherfolk_type='Aquaculture',
        rsbsa_number='01-033-02-019-%06d' % (983000 + next(_N)))


def make_citizen(username, record_type, record_id):
    user = User.objects.create_user(username=username, password='pw', role='CITIZEN', email=f'{username}@x.test')
    UserLinkedRecord.objects.create(user=user, record_type=record_type, record_id=record_id, is_active=True)
    return user


def make_org(model, name, number):
    return model.objects.create(
        name=name, barangay='Alaska', registration_number=number, date_organized=date(2020, 1, 1), date_registered=date(2020, 2, 1),
        registration_agency='SEC', contact_person='Pat Contact', contact_number='09171234567')


class CooperativeFisheriesDisasterTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='cf-admin', password='pw', role='ADMIN', email='cf-admin@x.test')
        category, _ = SpeciesCategory.objects.get_or_create(name='Fish')
        cls.species = SpeciesOption.objects.create(
            species_name='CF Tilapia', category=category, culture_environment='Freshwater', culture_duration_days=120,
            default_survival_rate_pct=Decimal('80'), default_avg_body_weight_kg=Decimal('0.25'))
        cls.org = make_org(FisherfolkOrganization, 'Disaster Fishers', 'CF-00001')
        cls.other_org = make_org(FisherfolkOrganization, 'Other Fishers', 'CF-00002')
        cls.farm_org = make_org(FarmersOrganization, 'Disaster Farmers', 'CF-00003')
        cls.ana, cls.ben, cls.cora, cls.out = (make_fisher(n) for n in ('Ana', 'Ben', 'Cora', 'Outsider'))
        for member in (cls.ana, cls.ben, cls.cora):
            FisherfolkOrganizationMember.objects.create(organization=cls.org, fisherfolk=member, date_joined=date(2025, 1, 1), is_main=True)
        FisherfolkOrganizationMember.objects.create(organization=cls.other_org, fisherfolk=cls.out, date_joined=date(2025, 1, 1), is_main=True)
        cls.a, cls.a_units = cls._stock(cls.ana)
        cls.a_done, cls.a_done_units = cls._stock(cls.ana, status='Harvested')
        cls.b, cls.b_units = cls._stock(cls.ben)
        cls.c, cls.c_units = cls._stock(cls.cora)
        cls.o, cls.o_units = cls._stock(cls.out)
        cls.cora_user = make_citizen('cf-cora', 'FISHERFOLK', cls.cora.id)
        cls.coop = make_citizen('cf-coop', 'FISHERFOLK_ORG', cls.org.id)
        cls.farm_coop = make_citizen('cf-farmcoop', 'FARMERS_ORG', cls.farm_org.id)

    @classmethod
    def _stock(cls, owner, status='Stocked'):
        stocked = timezone.localdate() - timedelta(days=20)
        cycle = AquacultureProductionCycle.objects.create(
            fisherfolk=owner, cycle_name='Grow-out', species_farmed='CF Tilapia', culture_system='Fishpond', stocking_date=stocked)
        unit = AquacultureProductionUnit.objects.create(
            production_cycle=cycle, unit_type='pond', unit_number=1, length_m=Decimal('4'), width_m=Decimal('2'), size_sqm=Decimal('8'),
            fingerling_count=300)
        record = StockingRecord.objects.create(
            fisherfolk=owner, production_cycle=cycle, species=cls.species, culture_type='Pond', date_stocked=stocked, number_of_fingerlings=300,
            season='Dry', year=stocked.year, pond_location_barangay='Dulao')
        StockingRecord.objects.filter(pk=record.pk).update(status=status)
        record.refresh_from_db()
        return record, [unit]

    def setUp(self):
        self.client.force_authenticate(self.coop)

    def report(self, owner, stock, unit, **over):
        body = {'disaster_type': 'Typhoon', 'date_of_occurrence': str(timezone.localdate()), 'estimated_damage': 'Dike broke',
                'stock_losses': [{'stocking_record': stock.id, 'production_unit': unit.id, 'fingerlings_lost': 10, 'is_total_loss': False}]}
        if owner is not None:
            body['fisherfolk'] = owner.id
        body.update(over)
        return self.client.post(CREATE, body, format='json')

    def office_log(self, stock):
        return FisheriesDisasterReport.objects.create(stocking_record=stock, disaster_type='Flood', date_of_occurrence=timezone.localdate(),
                                                      reported_by=self.admin)

    def listed(self):
        r = self.client.get(BASE)
        self.assertEqual(r.status_code, 200, r.content)
        return sorted(row['id'] for row in r.json())

    # ── what can be picked
    def test_member_targets_list_only_loggable_members_stocks(self):
        r = self.client.get(TARGETS)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['member_count'], 3)   # Cora has an account of her own and counts too
        rows = r.json()['stocks']
        self.assertEqual(sorted(s['id'] for s in rows), sorted([self.a.id, self.b.id, self.c.id]))
        ana = next(s for s in rows if s['id'] == self.a.id)
        self.assertEqual((ana['member_id'], ana['member_name'], ana['species_name'], ana['number_of_fingerlings']),
                         (self.ana.id, self.ana.full_name, 'CF Tilapia', 300))
        self.assertEqual(ana['date_stocked'], str(self.a.date_stocked))
        for user in (self.farm_coop, self.cora_user, self.admin):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(TARGETS).status_code, 403, user.username)

    # ── reporting
    def test_a_cooperative_reports_a_disaster_on_one_members_stock(self):
        r = self.report(self.ana, self.a, self.a_units[0])
        self.assertEqual(r.status_code, 201, r.content)
        log = FisheriesDisasterReport.objects.get()
        self.assertEqual((log.stocking_record_id, log.reported_by_id, log.submitted_by_id), (self.a.id, self.coop.id, self.coop.id))
        self.assertEqual(log.submission_status, FisheriesDisasterReport.SubmissionStatus.SUBMITTED)

    def test_refused_for_an_outsider_a_farmers_cooperative_and_without_a_member(self):
        self.assertEqual(self.report(self.out, self.o, self.o_units[0]).status_code, 403)
        self.assertEqual(self.report(None, self.a, self.a_units[0]).status_code, 400)
        self.client.force_authenticate(self.farm_coop)
        self.assertEqual(self.report(self.ana, self.a, self.a_units[0]).status_code, 403)
        self.assertEqual(FisheriesDisasterReport.objects.count(), 0)

    def test_a_member_with_an_account_of_their_own_counts_too(self):
        self.assertEqual(self.report(self.cora, self.c, self.c_units[0]).status_code, 201)

    def test_a_stock_of_another_member_than_named_is_refused(self):
        self.assertEqual(self.report(self.ana, self.b, self.b_units[0]).status_code, 400)
        self.assertEqual(self.report(self.ana, self.c, self.c_units[0]).status_code, 400)
        self.assertEqual(FisheriesDisasterReport.objects.count(), 0)

    def test_a_harvested_stock_is_refused(self):
        self.assertEqual(self.report(self.ana, self.a_done, self.a_done_units[0]).status_code, 400)
        self.assertEqual(FisheriesDisasterReport.objects.count(), 0)

    def test_a_disaster_type_a_fisherfolk_cannot_choose_is_refused(self):
        self.assertEqual(self.report(self.ana, self.a, self.a_units[0], disaster_type='Pest Outbreak').status_code, 400)

    def test_pond_rows_of_a_member_stock_open_and_others_are_404(self):
        url = '/api/fisheries/stocking/{}/production-units/'
        self.assertEqual(self.client.get(url.format(self.a.id)).status_code, 200)
        self.assertEqual(self.client.get(url.format(self.c.id)).status_code, 200)
        self.assertEqual(self.client.get(url.format(self.o.id)).status_code, 404)
        self.client.force_authenticate(self.farm_coop)
        self.assertEqual(self.client.get(url.format(self.a.id)).status_code, 403)

    # ── seeing and recovering
    def test_the_cooperative_lists_opens_and_recovers_only_those_members_stock_reports(self):
        mine, hers, theirs = self.office_log(self.a), self.office_log(self.c), self.office_log(self.o)
        FisheriesDisasterReport.objects.create(fisherfolk=self.ana, disaster_type='Flood', date_of_occurrence=timezone.localdate(),
                                               reported_by=self.admin)   # equipment only: not part of what a cooperative handles
        self.assertEqual(self.listed(), sorted([mine.id, hers.id]))
        self.assertEqual(self.client.get(f'{BASE}{mine.id}/').status_code, 200)
        for other in (theirs,):
            self.assertEqual(self.client.get(f'{BASE}{other.id}/').status_code, 404)
            self.assertEqual(self.client.get(f'{BASE}{other.id}/pdf/').status_code, 404)
        resolve = '/api/fisheries/disasters/{}/resolve/'
        self.assertEqual(self.client.post(resolve.format(theirs.id), {'recovery_note': 'No'}, format='json').status_code, 403)
        r = self.client.post(resolve.format(mine.id), {'recovery_note': 'Dike repaired'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        mine.refresh_from_db()
        self.assertEqual((mine.status, mine.recovered_by_id), ('Recovered', self.coop.id))

    def test_access_ends_when_the_member_leaves(self):
        self.office_log(self.a)
        FisherfolkOrganizationMember.objects.filter(fisherfolk=self.ana).update(is_active=False)
        self.assertEqual(self.listed(), [])
        r = self.report(self.ana, self.a, self.a_units[0])
        self.assertEqual(r.status_code, 403, r.content)

    def test_equipment_only_reports_stay_closed_to_a_cooperative(self):
        r = self.client.post('/api/monitoring/fisherfolk-disasters/', {'fisherfolk': self.ana.id, 'disaster_type': 'Typhoon',
                                                                        'date_of_occurrence': str(timezone.localdate())}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(FisheriesDisasterReport.objects.count(), 0)

    def test_a_fisherfolk_account_still_sees_only_their_own(self):
        own = self.office_log(self.c)
        self.office_log(self.a)
        self.client.force_authenticate(self.cora_user)
        self.assertEqual(self.listed(), [own.id])
