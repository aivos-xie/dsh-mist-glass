"""A restarted loopback service must not strand the player or steal focus."""
import tempfile
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import ROOT,load

with tempfile.TemporaryDirectory(dir=ROOT/'checks') as folder,sync_playwright() as pw:
    clip=Path(folder)/'ok.webm'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=blue:s=320x180:r=12:d=3',
                    '-c:v','libvpx','-an',str(clip)],check=True)
    browser=pw.chromium.launch()
    p=browser.new_page()
    p.set_default_timeout(7000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    load(p)
    calls=[]
    pending=[]
    def inventory(route):
        calls.append(route)
        assert route.request.headers['x-mist-library']=='1'
        if len(calls)==4:
            pending.append(route)
            return
        route.fulfill(json=items('old' if len(calls)==1 else 'ok'))
    def items(first):
        return [dict(kind='video',id=str(i)*24,title=key,url='https://mist.invalid/'+key+'.webm')
                for i,key in enumerate((first,'unsupported','slow'))]
    def tap(selector):
        p.locator(selector).first.evaluate('el=>el.click()')
    def pick(i):
        p.locator('#mg-collection button').nth(i).evaluate('el=>el.click()')
    p.route('**/mist-glass/library',inventory)
    p.route('**/*.webm',lambda r:r.fulfill(path=clip,content_type='video/webm')
            if r.request.url.endswith('/ok.webm') else r.abort('connectionrefused'))
    tap('#mg-library')
    pick(0)
    p.wait_for_function("document.querySelector('#mist-media video')?.currentTime>.1")
    assert len(calls)==2
    pick(1)
    p.wait_for_function("document.querySelector('#mist-media').dataset.state==='fallback'&&!document.querySelector('#mg-refresh').disabled")
    p.wait_for_timeout(350)
    assert len(calls)==3 and p.locator('#mg-retry').evaluate('el=>!el.hidden')
    pick(2)
    p.wait_for_function("document.querySelector('#mg-refresh').disabled")
    for _ in range(20):
        if pending: break
        p.wait_for_timeout(50)
    assert len(pending)==1
    tap('#wall .grid:not(#mg-collection) .tile')
    pending.pop().fulfill(json=items('ok'))
    p.wait_for_function("!document.querySelector('#mg-refresh').disabled")
    assert not p.locator('#mist-media').count()
    assert p.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2')).media")=='' and not errors,errors
    p.evaluate('cleanup()')
    browser.close()
    print('OK service URL replacement, bounded retry, late refresh and selection ownership')
