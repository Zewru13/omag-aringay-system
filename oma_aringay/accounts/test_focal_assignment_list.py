"""GET /api/accounts/focal-assignments/: what the barangay picker and the User Management notice are made of.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from rest_framework.test import APITestCase

from accounts.test_focal_assignment_accounts import admin_account
from accounts.test_focal_assignments import focal, waiting
from core.constants import BARANGAY_CHOICES

URL = '/api/accounts/focal-assignments/'


class AssignmentListTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = admin_account()
        cls.diana = focal('diana', ['Samara', 'Santa Lucia'], 'FARMERS')
        cls.grace = waiting('grace', ['Samara'], 'FISHERFOLK')
        cls.old = focal('old', ['Santa Lucia'], '')
        focal('gone', ['Alaska'], 'BOTH', is_active=False)

    def get(self, **params):
        self.client.force_authenticate(self.admin)
        response = self.client.get(URL, params)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_lists_every_barangay_with_its_holders(self):
        rows = self.get()['barangays']
        self.assertEqual([r['name'] for r in rows], [name for name, _ in BARANGAY_CHOICES])
        by_name = {r['name']: r for r in rows}
        self.assertEqual(by_name['Samara'], {'name': 'Samara', 'farmers': 'diana', 'fisherfolk': 'grace', 'unset': []})
        self.assertEqual(by_name['Santa Lucia'], {'name': 'Santa Lucia', 'farmers': 'diana', 'fisherfolk': None, 'unset': ['old']})
        self.assertEqual(by_name['Alaska'], {'name': 'Alaska', 'farmers': None, 'fisherfolk': None, 'unset': []})

    def test_who_still_needs_a_sector_and_which_barangays_are_unsettled(self):
        data = self.get()
        self.assertEqual(data['without_sector'], [{'id': self.old.id, 'full_name': 'old'}])
        # Samara is shared by one person of each sector, which is allowed; Santa Lucia is not settled until old has a sector
        self.assertEqual(data['shared'], [{'name': 'Santa Lucia', 'people': ['diana', 'old']}])
        self.assertEqual(data['waiting'], [{'id': self.grace.id, 'full_name': 'grace'}])     # hidden by the list's default filter

    def test_the_person_being_edited_is_not_a_holder(self):
        rows = {r['name']: r for r in self.get(exclude=self.diana.id)['barangays']}
        self.assertEqual((rows['Samara']['farmers'], rows['Samara']['fisherfolk'], rows['Santa Lucia']['farmers']), (None, 'grace', None))

    def test_admin_only(self):
        self.client.force_authenticate(self.diana)
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_accounts_report_their_sector(self):
        self.client.force_authenticate(self.admin)
        rows = self.client.get('/api/accounts/users/').json()
        rows = rows.get('results', rows)
        self.assertEqual(next(r for r in rows if r['id'] == self.diana.id)['monitoring_sector'], 'FARMERS')
        self.client.force_authenticate(self.diana)
        self.assertEqual(self.client.get('/api/accounts/me/').json()['monitoring_sector'], 'FARMERS')
