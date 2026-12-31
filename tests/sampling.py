"""Check the real settings controls, sampled area and wallpaper-specific persistence."""
import base64
from playwright.sync_api import sync_playwright
from browser import load, raster, luminance


def check(p):
    def settle():
        p.evaluate("async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)}")

    def tap(selector):
        p.locator(selector).evaluate('e=>e.click()')
        settle()

    def slider(name, value):
        p.locator('#'+name).evaluate("""(el,v)=>{
            el.value=v
            for(const t of ['input','change'])el.dispatchEvent(new Event(t,{bubbles:true}))
        }""",value)
        settle()

    def prefs():
        return p.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2'))")

    def ink():
        return p.evaluate("document.body.style.getPropertyValue('--mist-type-primary')")

    def choose(i):
        p.locator('#wall .grid:not(#mg-collection) .tile').nth(i).evaluate("b=>b.click()")
        p.wait_for_function("!document.querySelector('#mg-picker').disabled")
        settle()

    def alpha_map():
        return p.locator('[data-mist-zone=reading]').evaluate("e=>e.style.getPropertyValue('--mg-map')")

    load(p)
    choose(4)
    p.wait_for_function("document.body.dataset.mistInk==='light' && document.body.dataset.mistFamily==='sky'")
    slider('clarity',88)
    tap('[data-family=auto]')
    assert p.locator('#coverage').input_value()=='95'
    assert p.locator('[data-precision="1"]').get_attribute('aria-pressed')=='true'
    values=[]
    for ratio in [0,65,85,95,100]:
        slider('coverage',ratio)
        patch=raster(p.screenshot())[155:510:2,265:960:2]
        values.append(luminance(patch).mean())
        if not ratio:
            assert alpha_map()=='none'
            for tone in ('dark','light'):
                tap('[data-ink='+tone+']')
                assert p.evaluate("tone=>[...document.querySelectorAll('[data-mist-zone]')].every(e=>e.dataset.mistInk===tone)",tone)
            tap('[data-ink=auto]')
        if ratio>=95:
            assert alpha_map().startswith('url(')
        assert prefs()['coverage']==ratio
    assert values[0]>values[-1]+.015 and all(a>=b-.001 for a,b in zip(values,values[1:])),values
    print('Reading area, coverage 0/65/85/95/100, mean luminance', [round(v,4) for v in values])
    slider('coverage',95)
    tap('[data-family=colorful]')
    tap('#mg-scope')
    slider('coverage',82)
    for i,width in enumerate([96,180,288]):
        tap(f'[data-precision="{i}"]')
        w,h=p.locator('#mg-sample-image').evaluate('c=>[c.width,c.height]')
        assert w==width and abs(w/h-1000/680)<.03,(w,h)
        assert str(w*h) in p.locator('#mg-sample-count').text_content().replace(',','')
    assert prefs()['coverage']==95 and prefs()['precision']==1
    assert prefs()['wallColours']['paper-4']['coverage']==82
    choose(1)
    assert p.locator('#coverage').input_value()=='95'
    assert p.locator('[data-precision="1"]').get_attribute('aria-pressed')=='true'
    load(p)
    choose(4)
    assert p.locator('#coverage').input_value()=='82'
    assert p.locator('[data-precision="2"]').get_attribute('aria-pressed')=='true'
    tap('#mg-scope')
    assert p.locator('#coverage').input_value()=='95'
    slider('clarity',100)
    assert p.locator('#coverage').is_enabled() and alpha_map().startswith('url(')
    slider('coverage',0)
    assert alpha_map()=='none'
    slider('coverage',95)
    assert alpha_map().startswith('url(')
    slider('clarity',88)
    tap('#contrast')
    assert p.locator('#coverage').is_disabled()
    tap('#contrast')
    assert p.locator('#coverage').is_enabled()
    # Two hues of comparable luminance let us check that picking a patch
    # alters the colour without changing ink polarity or the rest of the page.
    image=p.evaluate("""()=>{
      const c=document.createElement('canvas');c.width=400;c.height=280
      const g=c.getContext('2d')
      g.fillStyle='#154478';g.fillRect(0,0,134,280)
      g.fillStyle='#852133';g.fillRect(134,0,266,280)
      return c.toDataURL()
    }""")
    p.locator('#mist-image').set_input_files({'name':'two.png','mimeType':'image/png','buffer':base64.b64decode(image.split(',')[1])})
    p.wait_for_function("document.body.dataset.mistPalette==='local' && !document.querySelector('#mg-picker').disabled")
    settle()
    p.keyboard.press('Alt+Shift+g')
    p.locator('[data-tab=glass]').click()
    p.locator('[data-family=colorful]').click()
    p.locator('#mg-scope').click()
    original=ink()
    p.locator('#mg-point summary').click()
    picker=p.locator('#mg-picker')
    size=picker.bounding_box()
    swatches=[]
    for x in [.25,.75]:
        picker.click(position={'x':size['width']*x,'y':size['height']*.5})
        settle()
        swatches.append(ink())
        if x==.25:
            # Cover-cropping moves the chosen point from blue to red.
            p.set_viewport_size({'width':560,'height':850})
            settle()
            assert ink()!=swatches[0]
            p.set_viewport_size({'width':1000,'height':680})
            settle()
            assert ink()==swatches[0]
        assert p.locator('body').get_attribute('data-mist-ink')=='light'
        assert p.locator('#mg-hex').text_content()==ink().upper()
        assert p.evaluate("""()=>[...document.querySelectorAll('[data-mist-zone]')].every(
          e=>getComputedStyle(e).getPropertyValue('--mg-ink').trim()===document.body.style.getPropertyValue('--mist-type-primary'))""")
    assert swatches[0]!=swatches[1],swatches
    picker.press('ArrowLeft')
    saved=prefs()['wallColours']['paper-8']['point']
    assert 68<=saved[0]<=71 and 48<=saved[1]<=51,saved
    load(p)
    p.wait_for_function("document.body.dataset.mistPalette==='local' && !document.querySelector('#mg-picker').disabled")
    assert not p.locator('#mg-picker i').evaluate('e=>e.hidden')
    assert str(saved[0])+'%' in p.locator('#mg-position').text_content()
    tap('#mg-full')
    assert ink()==original and prefs()['wallColours']['paper-8']['point'] is None
    tap('#reset')
    assert prefs()['coverage']==95 and not prefs()['wallColours']


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        p=browser.new_page(viewport={'width':1000,'height':680},reduced_motion='reduce')
        p.set_default_timeout(7000)
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        check(p)
        assert not errors,errors
        browser.close()
        print('PASS precision, target, polarity, picker, keyboard, persistence, full image and reset')
