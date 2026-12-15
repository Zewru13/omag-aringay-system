"""More dropdowns remember what is typed under Other (core.remembered_choices): the land status of a crop or a pond, what a fishing trip
reports (ground, gear, species), a pond health observation and the reason an officer's term ended. Staff only; a built-in name is never added.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta

from core import test_support_scope as support
from core.models import RememberedChoice
from core.test_remembered_choices import RememberedChoiceCase
from fisheries.models import FingerlingSource, FisheriesActivityType, SpeciesOption
from production.models import ActivityType, CropInputType


class MoreListsTests(RememberedChoiceCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.crop = support.crop_side(cls.mine, 'Inside', support.INSIDE)
        cls.fish = support.fish_side(cls.mine, 'Inside', support.INSIDE)
        cls.citizen = support.user('rc-cit', 'CITIZEN')

    def test_the_kinds_are_listed_for_anyone_and_an_unknown_one_is_not_found(self):
        for kind in ('land_status', 'fishing_ground', 'fishing_gear', 'catch_species', 'health_observation', 'end_term_reason'):
            self.assertEqual(self.client.get(f'/api/remembered-choices/{kind}/').status_code, 200, kind)
        self.assertEqual(self.client.get('/api/remembered-choices/nonsense/').status_code, 404)

    def test_a_typed_land_status_of_a_crop_or_a_pond_joins_one_list(self):
        crop = self.ok(self.client.patch(f'/api/production/monitoring/{self.crop["planting"].id}/',
                                         {'land_status': 'Other', 'land_status_other_specify': 'Usufruct'}, format='json'))
        self.assertEqual(crop.json()['land_status_other_specify'], 'Usufruct')
        self.ok(self.client.patch(f'/api/fisheries/stocking/{self.fish["stocking"].id}/',
                                  {'land_status': 'Other', 'land_status_other_specify': ' usufruct '}, format='json'))
        self.ok(self.client.patch(f'/api/fisheries/stocking/{self.fish["stocking"].id}/',
                                  {'land_status': 'Other', 'land_status_other_specify': 'Stewardship'}, format='json'))
        self.assertEqual(self.names('land_status'), ['Stewardship', 'Usufruct'])
        # a built-in name, and the word Other itself, are never listed
        self.ok(self.client.patch(f'/api/production/monitoring/{self.crop["planting"].id}/',
                                  {'land_status': 'Other', 'land_status_other_specify': 'tenant'}, format='json'))
        self.ok(self.client.patch(f'/api/production/monitoring/{self.crop["planting"].id}/',
                                  {'land_status': 'Other', 'land_status_other_specify': 'Other'}, format='json'))
        self.assertEqual(self.names('land_status'), ['Stewardship', 'Usufruct'])

    def test_a_fishing_trip_remembers_its_ground_gear_and_species(self):
        trip = self.ok(self.client.post('/api/fisheries/fishing-trips/', {
            'fisherfolk': self.mine['fisher'].id, 'trip_date': str(date(2026, 4, 5)), 'fishing_ground': 'Salt Flats', 'gear_used': 'Fyke Net',
        }, format='json')).json()
        self.ok(self.client.post(f'/api/fisheries/fishing-trips/{trip["id"]}/species/', {'species_name': 'Sardinella', 'volume_kg': '4'}, format='json'))
        self.ok(self.client.post(f'/api/fisheries/fishing-trips/{trip["id"]}/species/', {'species_name': 'Bangus', 'volume_kg': '2'}, format='json'))
        self.assertEqual(self.names('fishing_ground'), ['Salt Flats'])
        self.assertEqual(self.names('fishing_gear'), ['Fyke Net'])
        self.assertEqual(self.names('catch_species'), ['Sardinella'])
        self.ok(self.client.post('/api/fisheries/fishing-trips/', {
            'fisherfolk': self.mine['fisher'].id, 'trip_date': str(date(2026, 4, 6)), 'fishing_ground': 'beach', 'gear_used': 'gill  net',
        }, format='json'))
        self.assertEqual((self.names('fishing_ground'), self.names('fishing_gear')), (['Salt Flats'], ['Fyke Net']))

    def test_a_pond_health_observation_is_remembered(self):
        cycle, unit = self.fish['cycle'], self.fish['unit']
        self.ok(self.client.post(f'/api/monitoring/aquaculture-cycles/{cycle.id}/health/', {
            'log_date': str(date.today()), 'observation': 'Gill Flukes', 'production_unit': unit.id}, format='json'))
        self.assertEqual(self.names('health_observation'), ['Gill Flukes'])

    def test_an_officer_term_ended_for_another_reason_remembers_it(self):
        officer = self.mine['farm_officer']
        self.ok(self.client.post(f'/api/organizations/farmers/officers/{officer.id}/end-term/', {'reason': 'Others', 'reason_other': 'Resigned'}, format='json'))
        self.assertEqual(self.names('end_term_reason'), ['Resigned'])
        fish_officer = self.mine['fish_officer']
        self.ok(self.client.post(f'/api/organizations/fisherfolk/officers/{fish_officer.id}/end-term/', {'reason': 'Migrated'}, format='json'))
        self.assertEqual(self.names('end_term_reason'), ['Resigned'])

    def test_a_focal_person_adds_too_and_an_organization_account_does_not(self):
        self.client.force_authenticate(self.focal)
        self.ok(self.client.post(f'/api/monitoring/aquaculture-cycles/{self.fish["cycle"].id}/health/', {
            'log_date': str(date.today()), 'observation': 'Cloudy Eyes', 'production_unit': self.fish['unit'].id}, format='json'))
        self.assertEqual(self.names('health_observation'), ['Cloudy Eyes'])
        RememberedChoice.objects.all().delete()
        org_user = support.citizen('FARMERS_ORG', self.mine['farm_org'].id)
        self.client.force_authenticate(org_user)
        self.client.post(f'/api/organizations/farmers/officers/{self.mine["farm_officer"].id}/end-term/', {'reason': 'Others', 'reason_other': 'Moved away'}, format='json')
        self.assertEqual(self.names('end_term_reason'), [])

    def test_an_admin_can_rename_or_delete_a_remembered_name(self):
        row = RememberedChoice.objects.create(kind='fishing_gear', name='Fyke Net')
        self.ok(self.client.patch(f'/api/remembered-choices/entry/{row.id}/', {'name': 'Fyke Trap'}, format='json'))
        self.assertEqual(self.names('fishing_gear'), ['Fyke Trap'])
        self.assertEqual(self.client.patch(f'/api/remembered-choices/entry/{row.id}/', {'name': 'gill net'}, format='json').status_code, 400)
        self.ok(self.client.delete(f'/api/remembered-choices/entry/{row.id}/'), 204)


class SettingsListTests(RememberedChoiceCase):
    """A typed activity or fertilizer becomes a row of the Settings list the dropdown already reads."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.crop = support.crop_side(cls.mine, 'Inside', support.INSIDE)
        cls.fish = support.fish_side(cls.mine, 'Inside', support.INSIDE)

    def log(self, **extra):
        body = {'activity_type': 'Weeding', 'date_of_activity': str(date(2026, 6, 10)), 'notes': 'x', **extra}
        return self.ok(self.client.post(f'/api/production/monitoring/{self.crop["planting"].id}/logs/', body, format='json'))

    def test_a_typed_crop_activity_joins_activity_settings_once(self):
        self.log(activity_type='Other', activity_type_other_specify='Bird Scaring')
        self.log(activity_type='Other', activity_type_other_specify=' bird  scaring ', date_of_activity=str(date(2026, 6, 11)))
        self.assertEqual(list(ActivityType.objects.filter(name__icontains='scaring').values_list('name', flat=True)), ['Bird Scaring'])
        self.log(activity_type='Other', activity_type_other_specify='Weeding', date_of_activity=str(date(2026, 6, 12)))
        self.assertEqual(ActivityType.objects.filter(name__iexact='weeding').count(), 1)   # Weeding was already in the list: not added twice

    def test_a_typed_fertilizer_joins_the_fertilizer_input_types_for_any_crop(self):
        self.log(activity_type='Fertilizer Application', fertilizer_type='Vermicast', quantity_applied='2', quantity_unit='kg')
        row = CropInputType.objects.get(name='Vermicast')
        self.assertEqual((row.input_type, row.is_active, row.crop_types.count()), ('Fertilizer', True, 0))
        self.log(activity_type='Fertilizer Application', fertilizer_type='vermicast', quantity_applied='1', quantity_unit='kg', date_of_activity=str(date(2026, 6, 11)))
        self.assertEqual(CropInputType.objects.filter(name__iexact='vermicast').count(), 1)

    def test_a_typed_fisheries_activity_joins_its_settings_list(self):
        self.ok(self.client.post(f'/api/fisheries/stocking/{self.fish["stocking"].id}/logs/', {
            'activity': 'Other', 'activity_other_specify': 'Net Mending', 'date_of_activity': str(date(2026, 4, 10))}, format='json'))
        self.assertEqual(list(FisheriesActivityType.objects.filter(name='Net Mending').values_list('name', flat=True)), ['Net Mending'])

    def test_an_organization_or_citizen_adds_nothing(self):
        self.client.force_authenticate(support.citizen('FARMER', self.mine['farmer'].id))
        self.client.post(f'/api/production/monitoring/{self.crop["planting"].id}/logs/', {
            'activity_type': 'Other', 'activity_type_other_specify': 'Citizen Idea', 'date_of_activity': str(date(2026, 6, 12)), 'notes': 'x'}, format='json')
        self.assertFalse(ActivityType.objects.filter(name='Citizen Idea').exists())


