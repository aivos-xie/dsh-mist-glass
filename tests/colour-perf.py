"""Exercise image races, live CSS previews, final colour commits and cleanup."""
from browser import ROOT, FIXTURE
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(viewport=dict(width=1080,height=750),reduced_motion='reduce')
    page.set_default_timeout(7000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.route('https://mist.invalid/**',lambda r:r.fulfill(body=FIXTURE,content_type='text/html'))
    page.goto('https://mist.invalid/')
    page.evaluate("""()=>{
      const decode=window.createImageBitmap.bind(window)
      window.pending=[]
      window.bitmaps=[]
      window.draws=0
      window.createImageBitmap=async(...args)=>{
        const hold=window.hold
        const image=await decode(...args)
        bitmaps.push(image)
        if(hold)await new Promise(resolve=>pending.push(resolve))
        return image
      }
      const draw=CanvasRenderingContext2D.prototype.drawImage
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
        if(image instanceof ImageBitmap)draws++
        return draw.call(this,image,...args)
      }
      window.pane=document.querySelector('[data-phase=active]')
      window.selectWall=i=>document.querySelectorAll('#wall .grid:not(#mg-collection) .tile')[i].click()
    }""")
    page.add_script_tag(path=str(ROOT/'pkg/lib/client.js'))
    page.wait_for_function('draws>0 && document.body.dataset.mistFamily==="aqua"')
    # Finish an old selection after the newest palette has already painted.
    page.evaluate('()=>{window.hold=true;selectWall(1)}')
    page.wait_for_function('pending.length===1')
    page.evaluate('()=>{window.hold=false;selectWall(2)}')
    page.wait_for_function('document.body.dataset.mistInk==="dark" && document.body.dataset.mistFamily==="sky"')
    page.evaluate('pending.shift()()')
    page.wait_for_function('bitmaps.filter(b=>b.width).length===1')
    assert page.evaluate('document.body.dataset.mistInk')=='dark'
    page.locator('[data-colour-mode=colorful]').evaluate('e=>e.click()')
    page.wait_for_timeout(300)
    result=page.evaluate("""()=>{
      const body=document.body,frame=document.querySelector('.x_frame')
      const field=id=>document.getElementById(id)
      const update=(id,value)=>{
        const el=field(id)
        el.value=value
        el.dispatchEvent(new Event('input',{bubbles:true}))
      }
      const old=body.getAttribute('style'),before=draws
      for(let i=0;i<60;i++){
        update('fog',i)
        update('clarity',40+i)
        update('saturation',120+i)
      }
      const local=getComputedStyle(pane,'::before')
      const live=[+getComputedStyle(frame).getPropertyValue('--mist-fog'),
        +local.getPropertyValue('--mg-density'),local.getPropertyValue('--mist-pane-saturation')]
      const stable=body.getAttribute('style')===old
      field('saturation').dispatchEvent(new Event('change',{bubbles:true}))
      return {live,stable,before,saturation:body.style.getPropertyValue('--mist-saturation')}
    }""")
    assert result['stable'] and result['saturation']=='179%',result
    fog,density,saturation=result['live']
    assert fog==.59 and abs(density-.01)<.0001 and saturation=='133%',result
    page.wait_for_function('document.body.dataset.mistInk==="light"')
    assert page.evaluate('draws')==result['before']
    page.evaluate("""()=>{
      const el=document.getElementById('fog')
      el.value=10
      el.dispatchEvent(new Event('input'))
    }""")
    page.wait_for_function('document.body.dataset.mistInk==="dark"')
    # Replace the conversation while non-default controls are active.
    # New elements should inherit the selected surface settings and old
    # elements should not keep inline values after unmount.
    page.evaluate("""()=>{
      const update=(key,value)=>{
        const el=document.getElementById(key)
        el.value=value
        el.dispatchEvent(new Event('input'))
        el.dispatchEvent(new Event('change'))
      }
      update('cardClear',74)
      update('fog',19)
      update('blur',22)
      window.oldCard=pane.querySelector('[data-composer-card]')
      window.replacement=document.createElement('div')
      replacement.dataset.phase='active'
      replacement.innerHTML='<div data-slot="conversation.header"><header>会话</header></div>'+
        '<div data-composer-card><input data-composer-input></div><p>正文</p>'
      pane.replaceWith(replacement)
      window.mockMedia=document.createElement('div')
      mockMedia.id='mist-media'
      document.querySelector('.x_frame').prepend(mockMedia)
    }""")
    page.wait_for_function("""()=>replacement.dataset.mistZone==='reading' &&
        !pane.hasAttribute('data-mist-zone') && !oldCard.style.getPropertyValue('--mist-card-alpha')""")
    fields=page.evaluate("""()=>{
      const value=(el,k,part)=>getComputedStyle(el,part).getPropertyValue(k)
      return [+value(mockMedia,'--mist-fog','::after'),+value(replacement,'--mg-density','::before'),
        value(replacement,'--mist-blur','::before'),
        +value(replacement.querySelector('[data-composer-card]'),'--mist-card-alpha'),
        +value(replacement.querySelector('p'),'--mg-density'),
        pane.style.getPropertyValue('--mg-density')]
    }""")
    assert fields[0]==.19 and abs(fields[1]-.01)<.0001,fields
    assert fields[2:]==['22px',.26,.12,''],fields
    page.locator('#enabled').evaluate('e=>e.click()')
    page.wait_for_function("""()=>!document.body.hasAttribute('data-mist') &&
      !replacement.style.getPropertyValue('--mg-density') &&
      !document.querySelector('.x_frame').style.getPropertyValue('--mist-fog')""")
    page.locator('#enabled').evaluate('e=>e.click()')
    page.wait_for_function("""()=>replacement.dataset.mistZone==='reading' &&
      replacement.style.getPropertyValue('--mg-layer-blur')==='22px'""")
    page.evaluate('mockMedia.remove()')
    page.wait_for_function('bitmaps.filter(b=>b.width).length===1')
    page.evaluate('()=>{window.hold=true;selectWall(3)}')
    page.wait_for_function('pending.length===1')
    page.evaluate('()=>{cleanup();pending.shift()()}')
    page.wait_for_function('bitmaps.every(b=>!b.width)')
    assert not page.locator('body[data-mist],#mist-styles,[data-mist-zone]').count()
    assert page.evaluate("""()=>!document.querySelector('[style*="--mg-layer-"],[style*="--mist-fog"],[style*="--mist-card-alpha"]')""")
    assert not errors,errors
    browser.close()
    print('OK stale decodes, 180 live inputs, no repeated rasterization, release, idle, remount, disable and disposal')
