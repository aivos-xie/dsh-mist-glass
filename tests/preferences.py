"""Exercise legacy, delayed, partial and unavailable browser preference stores."""
from browser import load
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':900,'height':650})
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    load(p)
    def tap(sel):
        p.locator(sel).first.evaluate('e=>e.click()')
    def cache():
        return p.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2'))")
    def replace_cache(v):
        p.evaluate("v=>localStorage.setItem('dsh.mist.v2',JSON.stringify(v))",v)
    def disk():
        return p.evaluate("""()=>new Promise((ok,fail)=>{
          const r=indexedDB.open('dsh-mist-wall')
          r.onsuccess=()=>{
            const conn=r.result,tx=conn.transaction('wall'),get=tx.objectStore('wall').get('dsh.mist.v2')
            tx.oncomplete=()=>{conn.close();ok(JSON.parse(get.result||'null'))}
            tx.onabort=fail
          };r.onerror=fail
        })""")
    def state():
        return p.evaluate("""()=>[document.body.dataset.mistFamily,
          document.body.dataset.mistInk,document.querySelector('#mg-scope').getAttribute('aria-pressed'),
          document.querySelector('#mist-panel .current').textContent]""")
    # An older version has no timestamp or family.
    legacy={'index':2,'blur':24,'fog':17,'ink':'light','sceneScripts':False}
    replace_cache(legacy)
    load(p)
    assert p.locator('#blur').input_value()=='24' and state()[1:] == ['light','false','晴川']
    assert not p.locator('#sceneScripts').is_checked()
    tap('#mg-scope');tap('[data-family=rose]');tap('[data-ink=dark]')
    current=cache()
    assert current==disk()
    replace_cache(legacy)
    load(p)
    assert state()==['rose','dark','true','晴川'],state()
    assert cache()==current
    # Prefer the immediate cache when the disk copy is older.
    newest={**current,'index':0,'savedAt':current['savedAt']+1,'family':'jade'}
    replace_cache(newest)
    load(p)
    assert state()==['jade','light','false','深海'],state()
    # Ignore malformed gallery IDs and colours when reading a stored record.
    replace_cache({**newest,'media':'unrecognised','family':'unrecognised','darkTone':'fake','followPointer':'true','sceneFps':900})
    load(p)
    assert p.locator('[data-family=auto]').get_attribute('aria-pressed')=='true'
    assert not p.locator('#followPointer').is_checked() and p.locator('#darkTone').input_value()=='#233370'
    assert not p.locator('#mist-media').count()
    assert p.locator('[data-fps="30"]').get_attribute('aria-pressed')=='true'
    # Dragging coalesces writes. A final change event must commit immediately.
    p.evaluate("""()=>{
      const el=document.querySelector('#clarity')
      for(let i=10;i<=82;i+=2){el.value=i;el.dispatchEvent(new Event('input'))}
      el.dispatchEvent(new Event('change'))
    }""")
    assert disk()['clarity']==82
    p.evaluate("()=>{Storage.prototype.setItem=()=>{throw Error('simulated storage error')}}")
    tap('[data-family=peach]')
    assert disk()['family']=='peach'
    load(p)
    assert state()[0]=='peach',state()
    tap('#reset')
    assert not disk()['wallColours']
    # An unavailable IndexedDB must not prevent the theme from rendering.
    p.add_init_script("Object.defineProperty(window,'indexedDB',{get(){throw Error('unavailable')}})")
    load(p)
    tap('[data-family=rose]');tap('[data-ink=light]')
    load(p)
    assert state()[:2]==['rose','light'],state()
    assert not errors,errors
    b.close()
    print('OK legacy prefs, newer transaction, newer cache, validation, drag flush, localStorage and IndexedDB fallback')
