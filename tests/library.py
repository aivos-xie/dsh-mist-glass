"""Exercise local import, reload, sandbox, playback and cleanup without Steam."""
from browser import ROOT,load
from playwright.sync_api import sync_playwright
import subprocess,json,tempfile
from pathlib import Path

with tempfile.TemporaryDirectory(dir=ROOT/'checks') as folder,sync_playwright() as pw:
    d=Path(folder)
    video=d/'loop.webm'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=15','-t','2','-c:v','libvpx','-an',str(video)],check=True)
    b=pw.chromium.launch()
    p=b.new_page()
    errors=[]
    p.on('pageerror',lambda ex:errors.append(str(ex)))
    p.set_default_timeout(6000)
    load(p)
    def tap(selector):
        p.locator(selector).first.evaluate('e=>e.click()')
    def playing():
        p.wait_for_function("document.querySelector('#mist-media video')?.currentTime>0.1")
        assert p.locator('#mist-media video').evaluate("e=>e.muted&&e.loop")
    p.locator('#mg-files').set_input_files(video)
    playing()
    tap('#mg-pause')
    assert p.locator('#mist-media video').evaluate('e=>e.paused')
    tap('#mg-pause')
    load(p)
    playing()
    tap('#wall .grid:not(#mg-collection) .tile')
    assert not p.locator('#mist-media').count()
    tap('#mg-local button')
    playing()
    project=d/'fixture'
    project.mkdir()
    (project/'project.json').write_text(json.dumps({'type':'Web','file':'index.html','title':'Test web','general':{'properties':{'size':{'value':12}}}}))
    (project/'index.html').write_text('<link rel="stylesheet" href="theme.css"><body><script src="logic.js"></script></body>')
    (project/'theme.css').write_text('body{background:rgb(22, 34, 58)}')
    (project/'logic.js').write_text("""
    try{parent.document.body.id='escaped'}catch{document.body.id='sandboxed'}
    window.wallpaperPropertyListener={applyUserProperties:p=>document.body.dataset.size=p.size.value}
    setInterval(()=>document.body.textContent=String(performance.now()),40)
    """)
    p.locator('#mg-directory').set_input_files(project)
    def live():
        x=p.frame_locator('#mist-media iframe').locator('body#sandboxed[data-size="12"]')
        x.wait_for()
        assert x.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(22, 34, 58)'
        a=x.inner_text()
        p.wait_for_timeout(120)
        assert x.inner_text()!=a
    live()
    tap('#mg-pause')
    assert not p.locator('#mist-media iframe').count()
    tap('#mg-pause')
    live()
    load(p)
    live()
    (project/'project.json').write_text('{"type":"video","file":"bad.mp4"}')
    p.locator('#mg-directory').set_input_files(project)
    p.wait_for_function("document.querySelector('#mg-note').textContent.includes('缺失')")
    live()
    tap('#mg-clear')
    p.wait_for_function("!document.querySelector('#mist-media')")
    p.locator('#mg-files').set_input_files(ROOT/'wall/sea.webp')
    p.wait_for_function("document.querySelector('#wall .tile:nth-child(9)').getAttribute('aria-pressed')==='true'")
    tap('#remove')
    p.wait_for_function("document.querySelector('#remove').hidden")
    p.evaluate('window.cleanup()')
    assert not p.locator('#mist-panel,#mist-media').count()
    assert not errors,errors
    b.close()
    print('OK video, pause, resume, persistence, WE folder, JS, CSS, sandbox, invalid entry, image, cleanup')
