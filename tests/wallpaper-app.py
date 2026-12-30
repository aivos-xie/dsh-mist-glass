"""Acceptance run on the seeded, isolated desktop profile, developer port 49764.

Requires the test sessions from tests/seed.py. Resets the fixture preferences
and replaces its saved project. No screenshots or project assets are retained.
"""
from pathlib import Path
import base64
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout
from PIL import ImageChops, ImageStat
import argparse
import time
import traceback
from collections import Counter

ROOT = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--only',type=int,nargs='+',help='Zero-based catalogue indexes to recheck in a separate report')
parser.add_argument('--scene-readback',action='store_true',help='Get Scene frames from the renderer instead of Electron window capture')
parser.add_argument('--media-readback',action='store_true',help='Read video and Scene frames directly. Capture Web wallpapers from the window.')
parser.add_argument('--colorful',action='store_true',help='Keep the wallpaper-driven colourful text option selected across projects')
parser.add_argument('--port',type=int,default=49764,help='Local debugging port for the isolated test profile')
parser.add_argument('--output',type=Path,default=ROOT/'checks'/'v35',help='Directory for the verification report')
args=parser.parse_args()
out = args.output
out.mkdir(exist_ok=True, parents=True)
report=out/('wallpapers-retest.json' if args.only or args.scene_readback else 'wallpapers.json')
pw = sync_playwright().start()
browser = pw.chromium.connect_over_cdp(f'http://127.0.0.1:{args.port}', timeout=6000)
p = next(q for q in browser.contexts[0].pages if q.url.startswith('dsh-app://app/') and q.locator('[data-slot=root]').count())
exec((ROOT/'tests'/'app.py').read_text(encoding='utf8'))
sample_guard()
dismiss()
session(0)
click('#reset')
if args.colorful:
    click('[data-family=colorful]')
if p.locator('#mg-local button').count():
    click('#mg-clear')
    p.wait_for_function("!document.querySelector('#mg-local button')")
if p.locator('#mg-browser').evaluate('e=>e.hidden'):
    click('#mg-library')
else:
    click('#mg-refresh')
p.wait_for_function("!document.querySelector('#mg-refresh').disabled", polling=100, timeout=21000)
click('[data-filter=all]')
def query(s):
    p.locator('#mg-search').evaluate("(e,s)=>{e.value=s;e.dispatchEvent(new Event('input'))}",s)
query('')
tiles = p.locator('#mg-collection button')
entries = tiles.evaluate_all("es=>es.map(e=>({kind:e.dataset.kind,id:e.dataset.media,title:e.title}))")
assert entries, 'Requires a local WE library'
query('  '+entries[0]['title'].upper()+'  ')
assert tiles.count() and tiles.first.get_attribute('title')==entries[0]['title']
query('')
for kind, count in Counter(item['kind'] for item in entries).items():
    click('[data-filter='+kind+']')
    assert tiles.count()==count
click('[data-filter=all]')
# Hide the UI without changing the bounds or timebase of the wallpaper.
mask = None if args.scene_readback else p.add_style_tag(content="""
body #mist-media ~ *,body > :not([data-slot=root]):not(:has(#mist-media)){opacity:0!important;transition:none!important}
body #mist-media {opacity:1!important}
""")
logs, errors, rows = [], [], []
p.on('pageerror',lambda e:errors.append(str(e)[:150]))
p.on('console',lambda m:logs.append(m.text[:155]) if m.type in ('error','warning') else None)
p.on('response',lambda r:logs.append(str(r.status)+' '+r.url.split('/')[-1][:70]) if r.status>=400 and not r.url.startswith('data:') else None)
def image():
    if args.media_readback and item['kind']=='video':
        uri=p.locator('#mist-media video').evaluate("""v=>{
          const c=document.createElement('canvas')
          c.width=320;c.height=Math.round(320*v.videoHeight/v.videoWidth)
          c.getContext('2d').drawImage(v,0,0,c.width,c.height)
          return c.toDataURL()
        }""")
        return Image.open(io.BytesIO(base64.b64decode(uri.split(',')[1]))).convert('RGB')
    if args.scene_readback or args.media_readback and item['kind']=='scene':
        assert item['kind']=='scene'
        uri=p.evaluate("""()=>new Promise((resolve,reject)=>{
          const target=document.querySelector('#mist-media iframe').contentWindow
          const timeout=setTimeout(()=>finish(null),9000)
          function finish(img){
            removeEventListener('message',receive)
            clearTimeout(timeout)
            if(img)resolve(img)
            else reject(new Error('No renderer sample'))
          }
          function receive(e){
            if(e.source!==target||e.origin!=='null')return
            if(e.data?.mistScene==='sample')finish(e.data.image)
            else if(e.data?.mistScene==='unreadable')finish(null)
          }
          addEventListener('message',receive)
          target.postMessage({mistControl:'sample'},'*')
        })""")
        return Image.open(io.BytesIO(base64.b64decode(uri.split(',')[1]))).convert('RGB')
    try:
        raw=p.screenshot(timeout=10000)
    except PlaywrightTimeout:
        # A hidden Electron window can miss a capture while the compositor
        # is busy. Request another paint and exclude the test mark itself.
        print('Retrying off-screen capture',flush=True)
        mark=p.locator('#mist-media').evaluate_handle("""e=>e.animate(
          [{opacity:1},{opacity:.99999}],{duration:2200})""")
        try:
            raw=p.screenshot(timeout=16000)
        finally:
            mark.evaluate('e=>e.cancel()')
    return Image.open(io.BytesIO(raw)).convert('RGB')
