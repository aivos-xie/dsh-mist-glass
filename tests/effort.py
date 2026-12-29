"""Offline tests for the model slider and its interaction with a changing directory."""
from browser import ROOT, load
from playwright.sync_api import sync_playwright

# The browser fixture runs the built plugin without optional DSH services.
# Mount its controller separately with a controllable directory so rejection,
# pending requests, model changes and touch cancellation can be reproduced.
FIXTURE = """() => {
  const host=document.createElement('div')
  host.innerHTML='<div data-slot="conversation.input.model"><button aria-haspopup="menu"><span class="x_triggerEffort">High</span></button></div>'
  document.querySelector('[data-composer-card]').append(host)
  const m=document.createElement('div')
  m.setAttribute('role','menu')
  m.dataset.modelMenu=''
  m.dataset.menuMaterial='translucent'
  m.style.cssText='position:fixed;bottom:120px;right:12px;display:flex;flex-direction:column;width:264px;max-width:calc(100vw - 24px)'
  m.innerHTML='<div class="x_material" style="position:absolute;inset:0;z-index:-1"></div><button role="menuitem"><span class="x_cellLabel">Model</span><span class="x_cellValue"><span data-model-id="abc">Test</span></span></button><button role="menuitem"><span class="x_cellLabel">Effort</span><span class="x_cellValue">High</span></button><div data-mist-effort hidden></div>'
  document.body.append(m)
  const names=['Off','Low','High','Max']
  const reasoning={efforts:names.map(name=>({id:name.toLowerCase(),name})),defaultEffort:'low'}
  const data={current:{provider:'test',model:'abc',reasoningEffort:'high'},status:'ready',groups:[{id:'test',models:[{id:'abc',reasoning}]}]}
  const writes=[],errors=[],listeners=new Set()
  function update() { for(const fn of listeners)fn() }
  const dir={
    store:{getSnapshot:()=>data,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}},
    select(next){
      writes.push(next)
      return new Promise(done=>{
        window.settle=ok=>{
          if(ok) {
            data.current=next
            const label=reasoning.efforts.find(l=>l.id===next.reasoningEffort).name
            m.querySelector('[data-mist-effort-cell] .x_cellValue').textContent=label
            host.querySelector('.x_triggerEffort').firstChild.nodeValue=label
          }
          update()
          done({ok})
        }
      })
    }
  }
  const owner={locked:false,reportFailure:s=>errors.push(s)}
  Object.assign(window,{m,data,reasoning,dir,owner,update,writes,errors,listeners,source:dir})
}"""

