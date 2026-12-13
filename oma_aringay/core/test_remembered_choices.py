"""A name typed under "Other" by an Admin or Focal Person joins that dropdown's list (core.remembered_choices).

Run ONLY against an isolated test database (never the shared Supabase database)."""
from django.utils import timezone
from rest_framework.test import APITestCase

from auditlog.models import AuditLogEntry
from core import test_support_scope as support
from core.models import RememberedChoice
from farmers.models import FarmParcel
from farmers.parcel_import import PARCEL_HEADERS
from farmers.test_parcel_import import parcel_row, xlsx
from interventions.models import AssistanceAgency, AssistanceOption
from interventions.test_helpers import SCHEDULE

NUMBERS = [f'01-33-02-005-001-02-{n:03d}' for n in range(301, 309)]


class RememberedChoiceCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = support.user('rc-admin', 'ADMIN')
        cls.focal = support.user('rc-focal', 'EVALUATOR', [support.INSIDE])
        cls.mine = support.side(support.INSIDE, 'Inside')
        cls.farmer = cls.mine['farmer']

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def names(self, kind):
        return list(RememberedChoice.objects.filter(kind=kind).values_list('name', flat=True))

    def ok(self, response, *statuses):
        self.assertIn(response.status_code, statuses or (200, 201), getattr(response, 'content', b''))
        return response


class FarmTypeTests(RememberedChoiceCase):
    def add(self, number, farm_type):
        body = {'parcel_number': number, 'area_hectares': '1.00', 'barangay': support.INSIDE, 'land_ownership': 'Owner',
                'farm_type': farm_type, 'cropping_schedule': 'Single Cropping'}
        self.ok(self.client.post(f'/api/farmers/{self.farmer.id}/parcels/', body, format='json'))
        return FarmParcel.objects.get(parcel_number=number)

    def test_a_typed_farm_type_is_stored_and_listed_once(self):
        self.assertEqual(self.add(NUMBERS[0], 'Terraced Hillside Plot').farm_type, 'Terraced Hillside Plot')
        self.assertEqual(self.add(NUMBERS[1], '  terraced  hillside plot ').farm_type, 'Terraced Hillside Plot')
        self.assertEqual(self.add(NUMBERS[2], 'irrigated').farm_type, 'Irrigated')
        self.add(NUMBERS[3], 'Other')
        self.assertEqual(self.names('farm_type'), ['Terraced Hillside Plot'])

    def test_editing_a_parcel_adds_only_a_changed_name(self):
        parcel = self.add(NUMBERS[0], 'Aquaponics')
        url = f'/api/farmers/parcels/{parcel.id}/'
        RememberedChoice.objects.all().delete()
        self.ok(self.client.patch(url, {'farm_type': 'Aquaponics', 'area_hectares': '2.00'}, format='json'))
        self.assertEqual(self.names('farm_type'), [])
        self.ok(self.client.patch(url, {'farm_type': 'Greenhouse'}, format='json'))
        self.assertEqual(self.names('farm_type'), ['Greenhouse'])

    def test_the_bulk_form_and_the_import_add_it_too_but_a_preview_does_not(self):
        base = f'/api/farmers/{self.farmer.id}/parcels/'
        rows = [{'parcel_number': NUMBERS[0], 'area_hectares': '1.00', 'barangay': support.INSIDE, 'land_ownership': 'Owner',
                 'farm_type': 'Vertical Farm', 'cropping_schedule': 'Single Cropping'}]
        self.ok(self.client.post(base + 'bulk/', rows, format='json'))
        file = lambda: xlsx(PARCEL_HEADERS, [parcel_row(number=NUMBERS[1], area='2', farm_type='Salt Bed', barangay=support.INSIDE)])
        self.ok(self.client.post(base + 'import/', {'file': file(), 'dry_run': 'true'}, format='multipart'))
        self.assertEqual(self.names('farm_type'), ['Vertical Farm'])
        self.ok(self.client.post(base + 'import/', {'file': file()}, format='multipart'))
        self.assertEqual(self.names('farm_type'), ['Salt Bed', 'Vertical Farm'])

    def test_a_name_too_long_for_the_column_is_refused(self):
        body = {'parcel_number': NUMBERS[0], 'area_hectares': '1.00', 'barangay': support.INSIDE, 'land_ownership': 'Owner',
                'farm_type': 'x' * 101, 'cropping_schedule': 'Single Cropping'}
        res = self.client.post(f'/api/farmers/{self.farmer.id}/parcels/', body, format='json')
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('farm_type', res.json())


