"""Measure actual painted foreground and gaps across alternating bright/dark stripes."""
from browser import ROOT, load,raster
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile, json, base64, subprocess
with sync_playwright() as pw, tempfile.TemporaryDirectory(dir=ROOT/'checks') as tmp:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1000,'height':680})
 p.set_default_timeout(4500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 load(p)
 p.evaluate("""()=>{
  const layer=document.createElement('div');layer.dataset.chatFlow=''
  layer.innerHTML='<div id="line" style="position:fixed;left:300px;top:222px;width:600px;height:66px;font: bold 24px/60px monospace;white-space:nowrap">████████████████████████</div>'
  document.querySelector('[data-phase=active]').append(layer)
  window.originalNode=document.querySelector('#line').firstChild
 }""")
 def pic(reverse=False):
  data=p.evaluate("""reverse=>{
   let c=document.createElement('canvas'),g=c.getContext('2d')
   c.width=1000;c.height=680
   g.fillStyle=reverse?'white':'black';g.fillRect(0,0,1000,680)
   g.fillStyle=reverse?'black':'white';g.fillRect(500,0,500,680)
   return c.toDataURL().split(',')[1]
  }""",reverse)
  p.locator('#mg-files').set_input_files(dict(name='tone.png',mimeType='image/png',buffer=base64.b64decode(data)))
  p.wait_for_timeout(480)
 def tone():
  return p.evaluate("""()=>[...CSS.highlights].slice(0,2).map(([k,h])=>[...h].filter(r=>r.startContainer===originalNode).map(r=>[r.startOffset,r.endOffset]))""")
 pic()
 print('static',tone())
 print(p.evaluate("originalNode.length"));assert tone()[0][0][0]==0 and tone()[1][-1][1]==24
 def check(reverse):
  img=raster(p.screenshot())
  left,right=img[250:256,328:430].mean(),img[250:256,560:745].mean()
  print('paint',left,right)
  assert (right-left if reverse else left-right)>.65
  assert p.evaluate("document.querySelector('#line').firstChild===originalNode")
 check(False)
 pic(True)
 check(True)
 p.evaluate("""()=>{const e=document.querySelector('#line');e.textContent='玻璃字色é👨‍👩‍👧‍👧透明';window.originalNode=e.firstChild}""")
 p.wait_for_timeout(200)
 assert p.evaluate("""()=>{const selection=getSelection(),range=document.createRange();range.selectNodeContents(document.querySelector('#line'));selection.removeAllRanges();selection.addRange(range);const same=selection.toString()===originalNode.data;selection.removeAllRanges();return same&&document.querySelector('#line').childNodes.length===1}""")
 p.evaluate("""()=>{const el=document.querySelector('#line');el.style.left='590px';document.dispatchEvent(new Event('scroll'))}""")
 p.wait_for_timeout(170)
 assert not tone()[1] and tone()[0]
 p.evaluate("""()=>{const el=document.querySelector('#line');el.style.left='300px';document.dispatchEvent(new Event('scroll'))}""")
 p.wait_for_timeout(170)
 assert not tone()[0] and tone()[1]
 # Force a real video luminance reversal without replacing the video element.
 d=Path(tmp);v=d/'swap.webm'
 subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=black:s=640x360:r=12:d=1','-f','lavfi','-i','color=white:s=640x360:r=12:d=1','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libvpx','-an',str(v)],check=True)
 p.locator('#mg-files').set_input_files(v)
 p.wait_for_selector('#mist-media video')
 def check_live():
  changes=[]
  for i in range(24):
   state=tone()
   value=bool(state[0])
   if not changes or changes[-1]!=value:changes.append(value)
   p.wait_for_timeout(105)
  print('changes',changes)
  assert len(changes)>=3
 check_live()
 # A clean canvas in the web sandbox alternates black/white.
 we=d/'project';we.mkdir()
 (we/'project.json').write_text(json.dumps(dict(type='web',file='index.html')))
 (we/'index.html').write_text('<canvas width="1000" height="680"></canvas><script>let i=0,g=document.querySelector("canvas").getContext("2d");setInterval(()=>{g.fillStyle=i++%2?"white":"black";g.fillRect(0,0,1000,680)},660)</script>')
 p.locator('#mg-directory').set_input_files(we)
 p.wait_for_selector('#mist-media iframe')
 check_live()
 p.evaluate("document.querySelector('[data-ink=dark]').click()")
 p.wait_for_timeout(280)
 assert not p.evaluate("CSS.highlights.has('mist-snow')")
 p.evaluate("cleanup()")
 assert not p.locator('[data-mist-icon],[data-mist-guard],#mist-media').count()
 assert not errors,errors
 print('OK foreground, video, Web, scroll, copy, manual override and cleanup')
 b.close()

