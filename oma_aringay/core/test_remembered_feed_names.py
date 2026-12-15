"""A feed name typed under Custom Feed (Feeding Log > Feed Type > Others > Other Feed Type) joins the list of names that box offers
(core.remembered_choices, kind feed_name). Staff only; the feeds the screens already offer are never added.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date

from core import test_support_scope as support
from core.models import RememberedChoice
from core.test_remembered_choices import RememberedChoiceCase
from fisheries.models import FeedType


class FeedNameTests(RememberedChoiceCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.fish = support.fish_side(cls.mine, 'Inside', support.INSIDE)

    def feed(self, name, kg='5'):
        cycle = self.fish['cycle']
        return self.ok(self.client.post(f'/api/monitoring/aquaculture-cycles/{cycle.id}/feeding/', {
            'feeding_date': str(date.today()), 'feed_type': name, 'quantity_kg': kg}, format='json'))

    def test_the_kind_is_listed_for_anyone_signed_in(self):
        self.assertEqual(self.client.get('/api/remembered-choices/feed_name/').status_code, 200)

    def test_a_typed_feed_name_is_saved_on_the_record_and_listed_once(self):
        self.assertEqual(self.feed('Banana Trunk Meal').json()['feed_type'], 'Banana Trunk Meal')
        self.feed('  banana  trunk meal ')
        self.feed('Azolla')
        self.assertEqual(sorted(self.names('feed_name')), ['Azolla', 'Banana Trunk Meal'])

    def test_a_feed_the_screens_already_offer_is_never_listed(self):
        for name in ('Grower Feed', 'Natural Pond Food', 'Others', 'Rice Bran', 'Custom Feed', 'trash fish',
                     'Formulated Crumble', 'Formulated Pellet', 'Starter/Fingerling Feed'):
            self.feed(name)
        self.assertEqual(self.names('feed_name'), [])

    def test_a_feed_type_of_fisheries_settings_is_never_listed(self):
        FeedType.objects.create(name='Aqua Starter Mix')
        self.feed('aqua starter mix')
        self.assertEqual(self.names('feed_name'), [])

    def test_a_focal_person_adds_too(self):
        self.client.force_authenticate(self.focal)
        self.feed('Fermented Rice Hull')
        self.assertEqual(self.names('feed_name'), ['Fermented Rice Hull'])

    def test_a_fisherfolk_account_does_not_add(self):
        owner = support.citizen('FISHERFOLK', self.mine['fisher'].id)
        self.client.force_authenticate(owner)
        self.feed('Moringa Leaf Meal')
        self.assertEqual(RememberedChoice.objects.filter(kind='feed_name').count(), 0)