def exercise(p):
    load(p)
    p.add_script_tag(path=str(ROOT/'src/effort.js'))
    p.evaluate(FIXTURE)
    p.wait_for_selector('[data-mist-effort-cell]')
    p.evaluate("""()=>{
      const slider=m.querySelector('[data-mist-effort]')
      window.control=effortControl(slider,()=>source,()=>{})
      control.refresh(true,owner)
      m.append(document.createElement('span'))
    }""")
    rail=p.locator('.mg-effort-rail')
    knob=p.locator('.mg-effort-knob')
    slider=p.get_by_role('slider',name='Effort')
    seat=p.locator('.x_triggerEffort')
    label=p.locator('[data-mist-effort-cell] .x_cellValue')
    p.wait_for_selector('.mg-effort-knob[data-lg-optics=svg]')
    def pos(t):
        r=rail.bounding_box()
        a=knob.evaluate('e=>e.offsetWidth/2')
        return r['x']+a+t*(r['width']-2*a),r['y']+r['height']/2
    def read():
        return slider.get_attribute('aria-valuetext')
    def calls(n):
        assert p.evaluate('writes.length')==n,p.evaluate('writes')
    assert read()=='High' and seat.get_attribute('data-mist-strength')=='3'
    assert rail.bounding_box()['height']==12
    assert p.locator('[data-mist-effort-cell]').evaluate('''e=>{
      const s=getComputedStyle(e)
      return s.backgroundImage==='none'&&s.boxShadow==='none'&&getComputedStyle(e,'::before').content==='none'
    }''')
    assert p.locator('.mg-effort-fill').evaluate('e=>getComputedStyle(e).backgroundImage.includes("oklch")')
    assert p.locator('.mg-effort-glints').is_visible()
    assert p.locator('.mg-effort-glints i').first.evaluate('e=>getComputedStyle(e).animationName')=='none'
    p.emulate_media(reduced_motion='no-preference')
    assert p.locator('.mg-effort-glints i').first.evaluate('e=>getComputedStyle(e).animationName')=='mg-glint'
    # Dragging previews the chosen label without rewriting any native text.
    p.mouse.move(*pos(.65));p.mouse.down();p.mouse.move(*pos(.99),steps=9)
    p.evaluate('data.status="loading";update()')
    assert read()=='Max' and slider.get_attribute('data-drag') is not None
    p.evaluate('data.status="ready";update()')
    assert read()=='Max' and label.get_attribute('data-mist-preview')=='Max'
    assert label.text_content()==seat.text_content()=='High'
    calls(0)
    p.keyboard.press('Escape');p.mouse.up()
    assert read()=='High' and label.get_attribute('data-mist-preview') is None
    calls(0)
    p.mouse.click(*pos(1))
    assert slider.get_attribute('aria-disabled')=='true'
    p.mouse.click(*pos(0));p.keyboard.press('Home');calls(1)
    assert p.evaluate('writes[0]')==dict(provider='test',model='abc',reasoningEffort='max')
    p.evaluate('settle(false)')
    assert read()=='High' and p.evaluate('errors.length')==1
    slider.press('ArrowLeft')
    p.evaluate('settle(true)')
    assert read()=='Low' and seat.get_attribute('data-mist-strength')=='1'
    assert seat.evaluate('e=>getComputedStyle(e).color')==label.evaluate('e=>getComputedStyle(e).color')
    assert not p.locator('.mg-effort-glints').is_visible()
    slider.press('Home');p.evaluate('settle(true)')
    assert read()=='Off' and seat.get_attribute('data-mist-strength') is None
    p.mouse.click(*pos(0));calls(3)
    # A late change, session lock, or replaced directory invalidates the gesture.
    p.mouse.move(*pos(.2));p.mouse.down();p.mouse.move(*pos(.85))
    p.evaluate('data.current.reasoningEffort="low";update()')
    p.mouse.up();calls(3)
    p.evaluate('owner.locked=true;update()')
    p.mouse.click(*pos(.99));calls(3)
    p.evaluate('owner.locked=false;update()')
    p.mouse.move(*pos(.3));p.mouse.down()
    p.evaluate('source={...dir};update()')
    p.mouse.up();calls(3)
    assert p.evaluate('listeners.size')==1
    p.evaluate('data.current.model="unsupported";update()')
    assert not rail.is_visible()
    p.evaluate('data.current.model="abc";update()')
    assert rail.is_visible()
    # No second control if the standalone effort plugin already owns the row.
    p.evaluate("""()=>{const x=document.createElement('span');x.dataset.cesPart='host';
      m.querySelector('[data-mist-effort-cell]').append(x);control.refresh()}""")
    assert not rail.is_visible()
    p.evaluate('m.querySelector("[data-ces-part]").remove();control.refresh()')
    p.set_viewport_size(dict(width=310,height=471))
    assert rail.is_visible() and rail.bounding_box()['x']>0
    assert p.evaluate('m.getBoundingClientRect().right<=innerWidth')
    p.touchscreen.tap(*pos(.97));calls(4);p.evaluate('settle(true)')
    assert read()=='Max'
    p.mouse.move(*pos(1));p.mouse.down();p.mouse.move(*pos(.1))
    p.evaluate('window.dispatchEvent(new Event("blur"))');p.mouse.up()
    calls(4)
    assert read()=='Max'
    # Exercise provider-specific hiding and unknown IDs without changing the catalog.
    result=p.evaluate("""()=>{
      const get=()=>effortState(data).levels.map(l=>l.id)
      data.current.provider=data.groups[0].id='deepseek-account'
      reasoning.efforts.push({id:'auto',name:'Auto'},{id:'vendor',name:'Custom'})
      const account=get()
      reasoning.defaultEffort='off'
      const withOff=get()
      data.current.reasoningEffort='auto'
      const index=effortState(data).index
      reasoning.efforts=[{id:'high',name:'High'}]
      return [account,withOff,index,!!effortState(data)]
    }""")
    assert result==[['low','high','max','vendor'],['off','low','high','max','vendor'],-1,False],result
    # Provider-defined ranks may continue beyond Max, arrive localized, or
    # appear between two familiar names. Never collapse distinct stops to one hue.
    steps=p.evaluate("""()=>{
      const ramp=ids=>effortTones(ids.map(id=>({id})))
      const extra=['off','minimal','low','medium','high','xhigh','max','ultra','next']
      return [
        ramp(extra),ramp(['high','very_high','xhigh','ultra','maximum']),
        ramp(['off','high','max']),ramp(['low','medium']),
        ramp(Array.from({length:15},(_,i)=>('custom'+i)))
      ]
    }""")
    assert steps[0]==[None,0,1,2,3,4,5,6,7] and steps[2:4]==[[None,3,5],[1,2]],steps
    for seq in steps:
        live=[x for x in seq if x is not None]
        assert live==sorted(set(live)) and 0<=live[0]<=live[-1]<=7,seq
    p.evaluate("""()=>{
       reasoning.efforts=['Off','Minimal','Low','Medium','High','XHigh','Max','Ultra'].map(name=>({name,id:name.toLowerCase()}))
       data.current.reasoningEffort='high';update()
    }""")
    shades=[]
    for index,name in enumerate(['High','XHigh','Max','Ultra'],4):
        p.mouse.click(*pos(index/7))
        if index>4:p.evaluate('settle(true)')
        assert read()==name
        if index==4:p.evaluate("document.querySelector('.x_triggerEffort').firstChild.nodeValue='High'")
        assert seat.get_attribute('data-mist-strength')==str(index-1)
        assert label.evaluate('e=>getComputedStyle(e).color')==seat.evaluate('e=>getComputedStyle(e).color')
        shades.append(p.evaluate("""()=>[
          getComputedStyle(document.querySelector('.mg-effort-fill')).backgroundImage,
          getComputedStyle(document.querySelector('.x_triggerEffort')).color,
          document.querySelectorAll('.mg-effort-glints i:not([hidden])').length
        ]"""))
    assert all(len(set(column))==4 for column in zip(*shades)),shades
    assert [s[2] for s in shades]==[12,15,18,21],shades
    p.evaluate('control.destroy();cleanup()')
    assert not p.evaluate('listeners.size')
    assert not p.locator('[data-mist-strength],[data-mist-preview],[data-mist-spectrum],.mg-effort-rail,[data-lg-optics]').count()
    assert not p.evaluate("document.body.style.getPropertyValue('--mg-hue')")

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport=dict(width=850,height=620),has_touch=True,reduced_motion='reduce')
        page.set_default_timeout(4500)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        exercise(page)
        assert not errors,errors
        browser.close()
    print('OK effort, cancellation, lock, error recovery, provider scope, touch, color, motion and cleanup')
