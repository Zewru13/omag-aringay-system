"""Part 1 of the Focal Person barangay limit: which barangays a Focal Person is assigned (set by the Admin), the one rule every address will use,
and the catalog that classifies every address. The limit is behind settings.FOCAL_SCOPE_ENABLED, off until every address applies it.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, override_settings
from django.urls import get_resolver
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APITestCase

from core.barangay_scope import limit_of, require_in_scope, scoped, scoped_or_404
from core.scope_catalog import CATEGORIES, ROUTES
from farmers.models import Farmer

User = get_user_model()
ON = override_settings(FOCAL_SCOPE_ENABLED=True)


def make_user(username, role, barangays=None):
    user = User.objects.create_user(username=username, password='pw', role=role, email=f'{username}@x.test',
                                    monitoring_sector='BOTH' if role == 'EVALUATOR' else '')   # barangay tests: a Focal Person who works with both
    if barangays is not None:
        user.barangays = barangays
        user.save(update_fields=['barangays'])
    return user


def make_farmer(number, barangay):
    return Farmer.objects.create(rsbsa_number=f'01-33-02-014-{number:06d}', first_name='Sco', last_name=f'Pe{number}', barangay=barangay,
                                 birthdate=date(1985, 1, 1), gender='Male')


class RuleTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = make_user('bs-admin', 'ADMIN')
        cls.focal = make_user('bs-focal', 'EVALUATOR', ['Samara', 'Dulao'])
        cls.unassigned = make_user('bs-none', 'EVALUATOR')
        cls.citizen = make_user('bs-cit', 'CITIZEN')
        cls.inside = make_farmer(770001, 'Samara')
        cls.outside = make_farmer(770002, 'Alaska')

    def test_the_limit_is_off_until_it_is_switched_on(self):
        self.assertFalse(settings.FOCAL_SCOPE_ENABLED)
        self.assertIsNone(limit_of(self.focal))
        self.assertEqual(scoped(Farmer.objects.all(), self.focal).count(), 2)
        require_in_scope(self.focal, 'Alaska')

    @ON
    def test_only_a_focal_person_is_limited(self):
        self.assertIsNone(limit_of(self.admin))
        self.assertIsNone(limit_of(self.citizen))
        self.assertIsNone(limit_of(None))
        self.assertEqual(limit_of(self.focal), ['Samara', 'Dulao'])
        self.assertEqual(limit_of(self.unassigned), [])

    @ON
    def test_records_are_narrowed_to_the_assigned_barangays(self):
        self.assertEqual(list(scoped(Farmer.objects.all(), self.focal)), [self.inside])
        self.assertEqual(scoped(Farmer.objects.all(), self.admin).count(), 2)
        self.assertEqual(scoped(Farmer.objects.all(), self.unassigned).count(), 0)   # none assigned: nothing, never everything
        self.assertEqual(scoped_or_404(Farmer, self.focal, pk=self.inside.pk), self.inside)
        from django.http import Http404
        with self.assertRaises(Http404):
            scoped_or_404(Farmer, self.focal, pk=self.outside.pk)

    @ON
    def test_a_write_naming_an_outside_barangay_is_refused(self):
        require_in_scope(self.focal, 'Samara', 'Dulao')
        require_in_scope(self.admin, 'Alaska')
        for barangays in (('Alaska',), ('Samara', 'Alaska'), ('',), (None,)):
            with self.assertRaises(PermissionDenied):
                require_in_scope(self.focal, *barangays)

    @ON
    def test_a_kind_of_record_without_a_path_is_an_error_not_a_leak(self):
        from reports.models import Signatory
        with self.assertRaises(KeyError):
            scoped(Signatory.objects.all(), self.focal)


class AssignmentTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = make_user('as-admin', 'ADMIN')
        cls.focal = make_user('as-focal', 'EVALUATOR')
        cls.focal.is_email_verified = True
        cls.focal.save(update_fields=['is_email_verified'])

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def patch(self, user, **data):
        return self.client.patch(f'/api/accounts/users/{user.id}/', data, format='json')

    def test_the_admin_assigns_barangays_and_they_come_back_everywhere(self):
        r = self.patch(self.focal, barangays=['Dulao', 'Alaska', 'Dulao'], monitoring_sector='BOTH')
        self.assertEqual(r.status_code, 200, r.content)
        self.focal.refresh_from_db()
        self.assertEqual(self.focal.barangays, ['Alaska', 'Dulao'])   # once each, in the list's order
        rows = self.client.get('/api/accounts/users/', {'role': 'EVALUATOR'}).json()
        rows = rows.get('results', rows)
        self.assertEqual(next(x for x in rows if x['id'] == self.focal.id)['barangays'], ['Alaska', 'Dulao'])
        self.client.force_authenticate(self.focal)
        self.assertEqual(self.client.get('/api/accounts/me/').json()['barangays'], ['Alaska', 'Dulao'])

    def test_a_new_focal_person_can_be_added_with_barangays(self):
        r = self.client.post('/api/accounts/users/create/', {'email': 'new-f@x.test', 'full_name': 'New Focal', 'role': 'EVALUATOR',
                                                             'barangays': ['Samara'], 'monitoring_sector': 'FARMERS'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(User.objects.get(email='new-f@x.test').barangays, ['Samara'])

    def test_a_name_that_is_not_a_barangay_is_refused(self):
        r = self.patch(self.focal, barangays=['Samara', 'Manila'])
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('barangays', r.json())
        self.focal.refresh_from_db()
        self.assertEqual(self.focal.barangays, [])

    def test_only_a_focal_person_holds_barangays(self):
        self.assertEqual(self.patch(self.focal, barangays=['Samara'], monitoring_sector='FARMERS').status_code, 200)
        r = self.client.post('/api/accounts/users/create/', {'email': 'new-a@x.test', 'full_name': 'New Admin', 'role': 'ADMIN',
                                                             'barangays': ['Samara']}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(User.objects.get(email='new-a@x.test').barangays, [])
        self.client.force_authenticate(User.objects.get(email='as-admin@x.test'))
        self.admin.refresh_from_db()
        self.admin.is_active = True
        self.admin.save(update_fields=['is_active'])
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.patch(self.focal, role='ADMIN').status_code, 200)
        self.focal.refresh_from_db()
        self.assertEqual(self.focal.barangays, [])

    def test_nobody_assigns_their_own(self):
        self.client.force_authenticate(self.focal)
        self.assertEqual(self.patch(self.focal, barangays=['Samara']).status_code, 403)
        self.client.patch('/api/accounts/me/', {'barangays': ['Samara']}, format='json')
        self.focal.refresh_from_db()
        self.assertEqual(self.focal.barangays, [])


def api_routes(patterns=None, prefix=''):
    for pattern in (get_resolver().url_patterns if patterns is None else patterns):
        if hasattr(pattern, 'url_patterns'):
            yield from api_routes(pattern.url_patterns, prefix + str(pattern.pattern))
        else:
            route = prefix + str(pattern.pattern)
            if route.startswith('api/'):
                yield route[4:]


class CatalogTests(SimpleTestCase):
    def test_every_address_is_classified(self):
        """A new address must be classified in core.scope_catalog (and, if SCOPED, apply the barangay rule), so nothing slips past."""
        routes = set(api_routes())
        self.assertEqual(sorted(routes - set(ROUTES)), [], 'addresses without a class in core.scope_catalog')
        self.assertEqual(sorted(set(ROUTES) - routes), [], 'classes for addresses that no longer exist')
        self.assertEqual(sorted({v for v in ROUTES.values()} - set(CATEGORIES)), [], 'unknown classes')
