"""Profile pictures are no longer uploaded: every account shows the default avatar of its kind (Admin, Focal Person, farmer,
fisherfolk, farmers' or fisherfolk cooperative), a man's or a woman's for a person. So staff accounts carry a Sex (set in
User Management), a farmer's or fisherfolk's own payload carries their gender, the upload addresses are gone, a cooperative's
logo cannot be set through its edit form, and the delete_profile_pictures command clears the pictures already stored."""
import io
import itertools
import shutil
import tempfile
from datetime import date

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management import call_command
from django.test import override_settings
from django.urls import Resolver404, resolve
from rest_framework.test import APITestCase

from accounts.models import User, UserLinkedRecord
from associations.models import FarmersOrganization
from farmers.models import Farmer
from fisheries.models import Fisherfolk

_N = itertools.count(1)
PNG = (b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89'
       b'\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82')
MEDIA = tempfile.mkdtemp(prefix='avatars-media-')
LOCAL = {'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage', 'OPTIONS': {'location': MEDIA}},
         'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'}}


def make_farmer(**over):
    n = next(_N)
    data = dict(rsbsa_number=f'01-33-02-014-{700000 + n:06d}', first_name='Ana', last_name=f'Avatar{n}', barangay='Alaska',
                birthdate=date(1990, 1, 1), gender='Female')
    data.update(over)
    return Farmer.objects.create(**data)


def make_fisherfolk(**over):
    n = next(_N)
    data = dict(rsbsa_number=f'01-33-02-014-{800000 + n:06d}', first_name='Ben', last_name=f'Avatar{n}', barangay='Alaska',
                birthdate=date(1985, 1, 1), gender='Male', fisherfolk_type='Aquaculture')
    data.update(over)
    return Fisherfolk.objects.create(**data)


def make_org():
    n = next(_N)
    return FarmersOrganization.objects.create(
        name=f'Avatar Coop {n}', barangay='Alaska', registration_number=f'AV-{n:05d}', date_organized=date(2020, 1, 1),
        date_registered=date(2020, 2, 1), registration_agency='SEC', contact_person='Pat Contact', contact_number='09171234567')


def citizen_for(record_type, record):
    user = User.objects.create_user(username=f'citizen-{next(_N)}', password='pw', role='CITIZEN', email=f'c{next(_N)}@x.test')
    UserLinkedRecord.objects.create(user=user, record_type=record_type, record_id=record.id, is_active=True)
    return user


@override_settings(STORAGES=LOCAL, MEDIA_ROOT=MEDIA)
class RoleAvatarTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='av-admin', password='pw', role='ADMIN', email='av-admin@x.test')
        cls.focal = User.objects.create_user(username='av-focal', password='pw', role='EVALUATOR', email='av-focal@x.test')

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.client.force_authenticate(self.admin)

    # ── staff accounts: Sex, set in User Management ─────────────────────────────────────────────────────────────────────
    def test_a_new_staff_account_starts_with_no_sex_and_can_be_given_one(self):
        self.assertEqual(self.focal.sex, '')
        r = self.client.post('/api/accounts/users/create/', {'email': 'new-focal@x.test', 'full_name': 'Nora Focal',
                                                              'role': 'EVALUATOR', 'sex': 'Female'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(User.objects.get(email='new-focal@x.test').sex, 'Female')

    def test_the_admin_sets_or_clears_a_staff_accounts_sex(self):
        for value in ('Male', 'Female', ''):
            with self.subTest(value):
                r = self.client.patch(f'/api/accounts/users/{self.focal.id}/', {'sex': value}, format='json')
                self.assertEqual(r.status_code, 200, r.content)
                self.focal.refresh_from_db()
                self.assertEqual(self.focal.sex, value)

    def test_only_male_or_female_is_accepted(self):
        r = self.client.patch(f'/api/accounts/users/{self.focal.id}/', {'sex': 'Other'}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.focal.refresh_from_db()
        self.assertEqual(self.focal.sex, '')

    def test_the_own_account_payload_and_the_user_list_say_the_sex(self):
        User.objects.filter(pk=self.admin.pk).update(sex='Female')
        self.admin.refresh_from_db()
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/accounts/me/').json()['sex'], 'Female')
        rows = self.client.get('/api/accounts/users/').json()
        rows = rows.get('results', rows)
        self.assertEqual(next(u for u in rows if u['id'] == self.admin.id)['sex'], 'Female')

    def test_a_farmer_and_a_fisherfolk_see_their_own_gender(self):
        for rtype, record, gender in (('FARMER', make_farmer(gender='Female'), 'Female'), ('FISHERFOLK', make_fisherfolk(gender='Male'), 'Male')):
            with self.subTest(rtype):
                self.client.force_authenticate(citizen_for(rtype, record))
                self.assertEqual(self.client.get('/api/accounts/me/').json()['linked_record']['gender'], gender)

    # ── no uploads any more ──────────────────────────────────────────────────────────────────────────────────────────────
    def test_the_photo_upload_addresses_are_gone(self):
        for url in ('/api/accounts/me/photo/', '/api/profile/image/'):
            with self.subTest(url), self.assertRaises(Resolver404):
                resolve(url)

    def test_a_cooperatives_logo_cannot_be_set_through_its_edit_form(self):
        org = make_org()
        image = io.BytesIO(PNG)
        image.name = 'logo.png'
        r = self.client.patch(f'/api/organizations/farmers/{org.id}/', {'logo': image, 'contact_person': 'New Contact'}, format='multipart')
        self.assertIn(r.status_code, (200, 400), r.content)
        org.refresh_from_db()
        self.assertFalse(org.logo)

    # ── the pictures already stored ──────────────────────────────────────────────────────────────────────────────────────
    def stored(self):
        farmer = make_farmer()
        farmer.profile_picture.save('old-farmer.png', ContentFile(PNG))
        fisher = make_fisherfolk()
        fisher.profile_picture.save('old-fisher.png', ContentFile(PNG))
        org = make_org()
        org.logo.save('old-logo.png', ContentFile(PNG))
        self.focal.profile_picture.save('old-staff.png', ContentFile(PNG))
        return [farmer.profile_picture.name, fisher.profile_picture.name, org.logo.name, self.focal.profile_picture.name], (farmer, fisher, org)

    def test_a_dry_run_only_counts(self):
        names, _ = self.stored()
        out = io.StringIO()
        call_command('delete_profile_pictures', stdout=out)
        self.assertIn('4 picture', out.getvalue())
        self.assertIn('Nothing was deleted', out.getvalue())
        self.assertTrue(all(default_storage.exists(n) for n in names))

    def test_yes_deletes_the_files_and_clears_the_records(self):
        names, (farmer, fisher, org) = self.stored()
        out = io.StringIO()
        call_command('delete_profile_pictures', '--yes', stdout=out)
        self.assertIn('Deleted 4 picture', out.getvalue())
        self.assertFalse(any(default_storage.exists(n) for n in names))
        for record, field in ((farmer, 'profile_picture'), (fisher, 'profile_picture'), (org, 'logo'), (self.focal, 'profile_picture')):
            record.refresh_from_db()
            self.assertFalse(getattr(record, field), f'{record}: {field} cleared')
        self.assertEqual(Farmer.objects.get(pk=farmer.pk).first_name, 'Ana', 'nothing else on the record changes')
