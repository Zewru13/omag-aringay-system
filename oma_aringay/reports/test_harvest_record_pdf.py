"""GET /api/reports/harvest-record/?kind=crop|fish&ids=1,2: the harvest report the windows Download and Print, laid out from the
SAVED harvest (never from what the screen sends), for staff and for the farmer / fisherfolk / cooperative the harvest belongs to.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import io
from datetime import date, timedelta

from django.test import override_settings
from pypdf import PdfReader
from rest_framework.test import APITestCase

from associations.models import FarmersOrganizationMember
from core.test_support_scope import citizen, crop_side, fish_side, side, user
from production.models import HarvestRecord

URL = '/api/reports/harvest-record/'


def text_of(response):
    return ' '.join(' '.join(page.extract_text() for page in PdfReader(io.BytesIO(response.content)).pages).split())


class HarvestRecordPdfTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = user('hr-admin', 'ADMIN')
        cls.mine, cls.other = cls.records('Samara', 'Mine'), cls.records('Alaska', 'Other')
        cls.farmer_account = citizen('FARMER', cls.mine['farmer'].id)
        cls.fisher_account = citizen('FISHERFOLK', cls.mine['fisher'].id)
        cls.stranger = citizen('FARMER', cls.other['farmer'].id)
        cls.stranger_fish = citizen('FISHERFOLK', cls.other['fisher'].id)
        cls.farm_coop = citizen('FARMERS_ORG', cls.mine['farm_org'].id)

    @staticmethod
    def records(barangay, mark):
        x = side(barangay, mark)
        x.update(crop_side(x, mark, barangay))
        fish = fish_side(x, mark, barangay)
        x.update({k: v for k, v in fish.items() if k not in ('disaster', 'harvest')})
        x['harvest_fish'] = fish['harvest']
        return x

    def get(self, account, kind, ids, **headers):
        self.client.force_authenticate(account)
        return self.client.get(URL, {'kind': kind, 'ids': ','.join(str(i) for i in ids)}, **headers)

    def assertPdf(self, response):
        self.assertEqual(response.status_code, 200, getattr(response, 'data', None))
        self.assertEqual(response['Content-Type'], 'application/pdf')
        self.assertIn('attachment', response['Content-Disposition'])
        return text_of(response)

    def test_staff_get_a_crop_harvest_report_with_the_saved_details(self):
        harvest = self.mine['harvest']
        text = self.assertPdf(self.get(self.admin, 'crop', [harvest.id]))
        self.assertIn('HARVEST REPORT', text)
        self.assertIn(f'HR-{harvest.id:06d}', text)
        self.assertIn(self.mine['farmer'].full_name, text)
        self.assertIn(harvest.monitoring_record.crop_type.name, text)     # the crop that was planted
        self.assertNotIn('FORCED', text)

    def assertOnePageWithoutFillers(self, response):
        text = self.assertPdf(response)
        self.assertEqual(len(PdfReader(io.BytesIO(response.content)).pages), 1, text)
        self.assertNotIn('N/A', text)
        self.assertNotIn('Portrait', text)

    def test_an_ordinary_harvest_report_is_one_page_without_filler_cells(self):
        harvest = self.mine['harvest']
        HarvestRecord.objects.filter(pk=harvest.pk).update(
            force_harvest_reason='upcoming_typhoon', early_late_reason='Forced harvest due to early harvest: Upcoming Typhoon',
            remarks='Harvested before the typhoon.')
        self.assertOnePageWithoutFillers(self.get(self.admin, 'crop', [harvest.id]))
        self.assertOnePageWithoutFillers(self.get(self.admin, 'fish', [self.mine['forced'].id]))

    def test_an_early_harvest_says_how_much_of_its_growing_time_the_crop_had(self):
        harvest = self.mine['harvest']
        record = harvest.monitoring_record
        day = record.expected_harvest_date - timedelta(days=20)
        HarvestRecord.objects.filter(pk=harvest.pk).update(harvest_start_date=day, harvest_end_date=day, harvest_variance_days=-20)
        grown = int((day - record.date_planted).days / (record.expected_harvest_date - record.date_planted).days * 100 + 0.5)
        # The crop's expected date may be recalculated later; the report keeps the one this harvest was timed against.
        type(record).objects.filter(pk=record.pk).update(expected_harvest_date=record.date_planted + timedelta(days=1))
        text = self.assertPdf(self.get(self.admin, 'crop', [harvest.id]))
        self.assertIn('20 days earlier than expected', text)
        self.assertIn(f'had grown {grown}%', text)

    def test_a_forced_crop_harvest_says_so_and_gives_its_reason(self):
        harvest = self.mine['harvest']
        HarvestRecord.objects.filter(pk=harvest.pk).update(
            force_harvest_reason='upcoming_typhoon', early_late_reason='Forced harvest due to early harvest: Upcoming Typhoon')
        text = self.assertPdf(self.get(self.admin, 'crop', [harvest.id]))
        self.assertIn('FORCED HARVEST REPORT', text)
        self.assertIn('Upcoming Typhoon', text)

    def test_two_crops_harvested_together_are_both_listed(self):
        first = self.mine['harvest']
        second = HarvestRecord.objects.get(pk=first.pk)
        second.pk, second.crop_name, second.volume_kg, second.monitoring_record = None, 'Second Crop', 321, None
        second.save()
        text = self.assertPdf(self.get(self.admin, 'crop', [first.id, second.id]))
        self.assertIn('Second Crop', text)
        self.assertIn('321', text)

    def test_the_farmer_gets_their_own_report_and_nobody_elses(self):
        self.assertPdf(self.get(self.farmer_account, 'crop', [self.mine['harvest'].id]))
        self.assertEqual(self.get(self.stranger, 'crop', [self.mine['harvest'].id]).status_code, 404)
        self.assertEqual(self.get(self.farmer_account, 'crop', [self.mine['harvest'].id, self.other['harvest'].id]).status_code, 404)

    def test_a_fish_harvest_report_for_staff_and_its_own_fisherfolk_only(self):
        harvest = self.mine['harvest_fish']
        text = self.assertPdf(self.get(self.admin, 'fish', [harvest.id]))
        self.assertIn(self.mine['fisher'].full_name, text)
        self.assertIn('90', text)
        self.assertPdf(self.get(self.fisher_account, 'fish', [harvest.id]))
        self.assertEqual(self.get(self.stranger_fish, 'fish', [harvest.id]).status_code, 404)
        self.assertEqual(self.get(self.farmer_account, 'fish', [harvest.id]).status_code, 404)
        self.assertEqual(self.get(self.fisher_account, 'crop', [self.mine['harvest'].id]).status_code, 404)

    def test_two_fish_harvests_are_listed_with_their_total(self):
        text = self.assertPdf(self.get(self.admin, 'fish', [self.mine['harvest_fish'].id, self.mine['forced'].id]))
        self.assertIn('95.00', text)

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_a_focal_person_is_kept_to_their_barangays(self):
        focal = user('hr-focal', 'EVALUATOR', barangays=['Samara'])
        self.assertPdf(self.get(focal, 'crop', [self.mine['harvest'].id]))
        self.assertEqual(self.get(focal, 'crop', [self.other['harvest'].id]).status_code, 404)
        self.assertEqual(self.get(focal, 'fish', [self.other['harvest_fish'].id]).status_code, 404)

    def test_a_cooperative_working_for_a_member_gets_the_members_report(self):
        member = self.mine['farmer']
        self.assertTrue(FarmersOrganizationMember.objects.filter(organization=self.mine['farm_org'], farmer=member).exists())
        response = self.get(self.farm_coop, 'crop', [self.mine['harvest'].id], HTTP_X_ACTING_MEMBER=str(member.id))
        self.assertPdf(response)
        self.assertEqual(self.get(self.farm_coop, 'crop', [self.mine['harvest'].id]).status_code, 404)

    def test_bad_requests(self):
        self.assertEqual(self.get(self.admin, 'boat', [1]).status_code, 400)
        self.assertEqual(self.get(self.admin, 'crop', []).status_code, 400)
        self.assertEqual(self.get(self.admin, 'crop', ['x']).status_code, 400)
        self.assertEqual(self.get(self.admin, 'crop', range(1, 80)).status_code, 400)
        self.assertEqual(self.get(self.admin, 'crop', [999999]).status_code, 404)
        self.client.force_authenticate(None)
        self.assertIn(self.client.get(URL, {'kind': 'crop', 'ids': '1'}).status_code, (401, 403))
