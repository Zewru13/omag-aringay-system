"""The screens learn from the signed-in account which barangays it is limited to: null when it is not limited, a list (possibly empty) when it
is. Run ONLY against an isolated test database (never the shared Supabase database)."""
from django.test import override_settings
from rest_framework.test import APITestCase

from core.test_support_scope import INSIDE, OUTSIDE, user


class MeLimitTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal = user('me-focal', 'EVALUATOR', [INSIDE])
        cls.none = user('me-none', 'EVALUATOR', [])
        cls.admin = user('me-admin', 'ADMIN')

    def limit(self, account):
        self.client.force_authenticate(account)
        return self.client.get('/api/accounts/me/').json()['barangay_limit']

    def test_nobody_is_limited_while_the_switch_is_off(self):
        self.assertEqual([self.limit(a) for a in (self.focal, self.none, self.admin)], [None, None, None])

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_only_a_focal_person_is_limited_to_their_barangays(self):
        self.assertEqual([self.limit(a) for a in (self.focal, self.none, self.admin)], [[INSIDE], [], None])

    def test_saving_their_own_profile_changes_the_contact_number_but_never_their_barangays(self):
        self.client.force_authenticate(self.focal)
        response = self.client.patch('/api/accounts/me/', {'contact_number': '09181234567', 'barangays': [OUTSIDE], 'role': 'ADMIN'}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.focal.refresh_from_db()
        self.assertEqual((self.focal.contact_number, self.focal.barangays, self.focal.role), ('09181234567', [INSIDE], 'EVALUATOR'))
