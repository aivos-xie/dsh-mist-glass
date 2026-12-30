"""Test the built client in Chromium with controlled backdrops. No account required."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import io, json, re, sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
(ROOT/'checks/v3').mkdir(parents=True,exist_ok=True)
FIXTURE = """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
html,body {margin:0;font:14px/1.55 system-ui}
*{box-sizing:border-box}
[data-slot=root]>.x_frame{height:100vh;display:flex;padding-top:40px}
[data-slot=sidebar]{width:22%;height:100%}
[data-slot=sidebar]>.x_root{display:flex;flex-direction:column}
[data-slot=sidebar]>.x_root>div:last-child{margin-top:auto}
[data-slot="main.conversation"]{flex:1;height:100%;min-width:0}
[data-phase=active]{background:#fff;color:black}
[data-composer-card]{width:70%;height:94px;position:absolute;bottom:24px;left:15%;background:#fff}
[data-slot="conversation.header"]{display:block;height:70px}
[data-slot="conversation.header"] header{height:70px}
[data-conversation-tabs]{display:flex;width:max-content;margin:0 10px}
.x_navList{display:flex;flex-direction:column;width:140px;position:relative}
.x_panelList{display:grid}
.x_panelRow{background:none}
[data-windows-menu]{position:fixed;top:4px;left:46px;z-index:100}
[data-shortcut-modal=settings]{display:grid;grid-template-columns:160px auto;position:fixed;inset:10vh 13vw;overflow:hidden}
.x_card{height:95%;margin:10px;position:relative}
button{font:inherit;border:0;color:inherit}
#editor{display:block;width:100%;height:30px}
[data-message-bubble]{padding:10px;float:right;margin:25px}
</style><body>
<div data-slot="root"><div class="x_frame">
<div data-slot="sidebar"><div class="x_root">
<div data-slot="sidebar.session.action"><button>新会话</button></div>
<nav class="x_panelList"><button class="x_panelRow">插件</button><button class="x_panelRow">自动化</button></nav>
<div><div data-slot="settings.launcher"><button aria-haspopup="menu">设置</button></div></div>
</div></div>
<div data-slot="main.conversation"><div data-phase="active">
<div data-slot="conversation.header"><header><div data-conversation-tabs role=tablist><button role=tab aria-selected=true>对话</button><button role=tab aria-selected=false>轨迹</button></div></header></div>
<div data-composer-card><input id="editor" data-composer-input></div>
</div></div>
</div></div>
<div data-windows-menu></div>
<script>
window.nativeHits=0
const shadow=document.querySelector('[data-windows-menu]').attachShadow({mode:'open'})
shadow.innerHTML='<div role="menubar"><button role="menuitem">应用</button><button role="menuitem">编辑</button></div>'
for(const b of shadow.querySelectorAll('button')){
 b.addEventListener('pointerdown',e=>e.preventDefault())
 b.addEventListener('mousedown',e=>e.preventDefault())
 b.onclick=()=>nativeHits++
}
for(const b of document.querySelectorAll('[role=tab]'))b.onclick=()=>{for(const a of b.parentNode.children)a.setAttribute('aria-selected',String(a===b))}
window.__ModuleLoader__={load(m){m.factory().apply({effect(fn){window.cleanup=fn()}})}}
</script></body></html>"""
def raster(data):
    return np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype(float)/255
def luminance(x):
    return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4) @ np.array([.2126,.7152,.0722])
def contrast(bg,fg):
    a,b=luminance(bg),luminance(fg)
    return (np.maximum(a,b)+.05)/(np.minimum(a,b)+.05)
def load(p):
    p.route('https://mist.invalid/**',lambda r:r.fulfill(body=FIXTURE,content_type='text/html'))
    p.goto('https://mist.invalid/')
    p.add_script_tag(path=str(ROOT/'pkg/lib/client.js'))
    p.wait_for_selector('[data-mist-zone=reading]')
    p.wait_for_timeout(250)
def input_picture(p,name):
    p.keyboard.press('Alt+Shift+g')
    p.locator('[data-tab=wall]').click()
    # Controlled solid/split/gradient calibration patterns, generated in the test page.
    b64=p.evaluate("""mode=>{
      const c=document.createElement('canvas'),g=c.getContext('2d')
      c.width=1000;c.height=680
      g.fillStyle=mode==='white'?'white':mode==='gray'?'#777':mode==='black'?'#010204':'#080c14'
      g.fillRect(0,0,1000,680)
      if(mode==='split'){g.fillStyle='#fafdff';g.fillRect(222,0,778,680)}
      if(mode==='inverse'){g.fillStyle='#fafdff';g.fillRect(0,0,222,680)}
      if(mode==='stripe'){g.fillStyle='white';for(let i=0;i<6;i++)g.fillRect(100+i*155,0,55,680)}
      if(mode==='gradient'){const gr=g.createLinearGradient(300,0,970,0);gr.addColorStop(0,'#000');gr.addColorStop(1,'#fff');g.fillStyle=gr;g.fillRect(0,0,1000,680)}
      return c.toDataURL().split(',')[1]
    }""",name)
    import base64
    p.locator('#mist-image').set_input_files(dict(name=name+'.png',mimeType='image/png',buffer=base64.b64decode(b64)))
    p.wait_for_selector('#wall .tile:nth-child(9)[aria-pressed=true]')
    p.wait_for_timeout(170)
    p.keyboard.press('Escape')
    p.wait_for_timeout(160)
def get_colors(p):
    return p.evaluate("""()=>[...document.querySelectorAll('[data-mist-zone]')].filter(e=>['reading','sidebar','sheet'].includes(e.dataset.mistZone)).map(e=>{
      const r=e.getBoundingClientRect(),s=getComputedStyle(e)
      return {zone:e.dataset.mistZone,ink:e.dataset.mistInk,r:[r.left,r.top,r.right,r.bottom].map(Math.round),
      colors:[s.getPropertyValue('--mg-ink'),s.getPropertyValue('--mg-sub'),s.getPropertyValue('--mg-quiet'),s.getPropertyValue('--mg-link')]}
    })""")
def check_backdrop(p,name):
    screen=raster(p.screenshot())
    stats={}
    for area in get_colors(p):
        l,t,r,b=area['r']
        patch=screen[t+150:b-131,l+20:r-20]
        colors=[np.array(ImageColor(c.strip()))/255 for c in area['colors']]
        ratios=[round(float(np.percentile(contrast(patch[::3,::3],fg),.4)),2) for fg in colors]
        stats[area['zone']]=dict(ink=area['ink'],contrast=ratios)
    print(name,stats,flush=True)
    return stats
def ImageColor(s):
    assert s.startswith('#'),s
    return [int(s[i:i+2],16) for i in (1,3,5)]
def select_mode(p,mode):
    p.keyboard.press('Alt+Shift+g');p.locator('[data-tab=glass]').click()
    p.locator('[data-ink='+mode+']').click()
    p.keyboard.press('Escape');p.wait_for_timeout(200)
def drag(p,el,distances):
    r=el.bounding_box()
    x,y=r['x']+r['width']/2,r['y']+r['height']/2
    p.mouse.move(x,y);p.mouse.down()
    for d in distances:p.mouse.move(x+d,y,steps=4)
    p.mouse.up();p.wait_for_timeout(240)
def settings_and_effort(p):
    p.evaluate("""()=>{
      const modal=document.createElement('div');modal.dataset.shortcutModal='settings';
      modal.innerHTML='<nav><div class="x_navList"><button class="x_navCell _active" aria-current="true"><span class="x_navIcon">⚙</span><span class="x_navLabel">通用设置</span></button><button class="x_navCell"><span class="x_navIcon">◉</span><span class="x_navLabel">模型</span></button></div></nav><div class="x_options"><div class="native-settings-page">原生设置仍可用</div></div>';
      modal.style.cssText='position:fixed;left:10vw;top:8vh;width:80vw;height:84vh;display:grid;grid-template-columns:170px 1fr;z-index:1000;background:#20394b';
      document.body.append(modal);window.testSettings=modal
    }""")
    entry=p.locator('[data-mist-settings-entry]')
    entry.wait_for(state='attached')
    p.evaluate("Promise.all(testSettings.getAnimations().map(a=>a.finished))")
    entry.hover()
    p.wait_for_function("""()=>{
      const row=document.querySelector('[data-mist-settings-entry]'),lens=row.parentNode.querySelector('[data-mist-capsule][data-near]')
      if(!lens)return false
      const a=lens.getBoundingClientRect(),b=row.getBoundingClientRect()
      return Math.abs(a.top+a.height/2-b.top-b.height/2)<1
    }""")
    entry.click()
    assert p.locator('#mist-panel.mist-embedded[open]').count()==1
    assert p.locator('.native-settings-page').evaluate('e=>getComputedStyle(e).display')=='none'
    assert entry.get_attribute('aria-current')=='true'
    p.locator('#mist-panel [data-tab=glass]').click()
    p.locator('#mist-panel #saturation').evaluate('(e)=>{e.value=190;e.dispatchEvent(new Event("input",{bubbles:true}))}')
    assert p.locator('[data-composer-card]').evaluate("e=>getComputedStyle(e).getPropertyValue('--mist-saturation')")=='190%'
    p.locator('#mist-panel #saturation').dispatch_event('change')
    assert p.evaluate('document.body.style.getPropertyValue("--mist-saturation")')=='190%'
    p.locator('#mist-panel #close').click()
    assert not p.locator('#mist-panel[open]').count()
    assert p.locator('.native-settings-page').evaluate('e=>getComputedStyle(e).display')!='none'
    entry.click()
    assert p.locator('#mist-panel.mist-embedded[open]').count()==1
    p.keyboard.press('Escape')
    assert not p.locator('#mist-panel[open]').count()
    p.locator('.x_navCell').nth(1).click()
    assert p.locator('.native-settings-page').evaluate('e=>getComputedStyle(e).display')!='none'
    p.evaluate('testSettings.remove()');p.wait_for_timeout(100)
    assert not p.locator('[data-mist-settings-entry],#mist-panel.mist-embedded[open]').count()
    assert p.locator('#mist-panel').evaluate('e=>e.parentElement===document.body&&!e.classList.contains("mist-embedded")')
    p.evaluate("""()=>{
      const m=document.createElement('div');m.dataset.modelMenu='';m.dataset.menuMaterial='translucent';m.setAttribute('role','menu');m.className='model-menu'
      m.style.cssText='bottom:88px;right:80px;width:268px;display:flex;flex-direction:column'
      // Match the host cascade. Its positioning rule is less specific than theme attributes.
      const rule=document.createElement('style')
      rule.textContent='.model-menu{position:fixed}.model-menu button{display:flex}'
      document.head.append(rule)
      const root='<button type="button" role="menuitem"><span class="_cellLabel">模型</span><span class="_cellValue">DeepSeek-V4.1-Flash</span><span class="_cellChevron">›</span></button><button type="button" role="menuitem" data-effort><span class="_cellLabel">推理等级</span><span class="_cellValue">High</span><span class="_cellChevron">›</span></button><button type="button" role="menuitem"><span class="_cellLabel">智能体团队协作</span><span class="_cellValue">关闭</span><span class="_cellChevron">›</span></button>'
      const choices='<div class="_groups"><button type="button" role="menuitemradio" aria-checked="false"><span class="_modelName">Low</span></button><button type="button" role="menuitemradio" aria-checked="true"><span class="_modelName">High</span></button><button type="button" role="menuitemradio" aria-checked="false"><span class="_modelName">Ultra</span></button></div>'
      m.innerHTML=root;m.addEventListener('click',e=>{if(e.target.closest('[data-effort]')){m.innerHTML=choices}else{const picked=e.target.closest('[role="menuitemradio"]');if(picked){m.querySelector('[aria-checked="true"]')?.setAttribute('aria-checked','false');picked.setAttribute('aria-checked','true')}}})
      document.body.append(m);window.testEffort=m;window.testEffortRoot=root;window.testEffortChoices=choices
    }""")
    effort=p.locator('[data-model-menu]')
    p.wait_for_function("document.querySelector('[data-model-menu]')?.dataset.mistModelRoot!==undefined")
    cell=p.locator('[data-model-menu] [data-effort]')
    assert cell.get_attribute('data-mist-effort-cell') is not None
    # Missing session service must leave the real list reachable.
    assert not effort.locator('[role=slider]').count()
    cell.click()
    p.wait_for_function("document.querySelector('[data-model-menu]')?.dataset.mistEffortPane!==undefined")
    assert effort.get_attribute('role')=='menu'
    assert effort.evaluate('e=>getComputedStyle(e).position')=='fixed'
    assert effort.evaluate('e=>e.getBoundingClientRect().bottom===innerHeight-88')
    assert effort.locator('[role=menuitemradio]').evaluate_all('''els=>els.every(e=>{
      const r=e.getBoundingClientRect()
      return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })''')
    assert effort.locator('[role=menuitemradio][aria-checked=true]').evaluate('e=>getComputedStyle(e).backgroundImage.includes("linear-gradient")')
    effort.locator('[role=menuitemradio]').first.click()
    assert effort.locator('[aria-checked=true]').inner_text()=='Low'
    p.evaluate('testEffort.innerHTML=testEffortRoot')
    p.wait_for_function("document.querySelector('[data-model-menu]')?.dataset.mistModelRoot!==undefined && document.querySelector('[data-model-menu]').dataset.mistEffortPane===undefined")
    p.evaluate('testEffort.remove()');p.wait_for_timeout(100)
def interact(p):
    panel=p.locator('#mist-panel')
    p.keyboard.press('Alt+Shift+g')
    panel.locator('[data-tab=glass]').click()
    panel.locator('#reset').click()
    p.wait_for_timeout(400)
    peek=panel.locator('#mg-peek')
    peek.hover()
    p.mouse.down()
    try:
        assert p.locator('body[data-mist-preview]').count()
        assert panel.evaluate("e=>getComputedStyle(e).opacity")=='0'
        p.mouse.move(40,40)
    finally:
        p.mouse.up()
    assert not p.locator('body[data-mist-preview]').count()
    peek.focus()
    p.keyboard.down('Space')
    assert p.locator('body[data-mist-preview]').count()
    p.keyboard.up('Space')
    assert not p.locator('body[data-mist-preview]').count()
    p.emulate_media(contrast='more')
    p.wait_for_selector('body[data-mist-contrast]:not([data-mist-clear])',state='attached')
    assert panel.locator('#clarity').is_disabled() and panel.locator('#contrast').is_checked()
    p.emulate_media(contrast='no-preference')
    p.wait_for_selector('body[data-mist-clear]',state='attached')
    assert panel.locator('#clarity').is_enabled() and not panel.locator('#contrast').is_checked()
    for key,value,label in [('saturation',205,'205%'),('white',16,'16%'),('edge',32,'32px'),('refraction',21,'21px'),('dispersion',1.25,'1.25px')]:
        p.locator('#'+key).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}',value)
        assert p.locator('#'+key).evaluate('e=>e.nextElementSibling.textContent')==label
    saved=p.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2'))")
    assert [saved[k] for k in ['saturation','white','edge','refraction','dispersion']]==[205,16,32,21,1.25]
    panel.locator('#reset').click()
    assert p.evaluate('document.body.style.getPropertyValue("--mist-saturation")')=='170%'
    sw=panel.locator('#contrast')
    drag(p,sw,[15]);assert sw.is_checked()
    drag(p,sw,[-14,0]);assert sw.is_checked()
    drag(p,sw,[-15]);assert not sw.is_checked()
    sw.click();assert sw.is_checked()
    sw.press('Space');assert not sw.is_checked()
    panel.locator('[data-ink=auto]').focus()
    p.keyboard.press('ArrowRight');assert panel.locator('[data-ink=dark]').get_attribute('aria-pressed')=='true'
    p.keyboard.press('ArrowLeft')
    panel.locator('#lens').click()
    assert not p.locator('[data-lg-optics=svg]').count()
    panel.locator('#lens').click()
    assert p.locator('[data-composer-card][data-lg-optics=svg]').count()
    panel.locator('#enabled').click()
    assert not p.locator('[data-mist-zone],[data-lg-optics],body[data-mist]').count()
    assert not p.locator('[data-windows-menu] style').count()
    panel.locator('#enabled').click()
    p.keyboard.press('Escape')
    p.wait_for_timeout(150)
    t=p.locator('[role=tab]')
    t.first.focus();p.keyboard.press('ArrowRight');p.wait_for_timeout(130)
    assert t.nth(1).get_attribute('aria-selected')=='true'
    assert p.locator('[data-mist-track=tabs]').count()
    p.keyboard.press('ArrowLeft')
    p.locator('.x_panelRow').first.hover()
    p.wait_for_timeout(100)
    assert p.locator('[data-mist-track=hover]').count()
    p.mouse.move(750,700)
    p.emulate_media(reduced_motion='reduce')
    p.locator('.x_panelRow').first.hover()
    assert not p.locator('[data-mist-track=hover]').count()
    p.emulate_media(reduced_motion='no-preference')
    buttons=p.locator('[data-windows-menu] [role=menuitem]')
    buttons.first.click();assert p.locator('#mist-menu').count()
    p.keyboard.press('ArrowDown');assert p.locator('#mist-menu [data-active]').get_attribute('data-cmd')=='new'
    p.keyboard.press('End');assert p.locator('#mist-menu [data-active]').get_attribute('data-cmd')=='native'
    p.keyboard.press('Enter')
    assert p.evaluate('nativeHits')==1
    buttons.first.click(modifiers=['Shift']);assert p.evaluate('nativeHits')==2
    buttons.first.click();buttons.last.hover();assert p.locator('#mist-menu [data-cmd=selectAll]').count()
    p.keyboard.press('Escape');assert not p.locator('#mist-menu').count()
    buttons.first.hover();p.mouse.down()
    p.wait_for_selector('#mist-menu');p.wait_for_timeout(230)
    p.locator('#mist-menu [data-cmd=theme]').hover()
    p.mouse.up();p.wait_for_selector('#mist-panel[open]')
    assert not p.locator('#mist-menu').count()
    p.keyboard.press('Escape')
    buttons.first.click();p.keyboard.press('Alt+Shift+g')
    assert p.locator('#mist-panel[open]').count() and not p.locator('#mist-menu').count()
    p.keyboard.press('Escape')
    editor=p.locator('#editor')
    editor.fill('Mist Harness')
    editor.evaluate("e=>e.setSelectionRange(5,12)")
    buttons.last.click()
    assert editor.evaluate('e=>[e.selectionStart,e.selectionEnd]')==[5,12]
    p.locator('#mist-menu [data-cmd=delete]').click()
    assert editor.input_value()=='Mist ',editor.input_value()
    buttons.last.click();p.locator('#mist-menu [data-cmd=undo]').click()
    assert editor.input_value()=='Mist Harness'
    buttons.first.click();p.locator('#mist-menu [data-cmd=theme]').click()
    assert p.locator('#mist-panel[open]').count()
    p.keyboard.press('Escape')
    p.emulate_media(forced_colors='active');p.wait_for_timeout(130)
    assert not p.locator('[data-mist-zone],[data-lg-optics],body[data-mist]').count()
    p.emulate_media(forced_colors='none');p.wait_for_timeout(140)
    assert p.locator('body[data-mist]').count()
    for w,h in [(375,560),(724,678),(1552,925)]:
        p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(150)
        p.keyboard.press('Alt+Shift+g');p.wait_for_timeout(350)
        assert panel.evaluate('e=>e.scrollWidth===e.clientWidth && e.getBoundingClientRect().bottom<innerHeight')
        p.keyboard.press('Escape')
    settings_and_effort(p)
    p.evaluate('cleanup()')
    assert not p.locator('#mist-styles,#mist-panel,#mist-open,[data-mist-zone],body[data-mist],.lg-glass,[data-lg-optics],[data-mist-track],[data-mist-settings-entry],[data-mist-effort],[data-mist-model-root],[data-mist-effort-cell],[data-mist-effort-pane],[data-mist-effort-open],[data-windows-menu] style,svg filter').count()
    assert not p.evaluate("document.body.style.getPropertyValue('--mg-caption')")
    print('switch swipes, keyboard, optics, menu, editor, accessibility, windows and cleanup passed')
def main():
    summary={}
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        p=b.new_page(viewport=dict(width=1000,height=680),reduced_motion='reduce')
        p.set_default_timeout(4000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        load(p)
        # These probes compare ONE zone colour with every empty pixel. Exercise
        # the original frosted preset here. tests/ink.py checks the clear preset.
        p.evaluate("()=>{let x=document.querySelector('#clarity');x.value='0';x.dispatchEvent(new Event('input'))}")
        p.wait_for_timeout(120)
        for i,name in enumerate(['sea','sand','sky','mint','blue','pink','sunset','teal']):
            p.keyboard.press('Alt+Shift+g');p.locator('#wall .tile').nth(i).click();p.keyboard.press('Escape');p.wait_for_timeout(270)
            summary[name]=check_backdrop(p,name)
        for name in ['black','white','split','inverse','gray','gradient','stripe']:
            input_picture(p,name)
            summary[name]=check_backdrop(p,name)
        for name,mode in [('white','light'),('black','dark')]:
            input_picture(p,name)
            select_mode(p,mode)
            summary[name+'-'+mode]=check_backdrop(p,name+'-'+mode)
            select_mode(p,'auto')
        (ROOT/'checks/v3/contrast.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
        assert all(len({area['ink'] for area in zones.values()})==1 for zones in summary.values())
        assert summary['split']['reading']['ink']=='dark'
        assert summary['inverse']['reading']['ink']=='light'
        assert summary['black']['reading']['ink']=='light' and summary['white']['reading']['ink']=='dark'
        p.emulate_media(reduced_motion='no-preference')
        interact(p)
        assert not errors,errors
        b.close()
    fails=[(s,z,k,v) for s,areas in summary.items() for z,a in areas.items() for k,v in enumerate(a['contrast']) if v<4.5]
    print('under 4.5',fails)
    assert not fails
if __name__=='__main__':main()
