"""The page of records and its continuation token must move together."""
import unittest
import datetime as dt
import fitbit as sync


class PageTransaction(unittest.TestCase):
    def setUp(self):
        self.db = sync.database(':memory:')
        self.addCleanup(self.db.close)
        sync.prepare(self.db, dt.date(2026, 5, 17))
        self.job = self.db.execute("SELECT * FROM jobs WHERE kind='sleep' LIMIT 1").fetchone()
        self.sample = {'dataPointName': 'sample-night', 'sleep': {
            'interval': {'civilEndTime': sync.civil('2026-05-17')},
            'metadata': {'mainSleep': True}}}

    def cursor(self):
        return self.db.execute(
            'SELECT cursor FROM jobs WHERE kind=? AND lo=? AND hi=?', self.job[:3]
        ).fetchone()[0]

    def count(self):
        return self.db.execute('SELECT COUNT(*) FROM points').fetchone()[0]

    def test_invalid_second_record_rolls_back_first(self):
        with self.assertRaises(KeyError):
            sync.ingest(self.db, self.job, {
                'dataPoints': [self.sample, {}], 'nextPageToken': 'second'})
        self.assertEqual((self.count(), self.cursor()), (0, ''))

    def test_replayed_page_is_idempotent(self):
        page = {'dataPoints': [self.sample], 'nextPageToken': 'second'}
        for _ in range(2):
            sync.ingest(self.db, self.job, page)
        self.assertEqual((self.count(), self.cursor()), (1, 'second'))

    def test_repeated_token_stops_without_consuming_job(self):
        sync.ingest(self.db, self.job, {'nextPageToken': 'second'})
        with self.assertRaises(ValueError):
            sync.ingest(self.db, self.job[:3]+('second',), {
                'dataPoints': [self.sample], 'nextPageToken': 'second'})
        self.assertEqual((self.count(), self.cursor()), (0, 'second'))
