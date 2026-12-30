// Exercise the shipped UI with no browser persistence or network available.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict')
const read = p => fs.readFileSync(p,'utf8')
const nodes = {}, events = {}, location = {hash:''}
const document = {
  querySelector:key=>nodes[key]??={innerHTML:'',scrollTo(){},showModal(){this.open=true},close(){this.open=false}},
  addEventListener:(key,handler)=>events[key]=handler
}
const context=vm.createContext({location,document,window:{addEventListener(){}}})
const run=code=>vm.runInContext(code,context)
const click=act=>events.click({target:{closest:()=>({dataset:{act}})}})
const html=()=>nodes['#page'].innerHTML
async function check(){
  assert.match(read('demo.html'),/connect-src 'none'/)
  for(const path of ['assets/sample.js','assets/dashboard.js']){
    const code=read(path)
    assert.doesNotMatch(code,/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|\/api\//)
    run(code)
  }
  assert.equal(run('D.rows.length'),120)
  assert.match(nodes['#stamp'].textContent,/synthetic/)
  for(const [i,title] of ['Daily overview','Daily check-in','Training','Run routes','Training plan','Calendar','Sources'].entries()){
    await click('tab-'+i)
    assert(html().includes('<h1>'+title+'</h1>'))
    assert.doesNotMatch(html(),/undefined|NaN|Infinity|data-act="connect"/)
    if(i===3)assert.match(html(),/class="map"/)
  }
  await click('tab-0')
  await click('trend-rhr')
  await click('period-14')
  assert.equal(run('period'),14)
  assert.equal(run('trend'),'rhr')
  await click('tab-1')
  const water=()=>run("Number(D.prefs[selected+'-water'])")
  const before=water()
  await click('water')
  assert.equal(water(),before+1)
  run("save('custom'+selected,'<img src=x>')")
  await click('tab-5')
  assert.match(html(),/&lt;img src=x&gt;/)
  await click('open-2026-05-17')
  assert.match(nodes['#detail'].innerHTML,/Sunday long run/)
  await run('load()')
  assert.equal(water(),before)
  console.log('Passed seven views, trends, routes, check-in, escaping, workout detail and reset')
}
check().catch(e=>{console.error(e);process.exitCode=1})
