"""A disaster is only recorded: it has no status, no recovery and no remedy. Old rows that were marked Recovered are ordinary records."""
from django.urls import Resolver404, resolve
from django.utils import timezone

from production.disaster_test_helpers import DisasterData

STATUS_WORDS = ('status', 'can_recover', 'recovery_block_reason', 'recovered_date', 'recovered_by', 'recovered_by_name', 'recovery_note')


class DisasterRecordOnlyTests(DisasterData):
    def test_nothing_can_be_marked_recovered(self):
        for url in (f'/api/production/disasters/{self.new.id}/resolve/', f'/api/fisheries/disasters/{self.pond_report.id}/resolve/'):
            with self.assertRaises(Resolver404, msg=url):
                resolve(url)

    def test_disaster_rows_and_details_carry_no_status(self):
        rows = (self.rows('/api/production/disaster-logs/') + self.rows('/api/fisheries/disaster-reports/')
                + self.rows(f'/api/production/monitoring/{self.record.id}/disasters/'))
        documents = [self.client.get(f'/api/production/disaster-logs/{self.old.id}/').json(),
                     self.client.get(f'/api/fisheries/disaster-reports/{self.pond_report.id}/').json()]
        for row in rows + documents:
            self.assertEqual([w for w in STATUS_WORDS if w in row], [], row.get('report_number') or row.get('id'))

    def test_the_old_status_filter_no_longer_narrows_the_lists(self):
        ids = {r['id'] for r in self.rows('/api/production/disaster-logs/', status='Active')}
        self.assertEqual(ids, {self.old.id, self.new.id})

    def test_a_crop_counts_every_disaster_recorded_on_it(self):
        row = next(r for r in self.rows('/api/production/monitoring/', farmer=self.farmer.id) if r['id'] == self.record.id)
        self.assertEqual((row['has_disaster'], row['disasters_count']), (True, 2))
        self.assertNotIn('has_recovered_disaster', row)

    def test_a_pond_counts_every_disaster_recorded_on_it(self):
        row = self.rows(f'/api/fisheries/stocking/', fisherfolk=self.person.id)[0]
        self.assertEqual(row['disaster_count'], 1)
        self.assertNotIn('has_recovered_disaster', row)

    def test_the_dashboard_lists_recent_disasters_without_a_status(self):
        board = self.client.get('/api/production/dashboard/activity-status/').json()
        self.assertEqual({(d['domain'], d['id']) for d in board['recent_disasters']},
                         {('crop', self.old.id), ('crop', self.new.id), ('fisheries', self.pond_report.id)})
        self.assertNotIn('active_disasters', board)

    def test_the_disaster_reports_have_no_status_column(self):
        for url in ('/api/reports/disasters/crops/', '/api/reports/disasters/fisheries/'):
            r = self.client.get(url, {'format': 'json'})
            self.assertEqual(r.status_code, 200, r.content[:300])
            text = r.content.decode()
            self.assertNotIn('Recovered', text, url)
            self.assertNotIn('"Status"', text, url)

    def test_disaster_remedy_can_no_longer_be_logged(self):
        r = self.client.post(f'/api/production/monitoring/{self.record.id}/logs/', {
            'activity_type': 'Disaster Remedy', 'date_of_activity': str(timezone.localdate()), 'disaster_report': self.new.id,
            'notes': 'x'}, format='json')
        self.assertEqual(r.status_code, 400, r.content[:300])
        self.assertIn('activity_type', r.json())

    def test_disaster_remedy_is_not_offered_as_an_activity(self):
        for url in ('/api/production/activity-types/', '/api/fisheries/activity-types/'):
            self.assertNotIn('Disaster Remedy', [a['name'] for a in self.rows(url)], url)
