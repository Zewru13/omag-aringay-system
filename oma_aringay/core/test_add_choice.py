"""POST /api/remembered-choices/<list>/: "+ Add" at the end of a form's dropdown saves the name to that list right away.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from rest_framework.test import APITestCase

from core import test_support_scope as support
from core.models import RememberedChoice
from interventions.models import AssistanceAgency, AssistancePlace
from production.models import ActivityType, CropInputType, SeedSource


class AddChoiceTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = support.user('ac-admin', 'ADMIN')
        cls.focal = support.user('ac-focal', 'EVALUATOR', [support.INSIDE])
        cls.citizen = support.user('ac-citizen', 'CITIZEN')

    def add(self, key, name, user=None):
        self.client.force_authenticate(user or self.admin)
        return self.client.post(f'/api/remembered-choices/{key}/', {'name': name}, format='json')

    def test_a_list_without_a_settings_page_of_its_own_keeps_the_name(self):
        res = self.add('water_source', '  Municipal   Tap ')
        self.assertEqual((res.status_code, res.data), (201, {'name': 'Municipal Tap', 'created': True}))
        self.assertEqual(list(RememberedChoice.objects.values_list('kind', 'name')), [('water_source', 'Municipal Tap')])

    def test_a_list_of_settings_gets_a_row_there(self):
        cases = [('crop_fertilizer', CropInputType), ('crop_activity', ActivityType), ('seed_source', SeedSource),
                 ('distribution_place', AssistancePlace), ('source_agency', AssistanceAgency)]
        for key, model in cases:
            with self.subTest(key):
                self.assertEqual(self.add(key, f'Zz New {key}').status_code, 201)
                self.assertTrue(model.objects.filter(name=f'Zz New {key}').exists())
        self.assertEqual(CropInputType.objects.get(name='Zz New crop_fertilizer').input_type, 'Fertilizer')

    def test_a_focal_person_can_add_and_other_accounts_cannot(self):
        self.assertEqual(self.add('water_source', 'Rain Tank', self.focal).status_code, 201)
        self.assertEqual(self.add('water_source', 'Canal', self.citizen).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post('/api/remembered-choices/water_source/', {'name': 'x'}, format='json').status_code, 401)
        self.assertEqual(RememberedChoice.objects.count(), 1)

    def test_a_name_already_in_the_list_is_given_back_as_it_is_spelled(self):
        self.assertEqual(self.add('water_source', 'deep  well').data, {'name': 'Deep Well', 'created': False})
        self.add('water_source', 'Rain Tank')
        res = self.add('water_source', 'RAIN TANK')
        self.assertEqual((res.status_code, res.data), (200, {'name': 'Rain Tank', 'created': False}))
        CropInputType.objects.create(name='Urea Zz', input_type='Fertilizer')
        self.assertEqual(self.add('crop_fertilizer', 'urea zz').data['name'], 'Urea Zz')
        self.assertEqual(RememberedChoice.objects.count(), 1)

    def test_what_is_refused(self):
        for name in ('', '   ', 'Other', 'n/a', 'x' * 101):
            with self.subTest(name[:10]):
                res = self.add('water_source', name)
                self.assertEqual(res.status_code, 400)
                self.assertIn('name', res.data)
        self.assertEqual(self.add('barangay', 'New Place').status_code, 404)
        self.assertFalse(RememberedChoice.objects.exists())