def delta(a,b):
    diff=ImageStat.Stat(ImageChops.difference(a,b))
    return round(sum(diff.mean)/3,5)
def ready():
    p.wait_for_function("['ready','fallback'].includes(document.querySelector('#mist-media')?.dataset.state)",polling=100,timeout=60000)
    return p.locator('#mist-media').get_attribute('data-state')=='ready'
def palette():
    return p.evaluate("()=>[document.body.dataset.mistFamily,getComputedStyle(document.body).getPropertyValue('--mist-type-primary')]")
def measure(el):
    logs.clear()
    errors.clear()
    start=time.monotonic()
    el.evaluate('e=>e.click()')
    if not ready():
        return {'state':'fallback','note':p.locator('#mg-note').text_content()}
    ms=round((time.monotonic()-start)*1000)
    pause(1550 if item['kind']=='web' else 1120)
    state={'state':'ready','ms':ms,'note':p.locator('#mg-note').text_content()}
    if item['kind']=='video':
        assert p.locator('#mist-media video').evaluate("v=>v.muted && v.loop && !v.paused && v.videoWidth>0")
    else:
        assert p.locator('#mist-media iframe').get_attribute('sandbox')=='allow-scripts'
        if item['kind']=='scene':
            assert p.frames[-1].evaluate('Array.from(document.querySelectorAll("canvas")).some(c=>c.width>1&&c.height>1)')
        if 'perfect wallpaper' in item['title'].lower():
            state['verified']=p.frames[-1].evaluate('()=>window.verificationResult')
        if 'customizable module visualizer' in item['title'].lower():
            assert p.frames[-1].evaluate("()=>document.querySelector('#main-canvas')?.width>0")
    before=palette()
    if args.colorful:
        assert p.locator('[data-family=colorful]').get_attribute('aria-pressed')=='true'
    first=image()
    pause(820)
    second=image()
    state.update(diff=delta(first,second),mean=[round(x,1) for x in ImageStat.Stat(second).mean])
    if state['diff']<.003:
        pause(1900)
        state['lateDiff']=delta(second,image())
    if item['kind']=='web' and max(state['diff'],state.get('lateDiff',0))<.02:
        click('#followPointer')
        p.mouse.move(150,135,steps=6)
        p.mouse.move(970,590,steps=15)
        pause(180)
        state['pointerDiff']=delta(second,image())
        click('#followPointer')
    state['colours']=palette()
    assert state['colours']==before, (before,state)
    if item['kind'] not in checked:
        click('#mg-pause')
        pause(500)
        if item['kind']!='web':
            frame = p.locator('#mist-media > :first-child').element_handle()
            frozen=image()
            pause(620)
            state['pausedDiff']=delta(frozen,image())
            click('#mg-refresh')
            p.wait_for_function("!document.querySelector('#mg-refresh').disabled", polling=100, timeout=21000)
            assert frame.evaluate('e=>e.isConnected')
            assert palette()==before
        else:
            assert not p.locator('#mist-media iframe').count()
        assert p.locator('#mg-pause').text_content()=='继续'
        click('#mg-pause')
        assert ready()
        pause(920)
        fresh=image()
        pause(670)
        state['resumeDiff']=delta(fresh,image())
        assert palette()==before
        click('#mg-scope')
        click('[data-family=iris]')
        pause(180)
        assert palette()[0]=='iris'
        click('#mg-scope')
        pause(180)
        assert palette()==before
        checked.add(item['kind'])
    return state
checked=set()
try:
    for i,item in enumerate(entries):
        if item['kind']=='image' or (args.only and i not in args.only) or (args.scene_readback and item['kind']!='scene'):
            continue
        source='renderer' if args.scene_readback or args.media_readback and item['kind']=='scene' else 'video' if args.media_readback and item['kind']=='video' else 'window'
        row={'kind':item['kind'],'title':item['title'],'capture':source}
        try:
            row.update(measure(tiles.nth(i)))
        except Exception as e:
            traceback.print_exc()
            row.update(state='error',details=repr(e)[:250])
        row.update(errors=errors[:5],logs=list(dict.fromkeys(logs))[:6])
        rows.append(row)
        print(i,item['kind'],row['title'][:24],row['state'],row.get('note'),row.get('diff'),row.get('lateDiff'),row.get('pausedDiff'),row.get('resumeDiff'),row.get('verified'),len(errors),len(row['logs']),flush=True)
        report.write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding='utf8')
finally:
    if mask is not None:
        mask.evaluate('e=>e.remove()')
    click('#reset')
    pw.stop()
print('Ready',Counter(r['kind'] for r in rows if r['state']=='ready'),'Visible change',Counter(r['kind'] for r in rows if max(r.get(k,0) for k in ('diff','lateDiff','pointerDiff'))>.0001))
assert rows and (not args.only or len(rows)==len(set(args.only)))
assert all(r['state']=='ready' and not r['errors'] and r.get('verified',True) for r in rows)
assert all(r.get('pausedDiff',0)<.001 for r in rows)
assert all(max(r.get(k,0) for k in ('diff','lateDiff','pointerDiff'))>.0001 for r in rows)
