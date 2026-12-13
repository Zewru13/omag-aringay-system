"""Every way an account can come to hold a barangay goes through the same rule: adding, editing, reactivating, activation by e-mail.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import threading

from django.core import mail
from django.db import connections
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from accounts.models import User
from accounts.test_focal_assignments import focal, waiting

CREATE = '/api/accounts/users/create/'
MAIL = dict(SMTP_CONFIGURED=True, EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')


def new_account(email, **fields):
    return {'email': email, 'full_name': email.split('@')[0], 'role': 'EVALUATOR', 'barangays': ['Samara'], 'monitoring_sector': 'FARMERS', **fields}


def admin_account():
    return User.objects.create_user(username='fa-admin', email='fa-admin@x.test', password='pw', role='ADMIN', is_email_verified=True)


@override_settings(**MAIL)
class AccountTests(APITestCase):
    def setUp(self):
        self.admin = admin_account()
        self.client.force_authenticate(self.admin)

    def add(self, email, **fields):
        return self.client.post(CREATE, new_account(email, **fields), format='json')

    def edit(self, account, **fields):
        return self.client.patch(f'/api/accounts/users/{account.id}/', fields, format='json')

    def test_adding_a_focal_person_needs_a_barangay_and_a_sector(self):
        response = self.add('a@x.test', barangays=[], monitoring_sector='')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(response.json()['barangays'], ['Choose at least one barangay.'])
        self.assertEqual(response.json()['monitoring_sector'], ['Choose Farmers, Fisherfolk or Both.'])
        self.assertFalse(User.objects.filter(email='a@x.test').exists())

    def test_a_focal_person_may_be_given_many_barangays(self):
        response = self.add('a@x.test', barangays=['Samara', 'Alaska', 'Basca', 'Dulao'], monitoring_sector='BOTH')
        self.assertEqual(response.status_code, 201, response.content)
        account = User.objects.get(email='a@x.test')
        self.assertEqual((account.barangays, account.monitoring_sector), (['Alaska', 'Basca', 'Dulao', 'Samara'], 'BOTH'))

    def test_a_taken_barangay_is_refused_and_no_account_is_made(self):
        self.assertEqual(self.add('a@x.test').status_code, 201)     # still waiting to activate, and already holding Samara
        before = User.objects.count()
        response = self.add('b@x.test', barangays=['Alaska', 'Samara'])
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(response.json()['barangays'], ['Samara is already assigned to a for Farmers.'])
        self.assertEqual(User.objects.count(), before)
        self.assertEqual(self.add('c@x.test', monitoring_sector='FISHERFOLK').status_code, 201)      # the other sector is free
        self.assertEqual(self.add('d@x.test', monitoring_sector='BOTH').status_code, 400)

    def test_editing_keeps_own_barangays_and_releasing_frees_them(self):
        diana = focal('diana', ['Samara', 'Alaska'], 'FARMERS')
        self.assertEqual(self.edit(diana, barangays=['Samara', 'Alaska', 'Basca']).status_code, 200)
        self.assertEqual(self.add('b@x.test', barangays=['Alaska']).status_code, 400)
        self.assertEqual(self.edit(diana, barangays=['Samara']).status_code, 200)
        self.assertEqual(self.add('b@x.test', barangays=['Alaska']).status_code, 201)

    def test_changing_the_sector_frees_the_old_one_and_checks_the_new_one(self):
        diana = focal('diana', ['Samara'], 'FARMERS')
        focal('grace', ['Samara'], 'FISHERFOLK')
        response = self.edit(diana, monitoring_sector='BOTH')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(response.json()['barangays'], ['Samara is already assigned to grace for Fisherfolk.'])
        diana.refresh_from_db()
        self.assertEqual(diana.monitoring_sector, 'FARMERS')

    def test_saving_an_account_with_no_sector_asks_for_it(self):
        old = focal('old', ['Samara'], '')
        response = self.edit(old, contact_number='09171234567')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(response.json()['monitoring_sector'], ['Choose Farmers, Fisherfolk or Both.'])
        response = self.edit(old, contact_number='09171234567', monitoring_sector='FARMERS')
        self.assertEqual(response.status_code, 200, response.content)
        old.refresh_from_db()
        self.assertEqual((old.barangays, old.monitoring_sector), (['Samara'], 'FARMERS'))

    def test_deactivating_asks_nothing_frees_places_and_cancels_the_link(self):
        old = focal('old', ['Samara'], '')
        self.assertEqual(self.edit(old, is_active=False).status_code, 200)
        diana = focal('diana', ['Samara'], 'FARMERS')
        self.assertEqual(self.edit(diana, is_active=False).status_code, 200)
        diana.refresh_from_db()
        self.assertEqual((diana.is_active, diana.barangays), (False, ['Samara']))     # the assignment is kept on the record
        self.assertEqual(self.add('b@x.test').status_code, 201)

    def test_a_waiting_account_can_be_edited_and_deactivated(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        self.assertEqual(self.edit(new, barangays=['Alaska']).status_code, 200)
        self.assertEqual(self.add('b@x.test').status_code, 201)
        self.assertEqual(self.edit(new, is_active=False).status_code, 200)
        new.refresh_from_db()
        self.assertEqual((new.is_active, new.email_verification_token), (False, ''))
        self.assertEqual(self.add('c@x.test', barangays=['Alaska']).status_code, 201)
        # once deactivated it is like any deactivated account: it cannot be edited
        self.assertEqual(self.edit(new, barangays=['Basca']).status_code, 403)

    def test_a_new_email_for_a_waiting_account_cancels_the_old_link(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        response = self.edit(new, email='right@x.test')
        self.assertEqual(response.status_code, 200, response.content)
        new.refresh_from_db()
        self.assertNotEqual(new.email_verification_token, 'token-new')
        self.assertEqual([m.to for m in mail.outbox], [['right@x.test']])
        self.client.logout()
        self.assertEqual(self.client.post('/api/accounts/verify-email/', {'token': 'token-new'}, format='json').status_code, 400)

    def test_a_save_cannot_switch_a_waiting_account_on(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        self.assertEqual(self.edit(new, is_active=True).status_code, 200)
        new.refresh_from_db()
        self.assertEqual((new.is_active, new.email_verification_token), (False, 'token-new'))

    def test_the_user_list_tells_waiting_and_switched_off_apart(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        gone = waiting('gone', ['Alaska'], 'FARMERS')
        self.assertEqual(self.edit(gone, is_active=False).status_code, 200)

        def ids(status):
            rows = self.client.get('/api/accounts/users/', {'role': 'EVALUATOR', 'status': status}).json()
            return [(r['id'], r['is_waiting']) for r in rows.get('results', rows)]

        self.assertEqual(ids('unverified'), [(new.id, True)])
        self.assertEqual(ids('deactivated'), [(gone.id, False)])

    def test_reactivating_into_taken_places_is_refused(self):
        diana = focal('diana', ['Samara'], 'FARMERS', is_active=False)
        focal('eva', ['Samara'], 'BOTH')
        response = self.client.post(f'/api/accounts/users/{diana.id}/reactivate/')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(response.json()['detail'], 'Samara is already assigned to eva for Farmers.')
        diana.refresh_from_db()
        self.assertFalse(diana.is_active)

    def test_reactivating_into_free_places_works(self):
        diana = focal('diana', ['Samara'], 'FARMERS', is_active=False)
        self.assertEqual(self.client.post(f'/api/accounts/users/{diana.id}/reactivate/').status_code, 200)
        self.assertEqual(self.add('b@x.test').status_code, 400)          # and holds Samara again

    def test_a_deactivated_account_cannot_come_back_by_its_old_link_resend_or_a_new_password(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        self.assertEqual(self.edit(new, is_active=False).status_code, 200)
        response = self.client.post(f'/api/accounts/users/{new.id}/regenerate-password/')
        self.assertEqual(response.status_code, 400, response.content)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post('/api/accounts/verify-email/', {'token': 'token-new'}, format='json').status_code, 400)
        self.client.post('/api/accounts/resend-verification/', {'email': 'new@x.test'}, format='json')
        new.refresh_from_db()
        self.assertEqual((new.is_active, new.email_verification_token, mail.outbox), (False, '', []))

    def test_reactivating_one_that_never_activated_sends_a_new_link(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        self.assertEqual(self.edit(new, is_active=False).status_code, 200)
        response = self.client.post(f'/api/accounts/users/{new.id}/reactivate/')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.json()['email_sent'])
        new.refresh_from_db()
        self.assertFalse(new.is_active)                     # the e-mail link still switches it on
        self.assertNotIn(new.email_verification_token, (None, '', 'token-new'))
        self.assertEqual([m.to for m in mail.outbox], [['new@x.test']])
        self.assertEqual(self.add('b@x.test').status_code, 400)          # Samara is held again while it waits
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post('/api/accounts/verify-email/', {'token': new.email_verification_token}, format='json').status_code, 200)

    def test_one_never_verified_with_no_link_stored_keeps_behaving_as_before(self):
        # Accounts like this exist from before: switched off, never verified, and no link was ever cancelled.
        old = focal('old', ['Samara'], '', is_active=False, is_email_verified=False)

        def row():
            rows = self.client.get('/api/accounts/users/', {'role': 'EVALUATOR', 'status': 'unverified'}).json()
            return next(r for r in rows.get('results', rows) if r['id'] == old.id)

        self.assertEqual((row()['is_waiting'], row()['is_switched_off']), (False, False))       # still Unverified, not Deactivated
        self.assertEqual(self.edit(old, barangays=['Alaska'], monitoring_sector='FARMERS').status_code, 403)
        response = self.client.post(f'/api/accounts/users/{old.id}/regenerate-password/')
        self.assertEqual(response.status_code, 200, response.content)

    def test_an_active_account_that_never_verified_keeps_behaving_as_before(self):
        # Most of the office's Focal Person accounts are like this: active, never verified, no link stored.
        old = focal('old', ['Samara'], '', is_email_verified=False)
        rows = self.client.get('/api/accounts/users/', {'role': 'EVALUATOR', 'status': 'active'}).json()
        row = next(r for r in rows.get('results', rows) if r['id'] == old.id)
        self.assertEqual((row['is_waiting'], row['is_switched_off']), (False, False))
        response = self.edit(old, monitoring_sector='FARMERS')
        self.assertEqual(response.status_code, 200, response.content)
        old.refresh_from_db()
        self.assertEqual((old.is_active, old.barangays, old.monitoring_sector), (True, ['Samara'], 'FARMERS'))
        self.assertEqual(self.add('b@x.test').status_code, 400)          # it holds its barangay once the sector is chosen
        self.assertEqual(self.client.post('/api/accounts/resend-verification/', {'email': old.email}, format='json').status_code, 200)
        self.assertEqual([m.to for m in mail.outbox], [['old@x.test']])

    def test_a_pending_admin_account_behaves_as_before(self):
        # Only Focal Persons hold barangays, so only their pending accounts gained Edit; an Admin's is as it was.
        pending = waiting('boss', [], '')
        pending.role = 'ADMIN'
        pending.save(update_fields=['role'])
        rows = self.client.get('/api/accounts/users/', {'role': 'ADMIN', 'status': 'unverified'}).json()
        row = next(r for r in rows.get('results', rows) if r['id'] == pending.id)
        self.assertEqual((row['is_waiting'], row['is_switched_off']), (False, False))
        self.assertEqual(self.edit(pending, contact_number='09171234567').status_code, 403)
        response = self.client.post(f'/api/accounts/users/{pending.id}/regenerate-password/')
        self.assertEqual(response.status_code, 200, response.content)

    def test_one_switched_off_is_marked_so(self):
        diana = focal('diana', ['Samara'], 'FARMERS')
        new = waiting('new', ['Alaska'], 'FARMERS')
        for account in (diana, new):
            self.assertEqual(self.edit(account, is_active=False).status_code, 200)
        rows = self.client.get('/api/accounts/users/', {'role': 'EVALUATOR', 'status': 'deactivated'}).json()
        rows = rows.get('results', rows)
        self.assertEqual(sorted((r['id'], r['is_switched_off']) for r in rows), sorted([(diana.id, True), (new.id, True)]))

    def test_a_password_for_a_waiting_account_still_works(self):
        new = waiting('new', ['Samara'], 'FARMERS')
        response = self.client.post(f'/api/accounts/users/{new.id}/regenerate-password/')
        self.assertEqual(response.status_code, 200, response.content)

    def test_becoming_admin_clears_barangays_and_sector(self):
        diana = focal('diana', ['Samara'], 'FARMERS')
        self.assertEqual(self.edit(diana, role='ADMIN').status_code, 200)
        diana.refresh_from_db()
        self.assertEqual((diana.barangays, diana.monitoring_sector), ([], ''))


@override_settings(**MAIL)
class SimultaneousTests(APITransactionTestCase):
    def test_two_saves_at_once_give_one_success(self):
        admin = admin_account()
        for attempt in range(3):
            results, start = [], threading.Barrier(2)

            def add(email):
                client = APIClient()
                client.force_authenticate(admin)
                try:
                    start.wait(timeout=10)
                    results.append(client.post(CREATE, new_account(email, barangays=['Samara', 'Alaska']), format='json').status_code)
                finally:
                    connections.close_all()

            threads = [threading.Thread(target=add, args=(f'{who}{attempt}@x.test',)) for who in ('left', 'right')]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=60)
            self.assertEqual(sorted(results), [201, 400], f'attempt {attempt}')
            self.assertEqual(User.objects.filter(role='EVALUATOR').count(), 1)
            User.objects.filter(role='EVALUATOR').delete()
