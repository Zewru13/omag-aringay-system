"""A farmer, fisherfolk or organization edits their own profile directly, once every 30 days. The office approves nothing; it is told
what changed, and the old and new values stay in the record's history. The office's own corrections never use up the person's edit."""
import itertools
from datetime import date, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import UserLinkedRecord
from associations.models import FarmersOrganization, FisherfolkOrganization
from core.models import Notification, ProfileChangeRequest
from farmers.models import Farmer

_REG = itertools.count(1)
_RSBSA = itertools.count(1)
User = get_user_model()

ORGS = {
    'farmers': ('FARMERS_ORG', FarmersOrganization),
    'fisherfolk': ('FISHERFOLK_ORG', FisherfolkOrganization),
}
URL = '/api/profile/edit/'


def make_org(model, name, email='org@old.test'):
    return model.objects.create(
        name=name, barangay='Alaska', registration_number='REG-%04d' % next(_REG), date_organized=date(2020, 1, 1),
        date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='Pat Contact',
        contact_number='09171234567', email_address=email)


def make_farmer(first):
    return Farmer.objects.create(
        rsbsa_number='01-033-02-019-%06d' % next(_RSBSA), first_name=first, last_name='Consent', gender='Male',
        birthdate=date(1985, 1, 1), barangay='Alaska', civil_status='Single')


def make_citizen(username, record_type, record_id):
    user = User.objects.create_user(username=username, password='pw', role='CITIZEN', email=f'{username}@x.test')
    UserLinkedRecord.objects.create(user=user, record_type=record_type, record_id=record_id, is_active=True)
    return user


def make_staff(username, role):
    return User.objects.create_user(username=username, password='pw', role=role, email=f'{username}@x.test',
                                    full_name=username.title())


class ProfileFixture:
    @classmethod
    def setUpTestData(cls):
        cls.orgs, cls.org_users = {}, {}
        for domain, (rtype, model) in ORGS.items():
            cls.orgs[domain] = make_org(model, f'Consent {domain}', f'{domain}@old.test')
            cls.org_users[domain] = make_citizen(f'org-{domain}', rtype, cls.orgs[domain].id)
        cls.farmer = make_farmer('Fara')
        cls.farmer_user = make_citizen('farmer-consent', 'FARMER', cls.farmer.id)
        cls.admin = make_staff('adminone', 'ADMIN')
        cls.focal = make_staff('focalone', 'EVALUATOR')

    def edit(self, user, **data):
        self.client.force_authenticate(user)
        return self.client.patch(URL, data, format='json')

    def state(self, user):
        self.client.force_authenticate(user)
        return self.client.get(URL)

    def age_the_edit(self, days):
        """As if the last edit was made this many days ago."""
        for row in ProfileChangeRequest.objects.all():
            ProfileChangeRequest.objects.filter(pk=row.pk).update(requested_at=row.requested_at - timedelta(days=days))


