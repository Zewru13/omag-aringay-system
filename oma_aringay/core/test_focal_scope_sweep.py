"""The last check of the Focal Person barangay limit: every address of the system is visited as a Focal Person, taken from the address catalog so
that a new one is checked without anyone remembering to.

Each address without a record id is asked before and after another barangay's records are added: the answer must not change. Addresses open to
everyone must not show those records either.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import json

from django.test import override_settings
from rest_framework.test import APITestCase

from core.scope_catalog import ROUTES
from core.test_support_scope import INSIDE, OUTSIDE, OUTSIDE_MARK, assistance_side, crop_side, fish_side, side, user
from reports.test_focal_scope import readable

# asked with the query each needs to answer at all
QUERIES = {
    'production/monitoring/groups/': 'group_by=farmer', 'production/disasters/event-report/': 'disaster_type=Typhoon&date_from=2026-01-01&date_to=2026-12-31',
    'production/analytics/municipality-crops/': 'season=Wet&year=2026', 'production/analytics/submission-status/': 'season=Wet&year=2026',
    'production/analytics/crop-history/': 'crop_name=Palay+(Rice)', 'fisheries/fishing-trips/barangay-summary/': 'season=Dry&year=2026',
    'reports/production/barangay-crop-summary/': 'season=Wet&year=2026&format=csv', 'reports/production/crop-history/': 'crop_name=Palay+(Rice)&format=csv',
    'reports/monitoring/catch-summary/': 'season=Dry&year=2026&format=csv', 'reports/registered/': 'kind=farmers',
    'reports/organization-assistance/': 'kind=farmers', 'farmers/check-duplicate/': 'first_name=Nobody&last_name=Atall',
}
# answers that carry the time they were made
TIMED = {'backups/', 'production/disasters/event-report/'}


def addresses(*kinds):
    return sorted(r for r, kind in ROUTES.items() if kind in kinds and '<' not in r)


def everything(barangay, mark):
    x = side(barangay, mark)
    for more in (crop_side(x, mark, barangay), fish_side(x, mark, barangay), assistance_side(x, mark)):
        x.update(more)
    return x


@override_settings(FOCAL_SCOPE_ENABLED=True)
class SweepTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal = user('sw-focal', 'EVALUATOR', [INSIDE])
        cls.inside = everything(INSIDE, 'Inside')

    def setUp(self):
        self.client.force_authenticate(self.focal)

    def ask(self, route):
        url = f"/api/{route}" + (f'?{QUERIES[route]}' if route in QUERIES else '')
        response = self.client.get(url)
        if response.status_code >= 400:
            return response.status_code, ''
        return response.status_code, readable(response)

    def test_no_address_changes_when_another_barangay_gets_records(self):
        routes = [r for r in addresses('SCOPED') if r not in TIMED]
        before = {r: self.ask(r) for r in routes}
        everything(OUTSIDE, OUTSIDE_MARK)
        after = {r: self.ask(r) for r in routes}
        different = [r for r in routes if before[r] != after[r]]
        self.assertEqual(different, [], json.dumps({r: [before[r][1][:300], after[r][1][:300]] for r in different[:6]}, indent=1))

    def test_addresses_open_to_everyone_show_nothing_of_another_barangay(self):
        everything(OUTSIDE, OUTSIDE_MARK)
        shown = [r for r in addresses('SHARED', 'OWN', 'SCOPED') if OUTSIDE_MARK in self.ask(r)[1]]
        self.assertEqual(shown, [])

    def test_a_shared_crop_type_carries_only_their_own_remarks(self):
        everything(OUTSIDE, OUTSIDE_MARK)
        crop_type = self.inside['planting'].crop_type_id
        response = self.client.get(f'/api/production/crop-types/{crop_type}/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([r['remark_text'] for r in response.json()['remarks']], ['Inside remark'])
