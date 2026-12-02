"""Start Production Cycle for SEVERAL fisherfolk at once (Admin and Focal Person): POST /api/monitoring/aquaculture-cycles/bulk-start/.

Each fisherfolk gets a production cycle of their own, built by the same serializer as the single form, and the whole batch is saved in ONE transaction:
if any cycle is refused, none is saved and the answer says which fisherfolk's form to fix.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta

from django.contrib.auth import get_user_model

from accounts.models import UserLinkedRecord
from fisheries.models import StockingRecord
from monitoring.models import AquacultureProductionCycle, AquacultureProductionUnit
from monitoring.tests import ProductionCycleBase

BULK = '/api/monitoring/aquaculture-cycles/bulk-start/'


class BulkStartCycleTests(ProductionCycleBase):
    def item(self, ff, **over):
        data = self.payload(fisherfolk=ff.id, **over)
        return data

    def bulk(self, *items, **extra):
        return self.client.post(BULK, {'cycles': list(items), **extra}, format='json')

    def three(self):
        """Three different fisherfolk, each with their own details."""
        return [
            self.item(self.ff_b, cycle_name='Nursery Phase', organization=self.org_b.id, ownership='Owner',
                      units=[{'length_m': 3, 'width_m': 2, 'fingerling_count': 11}]),
            self.item(self.ff_a, cycle_name='Grow-out Phase', organization=self.org_a.id, ownership='Tenant', owner_name='Mang Pedro',
                      owner_registration_number='01-033-02-019-111111', pcic_insured=True, water_source='Deep Well',
                      units=[{'length_m': 4, 'width_m': 2, 'fingerling_count': 20}, {'length_m': 5, 'width_m': 2, 'fingerling_count': 30}]),
            self.item(self.ff_none, cycle_name='Stocking Phase', ownership='Lease', pond_location_barangay='Other', pond_location_other_specify='Sitio Dagat',
                      units=[{'length_m': 6, 'width_m': 3, 'fingerling_count': 55}]),
        ]

    # --- what is made
    def test_each_fisherfolk_gets_a_cycle_of_their_own_in_the_order_given(self):
        response = self.bulk(*self.three())
        self.assertEqual(response.status_code, 201, response.content[:400])
        body = response.json()
        self.assertEqual(body['created'], 3)
        self.assertEqual([c['fisherfolk'] for c in body['cycles']], [self.ff_b.id, self.ff_a.id, self.ff_none.id])
        ids = [c['id'] for c in body['cycles']]
        self.assertEqual(ids, sorted(ids))
        self.assertEqual(AquacultureProductionCycle.objects.count(), 3)
        # one cycle each: never two fisherfolk in one cycle
        self.assertEqual(sorted(AquacultureProductionCycle.objects.values_list('fisherfolk_id', flat=True)), sorted([self.ff_a.id, self.ff_b.id, self.ff_none.id]))
        for cycle in body['cycles']:
            self.assertTrue(cycle['stocking_record_id'])

    def test_every_cycle_keeps_its_own_details(self):
        body = self.bulk(*self.three()).json()
        b, a, none = (AquacultureProductionCycle.objects.get(pk=c['id']) for c in body['cycles'])
        self.assertEqual((b.cycle_name, a.cycle_name, none.cycle_name), ('Nursery Phase', 'Grow-out Phase', 'Stocking Phase'))
        self.assertEqual((b.organization_id, a.organization_id, none.organization_id), (self.org_b.id, self.org_a.id, None))
        self.assertEqual((b.ownership, a.ownership, none.ownership), ('Owner', 'Tenant', 'Lease'))
        self.assertEqual((a.owner_name, b.owner_name, none.owner_name), ('Mang Pedro', '', ''))
        self.assertEqual((b.units.count(), a.units.count(), none.units.count()), (1, 2, 1))
        self.assertEqual((b.stocking_count, a.stocking_count, none.stocking_count), (11, 50, 55))
        records = {c.id: StockingRecord.objects.get(production_cycle=c) for c in (b, a, none)}
        self.assertEqual(records[a.id].water_source, 'Deep Well')
        self.assertEqual(records[b.id].water_source, 'River')
        self.assertEqual(records[none.id].pond_location_barangay, 'Sitio Dagat')
        self.assertEqual(records[b.id].pond_location_barangay, 'Poblacion')
        for cycle in (b, a, none):
            self.assertEqual(records[cycle.id].fisherfolk_id, cycle.fisherfolk_id)
            self.assertEqual(records[cycle.id].recorded_by_id, self.user.id)
            self.assertEqual(cycle.recorded_by_id, self.user.id)

    def test_pcic_is_recorded_for_the_fisherfolk_who_chose_it_only(self):
        body = self.bulk(*self.three()).json()
        flags = [(c['has_pcic_insurance'], StockingRecord.objects.get(pk=c['stocking_record_id']).has_pcic_insurance) for c in body['cycles']]
        self.assertEqual(flags, [(False, False), (True, True), (False, False)])
        insured = AquacultureProductionCycle.objects.get(pk=body['cycles'][1]['id'])
        self.assertTrue(all(u.has_pcic_insurance for u in insured.units.all()))
        others = AquacultureProductionUnit.objects.exclude(production_cycle=insured)
        self.assertFalse(any(u.has_pcic_insurance for u in others))

    def test_one_fisherfolk_is_allowed_too(self):
        response = self.bulk(self.item(self.ff_a))
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()['created'], 1)

    def test_a_started_cycle_notifies_for_each_fisherfolk(self):
        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            self.assertEqual(self.bulk(*self.three()).status_code, 201)
        self.assertEqual(len(callbacks), 3)

    # --- all or nothing
    def test_a_failure_while_saving_takes_the_cycles_saved_before_it_back(self):
        # validation cannot see a fault at save time (a lost connection, a full disk): the transaction has to undo the earlier cycles
        from unittest import mock
        from rest_framework.exceptions import APIException
        with mock.patch('monitoring.bulk_cycles.queue_cycle_started', side_effect=[None, None, APIException('lost the connection')]):
            with self.assertLogs('django.request', level='ERROR'):         # the server logs the fault (and no e-mail is rendered here)
                self.assertEqual(self.bulk(*self.three()).status_code, 500)
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)
        self.assertEqual(AquacultureProductionUnit.objects.count(), 0)
        self.assertEqual(StockingRecord.objects.count(), 0)

    def test_nothing_is_saved_when_one_cycle_is_refused(self):
        items = self.three()
        del items[1]['water_source']
        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            response = self.bulk(*items)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)
        self.assertEqual(AquacultureProductionUnit.objects.count(), 0)
        self.assertEqual(StockingRecord.objects.count(), 0)
        self.assertEqual(callbacks, [])

    def test_the_answer_says_which_fisherfolks_form_is_wrong(self):
        items = self.three()
        del items[1]['water_source']
        body = self.bulk(*items).json()
        self.assertEqual([e['index'] for e in body['errors']], [1])
        self.assertEqual(body['errors'][0]['fisherfolk'], self.ff_a.id)
        self.assertIn('water_source', body['errors'][0]['errors'])
        self.assertTrue(body['detail'].startswith(f'Fisherfolk 2 ({self.ff_a.full_name}):'), body['detail'])

    def test_every_refused_cycle_is_listed_not_only_the_first(self):
        items = self.three()
        items[0]['target_harvest_date'] = str(date.today() - timedelta(days=400))
        items[2]['units'] = []
        body = self.bulk(*items).json()
        self.assertEqual([e['index'] for e in body['errors']], [0, 2])
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)

    def test_a_cooperative_must_be_the_fisherfolks_own(self):
        items = self.three()
        items[0]['organization'] = self.org_a.id        # Ben is not a member of OrgA
        body = self.bulk(*items).json()
        self.assertEqual([e['index'] for e in body['errors']], [0])
        self.assertIn('organization', body['errors'][0]['errors'])

    def test_a_tenant_needs_the_owners_details_in_their_own_cycle(self):
        items = self.three()
        items[1]['owner_name'] = ''
        body = self.bulk(*items).json()
        self.assertEqual([e['index'] for e in body['errors']], [1])

    def test_the_same_fisherfolk_cannot_be_listed_twice(self):
        response = self.bulk(self.item(self.ff_a), self.item(self.ff_b), self.item(self.ff_a))
        self.assertEqual(response.status_code, 400)
        self.assertIn('twice', str(response.json()))
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)

    def test_the_batch_must_be_a_list_of_cycles(self):
        for body in ({}, {'cycles': []}, {'cycles': 'x'}, {'cycles': ['x']}, {'cycles': [{'cycle_name': 'no fisherfolk'}]}):
            response = self.client.post(BULK, body, format='json')
            self.assertEqual(response.status_code, 400, body)
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)

    def test_there_is_a_limit_to_one_batch(self):
        response = self.bulk(*[{'fisherfolk': i + 1} for i in range(101)])
        self.assertEqual(response.status_code, 400)
        self.assertIn('100', str(response.json()))

    def test_an_unknown_fisherfolk_is_refused_and_nothing_is_saved(self):
        items = [self.item(self.ff_a), self.item(self.ff_b)]
        items[1]['fisherfolk'] = 999999
        body = self.bulk(*items).json()
        self.assertEqual([e['index'] for e in body['errors']], [1])
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)

    def test_a_second_try_after_a_fix_saves_each_cycle_once(self):
        items = self.three()
        del items[0]['water_source']
        self.assertEqual(self.bulk(*items).status_code, 400)
        items[0]['water_source'] = 'River'
        self.assertEqual(self.bulk(*items).status_code, 201)
        self.assertEqual(AquacultureProductionCycle.objects.count(), 3)

    # --- who may
    def test_the_focal_person_may_too(self):
        focal = get_user_model().objects.create_user(username='focal1', password='pw', role='EVALUATOR', email='focal1@x.test')
        self.client.force_authenticate(focal)
        response = self.bulk(*self.three())
        self.assertEqual(response.status_code, 201, response.content[:300])
        self.assertEqual({c.recorded_by_id for c in AquacultureProductionCycle.objects.all()}, {focal.id})

    def test_a_fisherfolk_account_keeps_the_single_form_and_cannot_use_it(self):
        user = get_user_model().objects.create_user(username='ff-bulk', password='pw', role='CITIZEN', email='ffb@x.test')
        UserLinkedRecord.objects.create(user=user, record_type=get_user_model().LinkedRecordType.FISHERFOLK, record_id=self.ff_a.id, is_active=True)
        self.client.force_authenticate(user)
        self.assertEqual(self.bulk(self.item(self.ff_a)).status_code, 403)
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)
        self.assertEqual(self.client.post(self.CYCLES, self.payload(), format='json').status_code, 201)      # the single form still works

    def test_a_farmer_account_cannot_use_it(self):
        user = get_user_model().objects.create_user(username='farmer-bulk', password='pw', role='CITIZEN', email='fb@x.test')
        self.client.force_authenticate(user)
        self.assertEqual(self.bulk(self.item(self.ff_a)).status_code, 403)

    def test_you_must_be_signed_in(self):
        self.client.force_authenticate(None)
        self.assertIn(self.bulk(self.item(self.ff_a)).status_code, (401, 403))
        self.assertEqual(AquacultureProductionCycle.objects.count(), 0)

    def test_the_single_form_is_unchanged(self):
        response = self.client.post(self.CYCLES, self.payload(fisherfolk=self.ff_b.id), format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(AquacultureProductionCycle.objects.get().fisherfolk_id, self.ff_b.id)
