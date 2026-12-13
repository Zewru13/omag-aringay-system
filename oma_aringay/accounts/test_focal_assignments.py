"""Who holds which barangay for which sector: one Farmers and one Fisherfolk Focal Person per barangay, any number of barangays per person.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APITestCase

from accounts.focal_assignments import check_free, clashes, holding
from accounts.models import User


def focal(name, barangays=(), sector='', **fields):
    fields = {'is_active': True, 'is_email_verified': True, **fields}
    return User.objects.create_user(username=f'{name}@x.test', email=f'{name}@x.test', password='pw', role=User.Roles.EVALUATOR,
                                    full_name=name, barangays=list(barangays), monitoring_sector=sector, **fields)


def waiting(name, barangays, sector):
    """A new account whose e-mail link has not been clicked yet."""
    return focal(name, barangays, sector, is_active=False, is_email_verified=False,
                 email_verification_token=f'token-{name}', email_verification_sent_at=timezone.now())


class HoldingTests(APITestCase):
    def test_farmers_and_fisherfolk_people_may_share_a_barangay(self):
        focal('Diana', ['Samara'], 'FARMERS')
        self.assertEqual(clashes(['Samara'], 'FISHERFOLK'), [])
        self.assertEqual(clashes(['Samara'], 'FARMERS'), ['Samara is already assigned to Diana for Farmers.'])

    def test_both_takes_both_places(self):
        focal('Diana', ['Samara'], 'BOTH')
        self.assertEqual(clashes(['Samara'], 'FISHERFOLK'), ['Samara is already assigned to Diana for Fisherfolk.'])
        self.assertEqual(clashes(['Samara'], 'BOTH'),
                         ['Samara is already assigned to Diana for Farmers.', 'Samara is already assigned to Diana for Fisherfolk.'])

    def test_one_person_may_hold_many_barangays(self):
        all_of_them = ['Alaska', 'Basca', 'Dulao', 'Gallano', 'Macabato', 'Manga', 'Samara']
        self.assertEqual(clashes(all_of_them, 'BOTH'), [])
        focal('Diana', all_of_them, 'FARMERS')
        self.assertEqual(len(clashes(all_of_them, 'FARMERS')), len(all_of_them))
        self.assertEqual(clashes(all_of_them, 'FISHERFOLK'), [])

    def test_a_waiting_account_holds_and_a_deactivated_one_does_not(self):
        new = waiting('New', ['Samara'], 'FARMERS')
        focal('Gone', ['Alaska'], 'FARMERS', is_active=False)
        focal('Cancelled', ['Basca'], 'FARMERS', is_active=False, is_email_verified=False,     # switched off before it activated
              email_verification_token='')
        self.assertEqual(list(holding()), [new])
        self.assertEqual(clashes(['Alaska', 'Basca'], 'FARMERS'), [])
        self.assertEqual(clashes(['Samara'], 'FARMERS'), ['Samara is already assigned to New for Farmers.'])

    def test_an_account_with_no_sector_holds_nothing(self):
        focal('Old', ['Samara'], '')
        self.assertEqual(clashes(['Samara'], 'BOTH'), [])

    def test_a_persons_own_places_are_not_a_clash(self):
        diana = focal('Diana', ['Samara'], 'FARMERS')
        self.assertEqual(clashes(['Samara'], 'BOTH', exclude_id=diana.id), [])
        with transaction.atomic():
            check_free(['Samara'], 'BOTH', exclude_id=diana.id)
            with self.assertRaises(ValidationError) as refused:
                check_free(['Samara'], 'FARMERS')
        self.assertEqual([str(m) for m in refused.exception.detail['barangays']], ['Samara is already assigned to Diana for Farmers.'])
