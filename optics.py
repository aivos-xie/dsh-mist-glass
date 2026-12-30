from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np,io
from pathlib import Path
with sync_playwright() as w:
 b=w.chromium.launch()
 p=b.new_page(viewport={'width':840,'height':580})
 p.set_content("""<style>body{background:repeating-linear-gradient(90deg,#000 0px 4px,#fff 4px 11px)}#test{margin:60px;width:500px;height:150px}</style><div id="test"><input></div>""")
 p.add_style_tag(path='src/liquid-glass.css')
 p.add_script_tag(path='src/liquid-glass.js')
 p.evaluate('window.gl=LiquidGlass.mount(document.querySelector("#test"),{blur:4,dispersion:0,refraction:.005});window.saved=gl.settings')
 def capture():
  p.wait_for_timeout(300)
  return np.array(Image.open(io.BytesIO(p.locator('#test').screenshot()))).astype(float)
 a=capture()
 p.evaluate('gl.update({refraction:15})')
 d=np.abs(a-capture())
 print('edge',d[50:100,5:13].mean(),'center',d[52:100,60:-60].mean())
 assert d[50:100,5:13].mean()>1 and d[52:100,60:-60].mean()<1
 p.evaluate('gl.update(saved);document.body.style.backgroundPosition="3px 0"')
 moved=capture()
 assert np.abs(moved-a).mean()>2
 p.evaluate("gl.update({refraction:15})")
 shifted=np.abs(moved-capture())
 assert shifted[50:100,5:13].mean()>1 and shifted[52:100,60:-60].mean()<1
 p.evaluate("gl.update(saved);gl.update({svg:false})")
 assert p.evaluate("gl.backend==='css' && getComputedStyle(document.querySelector('#test')).backdropFilter.includes('blur(')")
 p.evaluate("gl.update({svg:null})")
 assert p.evaluate("gl.backend==='svg'")
 p.evaluate('gl.update(saved);gl.destroy()')
 print('moving backdrop, CSS fallback and automatic SVG selection passed')
 p.set_content('<div data-slot="root"><div class="x_frame"><div data-composer-card style="height:100px"><input id="text"></div></div></div>')
 p.evaluate("window.__ModuleLoader__={load(m){m.factory().apply({effect(fn){window.cleanup=fn()}})}}")
 p.add_script_tag(path='pkg/lib/client.js')
 p.locator('#text').fill('glass')
 assert p.locator('#text').input_value()=='glass'
 for width in (355,840):
  p.set_viewport_size({'width':width,'height':640})
  p.locator('#mist-open').click()
  assert p.locator('#mist-panel').evaluate('e=>e.scrollWidth===e.clientWidth')
  p.keyboard.press('Escape')
 p.evaluate('cleanup()')
 assert not p.locator('#mist-panel,#mist-open,[data-lg-optics],body[data-mist]').count()
 print('focus, narrow, cleanup passed')
 b.close()

