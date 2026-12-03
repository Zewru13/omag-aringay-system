"""Feed Types carry a Duration (days) and a Feeding Order, which the Feeding Log reads to tell which feed a cycle has outgrown.
Only Admin sets them (Settings > Feed Types; the server refuses anyone else), a fisherfolk account only reads them, no two feeds share an order, and the
feeds the Feeding Log has always offered are seeded in order WITHOUT a duration: the durations are the office's to type in."""
from datetime import date

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from accounts.models import UserLinkedRecord
from fisheries.models import FeedType, Fisherfolk

FEEDS = '/api/fisheries/feed-types/'
STAGE_FEEDS = ['Starter/Fingerling Feed', 'Grower Feed', 'Production Feed', 'Finisher Feed']


def snapshot(model):
    return {row['id']: row for row in model.objects.order_by('id').values()}


class FeedStageTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.admin = User.objects.create_user(username='fs-admin', password='pw', role='ADMIN', email='fsa@x.test')
        cls.focal = User.objects.create_user(username='fs-focal', password='pw', role='EVALUATOR', email='fsf@x.test')
        ff = Fisherfolk.objects.create(
            first_name='Fs', last_name='Fisher', gender='Male', birthdate=date(1990, 1, 1), barangay='Poblacion',
            fisherfolk_type='Aquaculture', rsbsa_number='01-033-02-019-960888')
        cls.fisher = User.objects.create_user(username='fs-ff', password='pw', role='CITIZEN', email='fsff@x.test')
        UserLinkedRecord.objects.create(user=cls.fisher, record_type=User.LinkedRecordType.FISHERFOLK, record_id=ff.id, is_active=True)

    def setUp(self):
        self.client.force_authenticate(self.admin)

    def feed(self, name='ZZ Test Feed', **over):
        return FeedType.objects.create(name=name, **over)

    # ── the seeded feeds
    def test_the_feeds_the_feeding_log_always_offered_are_seeded_in_order_without_a_duration(self):
        for number, name in enumerate(STAGE_FEEDS, start=1):
            with self.subTest(name):
                feed = FeedType.objects.get(name=name)
                self.assertEqual(feed.stage_order, number)
                self.assertIsNone(feed.duration_days, 'no duration is invented: the office types them in')
                self.assertEqual(feed.species_options.count(), 0, 'not linked to species: the species-based recommendation is left as it was')
        natural = FeedType.objects.get(name='Natural Pond Food')
        self.assertEqual((natural.stage_order, natural.duration_days), (None, None))

    def test_the_two_feeds_that_were_already_in_settings_are_untouched(self):
        for name in ('Commercial Pellet Feed', 'Natural/Pond Feed'):
            feed = FeedType.objects.get(name=name)
            self.assertEqual((feed.stage_order, feed.duration_days), (None, None))
            self.assertGreater(feed.species_options.count(), 0, 'their species links stay')

    # ── who may set them: Admin only (the Settings screen is Admin-only; the server enforces it too)
    def test_admin_sets_the_duration_and_the_order(self):
        feed = self.feed()
        r = self.client.patch(f'{FEEDS}{feed.pk}/', {'duration_days': 45, 'stage_order': 7}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        feed.refresh_from_db()
        self.assertEqual((feed.duration_days, feed.stage_order), (45, 7))
        self.assertEqual((r.json()['duration_days'], r.json()['stage_order']), (45, 7))

    def test_a_focal_person_cannot_set_or_clear_the_duration_or_the_order(self):
        self.client.force_authenticate(self.focal)
        feed = self.feed(duration_days=30, stage_order=11)
        for body in ({'duration_days': 45}, {'stage_order': 8}, {'duration_days': None}, {'stage_order': None}, {'duration_days': 45, 'stage_order': 8}):
            with self.subTest(body):
                r = self.client.patch(f'{FEEDS}{feed.pk}/', body, format='json')
                self.assertEqual(r.status_code, 403, r.content)
        feed.refresh_from_db()
        self.assertEqual((feed.duration_days, feed.stage_order), (30, 11))
        # a new feed with either value is refused too, and nothing is created
        r = self.client.post(FEEDS, {'name': 'ZZ Focal Feed', 'duration_days': 20}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(FeedType.objects.filter(name='ZZ Focal Feed').exists())

    def test_a_focal_person_can_still_save_the_other_fields_with_the_values_unchanged(self):
        self.client.force_authenticate(self.focal)
        feed = self.feed(duration_days=30, stage_order=11)
        r = self.client.patch(f'{FEEDS}{feed.pk}/', {'description': 'edited', 'duration_days': 30, 'stage_order': 11}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        feed.refresh_from_db()
        self.assertEqual((feed.description, feed.duration_days, feed.stage_order), ('edited', 30, 11))

    def test_only_an_admin_can_add_a_feed_type(self):
        """+ Add Feed Type (Feeding Log) is Admin-only, and the server says so too, whatever the body."""
        for who in (self.focal, self.fisher):
            self.client.force_authenticate(who)
            for body in ({'name': 'ZZ Plain Feed'}, {'name': 'ZZ Staged Feed', 'stage_order': 9, 'duration_days': 12, 'growth_stage': 'Fry'}):
                r = self.client.post(FEEDS, body, format='json')
                self.assertEqual(r.status_code, 403, (who.username, body, r.content))
        self.assertFalse(FeedType.objects.filter(name__startswith='ZZ ').exists())
        self.client.force_authenticate(self.admin)
        r = self.client.post(FEEDS, {'name': 'ZZ Plain Feed', 'description': '', 'growth_stage': 'Juvenile', 'stage_order': 9, 'duration_days': 12}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()['name'], r.json()['growth_stage'], r.json()['stage_order'], r.json()['duration_days']), ('ZZ Plain Feed', 'Juvenile', 9, 12))
        self.assertEqual(FeedType.objects.filter(name='ZZ Plain Feed').count(), 1, 'one settings record, no copy')

    def test_adding_a_feed_type_changes_no_existing_feed(self):
        before = snapshot(FeedType)
        r = self.client.post(FEEDS, {'name': 'ZZ Added From Log', 'stage_order': 9, 'duration_days': 15}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        after = snapshot(FeedType)
        self.assertEqual({k: v for k, v in after.items() if k in before}, before)
        self.assertEqual(len(after), len(before) + 1)

    def test_a_repeated_feed_name_is_refused_in_any_spelling(self):
        for again in ('Grower Feed', 'grower feed', '  GROWER   FEED ', 'Grower-Feed'):
            r = self.client.post(FEEDS, {'name': again}, format='json')
            self.assertEqual(r.status_code, 400, (again, r.content))
            self.assertIn('Grower Feed', str(r.json()['name']))

    def test_a_new_feed_can_be_added_with_a_duration_and_an_order(self):
        r = self.client.post(FEEDS, {'name': 'ZZ Added Feed', 'description': '', 'growth_stage': '', 'duration_days': 20, 'stage_order': 9}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()['duration_days'], r.json()['stage_order']), (20, 9))

    def test_a_fisherfolk_account_reads_them_but_cannot_change_them(self):
        feed = self.feed(duration_days=30, stage_order=11)
        self.client.force_authenticate(self.fisher)
        listed = {f['name']: f for f in self.client.get(FEEDS).json()}
        self.assertEqual((listed['ZZ Test Feed']['duration_days'], listed['ZZ Test Feed']['stage_order']), (30, 11))
        self.assertEqual(self.client.patch(f'{FEEDS}{feed.pk}/', {'duration_days': 99}, format='json').status_code, 403)
        feed.refresh_from_db()
        self.assertEqual(feed.duration_days, 30)

    # ── what they may be
    def test_a_duration_must_be_a_whole_number_of_days_from_1_to_3650(self):
        feed = self.feed()
        for bad in (0, -5, 3651, 12.5, 'abc'):
            with self.subTest(bad):
                self.assertEqual(self.client.patch(f'{FEEDS}{feed.pk}/', {'duration_days': bad}, format='json').status_code, 400)
        feed.refresh_from_db()
        self.assertIsNone(feed.duration_days)
        for good in (1, 31, 3650):
            self.assertEqual(self.client.patch(f'{FEEDS}{feed.pk}/', {'duration_days': good}, format='json').status_code, 200)

    def test_the_order_must_be_a_whole_number_from_1(self):
        feed = self.feed()
        for bad in (0, -1, 2.5, 'x'):
            with self.subTest(bad):
                self.assertEqual(self.client.patch(f'{FEEDS}{feed.pk}/', {'stage_order': bad}, format='json').status_code, 400)

    def test_both_can_be_cleared_and_either_can_be_set_alone(self):
        feed = self.feed(duration_days=30, stage_order=12)
        self.assertEqual(self.client.patch(f'{FEEDS}{feed.pk}/', {'duration_days': None}, format='json').status_code, 200)
        feed.refresh_from_db()
        self.assertEqual((feed.duration_days, feed.stage_order), (None, 12), 'an order without a duration is allowed: the feed just is not counted yet')
        self.assertEqual(self.client.patch(f'{FEEDS}{feed.pk}/', {'stage_order': None, 'duration_days': 10}, format='json').status_code, 200)
        feed.refresh_from_db()
        self.assertEqual((feed.duration_days, feed.stage_order), (10, None))

    def test_two_feeds_cannot_share_an_order(self):
        taken = FeedType.objects.get(name='Grower Feed')
        feed = self.feed()
        r = self.client.patch(f'{FEEDS}{feed.pk}/', {'stage_order': taken.stage_order}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('Grower Feed', r.json()['stage_order'][0])
        r = self.client.post(FEEDS, {'name': 'ZZ Second', 'stage_order': taken.stage_order}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertFalse(FeedType.objects.filter(name='ZZ Second').exists())

    def test_a_feed_can_keep_its_own_order_when_it_is_saved_again(self):
        feed = FeedType.objects.get(name='Grower Feed')
        r = self.client.patch(f'{FEEDS}{feed.pk}/', {'name': 'Grower Feed', 'description': 'edited', 'growth_stage': '', 'stage_order': feed.stage_order, 'duration_days': 60}, format='json')
        self.assertEqual(r.status_code, 200, r.content)

    # ── nothing that exists is changed by setting them
    def test_setting_a_duration_changes_nothing_else(self):
        before = snapshot(FeedType)
        grower = FeedType.objects.get(name='Grower Feed')
        self.assertEqual(self.client.patch(f'{FEEDS}{grower.pk}/', {'duration_days': 60}, format='json').status_code, 200)
        after = snapshot(FeedType)
        changed = {k for k in before if before[k] != after[k]}
        self.assertEqual(changed, {grower.pk})
        self.assertEqual({k: v for k, v in after[grower.pk].items() if k != 'duration_days'}, {k: v for k, v in before[grower.pk].items() if k != 'duration_days'})
