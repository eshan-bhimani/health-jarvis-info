// Deterministic fiction. No device exports, GPS coordinates, or stored user input.
function sampleData() {
  const today = '2026-05-17'
  const prefs = {march:'2027-03-14', july:'2026-07-19', available:[0,1,3,5,6]}
  const rows = []
  const ranges = {hrv:[48,76,62],rhr:[50,62,56],resp:[13,17,15],oxygen:[95,99,97],steps:[6000,13000,9500]}
  for (let i=0; i<120; i++) {
    const d = date(today)
    d.setDate(d.getDate()+i-119)
    const day = iso(d), weekday = d.getDay()
    const wave = Math.sin(i*1.7)+Math.cos(i*.37)
    const sleep = Math.round(438+wave*38)
    const stages = {DEEP:Math.round(sleep*.18),REM:Math.round(sleep*.24)}
    stages.LIGHT = sleep-stages.DEEP-stages.REM
    const workouts = []
    if ([0,2,4].includes(weekday)) {
      const long = weekday===0
      const miles = +(long?6+(i%31)/9:3.8+wave*.6).toFixed(2)
      const seconds = Math.round(miles*(long?538:486))
      const gps = long && i>=96
      // Closed polar curve in arbitrary planar units. Scale to workout distance.
      const trace = []
      if (gps) {
        let length = 0
        for (let j=0;j<=120;j++) {
          const t = j*Math.PI/60, r = 1+.22*Math.sin(3*t+i)+.09*Math.cos(6*t)
          const x = r*Math.cos(t)*1.5, y = r*Math.sin(t)
          if (j) length+=Math.hypot(x-trace[j-1][0],y-trace[j-1][1])
          trace.push([x,y,seconds*j/120])
        }
        for (const p of trace) {p[0]*=miles*1609.344/length;p[1]*=miles*1609.344/length}
      }
      workouts.push({kind:'RUNNING',name:long?'Sunday long run':'Morning run',gps,trace,miles,seconds,
        load:Math.round(miles*8),zones:{moderateTime:Math.round(seconds*.8),vigorousTime:Math.round(seconds*.2)}})
    } else if ([1,6].includes(weekday)) {
      workouts.push({kind:'STRENGTH',name:'Full body strength',seconds:3000,load:32,zones:{lightTime:2400,moderateTime:600}})
    }
    prefs[day+'-protein']=String(130+i%26)
    prefs[day+'-water']=String(4+i%5)
    rows.push({day,workouts,ranges,sleep,stages,signals:3,score:Math.round(82+wave*7),
      hrv:Math.round(62+wave*7),rhr:Math.round(56-wave*3),resp:+(15-wave*.5).toFixed(1),
      oxygen:Math.round(97+wave),steps:Math.round(8900+wave*950+(weekday===0?5900:0)),
      fitness:24+i/9+2*wave,fatigue:30+8*Math.sin(i*.25)+wave*2})
  }
  return {today,rows,prefs}
}