class CycleAndDisasterListsTests(RememberedChoiceCase):
    """Water source, pond location and culture phase typed on a cycle, and the equipment named in a fisheries disaster."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.fish = support.fish_side(cls.mine, 'Inside', support.INSIDE)
        FingerlingSource.objects.get_or_create(name='BFAR')
        cls.species = SpeciesOption.objects.get(species_name='Scope Tilapia')

    def start(self, **over):
        body = {
            'fisherfolk': self.mine['fisher'].id, 'cycle_name': 'Grow-out Phase', 'species_farmed': 'Tilapia', 'species_option': self.species.id,
            'fingerling_source': 'BFAR', 'ownership': 'Owner', 'target_harvest_date': str(date.today() + timedelta(days=90)), 'culture_system': 'Fishpond',
            'pond_location_barangay': support.INSIDE, 'water_source': 'River', 'stocking_date': str(date.today() - timedelta(days=1)),
            'units': [{'length_m': 4, 'width_m': 2, 'fingerling_count': 20}],
        }
        body.update(over)
        return self.ok(self.client.post('/api/monitoring/aquaculture-cycles/', body, format='json'))

    def test_a_started_cycle_remembers_its_typed_phase_water_source_and_pond_location(self):
        self.start(cycle_name='Rearing Phase', water_source='Other', water_source_other_specify='Irrigation Canal',
                   pond_location_barangay='Other', pond_location_other_specify='Sitio Riverside')
        self.assertEqual((self.names('culture_phase'), self.names('water_source'), self.names('pond_location')),
                         (['Rearing Phase'], ['Irrigation Canal'], ['Sitio Riverside']))
        # the built-in phase, source and a barangay are never added, and a repeat adds nothing
        self.start(cycle_name='Nursery Phase', water_source='River', pond_location_barangay=support.INSIDE)
        self.start(cycle_name='rearing  phase', water_source='Other', water_source_other_specify='irrigation canal')
        self.assertEqual((self.names('culture_phase'), self.names('water_source'), self.names('pond_location')),
                         (['Rearing Phase'], ['Irrigation Canal'], ['Sitio Riverside']))

    def test_editing_a_pond_record_remembers_only_what_changed(self):
        url = f'/api/fisheries/stocking/{self.fish["stocking"].id}/'
        self.ok(self.client.patch(url, {'water_source': 'Other', 'water_source_other_specify': 'Creek', 'pond_location_barangay': 'Sitio Creekside'}, format='json'))
        self.assertEqual((self.names('water_source'), self.names('pond_location')), (['Creek'], ['Sitio Creekside']))
        RememberedChoice.objects.all().delete()
        self.ok(self.client.patch(url, {'notes': 'unrelated'}, format='json'))
        self.assertEqual((self.names('water_source'), self.names('pond_location')), ([], []))

    def test_equipment_named_in_a_fisheries_disaster_is_remembered_one_by_one(self):
        stocking = self.fish['stocking']
        self.ok(self.client.post(f'/api/fisheries/stocking/{stocking.id}/disasters/', {
            'disaster_type': 'Typhoon', 'date_of_occurrence': str(date(2026, 5, 3)),
            'equipment_damaged': 'Fish Cage, Hand Net, Weighing Scale, Bamboo Raft'}, format='json'))
        self.assertEqual(self.names('disaster_equipment'), ['Bamboo Raft', 'Hand Net'])
