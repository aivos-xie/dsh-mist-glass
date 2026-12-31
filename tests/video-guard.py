"""Guard brief dark-to-light cuts without resampling the palette or reading paused video."""
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np
from browser import ROOT, load, raster, contrast, ImageColor
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory(dir=ROOT/'checks') as folder, sync_playwright() as pw:
    clip=Path(folder)/'cut.webm'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=black:s=320x180:r=12:d=6',
                    '-f','lavfi','-i','color=white:s=320x180:r=12:d=6',
                    '-f','lavfi','-i','color=white:s=320x180:r=12:d=6,drawbox=x=0:y=0:w=80:h=180:color=black:t=fill',
                    '-f','lavfi','-i','color=0x90bee0:s=320x180:r=12:d=6,drawbox=x=0:y=0:w=160:h=180:color=black:t=fill',
                    '-filter_complex','[0:v][1:v][2:v][3:v]concat=n=4:v=1:a=0',
                    '-c:v','libvpx','-an',str(clip)],check=True)
    browser=pw.chromium.launch()
    p=browser.new_page(viewport=dict(width=960,height=600))
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    load(p)
    if '--colorful' in sys.argv:
        p.locator('[data-family=colorful]').evaluate('e=>e.click()')
    p.evaluate("""()=>{
      window.videoProbes=[]
      const draw=CanvasRenderingContext2D.prototype.drawImage
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
        if(image instanceof HTMLVideoElement && this.canvas.width<=32 && this.canvas.height<=20)
          videoProbes.push(performance.now())
        return draw.call(this,image,...args)
      }
    }""")
    def tap(selector):
        p.locator(selector).first.evaluate('b=>b.click()')
    def state():
        return p.evaluate("""()=>[document.body.style.getPropertyValue('--mist-type-primary'),
           document.querySelector('[data-mist-zone=reading]').style.getPropertyValue('--mg-map')]""")
    def no_reads():
        before=p.evaluate('videoProbes.length')
        p.wait_for_timeout(700)
        assert p.evaluate('videoProbes.length')==before
    def seek(t):
        p.locator('#mist-media video').evaluate('(v,t)=>v.currentTime=t',t)
    def check_contrast(sidebar=False):
        colors=p.evaluate("""()=>{
          const style=document.body.style
          const palette=['primary','secondary','caption','tertiary','dimmed','link']
            .map(role=>style.getPropertyValue('--mist-type-'+role))
          if(document.body.hasAttribute('data-mist-rainbow'))
            for(let i=0;i<8;i++)palette.push(style.getPropertyValue('--mg-rainbow-'+i))
          return palette
        }""")
        assert len(colors)==(14 if '--colorful' in sys.argv else 6)
        screen=raster(p.screenshot())
        area=screen[195:390:4,36:180:4] if sidebar else screen[180:390:4,310:840:4]
        ratios=contrast(area[:,:,None,:],np.array([ImageColor(c) for c in colors])/255)
        assert ratios.min()>=4.5,(colors,ratios.min())
        print('cut',colors[0],len(colors),'colours, minimum',round(ratios.min(),2))
    p.locator('#mg-files').set_input_files(clip)
    p.wait_for_function('videoProbes.length>=2')
    assert p.evaluate('videoProbes[1]-videoProbes[0] > 200')
    ink,base=state()
    assert p.evaluate('document.body.dataset.mistInk')=='light'
    seek(7)
    p.wait_for_function("document.body.dataset.mistProtection==='2'")
    guarded=state()
    assert guarded[0]==ink and guarded[1]!=base
    tap('#mg-pause')
    check_contrast()
    no_reads()
    tap('#mg-pause')
    seek(1)
    p.wait_for_function("!document.body.dataset.mistProtection")
    assert state()==[ink,base]
    p.emulate_media(contrast='more')
    p.wait_for_selector('body[data-mist-contrast]',state='attached')
    no_reads()
    p.emulate_media(contrast='no-preference')
    p.locator('#coverage').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
    no_reads()
    p.locator('#coverage').evaluate("e=>{e.value=95;e.dispatchEvent(new Event('input'))}")
    p.locator('#clarity').evaluate("e=>{e.value=100;e.dispatchEvent(new Event('input'))}")
    probes=p.evaluate('videoProbes.length')
    p.wait_for_function("n=>videoProbes.length>=n+2",arg=probes)
    seek(7)
    p.wait_for_function("document.body.dataset.mistProtection==='2'")
    assert state()[0]==ink and state()[1]!='none'
    check_contrast()
    seek(1)
    p.wait_for_function("!document.body.dataset.mistProtection")
    seek(7)
    p.wait_for_function("document.body.dataset.mistProtection==='2'")
    tap('#mg-pause')
    tap('#mg-sample')
    p.wait_for_function("document.body.dataset.mistInk==='dark'&&!document.body.dataset.mistProtection")
    dark=state()[0]
    tap('#mg-pause')
    # The body stays bright but the sidebar goes black. Correct its background
    # without disturbing the palette chosen for the rest of the window.
    seek(13)
    p.wait_for_function("document.body.dataset.mistProtection==='1'")
    assert state()[0]==dark
    check_contrast(sidebar=True)
    check_contrast()
    # A strong local drop needs protection on the left. The readable
    # blue half must not inherit the uniform white wash of a full cut.
    seek(19)
    p.wait_for_function("document.body.dataset.mistProtection==='2'")
    assert state()[0]==dark
    check_contrast(sidebar=True)
    right=raster(p.screenshot())[180:390:4,610:840:4]
    assert right[:,:,0].mean()<.61, right.mean(axis=(0,1))
    seek(7)
    p.wait_for_function("!document.body.dataset.mistProtection")
    seek(1)
    p.wait_for_function("document.body.dataset.mistProtection==='2'")
    assert state()[0]==dark
    check_contrast()
    tap('#wall .grid:not(#mg-collection) .tile')
    p.wait_for_function("!document.querySelector('#mist-media')&&!document.body.dataset.mistProtection")
    no_reads()
    tap('#mg-local button')
    p.wait_for_function("document.querySelector('#mist-media video')?.currentTime>1")
    p.evaluate('cleanup()')
    no_reads()
    assert not p.locator('#mist-media,body[data-mist-protection]').count()
    assert not errors,errors
    browser.close()
    print('OK video guard, stable ink, recovery, pause, contrast, full clarity, switch and disposal')
