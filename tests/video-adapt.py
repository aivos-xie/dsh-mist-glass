"""Exercise sustained video brightness changes, short cuts and wallpaper locks."""
from pathlib import Path
import subprocess
import tempfile
from playwright.sync_api import sync_playwright
from browser import ROOT, load


with tempfile.TemporaryDirectory(dir=ROOT/'checks') as folder, sync_playwright() as pw:
    clip = Path(folder)/'exposure.webm'
    subprocess.run(['ffmpeg', '-loglevel', 'error',
                    '-f', 'lavfi', '-i', 'color=white:s=320x180:r=12:d=16',
                    '-f', 'lavfi', '-i', 'color=0x071429:s=320x180:r=12:d=16',
                    '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0',
                    '-c:v', 'libvpx', '-an', str(clip)], check=True)
    browser = pw.chromium.launch()
    p = browser.new_page(viewport=dict(width=960, height=600), reduced_motion='reduce')
    p.set_default_timeout(7000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    load(p)

    def tap(selector):
        p.locator(selector).first.evaluate('b=>b.click()')

    def seek(time):
        p.locator('#mist-media video').evaluate('''(video,time)=>new Promise(done=>{
            video.addEventListener('seeked',done,{once:true})
            video.currentTime=time
        })''', time)

    def ink():
        return p.evaluate('document.body.dataset.mistInk')

    p.locator('#clarity').evaluate("""e=>{
        e.value=100
        for(const type of ['input','change'])e.dispatchEvent(new Event(type))
    }""")
    # Count 320px representative frames separately from the small guard probes.
    p.evaluate("""()=>{
        window.stills=0
        const draw=CanvasRenderingContext2D.prototype.drawImage
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
            if(image instanceof HTMLVideoElement && this.canvas.width===320)stills++
            return draw.call(this,image,...args)
        }
    }""")
    p.locator('#mg-files').set_input_files(clip)
    p.wait_for_function("stills===2 && document.body.dataset.mistInk==='dark'")
    seek(17)
    p.wait_for_timeout(1650)
    assert ink() == 'dark' and p.evaluate('stills') == 2
    tap('#mg-pause')
    p.wait_for_timeout(1800)
    tap('#mg-pause')
    p.wait_for_timeout(1600)
    assert ink() == 'dark' and p.evaluate('stills') == 2
    p.wait_for_function("document.body.dataset.mistInk==='light'")
    assert p.evaluate('stills') == 3
    assert p.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2')).ink") == 'auto'

    # Scoped ink locks take precedence over the global automatic preference.
    tap('#mg-scope')
    tap('[data-ink=light]')
    seek(1)
    p.wait_for_timeout(3800)
    assert ink() == 'light' and p.evaluate('stills') == 3
    tap('[data-ink=auto]')
    p.wait_for_function("document.body.dataset.mistInk==='dark'")
    p.wait_for_timeout(650)
    assert p.evaluate('stills') == 4
    tap('#mg-pause')
    seek(17)
    tap('#mg-sample')
    p.wait_for_function("document.body.dataset.mistInk==='light'")
    assert p.evaluate('stills') == 5
    p.evaluate('cleanup()')
    assert not errors, errors
    browser.close()
    print('OK sustained video adaptation, pause reset, scoped lock, automatic recovery and manual sampling')
