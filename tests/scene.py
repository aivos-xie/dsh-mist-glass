"""Exercise both WE scene formats, isolated properties and controls without Steam."""
import json
from pathlib import Path
import struct
import tempfile
from playwright.sync_api import sync_playwright
from browser import ROOT, load, raster

def pack(data):
    return struct.pack('<I',len(data))+data

script="""
export var scriptProperties=createScriptProperties().addSlider({name:'speed',value:0}).finish();
const quiet=engine.registerAudioBuffers(16);
export function update(v) {
    const green=WEColor.hsv2rgb(new Vec3(1/3,1,1));
    const a=green.y-green.x-green.z;
    const speed=WEMath.mix(0,scriptProperties.speed,MediaPlaybackEvent.PLAYBACK_PLAYING);
    return new Vec3(410+105*a*Math.sin(engine.runtime*speed),270+quiet.average[0],0);
}
"""
scene={
    "camera":{"center":"0 0 0","eye":"0 0 1","up":"0 1 0"},
    "general":{"clearcolor":"0.16 0.04 0.53","orthogonalprojection":{"width":820,"height":540}},
    "objects":[{"id":1,"name":"clock","origin":{"value":"410 270 0","script":script,
        "scriptproperties":{"speed":{"value":3}}},"size":"520 110","pointsize":48,"color":"1 0.8 0.36","text":"MIST 35"}]
}
raw=json.dumps(scene).encode()
pkg=pack(b'PKGV0024')+struct.pack('<I',1)+pack(b'scene.json')+struct.pack('<II',0,len(raw))+raw
(ROOT/'checks').mkdir(exist_ok=True)
with sync_playwright() as pw, tempfile.TemporaryDirectory(dir=ROOT/'checks') as tmp:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':820,'height':540})
    errors=[]
    p.on('console',lambda m:print(m.type,m.text[:150],flush=True) if m.type in ('warning','error') else None)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(7000)
    load(p)
    d=Path(tmp)
    def tap(selector):
        p.locator(selector).first.evaluate('e=>e.click()')
    def project(name,data=None):
        target=d/name
        target.mkdir()
        (target/'project.json').write_text(json.dumps({'title':name,'file':'scene.json','type':'scene'}))
        if data is None:
            (target/'scene.json').write_bytes(raw)
        else:
            (target/'scene.pkg').write_bytes(data)
        return target
    def choose(folder):
        p.locator('#mg-directory').set_input_files(folder)
        p.wait_for_function("title=>document.querySelector('#mg-local button')?.title===title",arg=folder.name)
    def ready(packed=False,scripts=True):
        p.wait_for_function("['ready','fallback'].includes(document.querySelector('#mist-media')?.dataset.state)",timeout=30000)
        p.wait_for_timeout(1060)
        text=p.locator('#mg-note').text_content()
        assert p.locator('#mist-media').get_attribute('data-state')=='ready',text
        assert ('场景包' if packed else '项目目录') in text and '不受支持' not in text,text
        assert ('脚本已关闭' in text) is (not scripts),text
        assert p.locator('#mist-media iframe').get_attribute('sandbox')=='allow-scripts'
        csp=p.frames[-1].locator('meta[http-equiv]').get_attribute('content')
        assert ("'unsafe-eval'" in csp) is scripts and "connect-src 'none'" in csp
        assert p.frames[-1].evaluate("()=>{try{return !parent.document.body}catch{return true}}")
    def movement(animated=True):
        first=raster(p.screenshot())
        maximum=0
        for delay in (368,411):
            p.wait_for_timeout(delay)
            maximum=max(maximum,float(abs(first-raster(p.screenshot())).mean()*255))
        print('Moving' if animated else 'Still',round(maximum,4),flush=True)
        assert maximum>.15 if animated else maximum<.001
    loose=project('directory')
    packed=project('package',pkg)
    broken=project('broken',b'not a scene')
    choose(loose)
    ready()
    movement()
    original=p.locator('#mist-media iframe').element_handle()
    tap('[data-fps="15"]')
    assert p.locator('[data-fps="15"]').get_attribute('aria-pressed')=='true'
    assert original.evaluate('e=>e.isConnected')
    tap('#mg-pause')
    p.wait_for_timeout(400)
    movement(False)
    tap('#mg-sample')
    p.wait_for_function('!document.querySelector("#mg-sample").disabled')
    assert '重新配色' in p.locator('#mg-note').text_content()
    print('Paused sample',p.locator('#mg-note').text_content(),flush=True)
    tap('#mg-pause')
    movement()
    tap('#sceneScripts')
    ready(scripts=False)
    assert not original.evaluate('e=>e.isConnected')
    movement(False)
    tap('#sceneScripts')
    ready()
    movement()
    choose(packed)
    ready(True)
    movement()
    load(p)
    ready(True)
    assert p.locator('[data-fps="15"]').get_attribute('aria-pressed')=='true'
    movement()
    choose(broken)
    p.wait_for_function('document.querySelector("#mist-media")?.dataset.state==="fallback"')
    assert not p.locator('#mg-retry').evaluate('e=>e.hidden')
    tap('#mg-retry')
    tap('#wall .grid:not(#mg-collection) .tile')
    p.wait_for_timeout(580)
    assert not p.locator('#mist-media').count()
    assert not p.locator('#mg-note').inner_text()
    choose(loose)
    ready()
    tap('#mg-clear')
    p.wait_for_function('!document.querySelector("#mist-media")')
    p.evaluate('window.cleanup()')
    assert not p.locator('#mist-panel,#mist-media').count()
    assert not errors,errors
    print('OK Scene directory, PKG, Worker, FPS, pause, reload, fallback, retry & cleanup')
    b.close()
