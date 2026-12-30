'use strict'
const preview=true
const $=s=>document.querySelector(s), tabs=['Today','Check-in','Training','Routes','Plan','Calendar','Sources']
const paths=['M3 12h5l3-8 4 16 2-8h4','M5 12l5 5L20 6','M3 9v6m3-9v12m0-6h12m0-6v12m3-9v6','M5 18Q16 21 12 13T19 5M5 15a3 3 0 1 0 .1 0M19 2a3 3 0 1 0 .1 0','M5 21V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0','M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16','M8 14l8-4M10 7L6 11a4 4 0 0 0 6 6l2-2M14 17l4-4a4 4 0 0 0-6-6l-2 2','M19 16A9 9 0 0 1 9 3a9 9 0 1 0 10 13','M4 19v-5m6 5V6m6 13v-9m5 9V3']
const icon=i=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[i]}"/></svg>`
let D,selected,month,hover,tab=0,trend='hrv',period=30,revision='',saving=Promise.resolve()
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=d=>new Date(d+'T12:00:00'),iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),label=d=>date(d).toLocaleDateString('en-US',{month:'short',day:'numeric'}),fmt=(v,n=0)=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:n}),dur=m=>m==null?'—':Math.floor(Math.round(m)/60)+'h '+Math.round(m)%60+'m',pace=w=>{if(!w.miles||!w.seconds)return '—';let t=Math.round(w.seconds/w.miles);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')+' /mi'}
const card=(title,body,cls='',i=0)=>`<article tabindex="0" class="${cls}"><div class="label">${icon(i)}<h2>${title}</h2></div>${body}</article>`
const big=v=>`<div class="big">${v}</div>`,btn=(txt,act,cls='')=>`<button data-act="${act}" class="${cls}">${txt}</button>`
const field=(title,key,type='number',props='')=>`<label>${title}<input type="${type}" data-key="${key}" value="${esc(D.prefs[key])}" ${props}></label>`
const names={hrv:['Heart rate variability','ms'],rhr:['Resting heart rate','bpm'],resp:['Breathing','/min'],oxygen:['Blood oxygen','%'],steps:['Steps','steps'],sleep:['Sleep','min']}
const colors={DEEP:'#766aff',REM:'#77c8ff',LIGHT:'#ecfbff',ASLEEP:'#c2eafa'}
const history=()=>D.rows.filter(r=>r.day<=selected),last=(a)=>a[a.length-1],workouts=()=>history().flatMap(r=>r.workouts.map(w=>({...w,day:r.day}))).reverse()
function chart(rows,keys,bars=false){
 const numbers=rows.flatMap(r=>keys.map(k=>r[k])).filter(v=>v!=null)
 if(!numbers.length)return '<p class="dim">No readings in this period</p>'
 let lo=bars?0:Math.min(...numbers)-1,hi=Math.max(...numbers)+1
 const y=v=>100-98*(v-lo)/(hi-lo)
 const lines=bars?'':keys.map((k,j)=>{let path='',move=true
 rows.forEach((r,i)=>{if(r[k]==null){move=true;return}path+=(move?'M':'L')+(i+.5)*600/rows.length+' '+y(r[k]);move=false})
 const dots=rows.map((r,i)=>r[k]==null?'':('<circle cx="'+((i+.5)*600/rows.length)+'" cy="'+y(r[k])+'" r="1.6" fill="white"/>')).join('')
 return dots+`<path d="${path}"  fill="none" stroke="${j?'#56eff0':'#fff'}" stroke-width="2" vector-effect="non-scaling-stroke"/>`}).join('')
 return `<div class="chart"><svg viewBox="0 0 600 100" preserveAspectRatio="none">${lines}</svg>${rows.map(r=>{
 let parts=Object.entries(r.stages||{}).filter(([k,v])=>colors[k]&&v!=null)
 let title=label(r.day)+' · '+keys.map(k=>k==='sleep'?dur(r[k]):fmt(r[k],1)).join(' / ')
 return `<div tabindex="0" class="bar" data-tip="${esc(title)}" aria-label="${esc(title)}">${bars&&r.sleep!=null?(parts.length?parts:[['ASLEEP',r.sleep]]).map(([k,v])=>`<i style="height:${v/hi*100}%;background:${colors[k]}"></i>`).join(''):''}</div>`}).join('')}</div><small class="between"><span>${label(rows[0].day)}</span><span class="tip"></span><span>${label(last(rows).day)}</span></small>`
}
function dial(x){
 let marks=Array.from({length:100},(_,i)=>`<path d="M120 9v${i%5?12:18}" transform="rotate(${i*3.6} 120 120)" stroke="${x.score!=null&&i<x.score?'#9effef':'#d2efff47'}" stroke-linecap="round" stroke-width="2"/>`).join('')
 return `<div class="dial"><svg viewBox="0 0 240 240">${marks}<circle cx="120" cy="120" r="85" stroke="#d7ffff30" fill="#1cc9cf10"/></svg><div><span class="score">${fmt(x.score)}</span><small>${x.score==null?'Learning your range':x.signals===1&&x.sleep!=null?'out of 100 · sleep only':x.signals===1?'out of 100 · one reading':'out of 100'}</small></div></div>`
}
function today(){
 const rows=history(),x=last(rows),k=trend,r=x.ranges[k],prev=last(rows.filter(v=>v.sleep!=null))
 const vitals=['hrv','rhr','resp','oxygen'].map(key=>{
 let range=x.ranges[key],v=x[key],pos=range&&v!=null?Math.min(98,Math.max(2,50+30*(v-range[2])/(range[1]-range[2]||1))):null
 return `<div class="${key===k?'selected':''}" data-act="trend-${key}" role="button" tabindex="0"><div class="between"><span>${names[key][0]}</span><b>${v==null?'—':fmt(v,1)+' '+names[key][1]}</b></div><div class="track"><i style="margin-left:20%;width:${range?60:0}%"></i>${pos==null?'':`<b style="left:${pos}%"></b>`}</div><small>${range?'Usual '+fmt(range[0],1)+' – '+fmt(range[1],1):'Learning your range · '+rows.slice(-61,-1).filter(day=>day[key]!=null).length+' of 14 readings'}</small></div>`}).join('')
 let stages=Object.entries(x.stages||{}).filter(([k])=>colors[k]).map(([k,v])=>`<span><i style="background:${colors[k]}"></i>${k.toLowerCase()} ${dur(v)}</span>`).join('')
 return `<div class="grid today">`+card('Readiness',dial(x)+`<small>${x.sleep==null?'Sleep hasn’t arrived for this date.':'Sleep target · 7–8 hours'}</small>${prev&&prev!==x?btn('View '+label(prev.day)+' with sleep','day-'+prev.day):''}<small class="hint">Select a measurement to see its trend.</small>`,'hero')+
 card('Your usual range',`<div class="vitals">${vitals}</div><small>Previous 60 days · at least 14 readings</small>`,'vital',8)+
 card(names[k][0],`<div class="between"><span class="metric">${x[k]==null?'<span class="empty">No reading this day</span>':fmt(x[k],1)+' <small>'+names[k][1]+'</small>'}</span><div class="actions">${[14,30,90].map(n=>btn(n+'d','period-'+n,period===n?'active':'')).join('')}</div></div>`+chart(rows.slice(-period),[k]),'blue',8)+
 `<div class="split">`+card('Sleep',`<span class="metric">${dur(x.sleep)}</span>`+chart(rows.slice(-14),['sleep'],true)+`<div class="legend">${stages||'Stages unavailable for this day'}</div>`,'',7)+card('Steps',`<div class="steps">${fmt(x.steps)}</div><small>${x.ranges.steps?'Typical day · '+fmt(x.ranges.steps[2]):'Learning your range'}</small>`,'bright',2)+'</div>'+
 card(selected===D.today?'Today’s session':'Sessions',sessions(x)||esc(plan(x.day)||'No session recorded'),'session',2)+'</div>'
}
function sessions(r){return r.workouts.map(w=>btn(`<span>${esc(w.name)}<small>${w.miles!=null?fmt(w.miles,2)+' mi':''}</small></span>${dur(w.seconds==null?null:w.seconds/60)}`,'open-'+r.day,'row')).join('')}
function checkin(){
 let key=selected+'-',water=D.prefs[key+'water'],supp=D.prefs[key+'supp']||[]
 return '<div class="grid">'+card('Water',`<div class="glass" style="--level:${water?100-Math.min(100,water/8*100):100}%"></div>`+field('8 fl oz glasses',key+'water','number','min="0" step="any"')+btn('Add a glass','water'),'hero',1)+
 [['Protein','protein','Grams'],['Energy','energy','1–5'],['Mood','mood','1–5'],['Caffeine','caffeine','Milligrams']].map(([title,k,t])=>card(title,field(t,key+k,'number',t==='1–5'?'min="1" max="5"':'min="0" step="any"'),'','1')).join('')+
 card('Supplements',supp.map((s,i)=>btn(`<span class="pill"></span>${esc(s.name)} ${s.done?'✓':''}`,'supp-'+i,s.done?'active':'')).join('')+'<input id="supp" placeholder="Supplement name" aria-label="Supplement name">'+btn('Add supplement','add'),'blue',1)+
`<small id="saved" class="full">${preview?'Temporary showcase · entries clear on reload':'Changes save on this Mac.'}</small></div>`
}
function muscleMap(){
 const groups=['Shoulders','Chest','Back','Core','Glutes','Quads','Hamstrings','Calves']
 const effort=groups.map(()=>null)
 for(const [i,r] of history().slice(-7).reverse().entries())for(const w of r.workouts){
 const factors={RUNNING:[0,0,0,.25,.65,.9,.7,1],WALKING:[0,0,0,.1,.3,.4,.3,.5],HIIT:[.5,.5,.5,.7,.8,.8,.6,.6],GOLF:[.4,.2,.4,.6,.2,.2,.2,.2]}[w.kind]||(/STRENGTH|WEIGHT/.test(w.kind)?[.7,.7,.7,.7,.7,.7,.7,.3]:null)
 if(factors&&w.seconds)factors.forEach((f,j)=>{if(f)effort[j]=(effort[j]||0)+f*w.seconds/3600*Math.exp(-i/2)})
 }
 const part=(i,d)=>`<path d="${d}" fill="${effort[i]==null?'#adc7ef33':'hsl('+Math.round(208-32*Math.min(1,effort[i]))+' 94% '+Math.round(46+45*Math.min(1,effort[i]))+'%)'}"><title>${groups[i]}</title></path>`
 const side=back=>`<path fill="#8cb0df40" d="M0 5Q-21 5-13 30L-9 39L-30 46Q-44 50-43 83L-53 119L-55 146Q-49 158-44 143L-35 119L-23 80L-18 107L-27 136L-22 191L-23 220L-15 264L-20 276H-4L-7 260L-6 203L0 149Z"/>${part(0,'M-23 47Q-42 45-41 74L-24 62Z')}${back?part(2,'M-1 40L-24 48L-27 72L-15 105L-2 113Z')+part(4,'M-2 115Q-27 104-26 139Q-15 151-2 139Z'):part(1,'M-2 51L-21 47Q-36 76-5 75Z')+part(3,'M-2 78H-15L-13 111L-2 118Z')}${part(back?6:5,back?'M-25 145L-4 144L-10 192Q-22 184-25 145Z':'M-24 119Q-32 145-19 190Q-6 185-4 142Z')}${part(7,'M-21 201Q-26 219-14 247Q-3 212-10 201Z')}`
 return `<svg class="muscles" viewBox="0 0 272 304" stroke="#bfe6ff88" stroke-width=".8">${[false,true].map((back,i)=>`<g transform="translate(${68+i*136} 0)">${side(back)}<g transform="scale(-1 1)">${side(back)}</g><text y="298" fill="white" stroke="none" text-anchor="middle">${back?'Back':'Front'}</text></g>`).join('')}</svg>`+groups.map((g,i)=>`<div class="between">${g}<small>${effort[i]==null?'—':effort[i]>.9?'Higher recent work':effort[i]>.35?'Moderate recent work':'Lighter recent work'}</small></div>`).join('')
}
function focusWeek(rows){
 const week=rows.slice(-7),sessions=week.flatMap(r=>r.workouts)
 const runs=sessions.filter(w=>w.kind==='RUNNING')
 const strength=sessions.filter(w=>/STRENGTH|WEIGHT/.test(w.kind))
 const distances=runs.map(w=>w.miles).filter(v=>v!=null)
 const nights=week.filter(r=>r.sleep!=null)
 const protein=week.map(r=>D.prefs[r.day+'-protein']).filter(v=>v!=null&&v!=='').map(Number).filter(Number.isFinite)
 const sum=a=>a.reduce((s,v)=>s+v,0)
 const distance=distances.length&&distances.length===runs.length?fmt(sum(distances),2)+' mi':'—'
 const nextRace=[D.prefs.march,D.prefs.july].filter(d=>d&&d>=selected).sort()[0]
 const days=nextRace?Math.round((date(nextRace)-date(selected))/86400000):null
 const goal=nextRace?label(nextRace)+' · '+(days===0?'Race day':days+' days away'):'Set March and July dates in Plan'
 const summary=(name,value,caption,action)=>btn('<small>'+name+'</small><strong>'+value+'</strong><small>'+caption+'</small>',action,'focus-stat')
 return '<article class="full focus-week"><div class="between"><h2>Last 7 days</h2><small>'+label(week[0].day)+' – '+label(last(week).day)+'</small></div><div class="focus-list">'+
 summary('Half marathon',distance,goal,'tab-4')+
 summary('Strength',strength.length?strength.length+(strength.length===1?' session':' sessions'):'—',strength.length?'Recorded by Google Health':'No recorded strength sessions','tab-5')+
 summary('Protein',protein.length?fmt(sum(protein)/protein.length,1)+' g':'—',protein.length?'Daily average · '+protein.length+' of 7 days logged':'Add grams in Check-in','tab-1')+
 summary('Sleep',nights.length?dur(sum(nights.map(r=>r.sleep))/nights.length):'—',nights.length?'Average · '+nights.length+' of 7 nights logged':'No sleep recorded','tab-0')+
 '</div>'+(runs.length>distances.length?'<small>Running total unavailable because a run is missing distance.</small>':!runs.length?'<small>No runs recorded for these dates.</small>':'')+'</article>'
}

function runHistory(rows){
 const weeks=[]
 for(let i=7;i>=0;i--){
   const block=rows.slice(Math.max(0,rows.length-(i+1)*7),Math.max(0,rows.length-i*7))
   if(!block.length)continue
   const runs=block.flatMap(r=>r.workouts.filter(w=>w.kind==='RUNNING').map(w=>({...w,day:r.day})))
   const complete=runs.length&&runs.every(w=>w.miles!=null)
   weeks.push({day:block[0].day,end:last(block).day,runs,miles:complete?runs.reduce((s,w)=>s+w.miles,0):null})
 }
 const recorded=weeks.flatMap(w=>w.runs).filter(w=>w.miles!=null)
 const longest=recorded.sort((a,b)=>b.miles-a.miles)[0]
 const peak=Math.max(1,...weeks.map(w=>w.miles??0))
 const bars=weeks.map(w=>{
   const title=label(w.day)+' to '+label(w.end)+' · '+(w.miles==null?(w.runs.length?'Missing distance':'No recorded runs'):fmt(w.miles,2)+' miles')
   return '<div class="week-col" title="'+title+'" aria-label="'+title+'"><small>'+fmt(w.miles,1)+'</small><div><i style="height:'+((w.miles??0)/peak*100)+'%"></i></div><small>'+label(w.day)+'</small></div>'
 }).join('')
 return card('Running distance · miles','<div class="week-plot">'+bars+'</div><small>Each column starts a seven-day period. A dash means no recorded run or incomplete distance.</small>'+
 (longest?btn('Longest recorded run · '+fmt(longest.miles,2)+' mi · '+label(longest.day),'open-'+longest.day):''),'wide blue',3)
}

function training(){
 const rows=history(),x=last(rows),ws=workouts(),z=rows.slice(-28).flatMap(r=>r.workouts.map(w=>w.zones))
 const total=keys=>{let a=z.flatMap(v=>keys.map(k=>v[k])).filter(v=>v!=null);return a.length?dur(a.reduce((a,b)=>a+b)/60):'—'}
 return '<div class="grid">'+focusWeek(rows)+card('Estimated muscle activity · 7 days',muscleMap()+'<small>Based on workout type and time. Strength sessions assume full body. Brighter areas indicate more recent work. This does not measure recovery.</small>','hero',2)+
 runHistory(rows)+
 card('Fitness and fatigue',`<div class="between"><span>42 days · ${fmt(x.fitness,1)}</span><span>7 days · ${fmt(x.fatigue,1)}</span></div>`+chart(rows.slice(-60),['fitness','fatigue'])+'<small>White shows fitness, teal shows fatigue. Gaps indicate incomplete windows.</small>','wide',8)+
 card('Training load',field('Known maximum heart rate · bpm','max','number','min="1" max="299"')+'<small>Requires workout heart rate, same-day resting heart rate and a known maximum.</small>','',0)+
 card('Effort · 28 days',`<div class="row">Easy to moderate <b>${total(['lightTime','moderateTime'])}</b></div><div class="row">Hard <b>${total(['vigorousTime','peakTime'])}</b></div><small>Sample time in effort zones</small>`,'blue',8)+
 card('Sessions · load',ws.slice(0,12).map(w=>btn(`<span>${label(w.day)} · ${esc(w.name)}</span>${fmt(w.load,1)}`,'open-'+w.day,'row')).join('')||'No recorded sessions','full',2)+'</div>'
}
function map(w){
 const pts=w.trace
 if(!pts?.length)return w.gps?'<small>GPS marked available. Waiting for the route download.</small>':''
 let xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),a=Math.min(...xs),b=Math.min(...ys),width=Math.max(...xs)-a,height=Math.max(...ys)-b,scale=Math.max(width,height,1)/400
 let paths=''
 for(let i=1;i<pts.length;i++){
 const [x,y,t]=pts[i],p=pts[i-1],dist=Math.hypot(x-p[0],y-p[1]),delta=t-p[2]
 if(delta<=0||delta>90)continue
 const speed=dist/delta
 paths+=`<path d="M${p[0]} ${p[1]}L${x} ${y}" stroke="hsl(${220-Math.min(1,speed/5)*63} 95% 65%)"><title>${pace({seconds:delta,miles:dist/1609.344})}</title></path>`
 }
 return `<svg class="map" viewBox="${a-scale*16} ${b-scale*16} ${width+scale*32} ${height+scale*32}" stroke-width="${scale*4}" stroke-linecap="round">${paths}</svg><small>Blue to mint · slower to faster · simulated route</small>`
}
function routes(){let runs=workouts().filter(w=>w.kind==='RUNNING'&&w.gps);return '<div class="grid">'+(runs.map(w=>card(label(w.day)+' · '+esc(w.name),map(w)+btn('View workout','open-'+w.day),'half',3)).join('')||card('Routes','No recorded run with GPS yet.','full',3))+'</div>'}
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
function plan(day){
 const p=D.prefs
 if(p['custom'+day]!==undefined)return p['custom'+day]
 const goal=[p.march,p.july].filter(d=>d&&d>=day).sort()[0]
 if(goal===day)return 'Half marathon'
 const available=p.available||[],i=available.indexOf((date(day).getDay()+6)%7)
 if(i<0)return ''
 const left=goal?Math.round((date(goal)-date(day))/86400000):null
 if(left!=null&&left<3)return 'Rest'
 if(left!=null&&left<=7)return 'Short easy run'
 if([p.march,p.july].some(d=>d&&day>d&&date(day)-date(d)<5*86400000))return 'Rest'
 const template=[[],['Easy run'],['Strength A','Easy run'],['Easy run','Strength A','Long easy run'],['Strength A','Easy run','Strength B','Long easy run'],['Strength A','Easy run','Strength B','Steady run','Long easy run'],['Strength A','Easy run','Strength B','Steady run','Mobility','Long easy run'],['Strength A','Easy run','Strength B','Steady run','Mobility','Long easy run','Rest']]
 return template[available.length][i]
}
function monthView(list){
 const [y,m]=month.split('-').map(Number),first=new Date(y,m-1,1),count=new Date(y,m,0).getDate()
 let cells=list?'':weekdays.map(s=>'<small>'+s+'</small>').join('')+'<div></div>'.repeat((first.getDay()+6)%7)
 for(let i=1;i<=count;i++){
 let day=iso(new Date(y,m-1,i)),r=D.rows.find(r=>r.day===day),ws=r?.workouts||[],task=plan(day)
 let done=ws.some(w=>/run|marathon/i.test(task)?w.kind==='RUNNING':/strength/i.test(task)?/WEIGHT|STRENGTH/.test(w.kind):task&&w.name.toLowerCase()===task.toLowerCase())
 if(list&&!task&&!ws.length)continue
 cells+=btn(`${list?label(day):i}<small>${done?'✓ ':''}${esc(task)}${ws.length&&!done?' '+esc(ws.map(w=>w.name).join(', ')):''}</small>`,'open-'+day,(list?'row ':'day ')+(done?'done ':'')+(day===D.today?'current':''))
 }
 return card('Monthly sessions',`<div class="between">${btn('‹','prev')}${first.toLocaleDateString('en-US',{month:'long',year:'numeric'})}${btn('›','next')}</div><div class="${list?'':'calendar'}">${cells||'Select training days above.'}</div>`, 'full',5)
}
function planning(){return '<div class="grid">'+card('Half marathons',field('March race','march','date')+field('July race','july','date'),'half',4)+card('Days available','<div class="actions">'+weekdays.map((w,i)=>btn(w,'avail-'+i,D.prefs.available?.includes(i)?'active':'')).join('')+'</div><small>Choose your days for a draft schedule. Strength A focuses on squat, press and row. Strength B focuses on hinge, pull and single leg work. Adjust each day in Calendar.</small>','half',2)+monthView(true)+'</div>'}
function detail(day){
 let r=D.rows.find(r=>r.day===day),task=plan(day),setsKey='sets'+day
 $('#detail').innerHTML=`<h3>${label(day)}</h3>${field('Planned session','custom'+day,'text')}${r?.workouts.map(w=>`<h3>${esc(w.name)}</h3>${w.kind==='RUNNING'?map(w)+fmt(w.miles,2)+' mi · '+pace(w)+' · ':''}${w.seconds==null?'—':dur(w.seconds/60)}`).join('')||'<p>No session recorded</p>'}<h3>Strength log</h3><label>Exercise · sets · reps · weight and unit<textarea data-key="${setsKey}">${esc(D.prefs[setsKey])}</textarea></label><small id="saved">${preview?'Preview only · changes are temporary':'Changes save when you leave a field.'}</small>`
 $('#detail input').value=task
 $('dialog').showModal()
}
function sources(){
 if(preview)return '<div class="grid">'+card('Showcase mode','<p>All readings, scores and routes are fictional. The Mac app reads Google Health with permission. This demo has no account connection. Changes disappear on reload.</p>','full',6)+'</div>'
}
function updateStatus(){
 const time=D.success?new Date(D.success*1000).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):null
 $('#stamp').textContent=preview?'Demo · synthetic data':time?'Synced '+time:'Update time unavailable'
 let stale=D.newest&&Date.now()-date(D.newest)>36*3600000
 const failed=D.status&&D.status!=='OK'
 const overdue=D.success&&Date.now()-D.success*1000>3*3600000
 const issue=failed?(/reconnect|401|403/i.test(D.status)?'Reconnect Google Health in Sources. Saved readings are still available.':'Sync paused. Saved readings are still available.'):overdue?'No successful sync in the past three hours. Check Sources.':''
 $('#stamp').className=D.pending||stale||issue?'warn':''
 $('#alert').textContent=[issue,stale?'Readings are over 36 hours old.':'',D.pending?'History is incomplete · '+D.pending+' batches remaining.':''].filter(Boolean).join(' ')
}
function render(){
 const head=['Daily overview','Daily check-in','Training','Run routes','Training plan','Calendar','Sources'][tab]
 const current=selected===D.today
 updateStatus()
 $('nav').innerHTML=tabs.map((t,i)=>btn(icon(i)+t,'tab-'+i,i===tab?'active':'')).join('')
 $('#page').innerHTML=`<div class="between intro"><div><div class="eyebrow">${date(tab<4?selected:D.today).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</div><h1>${head}</h1></div>${tab<4?`<div class="actions">${!current?btn('Back to today','day-'+D.today):''}<input aria-label="View date" style="width:auto;margin:0" type="date" id="select" min="${D.rows[0].day}" max="${D.today}" value="${selected}"></div>`:''}</div>`+[today,checkin,training,routes,planning,()=>'<div class="grid">'+monthView(false)+'</div>',sources][tab]()
}
async function load(){
 D=sampleData()
 tab=Math.max(0,['today','check-in','training','routes','plan','calendar','sources'].indexOf(location.hash.slice(1)))
 selected=D.today
 month=selected.slice(0,7)
 render()
}
function save(k,v,refresh=true){
 D.prefs[k]=v
 if(refresh)render()
}
document.addEventListener('change',e=>{
 const t=e.target
 if(t.id==='select'&&D.rows.some(r=>r.day===t.value)){selected=t.value;render()}
 if(t.dataset.key&&t.reportValidity())save(t.dataset.key,t.value,tab!==1&&!$('dialog').open)
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]')
 if(!b)return
 const [act,...rest]=b.dataset.act.split('-'),v=rest.join('-')
 if(act==='tab'){tab=+v;location.hash=['today','check-in','training','routes','plan','calendar','sources'][tab];if(tab===4||tab===5)month=selected.slice(0,7);$('main').scrollTo(0,0)}
 if(act==='day')selected=v
 if(act==='period')period=+v
 if(act==='trend')trend=v
 if(act==='open'){if($('dialog').open)$('dialog').close();return detail(v)}
 if(act==='prev'||act==='next'){const d=date(month+'-01');d.setMonth(d.getMonth()+(act==='prev'?-1:1));month=iso(d).slice(0,7)}
 if(act==='avail'){let a=new Set(D.prefs.available||[]);a.has(+v)?a.delete(+v):a.add(+v);return save('available',[...a].sort())}
 let k=selected+'-'
 if(act==='water')return save(k+'water',String(Number(D.prefs[k+'water']||0)+1))
 if(act==='supp'||act==='add'){
 let a=D.prefs[k+'supp']||[]
 if(act==='add'){let name=$('#supp').value.trim();if(!name)return;a.push({name,done:false})}else a[+v].done=!a[+v].done
 return save(k+'supp',a)
 }
 render()
})
function pointer(e){
 hover=e.target.closest('article')
 const b=e.target.closest('.bar')
 if(b)b.closest('.chart').nextElementSibling.querySelector('.tip').textContent=b.dataset.tip
}
document.addEventListener('pointerover',pointer)
document.addEventListener('focusin',pointer)
document.addEventListener('keydown',e=>{
 if(e.target.matches('input,textarea,select'))return
 if(e.key==='Enter'&&e.target.matches('[role=button]'))e.target.click()
 if(e.key.toLowerCase()==='z'&&hover?.isConnected&&!$('dialog').open){$('#detail').replaceChildren(hover.cloneNode(true));$('dialog').showModal()}
})
$('#close').onclick=()=>$('dialog').close()
$('dialog').onclose=()=>{$('#detail').replaceChildren();render()}

window.addEventListener('hashchange',()=>{
 const next=['today','check-in','training','routes','plan','calendar','sources'].indexOf(location.hash.slice(1))
 if(next!==tab){tab=Math.max(0,next);render()}
})
load()
