"""Verify one whole-page palette, actual glyph pixels, stable playback and explicit resampling."""
from browser import ROOT, contrast, load, raster, ImageColor
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64, json, subprocess, tempfile
import numpy as np

with sync_playwright() as pw, tempfile.TemporaryDirectory(dir=ROOT/'checks') as folder:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':1000,'height':680},reduced_motion='reduce')
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    load(p)
    def tap(selector):
        p.locator(selector).first.evaluate('e=>e.click()')
    def wait(ms=230):
        p.wait_for_timeout(ms)
    def state():
        return p.evaluate("""()=>{
          const b=document.body,s=getComputedStyle(b)
          const zones=[...new Set([...document.querySelectorAll('[data-mist-zone]')].map(el=>getComputedStyle(el).getPropertyValue('--mg-ink')))]
          if(zones.length!==1||zones[0]!==s.getPropertyValue('--mg-ink'))throw Error('Partial palette: '+zones)
          return [b.dataset.mistInk,b.dataset.mistFamily,zones[0],s.getPropertyValue('--mg-sub'),s.getPropertyValue('--mg-quiet')]
        }""")
    def picture(a,c=None):
        data=p.evaluate("""([a,c])=>{
          const el=document.createElement('canvas'),g=el.getContext('2d')
          el.width=1000;el.height=680
          g.fillStyle=a;g.fillRect(0,0,500,680)
          g.fillStyle=c;g.fillRect(500,0,500,680)
          return el.toDataURL().split(',')[1]
        }""",[a,c or a])
        p.locator('#mg-files').set_input_files(dict(name='tone.png',mimeType='image/png',buffer=base64.b64decode(data)))
        p.wait_for_function("!document.querySelector('#remove').disabled&&!document.querySelector('#remove').hidden")
        wait()
    p.evaluate("""()=>{
      const feed=document.createElement('div');feed.dataset.chatFlow=''
      feed.innerHTML='<div id="line" style="position:fixed;left:300px;top:222px;width:600px;height:66px;font:bold 24px/60px monospace;white-space:nowrap">████████████████████████████████████</div>'
      document.querySelector('[data-phase=active]').append(feed)
      window.originalNode=document.querySelector('#line').firstChild
      CSS.highlights.set('native-editor',new Highlight())
    }""")
    for a,c in [('black','white'),('white','black')]:
        picture(a,c)
        rgb=np.array(ImageColor(state()[2]))/255
        pixels=raster(p.screenshot())
        # The fill of the same line is identical on both sides of the boundary.
        for lo,hi in [(330,448),(560,746)]:
            glyph=pixels[249:255,lo:hi,:]
            assert np.max(abs(np.median(glyph,axis=(0,1))-rgb))<.035,(state(),glyph.mean(axis=(0,1)))
        under=pixels[226:230,320:460].mean(axis=(0,1))
        over=pixels[226:230,540:736].mean(axis=(0,1))
        assert (under-over if a=='white' else over-under).mean()>.2,(under,over)
        assert min(contrast(under,rgb),contrast(over,rgb))>=4.5,(under,over,rgb)
        assert p.evaluate("""()=>originalNode===document.querySelector('#line').firstChild&&
          getComputedStyle(originalNode.parentNode).backgroundColor==='rgba(0, 0, 0, 0)'&&
          CSS.highlights.size===1&&CSS.highlights.has('native-editor')""")
    print('OK identical glyph fill and transparent gaps across both polarities')
    picture('#00204a')
    assert state()[:2]==['light','sky'],state()
    assert len(set(state()[2:]))==3
    picture('#f9c1d9')
    assert state()[:2]==['dark','rose'],state()
    old=state()
    p.evaluate("""()=>{
      const e=document.querySelector('#line')
      e.textContent='玻璃字色é👨‍👩‍👧‍👧透明'
      const s=getSelection(),r=document.createRange();r.selectNodeContents(e);s.removeAllRanges();s.addRange(r)
      if(s.toString()!==e.textContent||e.childNodes.length!==1)throw Error('text selection')
      s.removeAllRanges();e.style.left='560px';document.dispatchEvent(new Event('scroll'))
    }""")
    p.set_viewport_size(dict(width=700,height=600))
    wait()
    assert state()==old
    p.set_viewport_size(dict(width=1000,height=680))
    tap('[data-family=jade]')
    picture('black')
    assert state()[:2]==['light','jade']
    picture('white')
    assert state()[:2]==['dark','jade']
    for ink,tone,shade in [('dark','darkTone','#431456'),('light','lightTone','#c2eefe')]:
        tap('[data-ink='+ink+']')
        p.locator('#'+tone).evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",shade)
        wait()
        assert state()[:3]==[ink,'custom',shade],state()
        picture('black' if ink=='dark' else 'white')
        assert state()[:3]==[ink,'custom',shade],state()
    load(p)
    assert state()[:3]==['light','custom','#c2eefe']
    tap('[data-family=auto]');tap('[data-ink=auto]')
    print('OK auto hue, role hierarchy, scroll, selection, pin, custom pair and reload')
    paper='#wall .grid:not(#mg-collection) .tile'
    tap(paper);wait()
    sea=state()
    tap('#mg-scope');tap('[data-family=rose]');tap('[data-ink=light]');wait()
    assert state()[:3]==['light','rose','#ffc9e1']
    p.locator(paper).nth(2).evaluate("e=>e.click()")
    wait()
    assert p.locator('#mg-scope').get_attribute('aria-pressed')=='false'
    assert state()[:2]==['dark','sky']
    tap('#mg-scope');tap('[data-family=iris]');tap('[data-ink=dark]');wait()
    load(p)
    assert state()[:3]==['dark','iris','#462078']
    tap(paper);wait()
    assert state()[:3]==['light','rose','#ffc9e1']
    tap('#mg-scope');wait()
    assert state()==sea
    picture('white');tap('#mg-scope');tap('[data-family=iris]')
    picture('#00204a')
    assert p.locator('#mg-scope').get_attribute('aria-pressed')=='false'
    assert state()[:2]==['light','sky']
    print('OK per-wallpaper palettes isolated, removed, reloaded and reset on image replacement')
    # A video reverses luminance in-place. Foreground stays fixed unless the
    # user asks for a new sample. Capture a particular frame while paused.
    d=Path(folder);v=d/'swap.webm'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=black:s=640x360:r=12:d=1.5',
                    '-f','lavfi','-i','color=white:s=640x360:r=12:d=1.5','-filter_complex',
                    '[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libvpx','-an',str(v)],check=True)
    p.locator('#mg-files').set_input_files(v)
    p.wait_for_function("document.querySelector('#mist-media video')?.currentTime>.66")
    first=state()
    assert first[0]=='light',first
    for _ in range(2):
        p.wait_for_function("document.querySelector('#mist-media video').currentTime>1.85")
        assert state()==first
        p.wait_for_function("document.querySelector('#mist-media video').currentTime<1.15")
        assert state()==first
    tap('#mg-pause')
    p.locator('#mist-media video').evaluate("v=>new Promise(ok=>{v.onseeked=()=>ok();v.currentTime=2.1})")
    assert state()==first
    tap('#mg-sample');wait()
    assert state()[0]=='dark',state()
    tap('#mg-pause')
    wait(1300)
    assert state()[0]=='dark'
    tap('#mg-scope');tap('[data-family=gold]')
    # Web canvas, no poster, with an explicit toggle for deterministic tests.
    we=d/'project';we.mkdir()
    (we/'project.json').write_text(json.dumps(dict(type='web',file='index.html')))
    (we/'index.html').write_text("""<style>body{margin:0}canvas{width:100vw;height:100vh}</style>
    <canvas width=300 height=200></canvas><script>
    window.paint=c=>{const g=document.querySelector('canvas').getContext('2d');g.fillStyle=c;g.fillRect(0,0,300,200)}
    paint('#003255')</script>""")
    p.locator('#mg-directory').set_input_files(we)
    p.wait_for_function("document.querySelector('#mist-media[data-type=web]')?.dataset.state==='ready'")
    wait(940)
    first=state()
    assert p.locator('#mg-scope').get_attribute('aria-pressed')=='false'
    assert first[:2]==['light','sky'],first
    web=p.frames[-1]
    web.evaluate("paint('#ffe6b6')")
    wait(790)
    assert state()==first
    tap('#mg-sample');wait(420)
    assert state()[:2]==['dark','gold'],state()
    tap('#mg-pause');tap('#mg-pause');wait(920)
    assert state()[:2]==['dark','gold'],state()
    p.evaluate('cleanup()')
    assert not p.locator('[data-mist-family],[data-mist-ink],[data-mist-mixed],[data-mist-zone],#mist-media').count()
    assert not p.evaluate("[...document.body.style].some(k=>k.startsWith('--mist-type-'))")
    assert not errors,errors
    print('OK two video loops, seek, paused sampling, Web recolour, pause/resume and teardown')
    b.close()