class PersonEditTests(ProfileFixture, APITestCase):
    def test_several_details_are_saved_at_once_in_one_edit(self):
        res = self.edit(self.farmer_user, first_name=' Farah ', middle_name='Cruz', barangay='Basca', contact_number='09181112222')
        self.assertEqual(res.status_code, 200, res.data)
        self.farmer.refresh_from_db()
        self.assertEqual((self.farmer.first_name, self.farmer.middle_name, self.farmer.last_name, self.farmer.barangay, self.farmer.contact_number),
                         ('Farah', 'Cruz', 'Consent', 'Basca', '09181112222'))
        self.assertFalse(res.data['can_edit'])
        self.assertEqual(res.data['next_edit_date'], timezone.localdate() + timedelta(days=30))

    def test_before_any_edit_they_may_edit(self):
        res = self.state(self.farmer_user)
        self.assertEqual((res.status_code, res.data['can_edit'], res.data['next_edit_date']), (200, True, None))

    def test_a_second_edit_waits_thirty_days(self):
        self.assertEqual(self.edit(self.farmer_user, barangay='Basca').status_code, 200)
        res = self.edit(self.farmer_user, contact_number='09181112222')
        self.assertEqual(res.status_code, 400)
        self.assertIn('once every 30 days', res.data['detail'])
        self.farmer.refresh_from_db()
        self.assertNotEqual(self.farmer.contact_number, '09181112222')
        self.age_the_edit(29)
        self.assertFalse(self.state(self.farmer_user).data['can_edit'])
        self.assertEqual(self.edit(self.farmer_user, contact_number='09181112222').status_code, 400)
        self.age_the_edit(1)
        self.assertTrue(self.state(self.farmer_user).data['can_edit'])
        self.assertEqual(self.edit(self.farmer_user, contact_number='09181112222').status_code, 200)

    def test_they_may_edit_from_the_start_of_the_day_shown(self):
        """The screen names a day, so the hour of the last edit must not matter."""
        self.edit(self.farmer_user, barangay='Basca')
        late = timezone.make_aware(timezone.datetime(2026, 12, 1, 23, 30))
        ProfileChangeRequest.objects.update(requested_at=late)
        for now, allowed in ((timezone.datetime(2026, 12, 30, 23, 59), False), (timezone.datetime(2026, 12, 31, 0, 5), True)):
            with mock.patch('core.profile_self_service.timezone.now', return_value=timezone.make_aware(now)):
                self.assertEqual(self.state(self.farmer_user).data['can_edit'], allowed, now)

    def test_saving_nothing_new_is_refused_and_does_not_use_the_edit(self):
        for data in ({}, {'barangay': 'Alaska'}, {'first_name': ' Fara '}):
            self.assertEqual(self.edit(self.farmer_user, **data).status_code, 400, data)
        self.assertTrue(self.state(self.farmer_user).data['can_edit'])

    def test_one_wrong_detail_saves_nothing_and_does_not_use_the_edit(self):
        for field, bad in (('first_name', '  '), ('last_name', ''), ('barangay', 'Nowhere'), ('contact_number', '0917-123'),
                           ('first_name', 'x' * 101), ('first_name', None), ('first_name', ['a'])):
            res = self.edit(self.farmer_user, **{'middle_name': 'Cruz', field: bad})
            self.assertEqual(res.status_code, 400, (field, bad))
            self.assertIn(field, res.data)
        self.farmer.refresh_from_db()
        self.assertEqual(self.farmer.middle_name, '')
        self.assertTrue(self.state(self.farmer_user).data['can_edit'])

    def test_a_person_may_clear_the_middle_name_and_contact_number(self):
        Farmer.objects.filter(pk=self.farmer.pk).update(middle_name='Cruz', contact_number='09171234567')
        self.assertEqual(self.edit(self.farmer_user, middle_name='', contact_number='').status_code, 200)
        self.farmer.refresh_from_db()
        self.assertEqual((self.farmer.middle_name, self.farmer.contact_number), ('', ''))

    def test_details_of_the_office_are_refused(self):
        for field in ('rsbsa_number', 'birthdate', 'civil_status', 'email', 'name', 'id'):
            res = self.edit(self.farmer_user, middle_name='Cruz', **{field: '1'})
            self.assertEqual(res.status_code, 400, field)
            self.assertIn(field, res.data)

    def test_a_correction_by_the_office_does_not_use_the_edit(self):
        self.farmer.barangay = 'Basca'
        self.farmer.save()
        self.assertTrue(self.state(self.farmer_user).data['can_edit'])

    def test_a_request_the_office_decided_before_does_not_count_as_an_edit(self):
        now = timezone.now()
        for status in ('APPROVED', 'REJECTED'):
            ProfileChangeRequest.objects.create(
                linked_record_type='FARMER', linked_record_id=self.farmer.id, field_name='first_name', old_value='a', requested_value='b',
                requested_by=self.farmer_user, status=status, reviewed_by=self.admin, reviewed_at=now)
        self.assertTrue(self.state(self.farmer_user).data['can_edit'])

    def test_one_persons_edit_does_not_hold_another(self):
        other = make_farmer('Other')
        other_user = make_citizen('other-consent', 'FARMER', other.id)
        self.edit(self.farmer_user, barangay='Basca')
        self.assertEqual(self.edit(other_user, barangay='Basca').status_code, 200)

    def test_old_and_new_values_are_kept(self):
        self.edit(self.farmer_user, barangay='Basca', middle_name='Cruz')
        rows = ProfileChangeRequest.objects.order_by('field_name').values_list('field_name', 'old_value', 'requested_value', 'status', 'requested_by')
        self.assertEqual(list(rows), [('barangay', 'Alaska', 'Basca', 'APPROVED', self.farmer_user.id),
                                      ('middle_name', '', 'Cruz', 'APPROVED', self.farmer_user.id)])

    def test_the_office_gets_one_notice_of_what_changed(self):
        self.edit(self.farmer_user, barangay='Basca', middle_name='Cruz')
        for staff in (self.admin, self.focal):
            note = Notification.objects.get(recipient=staff)
            self.assertEqual((note.verb, note.record_type, note.record_id), ('updated their profile', 'FARMER', self.farmer.id))
            self.assertIn('barangay: Alaska → Basca', note.detail)
            self.assertIn('middle name', note.detail)
        self.assertFalse(Notification.objects.filter(recipient=self.farmer_user).exists())

    def test_a_long_change_still_reaches_the_office(self):
        self.edit(self.farmer_user, first_name='a' * 100, middle_name='b' * 100, last_name='c' * 100)
        self.assertEqual(Notification.objects.filter(recipient=self.admin).count(), 1)

    def test_only_a_linked_citizen_account_may_edit(self):
        self.assertEqual(self.edit(self.admin, barangay='Basca').status_code, 403)
        loose = User.objects.create_user(username='loose', password='pw', role='CITIZEN', email='loose@x.test')
        self.assertEqual(self.edit(loose, barangay='Basca').status_code, 404)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.patch(URL, {'barangay': 'Basca'}, format='json').status_code, 401)


