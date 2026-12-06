"""A citizen's temporary password is emailed to them as well as shown to the staff member who sets the account up (Set Up Account,
Regenerate Password). It is a simple word and numbers (see test_temp_password). Nothing else changes: the staff screen still gets
the password, and an email that cannot be sent never stops the account being set up."""
import re
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from accounts.models import User
from accounts.test_email_login_reset import MAIL, make_citizen, make_staff

SIMPLE = re.compile(r'^[A-Z][a-z]{3,5}\d{5}$')


@override_settings(**MAIL)
class CitizenPasswordEmailTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.client.force_authenticate(make_staff('pw-admin@x.test'))

    def post(self, user, action, email):
        return self.client.post(f'/api/accounts/users/{user.id}/{action}/', {'email': email}, format='json')

    def test_set_up_emails_the_same_simple_password_the_staff_screen_shows(self):
        _, user = make_citizen(active=False)
        response = self.post(user, 'set-citizen-password', 'ana@x.test')
        self.assertEqual(response.status_code, 200, response.data)
        password = response.data['generated_password']
        self.assertRegex(password, SIMPLE)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['ana@x.test'])
        self.assertIn(f'Pansamantalang password: {password}', mail.outbox[0].body)
        self.assertIn('Mag-sign in gamit ang email na ito: ana@x.test', mail.outbox[0].body)
        user.refresh_from_db()
        self.assertTrue(user.check_password(password))
        self.assertTrue(user.must_change_password)

    def test_regenerate_emails_the_new_password_even_when_the_email_did_not_change(self):
        _, user = make_citizen(email='same@x.test')
        response = self.post(user, 'regenerate-citizen-password', 'same@x.test')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['email_sent'])
        self.assertEqual([m.to for m in mail.outbox], [['same@x.test']])
        self.assertIn(f"Pansamantalang password: {response.data['generated_password']}", mail.outbox[0].body)

    def test_an_email_that_cannot_be_sent_never_stops_the_set_up(self):
        _, user = make_citizen(active=False)
        with mock.patch('accounts.utils.send_mail', side_effect=OSError('down')):
            response = self.post(user, 'set-citizen-password', 'ana@x.test')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(response.data['email_sent'])
        self.assertRegex(response.data['generated_password'], SIMPLE)
        user.refresh_from_db()
        self.assertTrue(user.is_active)

    def test_the_email_gives_the_deadline_to_set_their_own_password(self):
        _, user = make_citizen(active=False)
        self.post(user, 'set-citizen-password', 'ana@x.test')
        self.assertIn('Mag-sign in at itakda ang sarili mong password bago ang', mail.outbox[0].body)
