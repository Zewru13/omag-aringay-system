"""The emails a citizen account (a farmer, a fisherfolk or a cooperative) receives about the account are in Tagalog: the account is
ready (Set Up Account, Regenerate Password), a cooperative's login, the password reset link, and the "your password was changed"
notice. Staff (Admin and Focal Person) keep getting English. The sign-in email, the temporary password, the link and the deadline are
the same as before; only the words change."""
import itertools
from datetime import date, timedelta

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.test_email_login_reset import LINK, MAIL, make_citizen, make_staff
from accounts.utils import send_organization_credentials_email, send_password_changed_email, send_password_reset_email
from associations.models import FarmersOrganization

TAGALOG_MONTHS = ('Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre')
ENGLISH_WORDS = ('Hello', 'Your account', 'Temporary password', 'Sign in with', 'Someone asked', 'ignore this email', 'was just changed')
_N = itertools.count(1)


def make_org():
    n = next(_N)
    return FarmersOrganization.objects.create(
        name=f'Tagalog Coop {n}', barangay='Alaska', registration_number=f'TG-{n:05d}', date_organized=date(2020, 1, 1),
        date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='Pat Kontak', contact_number='09171234567',
        email_address=f'coop{n}@x.test')


def assert_tagalog(case, text):
    for word in ENGLISH_WORDS:
        case.assertNotIn(word, text, f'English left in the email: {word}')


@override_settings(**MAIL)
class CitizenEmailsTagalogTests(APITestCase):
    def setUp(self):
        cache.clear()

    # ── the account is ready
    def test_the_account_ready_email_is_in_tagalog_with_the_same_details(self):
        self.client.force_authenticate(make_staff('tg-admin@x.test'))
        _, user = make_citizen(active=False)
        response = self.client.post(f'/api/accounts/users/{user.id}/set-citizen-password/', {'email': 'ana@x.test'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        message = mail.outbox[0]
        self.assertEqual(message.subject, 'OMAg Aringay: handa na ang iyong account')
        self.assertEqual(message.to, ['ana@x.test'])
        self.assertIn('Magandang araw,', message.body)
        self.assertIn('Mag-sign in gamit ang email na ito: ana@x.test', message.body)
        self.assertIn(f"Pansamantalang password: {response.data['generated_password']}", message.body)
        self.assertIn('Mag-sign in at itakda ang sarili mong password bago ang', message.body)
        assert_tagalog(self, message.body)

    def test_the_deadline_names_a_tagalog_month_and_the_day_and_the_year(self):
        self.client.force_authenticate(make_staff('tg-admin2@x.test'))
        _, user = make_citizen(active=False)
        self.client.post(f'/api/accounts/users/{user.id}/set-citizen-password/', {'email': 'ana@x.test'}, format='json')
        user.refresh_from_db()
        deadline = timezone.localtime(user.temp_password_expires_at)
        wanted = f'{TAGALOG_MONTHS[deadline.month - 1]} {deadline.day}, {deadline.year}'
        body = mail.outbox[0].body
        self.assertIn(wanted, body)
        self.assertIn('makakansela ang setup na ito', body)
        self.assertFalse(any(m in body for m in ('January', 'February', 'March', 'April', 'June', 'July', 'August', 'September', 'October', 'November', 'December')))

    def test_regenerate_password_is_in_tagalog_too(self):
        self.client.force_authenticate(make_staff('tg-admin3@x.test'))
        _, user = make_citizen(email='same@x.test')
        response = self.client.post(f'/api/accounts/users/{user.id}/regenerate-citizen-password/', {'email': 'same@x.test'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn(f"Pansamantalang password: {response.data['generated_password']}", mail.outbox[0].body)
        self.assertEqual(mail.outbox[0].subject, 'OMAg Aringay: handa na ang iyong account')

    # ── a cooperative's login
    def test_a_cooperatives_login_email_is_in_tagalog(self):
        org = make_org()
        sent, _reason = send_organization_credentials_email(org, 'Palay12345', timezone.now() + timedelta(days=3))
        self.assertTrue(sent)
        message = mail.outbox[0]
        self.assertEqual(message.subject, 'Handa na ang iyong OMA Aringay account')
        self.assertIn(f'Email: {org.email_address}', message.body)
        self.assertIn('Pansamantalang password: Palay12345', message.body)
        self.assertIn(org.name, message.body)
        self.assertIn('Pat Kontak', message.body)
        assert_tagalog(self, message.body)

    # ── the reset link and the changed notice
    def test_a_citizens_reset_email_is_in_tagalog_and_keeps_the_link_and_the_time(self):
        _, user = make_citizen(email='ana@x.test')
        send_password_reset_email(user, 'https://site.example.test/reset-password#uid=MQ&token=abc-123')
        message = mail.outbox[0]
        self.assertEqual(message.subject, 'OMAg Aringay: magtakda ng bagong password')
        self.assertIn('https://site.example.test/reset-password#uid=MQ&token=abc-123', message.body)
        self.assertRegex(message.body, r'tatagal ito ng \d+ minuto')
        self.assertIn('huwag pansinin ang email na ito', message.body)
        assert_tagalog(self, message.body)

    def test_a_citizens_password_changed_notice_is_in_tagalog(self):
        _, user = make_citizen(email='ana@x.test')
        send_password_changed_email(user)
        message = mail.outbox[0]
        self.assertEqual(message.subject, 'OMAg Aringay: nabago ang iyong password')
        self.assertIn('Office of the Municipal Agriculturist, Aringay, La Union', message.body)
        self.assertIn('Kababago lang ng password', message.body)
        assert_tagalog(self, message.body)

    def test_the_real_forgot_password_flow_sends_a_tagalog_email_to_a_citizen(self):
        _, user = make_citizen(email='ana@x.test')
        self.client.post('/api/accounts/forgot-password/', {'email': 'ana@x.test'}, format='json')
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].subject, 'OMAg Aringay: magtakda ng bagong password')
        self.assertTrue(LINK.search(mail.outbox[0].body))

    # ── staff are not changed
    def test_staff_keep_the_english_emails(self):
        staff = make_staff('tg-staff@x.test')
        send_password_reset_email(staff, 'https://site.example.test/reset-password#uid=MQ&token=abc-123')
        send_password_changed_email(staff)
        self.assertEqual([m.subject for m in mail.outbox], ['OMAg Aringay: set a new password', 'OMAg Aringay: your password was changed'])
        self.assertIn('Hello', mail.outbox[0].body)
        self.assertIn('Someone asked to reset the password', mail.outbox[0].body)
        self.assertNotIn('Magandang araw', mail.outbox[0].body + mail.outbox[1].body)