class OrganizationEditTests(ProfileFixture, APITestCase):
    def test_both_kinds_save_their_details_without_an_approval(self):
        for domain, (rtype, model) in ORGS.items():
            res = self.edit(self.org_users[domain], name='New Name', street_address='Purok 2', contact_person='Newly Named', barangay='Basca')
            self.assertEqual(res.status_code, 200, res.data)
            org = model.objects.get(pk=self.orgs[domain].pk)
            self.assertEqual((org.name, org.street_address, org.contact_person, org.barangay), ('New Name', 'Purok 2', 'Newly Named', 'Basca'))
            self.assertFalse(self.state(self.org_users[domain]).data['can_edit'])

    def test_registration_details_stay_with_the_office(self):
        for field in ('registration_number', 'registration_agency', 'date_organized', 'date_registered', 'first_name'):
            res = self.edit(self.org_users['farmers'], street_address='Purok 2', **{field: '2021-01-01'})
            self.assertEqual(res.status_code, 400, field)
            self.assertIn(field, res.data)

    def test_required_details_cannot_be_emptied(self):
        for field in ('name', 'barangay', 'email_address', 'contact_person', 'contact_number'):
            res = self.edit(self.org_users['farmers'], current_password='pw', **{field: '  '})
            self.assertEqual(res.status_code, 400, field)
            self.assertIn(field, res.data)

    def test_the_sign_in_email_needs_the_current_password(self):
        user, org = self.org_users['farmers'], self.orgs['farmers']
        for extra in ({}, {'current_password': ''}, {'current_password': 'wrong'}, {'current_password': 5}):
            res = self.edit(user, email_address='new@org.test', **extra)
            self.assertEqual(res.status_code, 400, extra)
            self.assertIn('current_password', res.data)
        org.refresh_from_db()
        self.assertEqual(org.email_address, 'farmers@old.test')
        self.assertEqual(self.edit(user, email_address=' new@org.test ', current_password='pw').status_code, 200)
        org.refresh_from_db()
        user.refresh_from_db()
        self.assertEqual((org.email_address, user.email), ('new@org.test', 'new@org.test'), 'they sign in with the new one')

    def test_other_details_need_no_password(self):
        self.assertEqual(self.edit(self.org_users['farmers'], street_address='Purok 2').status_code, 200)

    def test_an_email_of_another_account_or_a_malformed_one_is_refused(self):
        for bad in ('adminone@x.test', 'ADMINONE@x.test', 'not-an-email', 'a' * 250 + '@x.test'):
            res = self.edit(self.org_users['farmers'], email_address=bad, current_password='pw')
            self.assertEqual(res.status_code, 400, bad)
            self.assertIn('email_address', res.data)

    def test_the_password_is_never_kept(self):
        self.edit(self.org_users['farmers'], email_address='new@org.test', current_password='pw')
        self.assertFalse(ProfileChangeRequest.objects.filter(field_name='current_password').exists())
        self.assertNotIn('"pw"', Notification.objects.filter(recipient=self.admin).get().detail)


class NoMoreRequestsTests(ProfileFixture, APITestCase):
    def test_the_request_and_approval_addresses_are_gone(self):
        self.client.force_authenticate(self.farmer_user)
        self.assertEqual(self.client.post('/api/profile/change-requests/', {}, format='json').status_code, 404)
        self.assertEqual(self.client.patch('/api/profile/contact-number/', {}, format='json').status_code, 404)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/staff/change-requests/').status_code, 404)

    def test_the_notice_list_counts_a_profile_edit_like_any_other_notice(self):
        self.edit(self.farmer_user, barangay='Basca')
        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/notifications/').data
        self.assertEqual(data['unread_count'], 1)
        self.assertNotIn('unread_change_requests', data)
