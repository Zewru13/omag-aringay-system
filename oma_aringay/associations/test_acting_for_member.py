"""A cooperative working on a member's crops or ponds. The request names the member (X-Acting-Member) and then behaves as that member's own
account would, but only for a current member, only on the crop or pond/cage addresses that are allowed, and always as the cooperative: what it
records says the cooperative did it, and the member's account is told.

Run ONLY against an isolated test database (never the shared Supabase database)."""
from datetime import date, timedelta

from django.db import transaction
from django.test import override_settings
from rest_framework.test import APITestCase

from associations.models import FarmersOrganizationMember
from core.models import Notification
from core.scope_catalog import ROUTES
from core.test_support_scope import citizen, crop_side, fish_side, side, user
from fisheries.models import Fisherfolk
from monitoring.models import AquacultureProductionCycle
from production.models import CropActivityLog, CropDisasterReport

HEADER = 'HTTP_X_ACTING_MEMBER'


class Setup(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = user('af-admin', 'ADMIN')
        cls.mine, cls.other = cls.records('Samara', 'Mine'), cls.records('Alaska', 'Other')
        cls.farm_coop = citizen('FARMERS_ORG', cls.mine['farm_org'].id)
        cls.fish_coop = citizen('FISHERFOLK_ORG', cls.mine['fish_org'].id)
        cls.member_account = citizen('FARMER', cls.mine['farmer'].id)     # this member signs in themselves

    @staticmethod
    def records(barangay, mark):
        """One person's farm and fisheries records. Both have a disaster and a harvest: the fisheries ones are kept as *_fish."""
        x = side(barangay, mark)
        x.update(crop_side(x, mark, barangay))
        fish = fish_side(x, mark, barangay)
        x.update({k: v for k, v in fish.items() if k not in ('disaster', 'harvest')})
        x['disaster_fish'], x['harvest_fish'] = fish['disaster'], fish['harvest']
        return x

    def as_(self, account):
        self.client.force_authenticate(account)

    def call(self, method, url, member, body=None):
        return getattr(self.client, method)('/api/' + url, body, format='json', **{HEADER: str(member)})


class ActingTests(Setup):
    def test_the_cooperative_sees_a_members_crops_as_the_member_does(self):
        self.as_(self.farm_coop)
        member = self.mine['farmer'].id
        rows = self.call('get', 'production/monitoring/?status=Planted,Near+Harvest,Harvested', member)
        self.assertEqual(rows.status_code, 200, rows.content)
        data = rows.json()
        rows = data['results'] if isinstance(data, dict) else data
        self.assertEqual(sorted(r['id'] for r in rows), sorted([self.mine['planting'].id, self.mine['harvested'].id]))
        self.assertEqual(self.call('get', f"production/monitoring/{self.mine['planting'].id}/", member).status_code, 200)
        self.assertEqual(self.call('get', f"production/monitoring/{self.other['planting'].id}/", member).status_code, 404)

    def test_what_it_records_is_the_cooperatives_and_the_member_is_told_once(self):
        self.as_(self.farm_coop)
        planting = self.mine['planting']
        response = self.call('post', f'production/monitoring/{planting.id}/logs/', self.mine['farmer'].id,
                             {'activity_type': 'Weeding', 'date_of_activity': '2026-06-10', 'notes': 'By the cooperative'})
        self.assertEqual(response.status_code, 201, response.content)
        log = CropActivityLog.objects.get(notes='By the cooperative')
        self.assertEqual((log.monitoring_record_id, log.recorded_by_id), (planting.id, self.farm_coop.id))
        told = Notification.objects.filter(recipient=self.member_account)
        self.assertEqual([(n.record_type, n.verb) for n in told], [('crop', 'logged an activity on your crops')])
        self.assertEqual(told[0].record_label, self.mine['farm_org'].name)
        self.assertIsNone(getattr(self.farm_coop, '_acting_link', None))   # the request is over: the account is itself again
        self.assertEqual(self.farm_coop.linked_record_type, 'FARMERS_ORG')

    def test_a_refused_change_tells_nobody(self):
        self.as_(self.farm_coop)
        response = self.call('post', f"production/monitoring/{self.mine['planting'].id}/logs/", self.mine['farmer'].id, {})
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Notification.objects.filter(recipient=self.member_account).exists())

    def test_a_disaster_on_a_member_and_its_recovery(self):
        self.as_(self.farm_coop)
        member = self.mine['farmer'].id
        response = self.call('post', 'production/disasters/multi/', member,
                             {'disaster_type': 'Typhoon', 'date_of_occurrence': '2026-09-01', 'estimated_damage': 'Wind',
                              'crops': [{'monitoring_record': self.mine['planting'].id, 'area_affected_ha': '0.25'}]})
        self.assertEqual(response.status_code, 201, response.content)
        report = CropDisasterReport.objects.order_by('-id').first()
        self.assertEqual(report.reported_by_id, self.farm_coop.id)
        response = self.call('post', f'production/disasters/{report.id}/resolve/', member, {'recovery_note': 'Replanted'})
        self.assertEqual(response.status_code, 200, response.content)

    def test_a_member_without_an_account_works_the_same(self):
        self.as_(self.fish_coop)
        member = self.mine['fisher'].id
        response = self.call('get', f"monitoring/aquaculture-cycles/{self.mine['cycle'].id}/", member)
        self.assertEqual(response.status_code, 200, response.content)
        response = self.call('post', f"monitoring/aquaculture-cycles/{self.mine['cycle'].id}/feeding/", member,
                             {'feeding_date': '2026-04-10', 'feed_type': 'Starter', 'quantity_kg': '3'})
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(self.call('get', f"monitoring/aquaculture-cycles/{self.other['cycle'].id}/", member).status_code, 404)


