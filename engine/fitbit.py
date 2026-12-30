"""Read-only Google Health v4 import. Persist a cursor with each committed page."""
import re
import datetime as dt
import json, sqlite3, time, sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request,urlopen
class auth:
    @staticmethod
    def token(credentials):
        raise RuntimeError("Account access is disabled in this offline example")


DAY=dt.timedelta(days=1)
HRV='daily-heart-rate-variability'
RHR='daily-resting-heart-rate'
KINDS=('sleep',HRV,RHR,'exercise','steps','daily-respiratory-rate','daily-oxygen-saturation')
SOURCE='Google Health'
BASE='https://health.googleapis.com/v4/users/me/dataTypes/'

def database(path):
    db=sqlite3.connect(path)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS points(
      source TEXT, kind TEXT, day TEXT, uid TEXT, payload TEXT,
      PRIMARY KEY(source,kind,uid));
    CREATE INDEX IF NOT EXISTS daily ON points(day,kind);
    CREATE TABLE IF NOT EXISTS jobs(kind TEXT,lo TEXT,hi TEXT,cursor TEXT,
      PRIMARY KEY(kind,lo,hi));
    CREATE TABLE IF NOT EXISTS state(key TEXT PRIMARY KEY, value TEXT);
    """)
    return db

def get(db,key):
    row=db.execute('SELECT value FROM state WHERE key=?',(key,)).fetchone()
    return row[0] if row else None

def setval(db,key,val):
    db.execute('INSERT OR REPLACE INTO state VALUES (?,?)',(key,str(val)))

def prepare(db,today):
    with db:
        if not get(db,'start'):
            try: start=today.replace(year=today.year-1)
            except ValueError: start=today.replace(year=today.year-1,day=28)
            setval(db,'start',start)
            hi=today+DAY
            while hi>start:
                lo=max(start,hi-(7 if hi==today+DAY else 28)*DAY)
                enqueue(db,lo,hi)
                hi=lo
        else:
            last=dt.date.fromisoformat(get(db,'through') or get(db,'first'))
            lo=min(last,today-6*DAY)
            while lo<=today:
                hi=min(today+DAY,lo+28*DAY)
                enqueue(db,lo,hi)
                lo=hi
        if not get(db,'first'): setval(db,'first',today)

def enqueue(db,lo,hi):
    db.executemany("INSERT OR IGNORE INTO jobs VALUES(?,?,?,'')",[(k,str(lo),str(hi)) for k in KINDS])

def civil(day):
    d=dt.date.fromisoformat(day)
    return dict(date=dict(year=d.year,month=d.month,day=d.day),time={})

def request(kind,lo,hi,cursor):
    url=BASE+kind+'/dataPoints'
    args={}
    if cursor: args['pageToken']=cursor
    if kind=='steps':
        args.update(range=dict(start=civil(lo),end=civil(hi)),windowSizeDays=1,
                    dataSourceFamily='users/me/dataSourceFamilies/google-wearables')
        return url+':dailyRollUp',json.dumps(args).encode()
    field={'sleep':'sleep.interval.civil_end_time','exercise':'exercise.interval.civil_start_time'}.get(kind,kind.replace('-','_')+'.date')
    args['filter']=f'{field} >= "{lo}" AND {field} < "{hi}"'
    args['pageSize']=25
    if kind!='exercise':
        args['dataSourceFamily']='users/me/dataSourceFamilies/google-wearables'
    return url+':reconcile?'+urlencode(args),None

def fetch(credentials,job,*,listing=False):
    url,body=request(*job)
    if listing:
        url=url.replace('/dataPoints:reconcile?', '/dataPoints?')
    for attempt in range(4):
        try:
            token=auth.token(credentials)
            req=Request(url,body,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
            with urlopen(req,timeout=35) as response:
                return json.load(response)
        except HTTPError as exc:
            if exc.code==401 and not attempt:
                credentials['expires']=0
                continue
            if exc.code not in (429,500,502,503,504) or attempt==3: raise
            delay=exc.headers.get('Retry-After','')
            if delay.isdigit() and int(delay)>90: raise
            time.sleep(max(2**(attempt+1),int(delay) if delay.isdigit() else 0))
        except (URLError,TimeoutError,ConnectionError):
            if attempt==3: raise
            time.sleep(2**(attempt+1))

def iso(d):
    return dt.date(int(d['year']),int(d['month']),int(d['day'])).isoformat()

def unpack(kind,point):
    first,*rest=kind.split('-')
    metric=point[first+''.join(w.capitalize() for w in rest)]
    if kind=='steps':
        day=iso(point['civilStartTime']['date'])
    elif kind in ('sleep','exercise'):
        interval=metric['interval']
        edge='End' if kind=='sleep' else 'Start'
        civil_date=interval.get('civil'+edge+'Time',{}).get('date')
        if civil_date:
            day=iso(civil_date)
        else:
            prefix=edge.lower()
            stamp=interval[prefix+'Time'].replace('Z','+00:00')
            stamp=re.sub(r'\.(\d+)',lambda m:'.'+m[1][:6].ljust(6,'0'),stamp)
            utc=dt.datetime.fromisoformat(stamp)
            offset=float(interval[prefix+'UtcOffset'].rstrip('s'))
            day=(utc+dt.timedelta(seconds=offset)).date().isoformat()
    else:
        day=iso(metric['date'])
    uid=day
    if kind in ('sleep','exercise'):
        uid=point.get('dataPointName') or point.get('name') or interval['startTime']
    return day,uid,metric

def ingest(db,job,page):
    kind,lo,hi,cursor=job
    key='rollupDataPoints' if kind=='steps' else 'dataPoints'
    nxt=page.get('nextPageToken','')
    if nxt and nxt==cursor: raise ValueError('cursor')
    if not isinstance(page,dict) or (page and key not in page and 'nextPageToken' not in page):
        raise ValueError('envelope')
    with db:
        for point in page.get(key,[]):
            if kind=='steps' and not point.get('steps'): continue
            day,uid,value=unpack(kind,point)
            db.execute('INSERT OR REPLACE INTO points VALUES (?,?,?,?,?)',
                       (SOURCE,kind,day,uid,json.dumps(value,separators=(',',':'))))
        setval(db,'last_page',int(time.time()))
        if nxt:
            db.execute('UPDATE jobs SET cursor=? WHERE kind=? AND lo=? AND hi=?',(nxt,kind,lo,hi))
        else:
            db.execute('DELETE FROM jobs WHERE kind=? AND lo=? AND hi=?',job[:3])

def run(db,creds,today):
    prepare(db,today)
    jobs=db.execute('SELECT * FROM jobs ORDER BY hi DESC,rowid').fetchall()
    failures=[]
    for index,(kind,lo,hi,cursor) in enumerate(jobs):
        if sys.stdout.isatty() and index%7==0:
            print(f'Checking batch {index+1} of {len(jobs)}...',flush=True)
        listing=cursor.startswith('list:')
        restarted=False
        failed=False
        while True:
            try:
                job=(kind,lo,hi,cursor)
                if listing:
                    result=fetch(creds,(kind,lo,hi,cursor[5:]),listing=True)
                    if result.get('nextPageToken'):
                        result['nextPageToken']='list:'+result['nextPageToken']
                else:
                    result=fetch(creds,job)
                ingest(db,job,result)
                cursor=result.get('nextPageToken')
                if not cursor: break
                time.sleep(.4)
            except HTTPError as exc:
                if exc.code==400 and cursor and not restarted:
                    restarted=True
                    listing=False
                    cursor=''
                    continue
                if exc.code in (400,403,404) and 'health.googleapis.com/' in exc.geturl():
                    failed=True
                    failures.append(kind+' HTTP '+str(exc.code))
                    break
                raise
            except (ValueError,TypeError,KeyError) as exc:
                if kind=='exercise' and not listing and not cursor:
                    listing=True
                    continue
                import traceback
                failed=True
                line=traceback.extract_tb(exc.__traceback__)[-1].lineno
                failures.append(f'{kind} response {type(exc).__name__} at line {line}')
                break
        if failed and len(failures)>=3: break
        time.sleep(.45)
    with db:
        if failures:
            setval(db,'status',failures[0])
            return False
        setval(db,'through',today)
        setval(db,'success',int(time.time()))
        setval(db,'status','OK')
    return True

