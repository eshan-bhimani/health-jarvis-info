import unittest, tempfile
from unittest.mock import patch
import fitbit as f
from compare import rows

class SyncTest(unittest.TestCase):
    def test_pages(self):
        today=f.dt.date.today()
        with tempfile.TemporaryDirectory() as folder:
            path=folder+'/test.sqlite'
            db=f.database(path)
            f.prepare(db,today)
            job=db.execute('SELECT * FROM jobs ORDER BY rowid LIMIT 1').fetchone()
            self.assertEqual(job[0],'sleep')
            interval={'civilEndTime':f.civil(str(today))}
            page={'nextPageToken':'next','dataPoints':[{'dataPointName':'test','sleep':{'interval':interval,'metadata':{'mainSleep':False}}}]}
            f.ingest(db,job,page)
            db.close()
            db=f.database(path)
            f.prepare(db,today)
            self.assertEqual(db.execute('SELECT cursor FROM jobs ORDER BY rowid LIMIT 1').fetchone()[0],'next')
            with self.assertRaises(KeyError):
                f.ingest(db,job,{'dataPoints':[{}]})
            self.assertEqual(db.execute('select count(*) from points').fetchone()[0],1)
            with patch.object(f,'fetch',return_value={}),patch.object(f.time,'sleep'):
                self.assertTrue(f.run(db,{},today))
                f.prepare(db,today)
                self.assertEqual(db.execute('select count(*) from jobs').fetchone()[0],len(f.KINDS))
                f.ingest(db,job,page)
                self.assertTrue(f.run(db,{},today))
            self.assertEqual(db.execute('select count(*) from points').fetchone()[0],1)
            self.assertEqual(next(rows(db,today))[1:],('—',)*4)
            db.close()

    def test_wake_date(self):
        item={'sleep':{'interval':{'endTime':'2026-12-29T23:55:00Z','endUtcOffset':'3600s','startTime':'start'}}}
        self.assertEqual(f.unpack('sleep',item)[0],'2026-12-30')

    def test_workout_fallback(self):
        db=f.database(':memory:')
        today=f.dt.date.today()
        with patch.object(f,'prepare'),patch.object(f.time,'sleep'):
            f.enqueue(db,today,today+f.DAY)
            db.execute("delete from jobs where kind!='exercise'")
            with patch.object(f,'fetch',side_effect=[{'unexpected':True},{'nextPageToken':'page'},{}]) as fetch:
                self.assertTrue(f.run(db,{},today))
                self.assertEqual(fetch.call_count,3)
                self.assertTrue(fetch.call_args.kwargs['listing'])
                self.assertEqual(fetch.call_args.args[1][-1],'page')
                self.assertEqual(db.execute('select count(*) from jobs').fetchone()[0],0)
        db.close()

    def test_retry(self):
        job=('sleep','2026-12-01','2026-12-08','')
        err=f.HTTPError('https://health.googleapis.com/',429,'',{},None)
        with patch.object(f,'urlopen',side_effect=err) as request,patch.object(f.time,'sleep'),patch.object(f.auth,'token',return_value='unused'):
            with self.assertRaises(f.HTTPError):f.fetch({},job)
            self.assertEqual(request.call_count,4)

if __name__=='__main__':unittest.main()