class RealWorkTests(Setup):
    """A harvest and a new production cycle, saved for the member by the cooperative."""

    def test_a_crop_harvest(self):
        self.as_(self.farm_coop)
        planting = self.mine['planting']
        response = self.call('post', 'production/create/', self.mine['farmer'].id, {
            'monitoring_record': planting.id, 'farm_parcel': self.mine['parcel'].id, 'harvest_start_date': '2026-09-20', 'season': 'Wet',
            'year': 2026, 'crop_name': 'Scope Crop', 'area_harvested_hectares': '1.00', 'volume_kg': '100', 'unit_of_measure': 'kg',
            'early_late_reason': 'Weather'})
        self.assertEqual(response.status_code, 201, response.content)
        harvest = planting.harvest_records.get()
        self.assertEqual(harvest.recorded_by_id, self.farm_coop.id)
        self.assertTrue(Notification.objects.filter(recipient=self.member_account, verb='recorded a harvest on your crops').exists())

    def test_a_new_production_cycle_is_the_members(self):
        fisher = self.mine['fisher']
        Fisherfolk.objects.filter(pk=fisher.pk).update(fisherfolk_type='Aquaculture')
        self.as_(self.fish_coop)
        response = self.call('post', 'monitoring/aquaculture-cycles/', fisher.id, {
            'fisherfolk': self.other['fisher'].id,   # whatever is sent, it is the named member's cycle
            'cycle_name': 'Grow-out Phase', 'species_farmed': 'Tilapia', 'species_option': self.mine['stocking'].species_id,
            'fingerling_source': 'BFAR', 'ownership': 'Owner', 'target_harvest_date': str(date.today() + timedelta(days=90)),
            'culture_system': 'Fishpond', 'pond_location_barangay': 'Samara', 'water_source': 'River',
            'stocking_date': str(date.today() - timedelta(days=1)), 'units': [{'length_m': 4, 'width_m': 2, 'fingerling_count': 20}]})
        self.assertEqual(response.status_code, 201, response.content)
        cycle = AquacultureProductionCycle.objects.get(pk=response.json()['id'])
        self.assertEqual((cycle.fisherfolk_id, cycle.recorded_by_id), (fisher.id, self.fish_coop.id))


class RefusalTests(Setup):
    def refused(self, account, member, url='production/monitoring/', method='get'):
        self.as_(account)
        response = self.call(method, url, member, {} if method != 'get' else None)
        self.assertEqual(response.status_code, 403, (url, response.status_code, response.content[:200]))

    def test_only_a_current_member_of_its_own_cooperative(self):
        self.refused(self.farm_coop, self.other['farmer'].id)          # someone else's member
        self.refused(self.farm_coop, 999999)
        self.refused(self.farm_coop, 'x')
        FarmersOrganizationMember.objects.filter(farmer=self.mine['farmer']).update(is_active=False)
        self.refused(self.farm_coop, self.mine['farmer'].id)          # has left

    def test_the_kind_of_cooperative_fits_the_kind_of_work(self):
        self.refused(self.fish_coop, self.mine['fisher'].id, 'production/monitoring/')
        self.refused(self.farm_coop, self.mine['farmer'].id, 'fisheries/stocking/')

    def test_only_a_cooperative_may_name_a_member(self):
        for account in (self.member_account, self.admin):
            self.refused(account, self.mine['farmer'].id)

    def test_nothing_of_the_members_account_is_reachable(self):
        member = self.mine['farmer'].id
        for method, url in (('post', 'accounts/change-password/'), ('get', 'organizations/my-equipment/'), ('patch', 'accounts/users/1/'),
                            ('delete', f"production/{self.mine['harvest'].id}/"), ('delete', f"production/monitoring/{self.mine['planting'].id}/"),
                            ('get', 'interventions/my-beneficiary-history/')):
            self.refused(self.farm_coop, member, url, method)

    def test_the_cooperatives_own_account_pages_ignore_the_member(self):
        self.as_(self.farm_coop)
        me = self.call('get', 'accounts/me/', self.mine['farmer'].id)
        self.assertEqual((me.status_code, me.json()['linked_record_type']), (200, 'FARMERS_ORG'))
        self.assertEqual(self.call('get', 'notifications/', self.mine['farmer'].id).status_code, 200)

    def test_every_address_and_method_not_on_the_list_is_refused_with_a_member_named(self):
        """A walk over the whole catalog with reading and writing: a new address is closed to acting until someone adds it on purpose. The refusal
        comes before anything is looked up, so it is always 403, never "not found"."""
        from associations.acting import ALLOWED, OWN
        member = self.mine['farmer'].id
        open_to_acting = []
        for route in sorted(ROUTES):
            # public addresses need no sign-in; the API root is a plain page, not one of the checked views
            if ROUTES[route] == 'PUBLIC' or route in OWN:
                continue
            url = '/'.join(('00000000-0000-0000-0000-000000000000' if part.startswith('<uuid:') else '1') if part.startswith('<') else part
                           for part in route.split('/'))
            for method in ('get', 'post', 'put', 'patch', 'delete'):
                if 'FARMER' in ALLOWED.get(route, {}).get(method.upper(), ()):
                    continue
                self.as_(self.farm_coop)
                status = self.call(method, url, member, None if method == 'get' else {}).status_code
                if status != 403:
                    open_to_acting.append((method, route, status))
        self.assertEqual(open_to_acting, [])

    def test_the_list_names_only_real_addresses(self):
        from associations.acting import ALLOWED, OWN
        self.assertEqual(sorted((set(ALLOWED) | set(OWN)) - set(ROUTES)), [])

    def test_the_browser_may_send_the_header(self):
        from django.conf import settings
        self.assertIn('x-acting-member', settings.CORS_ALLOW_HEADERS)

    @override_settings(FOCAL_SCOPE_ENABLED=True)
    def test_the_barangay_limit_of_a_focal_person_changes_nothing_here(self):
        self.as_(self.farm_coop)
        self.assertEqual(self.call('get', 'production/monitoring/', self.mine['farmer'].id).status_code, 200)


