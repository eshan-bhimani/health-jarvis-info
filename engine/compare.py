"""Show only the latest three local dates and record counts."""
import json,sqlite3,datetime as dt
from fitbit import SOURCE,DAY,HRV,RHR,auth

def minutes(value):
    if value is None:return '—'
    h,m=divmod(int(value),60)
    return f'{h}h {m:02}m'

def workout(item):
    label=item.get('displayName') or item.get('exerciseType','Workout').replace('_',' ').title()
    label=''.join(c for c in label if c.isprintable())[:48]
    duration=item.get('activeDuration')
    if duration:
        seconds=round(float(duration.rstrip('s')))
        label+=f' {seconds//60}m {seconds%60:02}s'
    return label

def rows(db,today):
    for i in range(3):
        day=str(today-i*DAY)
        sleep,hrv,rhr='—','—','—'
        workouts=[]
        for kind,raw in db.execute('SELECT kind,payload FROM points WHERE source=? AND day=? ORDER BY uid',(SOURCE,day)):
            item=json.loads(raw)
            if kind=='sleep' and item.get('metadata',{}).get('mainSleep') and item['metadata'].get('processed') is not False:
                sleep=minutes(item.get('summary',{}).get('minutesAsleep'))
            if kind==HRV:
                val=item.get('averageHeartRateVariabilityMilliseconds')
                if val is not None: hrv=f'{float(val):.1f} ms'
            if kind==RHR and item.get('beatsPerMinute') is not None:
                rhr=str(item['beatsPerMinute'])+' bpm'
            if kind=='exercise': workouts.append(workout(item))
        yield day,sleep,hrv,rhr,', '.join(workouts) or '—'

