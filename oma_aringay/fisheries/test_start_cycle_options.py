"""Adding a species or a fingerling source from Start Production Cycle uses the Fisheries Settings lists and their rules: Admin and Focal
Person add, a fisherfolk account only reads, a repeated name is refused (capitals and extra spaces do not make a new name; a different
name is never taken for a repeat), and adding never changes what is already there."""
from datetime import date

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from accounts.models import UserLinkedRecord
from fisheries.models import FingerlingSource, Fisherfolk, SpeciesActivityStage, SpeciesCategory, SpeciesOption

SPECIES = '/api/fisheries/species/'
SOURCES = '/api/fisheries/fingerling-sources/'


def snapshot(model):
    """Every row of a list, with every column: to prove that adding changes none of them."""
    return {row['id']: row for row in model.objects.order_by('id').values()}


class StartCycleOptionTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.admin = User.objects.create_user(username='sc-admin', password='pw', role='ADMIN', email='sca@x.test')
        cls.focal = User.objects.create_user(username='sc-focal', password='pw', role='EVALUATOR', email='scf@x.test')
        cls.farmer_account = User.objects.create_user(username='sc-cit', password='pw', role='CITIZEN', email='scc@x.test')
        ff = Fisherfolk.objects.create(
            first_name='Sc', last_name='Fisher', gender='Male', birthdate=date(1990, 1, 1), barangay='Poblacion',
            fisherfolk_type='Aquaculture', rsbsa_number='01-033-02-019-960777')
        cls.fisher_account = User.objects.create_user(username='sc-ff', password='pw', role='CITIZEN', email='scff@x.test')
        UserLinkedRecord.objects.create(user=cls.fisher_account, record_type=User.LinkedRecordType.FISHERFOLK, record_id=ff.id, is_active=True)
        cls.category = SpeciesCategory.objects.order_by('id').first() or SpeciesCategory.objects.create(name='Finfish')

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def species(self, name='ZZ Test Species', **over):
        body = {'species_name': name, 'category': self.category.id, 'culture_environment': 'Freshwater', 'culture_duration_days': 120,
                'default_survival_rate_pct': '80.00', 'default_avg_body_weight_kg': '0.350',
                'fingerling_start_day': None, 'juvenile_start_day': None, 'adult_start_day': None}
        body.update(over)
        return body

    # ── who may add
    def test_admin_and_focal_person_add_a_species_with_all_its_settings_fields(self):
        for who, name in ((self.admin, 'ZZ Admin Species'), (self.focal, 'ZZ Focal Species')):
            with self.subTest(who.username):
                self.client.force_authenticate(who)
                r = self.client.post(SPECIES, self.species(name, culture_environment='Brackishwater', culture_duration_days=95,
                                                           default_survival_rate_pct='72.50', default_avg_body_weight_kg='1.250'), format='json')
                self.assertEqual(r.status_code, 201, r.content)
                saved = SpeciesOption.objects.get(pk=r.json()['id'])
                self.assertEqual((saved.species_name, saved.category_id, saved.culture_environment, saved.culture_duration_days),
                                 (name, self.category.id, 'Brackishwater', 95))
                self.assertEqual((str(saved.default_survival_rate_pct), str(saved.default_avg_body_weight_kg)), ('72.50', '1.250'))
                self.assertEqual((saved.fingerling_start_day, saved.juvenile_start_day, saved.adult_start_day), (None, None, None))
                self.assertEqual(r.json()['category_name'], self.category.name)

    def test_a_fisherfolk_account_may_read_but_not_add(self):
        self.client.force_authenticate(self.fisher_account)
        self.assertEqual(self.client.get(SPECIES).status_code, 200)
        self.assertEqual(self.client.get(SOURCES).status_code, 200)
        before = (SpeciesOption.objects.count(), FingerlingSource.objects.count())
        self.assertEqual(self.client.post(SPECIES, self.species('ZZ Not Allowed'), format='json').status_code, 403)
        self.assertEqual(self.client.post(SOURCES, {'name': 'ZZ Not Allowed'}, format='json').status_code, 403)
        self.assertEqual((SpeciesOption.objects.count(), FingerlingSource.objects.count()), before)

    def test_nobody_else_adds_anything(self):
        for who in (self.farmer_account, None):
            self.client.force_authenticate(who)
            self.assertIn(self.client.post(SPECIES, self.species('ZZ Nope'), format='json').status_code, (401, 403))
            self.assertIn(self.client.post(SOURCES, {'name': 'ZZ Nope'}, format='json').status_code, (401, 403))
        self.assertFalse(SpeciesOption.objects.filter(species_name='ZZ Nope').exists())
        self.assertFalse(FingerlingSource.objects.filter(name='ZZ Nope').exists())

    # ── what a species needs
    def test_every_required_field_is_checked(self):
        for field in ('species_name', 'category', 'culture_environment', 'culture_duration_days', 'default_survival_rate_pct', 'default_avg_body_weight_kg'):
            with self.subTest(field):
                body = self.species('ZZ Incomplete')
                del body[field]
                r = self.client.post(SPECIES, body, format='json')
                self.assertEqual(r.status_code, 400, r.content)
                self.assertIn(field, r.json())
        self.assertFalse(SpeciesOption.objects.filter(species_name='ZZ Incomplete').exists())

    # ── duplicates
    def test_a_repeated_species_is_refused_whatever_the_capitals_and_spaces(self):
        SpeciesOption.objects.create(species_name='ZZ Nile Tilapia', category=self.category, culture_environment='Freshwater',
                                     culture_duration_days=120, default_survival_rate_pct='80', default_avg_body_weight_kg='0.35')
        before = SpeciesOption.objects.count()
        for typed in ('zz nile tilapia', '  ZZ NILE   TILAPIA ', 'ZZ Nile\tTilapia', 'ZZ  nile  Tilapia'):
            with self.subTest(typed):
                r = self.client.post(SPECIES, self.species(typed), format='json')
                self.assertEqual(r.status_code, 400, r.content)
                self.assertEqual(r.json()['species_name'], ["A species named 'ZZ Nile Tilapia' already exists."])
        self.assertEqual(SpeciesOption.objects.count(), before)

    def test_a_different_species_name_is_never_taken_for_a_repeat(self):
        SpeciesOption.objects.create(species_name='ZZ Nile Tilapia', category=self.category, culture_environment='Freshwater',
                                     culture_duration_days=120, default_survival_rate_pct='80', default_avg_body_weight_kg='0.35')
        for name in ('ZZ NileTilapia', 'ZZ Nile-Tilapia', 'ZZ Tilapia Nile', 'ZZ Nile Tilapia (Red)', 'ZZ Nile Tilapia 2'):
            with self.subTest(name):
                r = self.client.post(SPECIES, self.species(name), format='json')
                self.assertEqual(r.status_code, 201, r.content)
                self.assertEqual(r.json()['species_name'], name)

    def test_the_saved_name_has_its_spaces_tidied(self):
        r = self.client.post(SPECIES, self.species('  ZZ   Spaced    Species '), format='json')
        self.assertEqual((r.status_code, r.json()['species_name']), (201, 'ZZ Spaced Species'))

    def test_a_species_can_keep_its_own_name_but_not_take_another(self):
        make = lambda name: SpeciesOption.objects.create(species_name=name, category=self.category, culture_environment='Freshwater',
                                                         culture_duration_days=100, default_survival_rate_pct='70', default_avg_body_weight_kg='0.5')
        mine, other = make('ZZ Milk  Fish'), make('ZZ Bangus')
        url = f'{SPECIES}{mine.pk}/'
        self.assertEqual(self.client.patch(url, {'species_name': 'zz milk fish', 'culture_duration_days': 110}, format='json').status_code, 200)
        self.assertEqual(self.client.patch(url, {'species_name': 'ZZ BANGUS'}, format='json').status_code, 400)
        mine.refresh_from_db()
        self.assertEqual((mine.species_name, mine.culture_duration_days, other.species_name), ('zz milk fish', 110, 'ZZ Bangus'))   # re-capitalized, tidied, nothing else

    def test_a_repeated_fingerling_source_is_refused_but_a_different_one_is_not(self):
        FingerlingSource.objects.create(name='ZZ Coop Hatchery')
        for typed in ('zz coop hatchery', '  ZZ   COOP  HATCHERY ', 'ZZ-Coop-Hatchery'):
            with self.subTest(typed):
                r = self.client.post(SOURCES, {'name': typed}, format='json')
                self.assertEqual(r.status_code, 400, r.content)
                self.assertIn('already in this list', r.json()['name'][0])
        for name in ('ZZ Coop Hatchery 2', 'ZZ Provincial Hatchery'):
            self.assertEqual(self.client.post(SOURCES, {'name': name}, format='json').status_code, 201)
        self.assertEqual(self.client.post(SOURCES, {'name': '   '}, format='json').status_code, 400)

    def test_the_new_source_is_saved_with_its_spaces_tidied_and_listed(self):
        for who in (self.admin, self.focal):
            self.client.force_authenticate(who)
            r = self.client.post(SOURCES, {'name': f'  ZZ  {who.username}   Hatchery '}, format='json')
            self.assertEqual((r.status_code, r.json()['name']), (201, f'ZZ {who.username} Hatchery'))
            self.assertIn(r.json()['name'], [s['name'] for s in self.client.get(SOURCES).json()])

    # ── adding changes nothing that exists
    def test_adding_changes_no_existing_species_or_source(self):
        before = {'species': snapshot(SpeciesOption), 'sources': snapshot(FingerlingSource), 'stages': SpeciesActivityStage.objects.count()}
        self.assertTrue(before['species'] and before['sources'], 'the lists start with their seeded entries')
        self.assertEqual(self.client.post(SPECIES, self.species('ZZ Brand New'), format='json').status_code, 201)
        self.assertEqual(self.client.post(SOURCES, {'name': 'ZZ Brand New Source'}, format='json').status_code, 201)
        after_species, after_sources = snapshot(SpeciesOption), snapshot(FingerlingSource)
        self.assertEqual({k: v for k, v in after_species.items() if k in before['species']}, before['species'])
        self.assertEqual({k: v for k, v in after_sources.items() if k in before['sources']}, before['sources'])
        self.assertEqual((len(after_species), len(after_sources)), (len(before['species']) + 1, len(before['sources']) + 1))
        self.assertEqual(SpeciesActivityStage.objects.count(), before['stages'])