class SameAsTheMemberTests(Setup):
    """On every allowed address the cooperative, acting for a member, gets the answer that member's own account gets: the same screens can be
    used, and the cooperative can do no more than the member. Each call is undone afterwards, so both start from the same data."""

    def urls(self, route, x):
        fish = route.startswith(('fisheries/', 'monitoring/', 'organizations/', 'reports/fisheries'))
        values = {
            'production/monitoring/logs/<int:id>': x['log'].id, 'production/<int:id>': x['harvest'].id,
            'production/forced-harvest/<int:pk>': x['harvest'].id, 'production/disasters/<int:pk>': x['disaster'].id,
            'production/disaster-logs/<int:pk>': x['disaster'].id, 'production/monitoring/<int:': x['planting'].id,
            'production/crop-types/<int:': x['planting'].crop_type_id,
            'fisheries/fisherfolk/<int:': x['fisher'].id, 'fisheries/stocking/logs/<int:id>': x['activity'].id,
            'fisheries/stocking/harvests/<int:id>': x['harvest_fish'].id, 'fisheries/disasters/<int:pk>': x['disaster_fish'].id,
            'fisheries/disaster-reports/<int:pk>': x['disaster_fish'].id, 'fisheries/force-harvest/<int:pk>': x['forced'].id,
            'fisheries/stocking/<int:': x['stocking'].id, 'fisheries/species/<int:': x['stocking'].species_id,
            'monitoring/aquaculture-cycles/feeding/<int:pk>': x['feeding'].id, 'monitoring/aquaculture-cycles/health/<int:pk>': x['health'].id,
            'monitoring/aquaculture-cycles/<int:': x['cycle'].id, 'monitoring/aquaculture-units/<int:pk>': x['unit'].id,
            'monitoring/fisherfolk-disasters/<int:pk>': x['general_disaster'].id,
            'remembered-choices/<str:': 'crop_disaster',
        }
        if '<' not in route:
            return route, fish
        value = next(v for prefix, v in values.items() if route.startswith(prefix))
        return '/'.join(str(value) if part.startswith('<') else part for part in route.split('/')), fish

    def answer(self, account, method, url, member=None):
        self.as_(account)
        with transaction.atomic():
            extra = {} if member is None else {HEADER: str(member)}
            status = getattr(self.client, method)('/api/' + url, None if method == 'get' else {}, format='json', **extra).status_code
            transaction.set_rollback(True)
        return status

    def test_every_allowed_address_answers_as_it_does_for_the_member(self):
        from associations.acting import ALLOWED
        fish_member = citizen('FISHERFOLK', self.mine['fisher'].id)
        x = self.mine
        different, checked = [], 0
        for route, methods in sorted(ALLOWED.items()):
            for method, kinds in sorted(methods.items()):
                for kind in kinds:
                    url, fish = self.urls(route, x)
                    if fish != (kind == 'FISHERFOLK') and not route.startswith('locks/'):
                        continue
                    coop, person, account = ((self.fish_coop, x['fisher'], fish_member) if kind == 'FISHERFOLK'
                                             else (self.farm_coop, x['farmer'], self.member_account))
                    mine = self.answer(account, method.lower(), url)
                    theirs = self.answer(coop, method.lower(), url, person.id)
                    checked += 1
                    if mine != theirs:
                        different.append((method, route, kind, f'member {mine}', f'cooperative {theirs}'))
        self.assertGreater(checked, 90)
        self.assertEqual(different, [])
