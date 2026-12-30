"""Exercise local import, reload, sandbox, playback and cleanup without Steam."""
from browser import ROOT,load
from playwright.sync_api import sync_playwright
import subprocess,json,tempfile
from pathlib import Path
from PIL import Image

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
    (project/'index.html').write_text('<link rel="stylesheet" href="css/theme.css"><body><script src="logic.js"></script></body>')
    (project/'css').mkdir()
    (project/'img').mkdir()
    (project/'data.json').write_text('{"label":"ok"}')
    Image.new('RGB',(10,12),'#102338').save(project/'img'/'Test Image.png')
    (project/'css'/'theme.css').write_text('body{background:rgb(22, 34, 58) url("../img/Test%20Image.png")}')
    (project/'logic.js').write_text("""
    try{parent.document.body.id='escaped'}catch{document.body.id='sandboxed'}
    if(innerWidth<=0||innerHeight<=0) throw Error('zero-sized Web canvas')
    addEventListener('mousemove',e=>document.body.dataset.pointer=[e.clientX,e.clientY,e.buttons].join(','))
    const el=new Image()
    el.onload=()=>document.body.dataset.width=el.naturalWidth
    el.src='img/test%20image.png'
    fetch('data.json').then(r=>r.json()).then(d=>document.body.dataset.file=d.label)
    const req=new XMLHttpRequest()
    req.open('GET','./data.json')
    req.onload=()=>document.body.dataset.xhr=JSON.parse(req.responseText).label
    req.send()
    window.wallpaperPropertyListener={applyUserProperties:p=>document.body.dataset.size=p.size.value}
    setInterval(()=>document.body.textContent=String(performance.now()),40)
    """)
    p.locator('#mg-directory').set_input_files(project)
    def live():
        x=p.frame_locator('#mist-media iframe').locator('body#sandboxed[data-size="12"][data-file="ok"][data-xhr="ok"][data-width="10"]')
        x.wait_for()
        assert x.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(22, 34, 58)'
        assert x.evaluate("e=>getComputedStyle(e).backgroundImage").startswith('url("blob:')
        assert p.locator('#mist-media iframe').get_attribute('sandbox')=='allow-scripts'
        a=x.inner_text()
        p.wait_for_timeout(120)
        assert x.inner_text()!=a
    live()
    frame_body=p.frame_locator('#mist-media iframe').locator('body')
    p.mouse.move(550,317)
    p.wait_for_timeout(100)
    assert not frame_body.get_attribute('data-pointer')
    tap('#followPointer')
    p.mouse.move(510,301)
    p.wait_for_timeout(100)
    assert frame_body.get_attribute('data-pointer')=='510,301,0'
    tap('#followPointer')
    p.mouse.move(180,130)
    p.wait_for_timeout(100)
    assert frame_body.get_attribute('data-pointer')=='510,301,0'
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
    p.locator('#mg-files').set_input_files(ROOT/'深海.png')
    p.wait_for_function("document.querySelector('#wall .tile:nth-child(9)').getAttribute('aria-pressed')==='true'")
    tap('#remove')
    p.wait_for_function("document.querySelector('#remove').hidden")
    p.evaluate('window.cleanup()')
    assert not p.locator('#mist-panel,#mist-media').count()
    assert not errors,errors
    b.close()
    print('OK video, pause, resume, persistence, WE folder, JS, CSS, fetch, XHR, images, opt-in pointer, sandbox, invalid entry and cleanup')
