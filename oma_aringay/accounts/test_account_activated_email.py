"""A staff account that becomes active tells its owner by email: when an Admin reactivates a deactivated account, and when a new account's
email address is verified. The email says which address signs in and links to the sign-in page. A failed send never undoes the activation.
Citizen and cooperative accounts already get their "account ready" email when staff set them up, so nothing changes for them."""
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from accounts.test_email_login_reset import MAIL, SITE, make_citizen, make_staff

USERS = '/api/accounts/users/'


@override_settings(**MAIL)
class AccountActivatedEmailTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_staff('act-admin@x.test')
        self.client.force_authenticate(self.admin)

    def test_reactivating_a_staff_account_emails_its_owner(self):
        focal = make_staff('act-focal@x.test', role='EVALUATOR')
        focal.is_active = False
        focal.save(update_fields=['is_active'])
        response = self.client.post(f'{USERS}{focal.id}/reactivate/')
        self.assertEqual(response.status_code, 200, response.content)
        focal.refresh_from_db()
        self.assertTrue(focal.is_active)
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ['act-focal@x.test'])
        self.assertEqual(message.subject, 'OMAg Aringay: your account has been activated')
        self.assertIn('act-focal@x.test', message.body)
        self.assertIn(f'{SITE}/login', message.body)
        self.assertNotIn('password:', message.body.lower().replace('forgot password', ''))   # no password is ever in this email

    def test_a_failed_email_does_not_undo_the_reactivation(self):
        focal = make_staff('act-focal2@x.test', role='EVALUATOR')
        focal.is_active = False
        focal.save(update_fields=['is_active'])
        with mock.patch('accounts.utils._deliver', return_value=(False, 'no mail server')):
            response = self.client.post(f'{USERS}{focal.id}/reactivate/')
        self.assertEqual(response.status_code, 200, response.content)
        focal.refresh_from_db()
        self.assertTrue(focal.is_active)

    def test_nothing_is_sent_when_nothing_was_activated(self):
        active = make_staff('act-active@x.test', role='EVALUATOR')
        self.assertEqual(self.client.post(f'{USERS}{active.id}/reactivate/').status_code, 400)
        _, citizen = make_citizen(active=False)
        self.assertEqual(self.client.post(f'{USERS}{citizen.id}/reactivate/').status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_verifying_the_email_of_a_new_account_emails_that_it_is_active(self):
        user = User.objects.create_user(username='act-new', password='pw', role='EVALUATOR', email='act-new@x.test', is_active=False,
                                        is_email_verified=False, full_name='Nora New')
        user.email_verification_token = 'tok-activate-1'
        user.email_verification_sent_at = timezone.now()
        user.save()
        self.client.force_authenticate(None)
        response = self.client.post('/api/accounts/verify-email/', {'token': 'tok-activate-1'}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        user.refresh_from_db()
        self.assertTrue(user.is_active)
        self.assertEqual([m.subject for m in mail.outbox], ['OMAg Aringay: your account has been activated'])
        self.assertEqual(mail.outbox[0].to, ['act-new@x.test'])
        self.assertIn('Nora New', mail.outbox[0].body)
        self.assertIn(f'{SITE}/login', mail.outbox[0].body)

    def test_a_used_or_wrong_link_sends_nothing(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post('/api/accounts/verify-email/', {'token': 'nope-nope'}, format='json').status_code, 400)
        self.assertEqual(mail.outbox, [])
