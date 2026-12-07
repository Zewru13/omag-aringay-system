"""Part 2 of the Focal Person barangay limit (switched on here with FOCAL_SCOPE_ENABLED): farmers, fisherfolk, cooperatives, parcels, ponds,
equipment, imports, citizen accounts and change requests. A Focal Person of one barangay signs in and tries to reach another's.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date

from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from core.barangay_gate import GATES, HANDLED_IN_VIEW
from core.scope_catalog import ROUTES
from core.test_support_scope import INSIDE, OUTSIDE, OUTSIDE_MARK, citizen, two_barangays, user
from farmers.models import FarmCrop, Farmer, FarmParcel
from fisheries.models import Fisherfolk, Pond

# the parts built so far
PEOPLE_PREFIXES = ('accounts/', 'farmers/', 'organizations/', 'fisheries/fisherfolk/', 'fisheries/ponds/', 'imports/', 'staff/change-requests/', 'production/')


class TableTests(SimpleTestCase):
    def test_every_scoped_address_with_an_id_is_checked(self):
        """A SCOPED address of this part that names a record must be in the table (or limited by its view)."""
        missing = [r for r, kind in ROUTES.items() if kind == 'SCOPED' and r.startswith(PEOPLE_PREFIXES) and '<' in r
                   and r not in GATES and r not in HANDLED_IN_VIEW]
        self.assertEqual(sorted(missing), [])
        self.assertEqual(sorted(set(GATES) - set(ROUTES)), [], 'table entries for addresses that no longer exist')


@override_settings(FOCAL_SCOPE_ENABLED=True)
class ReachTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.focal, cls.inside, cls.outside = two_barangays()
        cls.admin = user('rt-admin', 'ADMIN')
        cls.inside_account = citizen('FARMER', cls.inside['farmer'].id)
        cls.outside_account = citizen('FARMER', cls.outside['farmer'].id)

    def setUp(self):
        self.client.force_authenticate(self.focal)

    def addresses(self, x, account):
        """One record's addresses that answer a GET."""
        return [
            f"farmers/{x['farmer'].id}/", f"farmers/{x['farmer'].id}/machinery/", f"farmers/{x['farmer'].id}/parcels/",
            f"farmers/parcels/{x['parcel'].id}/", f"farmers/parcels/{x['parcel'].id}/crops/", f"farmers/parcels/{x['parcel'].id}/machinery/",
            f"farmers/farmer-machinery/{x['farmer_machinery'].id}/",
            f"fisheries/fisherfolk/{x['fisher'].id}/", f"fisheries/fisherfolk/{x['fisher'].id}/ponds/", f"fisheries/ponds/{x['pond'].id}/",
            f"organizations/farmers/{x['farm_org'].id}/", f"organizations/farmers/{x['farm_org'].id}/members/",
            f"organizations/farmers/{x['farm_org'].id}/officers/", f"organizations/farmers/{x['farm_org'].id}/equipment-loans/",
            f"organizations/farmers/{x['farm_org'].id}/member-search/?search=a",
            f"organizations/farmers/equipment/{x['farm_equipment'].id}/history/",
            f"organizations/fisherfolk/{x['fish_org'].id}/", f"organizations/fisherfolk/{x['fish_org'].id}/members/",
            f"organizations/fisherfolk/equipment/{x['fish_equipment'].id}/history/",
        ]

    def test_an_inside_record_opens_and_an_outside_one_is_not_found(self):
        for url in self.addresses(self.inside, self.inside_account):
            with self.subTest(inside=url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 200)
        for url in self.addresses(self.outside, self.outside_account):
            with self.subTest(outside=url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 404)

    def test_the_admin_is_not_limited(self):
        self.client.force_authenticate(self.admin)
        for url in self.addresses(self.outside, self.outside_account):
            with self.subTest(url):
                self.assertEqual(self.client.get('/api/' + url).status_code, 200)

    def test_changing_or_deleting_an_outside_record_is_not_found_and_changes_nothing(self):
        x = self.outside
        calls = [
            ('patch', f"farmers/{x['farmer'].id}/", {'first_name': 'Hacked'}),
            ('post', f"farmers/{x['farmer'].id}/parcels/create/", {}),
            ('patch', f"farmers/parcels/{x['parcel'].id}/", {'barangay': INSIDE}),
            ('delete', f"farmers/crops/{x['farm_crop'].id}/", None),
            ('delete', f"farmers/machinery/{x['parcel_machinery'].id}/", None),
            ('patch', f"fisheries/fisherfolk/{x['fisher'].id}/", {'first_name': 'Hacked'}),
            ('delete', f"fisheries/ponds/{x['pond'].id}/", None),
            ('patch', f"organizations/farmers/{x['farm_org'].id}/", {'contact_person': 'Hacked'}),
            ('post', f"organizations/farmers/{x['farm_org'].id}/members/", {'farmer': self.inside['farmer'].id}),
            ('patch', f"organizations/farmers/members/{x['farm_member'].id}/", {'is_active': False}),
            ('post', f"organizations/farmers/officers/{x['farm_officer'].id}/end-term/", {}),
            ('post', f"organizations/farmers/equipment/{x['farm_equipment'].id}/lend/", {}),
            ('post', f"organizations/farmers/equipment-loans/{x['farm_loan'].id}/return/", {}),
            ('delete', f"organizations/fisherfolk/equipment/{x['fish_equipment'].id}/", None),
            ('post', f"accounts/users/{self.outside_account.id}/set-citizen-password/", {'email': 'z@x.test'}),
            ('post', f"accounts/users/{self.outside_account.id}/regenerate-citizen-password/", {'email': 'z@x.test'}),
        ]
        for method, url, body in calls:
            with self.subTest(f'{method} {url}'):
                response = getattr(self.client, method)('/api/' + url, body, format='json')
                self.assertEqual(response.status_code, 404, response.content[:200])
        self.assertEqual(Farmer.objects.get(pk=x['farmer'].pk).first_name, f'{OUTSIDE_MARK}Farmer')
        self.assertTrue(FarmCrop.objects.filter(pk=x['farm_crop'].pk).exists())
        self.assertTrue(Pond.objects.filter(pk=x['pond'].pk).exists())

    def test_lists_hold_the_inside_only(self):
        for url in ('farmers/', 'fisheries/fisherfolk/', 'organizations/farmers/', 'organizations/fisherfolk/', 'farmers/parcels/directory/',
                    'farmers/parcels/directory/groups/', 'accounts/citizen-accounts/', 'accounts/citizen-accounts/?type=FISHERFOLK',
                    f'farmers/?search={OUTSIDE_MARK}', 'farmers/harvest-comparison/', 'fisheries/fisherfolk/harvest-comparison/'):
            with self.subTest(url):
                response = self.client.get('/api/' + url)
                self.assertIn(response.status_code, (200, 400), response.content[:200])
                self.assertNotIn(OUTSIDE_MARK, response.content.decode())
        self.assertEqual(self.client.get('/api/farmers/').json()['count'], 1)
        self.assertEqual(self.client.get('/api/accounts/citizen-accounts/').json()['totals'], {'FARMER': 1, 'FISHERFOLK': 0})

    def test_registering_or_moving_outside_the_assigned_barangays_is_refused(self):
        farmer = {'first_name': 'New', 'last_name': 'Person', 'gender': 'Male', 'birthdate': '1990-01-01', 'barangay': OUTSIDE,
                  'rsbsa_number': '01-33-02-014-665001', 'civil_status': 'Single'}
        r = self.client.post('/api/farmers/create/', farmer, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        fisher = {**farmer, 'rsbsa_number': '01-33-02-014-675001', 'fisherfolk_type': 'Aquaculture'}
        self.assertEqual(self.client.post('/api/fisheries/fisherfolk/', fisher, format='json').status_code, 403)
        org = {'name': 'New Coop', 'barangay': OUTSIDE, 'registration_number': 'SC-NEW-1', 'date_organized': '2020-01-01',
               'date_registered': '2020-02-01', 'registration_agency': 'SEC', 'contact_person': 'Pat', 'contact_number': '09171234567'}
        self.assertEqual(self.client.post('/api/organizations/farmers/', org, format='json').status_code, 403)
        self.assertEqual(self.client.post('/api/organizations/fisherfolk/', {**org, 'registration_number': 'SC-NEW-2'}, format='json').status_code, 403)
        for url in (f"farmers/{self.inside['farmer'].id}/", f"fisheries/fisherfolk/{self.inside['fisher'].id}/",
                    f"organizations/farmers/{self.inside['farm_org'].id}/"):
            with self.subTest(url):
                body = {'barangay': OUTSIDE, **({'rsbsa_number': self.inside['fisher'].rsbsa_number} if 'fisherfolk/' in url else {})}   # that form sends it
                response = self.client.patch('/api/' + url, body, format='json')
                self.assertEqual(response.status_code, 403, response.content)
        self.assertFalse(Farmer.objects.filter(first_name='New').exists())
        self.assertFalse(Fisherfolk.objects.filter(first_name='New').exists())

    def test_an_outside_person_cannot_be_added_to_an_inside_cooperative_or_found_for_it(self):
        org = self.inside['farm_org'].id
        found = self.client.get(f'/api/organizations/farmers/{org}/member-search/?search={OUTSIDE_MARK}')
        self.assertNotIn(OUTSIDE_MARK, found.content.decode())
        for body in ({'farmer': self.outside['farmer'].id}, {'farmer_ids': [self.outside['farmer'].id]}):
            response = self.client.post(f'/api/organizations/farmers/{org}/members/', body, format='json')
            self.assertIn(response.status_code, (400, 403), response.content)
        self.assertEqual(self.inside['farm_org'].members.count(), 1)


@override_settings(FOCAL_SCOPE_ENABLED=True)
class ImportAndOfficeTests(APITestCase):
    """The duplicate check, import history and files, change requests and assistance through a cooperative."""

    @classmethod
    def setUpTestData(cls):
        cls.focal, cls.inside, cls.outside = two_barangays()
        cls.admin = user('io-admin', 'ADMIN')

    def setUp(self):
        self.client.force_authenticate(self.focal)

    def test_the_duplicate_check_says_only_that_an_outside_person_is_registered_elsewhere(self):
        for url, key in (('farmers/check-duplicate/', 'farmer'), ('fisheries/fisherfolk/check-duplicate/', 'fisher')):
            person = self.outside[key]
            r = self.client.get('/api/' + url, {'first_name': person.first_name, 'last_name': person.last_name})
            self.assertEqual(r.json()['duplicates'], [{'id': None, 'full_name': 'Already registered in another barangay', 'barangay': '',
                                                       'rsbsa_number': '', 'birth_date': None, 'outside': True}], url)
            mine = self.inside[key]
            r = self.client.get('/api/' + url, {'first_name': mine.first_name, 'last_name': mine.last_name})
            self.assertEqual(r.json()['duplicates'][0]['id'], mine.id)

    def test_import_history_shows_and_undoes_only_the_focal_persons_own_imports(self):
        from core.models import ImportBatch
        theirs = ImportBatch.objects.create(import_type='farmers_org_members', label='Theirs', performed_by=self.admin)
        own = ImportBatch.objects.create(import_type='farmers_org_members', label='Own', performed_by=self.focal)
        rows = self.client.get('/api/imports/batches/', {'type': 'farmers_org_members'}).json()['batches']
        self.assertEqual([r['id'] for r in rows], [str(own.id)])
        self.assertEqual(self.client.get(f'/api/imports/batches/{theirs.id}/undo-plan/').status_code, 404)
        self.assertEqual(self.client.post(f'/api/imports/batches/{theirs.id}/undo/', {'item_ids': [1]}, format='json').status_code, 404)

    def test_change_requests_are_those_of_the_assigned_barangays(self):
        from core.models import ProfileChangeRequest

        def ask(record):
            return ProfileChangeRequest.objects.create(linked_record_type='FARMER', linked_record_id=record.id, requested_by=self.admin,
                                                       field_name='contact_number', requested_value='09171234567')

        mine, other = ask(self.inside['farmer']), ask(self.outside['farmer'])
        r = self.client.get('/api/staff/change-requests/')
        self.assertEqual([x['id'] for x in r.json()], [mine.id])
        self.assertEqual(self.client.post(f'/api/staff/change-requests/{other.id}/approve/', {}, format='json').status_code, 404)
        other.refresh_from_db()
        self.assertEqual(other.status, ProfileChangeRequest.Status.PENDING)

    def test_assistance_through_an_inside_cooperative_reaches_only_inside_members(self):
        from associations.models import FarmersOrganizationMember
        org = self.inside['farm_org']
        FarmersOrganizationMember.objects.create(organization=org, farmer=self.outside['farmer'], date_joined=date(2025, 1, 1), is_main=False)
        from interventions.test_helpers import SCHEDULE
        from django.utils import timezone
        body = {'assistance_type': 'Cash Assistance', 'source_agencies': ['DA'], 'quantity': '500', **SCHEDULE,
                'date_given': str(timezone.localdate()), 'dry_run': True}
        r = self.client.post(f'/api/organizations/farmers/{org.id}/distribute-assistance/', body, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([x['person_id'] for x in r.json()['results']], [self.inside['farmer'].id])
        # the member list still names the outside member, but their record cannot be opened
        self.assertIn(OUTSIDE_MARK, self.client.get(f'/api/organizations/farmers/{org.id}/members/').content.decode())
        self.assertEqual(self.client.get(f"/api/farmers/{self.outside['farmer'].id}/").status_code, 404)

    def test_rows_of_a_member_file_outside_the_assigned_barangays_are_refused(self):
        from associations.test_member_import import sheet
        org = self.inside['farm_org']
        upload = sheet([[self.outside['farmer'].rsbsa_number]])
        r = self.client.post(f'/api/organizations/farmers/{org.id}/members/import/', {'file': upload, 'dry_run': 'true'}, format='multipart')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([row['status'] for row in r.json()['rows']], ['invalid'])
        self.assertNotIn(OUTSIDE_MARK, r.content.decode())

    def test_the_registry_import_refuses_outside_people_and_rows(self):
        from farmers.test_no_dual_registration import COMMIT, PREVIEW, registry_row, workbook
        outside = self.outside['farmer']
        new_outside = registry_row('01-033-02-019-955001')                      # a new person in Alaska (outside)
        new_inside = registry_row('01-033-02-019-955002')
        new_inside[6] = INSIDE.upper()
        r = self.client.post(PREVIEW, {'file': workbook([registry_row(outside.rsbsa_number), new_outside, new_inside])}, format='multipart')
        self.assertEqual(r.status_code, 200, r.content)
        rows = r.json()['rows']
        self.assertEqual([(x['status'], x['hold_back_reason']) for x in rows],
                         [('invalid', 'outside_your_barangays'), ('invalid', 'outside_your_barangays'), ('unmatched', None)])
        self.assertNotIn(OUTSIDE_MARK, r.content.decode())
        # the commit checks again: a hand-made row for an outside person saves nothing
        forged = [{'row_number': 1, 'status': 'matched_with_changes', 'matched_record_type': 'FARMER', 'matched_record_id': outside.id,
                   'rsbsa_number': outside.rsbsa_number, 'incoming_values': {'first_name': 'Hacked'}, 'current_values': {'first_name': outside.first_name}}]
        self.assertEqual(self.client.post(COMMIT, {'rows': forged}, format='json').status_code, 400)
        outside.refresh_from_db()
        self.assertEqual(outside.first_name, f'{OUTSIDE_MARK}Farmer')

    def test_a_cooperative_file_adds_only_cooperatives_of_the_assigned_barangays(self):
        from associations.test_org_dates import import_file
        r = self.client.post('/api/organizations/farmers/import/', {'file': import_file({1: OUTSIDE}), 'dry_run': '1'}, format='multipart')
        self.assertEqual([row['status'] for row in r.json()['rows']], ['invalid'], r.content)
        r = self.client.post('/api/organizations/farmers/import/', {'file': import_file({1: INSIDE}), 'dry_run': '1'}, format='multipart')
        self.assertNotIn('invalid', [row['status'] for row in r.json()['rows']], r.content)

    def test_a_parcel_file_for_many_farmers_refuses_an_outside_farmer(self):
        from farmers.parcel_import import ALL_HEADERS, ALL_SAMPLE
        import io
        import openpyxl
        from django.core.files.uploadedfile import SimpleUploadedFile
        book = openpyxl.Workbook()
        book.active.append(ALL_HEADERS)
        row = list(ALL_SAMPLE)
        row[0] = self.outside['farmer'].rsbsa_number
        row[1] = '01-33-02-005-001-02-777'
        book.active.append(row)
        buffer = io.BytesIO()
        book.save(buffer)
        upload = SimpleUploadedFile('parcels.xlsx', buffer.getvalue())
        r = self.client.post('/api/farmers/parcels/bulk-import/', {'file': upload, 'dry_run': 'true'}, format='multipart')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn('outside your assigned barangays', r.content.decode())
        self.assertNotIn(OUTSIDE_MARK, r.content.decode())
        self.assertEqual(FarmParcel.objects.count(), 2)

    def test_the_registry_import_history_is_the_focal_persons_own(self):
        import uuid
        from farmers.models import RsbsaImportChangeLog

        def log(by):
            batch = uuid.uuid4()
            RsbsaImportChangeLog.objects.create(
                batch_id=batch, performed_by=by, record_type='FARMER', record_id=self.inside['farmer'].id, rsbsa_number='x', record_name='x',
                action=RsbsaImportChangeLog.Action.UPDATE, field_name='first_name', field_label='First name', old_value='a', new_value='b')
            return str(batch)

        theirs, own = log(self.admin), log(self.focal)
        rows = self.client.get('/api/farmers/rsbsa-import/batches/').json()['batches']
        self.assertEqual([r['batch_id'] for r in rows], [own])
        self.assertNotIn(theirs, [r['batch_id'] for r in rows])
        self.assertIn(self.client.post(f'/api/farmers/rsbsa-import/batches/{theirs}/undo/', {}, format='json').status_code, (400, 403, 404))