class RegistrationAgencyTests(RememberedChoiceCase):
    def test_a_cooperative_saved_with_a_typed_agency(self):
        for kind, key in (('farmers', 'farm_org'), ('fisherfolk', 'fish_org')):
            url = f'/api/organizations/{kind}/{self.mine[key].id}/'
            self.ok(self.client.patch(url, {'registration_agency': f'Municipal Office {kind}'}, format='json'))
            self.mine[key].refresh_from_db()
            self.assertEqual(self.mine[key].registration_agency, f'Municipal Office {kind}')
        self.assertEqual(self.names('registration_agency'), ['Municipal Office farmers', 'Municipal Office fisherfolk'])
        self.ok(self.client.patch(f'/api/organizations/farmers/{self.mine["farm_org"].id}/', {'registration_agency': 'sec'}, format='json'))
        self.mine['farm_org'].refresh_from_db()
        self.assertEqual(self.mine['farm_org'].registration_agency, 'SEC')
        self.assertEqual(len(self.names('registration_agency')), 2)


class DisasterTypeTests(RememberedChoiceCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.crops = support.crop_side(cls.mine, 'Inside', support.INSIDE)
        cls.fish = support.fish_side(cls.mine, 'Inside', support.INSIDE)

    def body(self, name):
        return {'disaster_type': 'Other', 'disaster_type_other_specify': name, 'date_of_occurrence': timezone.localdate().isoformat()}

    def test_a_crop_disaster(self):
        url = f'/api/production/monitoring/{self.crops["planting"].id}/disasters/'
        self.ok(self.client.post(url, {**self.body('Hailstorm'), 'area_affected_ha': '0.10'}, format='json'))
        self.assertEqual(self.names('crop_disaster'), ['Hailstorm'])
        self.assertEqual(self.names('fisheries_disaster'), [])

    def test_a_fisheries_disaster(self):
        url = f'/api/fisheries/stocking/{self.fish["stocking"].id}/disasters/'
        self.ok(self.client.post(url, self.body('Saltwater Intrusion'), format='json'))
        self.ok(self.client.post(url, self.body('typhoon'), format='json'))
        self.assertEqual(self.names('fisheries_disaster'), ['Saltwater Intrusion'])

    def test_a_farmer_reporting_it_changes_no_list(self):
        self.client.force_authenticate(support.citizen('FARMER', self.farmer.pk))
        url = f'/api/production/monitoring/{self.crops["planting"].id}/disasters/'
        self.ok(self.client.post(url, {**self.body('Locusts'), 'area_affected_ha': '0.10'}, format='json'))
        self.assertEqual(RememberedChoice.objects.count(), 0)


class EquipmentTests(RememberedChoiceCase):
    def listed(self, domain):
        return set(AssistanceOption.objects.filter(domain=domain, kind='equipment').values_list('name', flat=True))

    def test_farmer_machinery_and_cooperative_equipment(self):
        url = f'/api/farmers/{self.farmer.id}/machinery/'
        line = {'machinery_type': 'Other', 'machinery_type_other': 'Seed Drill', 'quantity': 1, 'ownership': 'Owned'}
        self.ok(self.client.post(url, line, format='json'))
        self.ok(self.client.post(url, {**line, 'machinery_type_other': 'seed  drill'}, format='json'))
        self.assertEqual(AssistanceOption.objects.filter(domain='crop', kind='equipment', name__iexact='seed drill').count(), 1)
        for kind, key, domain, name in (('farmers', 'farm_org', 'crop', 'Coffee Pulper'), ('fisherfolk', 'fish_org', 'fisheries', 'Ice Crusher')):
            self.ok(self.client.post(f'/api/organizations/{kind}/{self.mine[key].id}/equipment/',
                                     {'equipment_name': 'Other', 'equipment_name_other': name, 'quantity': 1, 'condition': 'Good'}, format='json'))
            self.assertIn(name, self.listed(domain))

    def test_nothing_is_added_while_the_list_is_empty(self):
        AssistanceOption.objects.filter(domain='crop', kind='equipment').delete()
        self.ok(self.client.post(f'/api/farmers/{self.farmer.id}/machinery/',
                                 {'machinery_type': 'Other', 'machinery_type_other': 'Seed Drill', 'quantity': 1, 'ownership': 'Owned'}, format='json'))
        self.assertEqual(self.listed('crop'), set())


class SourceAgencyTests(RememberedChoiceCase):
    def give(self, agencies):
        body = {'farmer_ids': [self.farmer.id], 'assistance_type': 'Cash Assistance', 'source_agencies': agencies, 'quantity': '500',
                'date_given': timezone.localdate().isoformat(), **SCHEDULE}
        return self.ok(self.client.post('/api/interventions/beneficiaries/adhoc/bulk/', body, format='json')).json()['results'][0]

    def agencies(self):
        return set(AssistanceAgency.objects.values_list('name', flat=True))

    def test_a_typed_source_agency_joins_the_list_and_a_deleted_one_stays_deleted(self):
        record = self.give(['Tulay Foundation'])['record_id']
        self.assertIn('Tulay Foundation', self.agencies())
        AssistanceAgency.objects.filter(name='Tulay Foundation').delete()
        self.ok(self.client.patch(f'/api/interventions/beneficiaries/{record}/detail/',
                                  {'quantity': '600', 'source_agencies': ['Tulay Foundation']}, format='json'))
        self.assertNotIn('Tulay Foundation', self.agencies())
        self.ok(self.client.patch(f'/api/interventions/beneficiaries/{record}/detail/',
                                  {'source_agencies': ['Tulay Foundation', 'Bayanihan Trust']}, format='json'))
        self.assertIn('Bayanihan Trust', self.agencies())
        self.assertNotIn('Tulay Foundation', self.agencies())


class ListAddressTests(RememberedChoiceCase):
    def test_anyone_signed_in_reads_a_list_and_only_an_admin_changes_it(self):
        entry = RememberedChoice.objects.create(kind='farm_type', name='Aquaponics')
        RememberedChoice.objects.create(kind='farm_type', name='Greenhouse')
        RememberedChoice.objects.create(kind='crop_disaster', name='Hailstorm')
        farmer_account = support.citizen('FARMER', self.farmer.pk)
        self.client.force_authenticate(farmer_account)
        res = self.ok(self.client.get('/api/remembered-choices/farm_type/'))
        self.assertEqual([x['name'] for x in res.json()], ['Aquaponics', 'Greenhouse'])
        url = f'/api/remembered-choices/entry/{entry.pk}/'
        for account in (farmer_account, self.focal):
            self.client.force_authenticate(account)
            self.assertEqual(self.client.patch(url, {'name': 'x'}, format='json').status_code, 403)
            self.assertEqual(self.client.delete(url).status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch(url, {'name': 'greenhouse'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'name': 'Irrigated'}, format='json').status_code, 400)
        self.ok(self.client.patch(url, {'name': 'Hydroponics', 'kind': 'crop_disaster'}, format='json'))
        entry.refresh_from_db()
        self.assertEqual((entry.name, entry.kind), ('Hydroponics', 'farm_type'))
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_the_audit_log_files_a_change_under_its_settings_page(self):
        for kind, module in (('farm_type', 'Crop Settings'), ('fisheries_disaster', 'Fisheries Settings')):
            entry = RememberedChoice.objects.create(kind=kind, name=f'Old {kind}')
            self.ok(self.client.patch(f'/api/remembered-choices/entry/{entry.pk}/', {'name': f'New {kind}'}, format='json'))
            logged = AuditLogEntry.objects.order_by('-pk').first()
            self.assertEqual((logged.module, logged.object_repr.startswith('Updated a dropdown name')), (module, True), logged.object_repr)

    def test_an_unknown_list_is_not_found(self):
        self.assertEqual(self.client.get('/api/remembered-choices/colours/').status_code, 404)


class ActingForAMemberTests(RememberedChoiceCase):
    def test_a_cooperative_working_for_a_member_can_read_the_list(self):
        RememberedChoice.objects.create(kind='crop_disaster', name='Hailstorm')
        self.client.force_authenticate(support.citizen('FARMERS_ORG', self.mine['farm_org'].pk))
        res = self.client.get('/api/remembered-choices/crop_disaster/', HTTP_X_ACTING_MEMBER=str(self.farmer.pk))
        self.assertEqual((res.status_code, [x['name'] for x in res.json()]), (200, ['Hailstorm']))
