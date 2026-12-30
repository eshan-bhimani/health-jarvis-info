"""Render only the synthetic site in Chrome. No account or live endpoint required."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from threading import Thread
from functools import partial
import subprocess

probe = """
const assertLayout = (ok,why) => { if (!ok) throw new Error(why) }
try {
  const width = document.documentElement.clientWidth
  const fits = () => assertLayout(document.documentElement.scrollWidth <= width+1, 'Page overflow')
  fits()
  if (document.querySelector('#page')) {
    let buttons = document.querySelectorAll('nav button')
    assertLayout(buttons.length===7,'App did not load')
    for (let i=0;i<7;i++) {
      document.querySelectorAll('nav button')[i].click()
      const title = document.querySelector('#page h1').textContent
      assertLayout(document.querySelector('nav button.active').dataset.act==='tab-'+i, title+' navigation')
      assertLayout(document.querySelector('main').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top+1, title+' dock')
      const cards = [...document.querySelectorAll('#page article')].map(el=>el.getBoundingClientRect())
      assertLayout(cards.length,title+' missing content')
      for (const [index,box] of cards.entries()) {
        assertLayout(box.left>=-1 && box.right<=width+1, title+' clipped card')
        for(const b of cards.slice(index+1)) {
          assertLayout(Math.min(b.right,box.right)-Math.max(b.left,box.left)<1 ||
            Math.min(b.bottom,box.bottom)-Math.max(b.top,box.top)<1,title+' overlap')
        }
      }
      fits()
    }
    document.querySelector('nav button').click()
  } else {
    const preview = document.querySelector('.visual img')
    assertLayout(preview.naturalWidth>0 && document.querySelector('.primary').href.endsWith('/demo.html'),'Landing page')
  }
  document.body.dataset.result='pass'
} catch (error) {document.body.dataset.result=error.message}
"""
output=Path('screenshots')
output.mkdir(exist_ok=True)
with TemporaryDirectory() as temp:
    root=Path(temp)
    copytree('assets', root/'assets')
    (root/'probe.js').write_text("window.addEventListener('load',()=>{"+probe+"})")
    for page in ('index','demo'):
        html=Path(page+'.html').read_text()
        (root/(page+'.html')).write_text(html.replace('</body>','<script src="probe.js"></script></body>'))
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=temp))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        for width,height in [(390,844),(1440,1000)]:
            for page in ('index','demo'):
                with TemporaryDirectory() as profile:
                    command=['google-chrome','--headless','--disable-gpu','--no-first-run',
                             '--user-data-dir='+profile, f'--window-size={width},{height}',
                             '--dump-dom','--virtual-time-budget=2000',
                             f'--screenshot={output.resolve()}/{page}-{width}.png',
                             f'http://127.0.0.1:{server.server_port}/{page}.html']
                    dom=subprocess.check_output(command,text=True,timeout=25)
                    body=dom.split('<body',1)[-1].split('>',1)[0]
                    print(page,width,body,flush=True)
                    if 'data-result="pass"' not in body:
                        raise RuntimeError('Check failed '+body)
    finally:
        server.shutdown()
        server.server_close()
