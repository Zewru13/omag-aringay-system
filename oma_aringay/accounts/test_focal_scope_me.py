"""The screens learn from the signed-in account which barangays it is limited to: null when it is not limited, a list (possibly empty) when it
is. Run ONLY against an isolated test database (never the shared Supabase database)."""
from django.test import override_settings
from rest_framework.test import APITestCase

from core.test_support_scope import INSIDE, user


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
