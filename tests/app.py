from pathlib import Path
from PIL import Image
import io, base64, json
p.set_default_timeout(4500)
def click(sel):
    p.locator(sel).first.evaluate('e=>e.click()')
def pause(ms=410):
    p.wait_for_timeout(ms)
def shot(name,ms=500):
    pause(ms)
    # A transient one-pixel paint request keeps the off-screen Electron surface live.
    p.evaluate("""()=>{const mark=document.createElement('div');mark.style.cssText='position:fixed;left:0;top:0;opacity:.01;width:1px;height:1px;background:#111;pointer-events:none;z-index:1';document.body.append(mark);mark.animate([{opacity:.01},{opacity:.02}],{duration:1100}).finished.then(()=>mark.remove())}""")
    raw=p.screenshot(timeout=9500)
    Path('checks/v3/'+name+'.png').write_bytes(raw)
    im=Image.open(io.BytesIO(raw))
    im.thumbnail((1280,850))
    im.save('checks/v3/'+name+'-view.png')
def tree(selector,depth=10,limit=140,full=False):
    print(p.locator(selector).first.evaluate("""(root,[depth,limit,full])=>{
      const out=[], short=(v)=>v==='rgba(0, 0, 0, 0)'||v==='none'?'':v.replaceAll(' ','').slice(0,65)
      function log(e,d){
        if(d>depth||out.length>=limit||e.closest('svg,style,script,template'))return
        const s=getComputedStyle(e),r=e.getBoundingClientRect()
        if(s.display==='none'||s.visibility==='hidden')return
        let cls=e.className?.split?.(' ').map(c=>c.replace(/^_?[a-zA-Z0-9]{5,8}_/,'_')).join('.')||''
        const attrs=e.getAttributeNames().filter(a=>a.startsWith('data-')||['role','aria-current','aria-checked','aria-selected','aria-expanded','popover'].includes(a)).map(a=>a.replace('data-','')+(e.getAttribute(a)?'='+e.getAttribute(a).slice(0,33):'')).join(' ')
        const b=short(s.backgroundColor),f=short(s.backdropFilter)
        const show=full||b||f||attrs||e.tagName==='BUTTON'||e.tagName==='INPUT'||d<4
        if(show)out.push(' '.repeat(d)+e.localName+'.'+cls+' '+attrs+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+b+' '+f+' '+(s.color!==getComputedStyle(e.parentElement).color?short(s.color):'')+' '+[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.slice(0,18)).join(''))
        for(const c of e.children)log(c,d+1)
      }
      log(root,0)
      return out.join('\\n')
    }""",[depth,limit,full]))
def setting():
    if not p.locator('[data-shortcut-modal=settings]').count():
        click('[data-slot="settings.launcher"] button')
        p.get_by_text('设置',exact=True).last.evaluate('e=>e.click()')
    p.get_by_text('通用设置',exact=True).last.evaluate('e=>e.click()')
    pause(250)
def session(index=0):
    prefix=['e103','a537','a9b1'][index]
    sel='[data-row-key^="session:session-'+prefix+'"]'
    if not p.locator(sel).count():
        click('[data-row-key="workspace:"]')
    click(sel)
    p.wait_for_selector('[data-phase="active"]',state='attached')
    pause()
def wall(idx=0):
    if not p.locator('#mist-panel[open]').count():
        click('#mist-open')
    click('#mist-panel [data-tab=wall]')
    p.locator('#mist-panel .tile').nth(idx).evaluate('e=>e.click()')
    click('#mist-panel #close')
    pause()

def reload_theme():
    p.reload(wait_until='domcontentloaded',timeout=16000)
    p.wait_for_selector('#mist-styles',state='attached',timeout=14000)
    p.wait_for_selector('[data-mist-zone="sidebar"]',state='attached',timeout=10000)
    pause(600)
def patch_theme():
    css='\n'.join(Path('src/'+f+'.css').read_text(encoding='utf8') for f in ('liquid-glass','theme','conversation','settings','effort','panel','motion'))
    p.locator('#mist-styles').evaluate('(e,css)=>e.textContent=css',css)
    pause(170)
def press(target,ratio=.5):
    if isinstance(target,str): target=p.locator(target).first
    r=target.evaluate("e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}")
    assert r[2]>0 and r[3]>0 and r[1]>-r[3] and r[1]<p.evaluate('innerHeight'),r
    p.mouse.click(r[0]+r[2]*ratio,r[1]+r[3]/2)
    pause(120)
def swipe(target,distance):
    if isinstance(target,str): target=p.locator(target).first
    x,y=target.evaluate("e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
    p.mouse.move(x,y); p.mouse.down()
    try:
        for dx in (distance if isinstance(distance,list) else [distance]):
            p.mouse.move(x+dx,y,steps=4)
        print('drag',target.get_attribute('data-mist-aim'),target.get_attribute('data-mist-sliding'))
    finally:
        p.mouse.up()
    pause(170)
def dismiss():
    for _ in range(4):
        if not p.locator('[data-shortcut-modal],#mist-menu,#mist-panel[open],[data-menu-material]').count():break
        p.keyboard.press('Escape');pause(250)
def sample_guard():
    assert p.url.startswith('dsh-app://app/')
    assert p.locator('[data-row-key^="session:session-e103382a-4710-5a46-88cc-3943a5aee210"]').count() or p.locator('[data-row-key="workspace:0ac87f6b-d56e-4ec4-8e5c-ab4c9a33fe76"]').count(), 'Requires the isolated test workspace'
