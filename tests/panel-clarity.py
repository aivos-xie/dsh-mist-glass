"""Check the extended panel range against pixels of the selected wallpaper."""
import numpy as np
from playwright.sync_api import sync_playwright
from browser import input_picture, load, raster


def check(page):
    load(page)
    # The dark sidebar needs a substantial correction for the global dark ink.
    input_picture(page, 'split')
    slider = page.locator('#clarity')
    assert slider.get_attribute('max') == '120'
    assert slider.input_value() == '88'
    assert page.evaluate('document.body.dataset.mistInk') == 'dark'
    def sample(value):
        slider.evaluate("""(input,value)=>{
          input.value=value
          for(const t of ['input','change'])input.dispatchEvent(new Event(t))
        }""", value)
        page.wait_for_timeout(220)
        assert slider.evaluate('e=>e.nextElementSibling.value') == str(value)+'%'
        assert page.evaluate('document.body.dataset.mistInk') == 'dark'
        assert page.locator('[data-mist-zone=sidebar]').evaluate(
            "e=>getComputedStyle(e).textShadow!=='none'") == (value>100)
        assert page.evaluate("""alpha=>[...document.querySelectorAll('[data-mist-zone]')].every(p=>
          +getComputedStyle(p,'::before').opacity===alpha && getComputedStyle(p).opacity==='1'
          && +getComputedStyle(p).getPropertyValue('--mg-density')===0)""", (120-value)/20)
        assert page.locator('[data-composer-card]').evaluate(
            "e=>getComputedStyle(e).getPropertyValue('--mist-card-alpha')") == '0.08'
        return raster(page.screenshot())[210:490,45:180].mean()

    levels=[sample(value) for value in (100,110,120)]
    print('Sidebar brightness, 100 / 110 / 120:',np.round(levels,3))
    assert min(-np.diff(levels))>.12 and levels[-1]<.12,levels
    assert page.locator('header').first.evaluate("""e=>{
      const s=getComputedStyle(e)
      return s.opacity==='1' && s.getPropertyValue('--mg-pane-alpha')==='0'
        && s.backdropFilter.includes('blur(0px)')
    }""")
    # The strongest accessibility preference must override the extra range
    # without changing its stored value.
    page.emulate_media(contrast='more')
    page.wait_for_function("document.querySelector('#clarity').disabled")
    assert page.locator('#mg-clarity-note').is_hidden()
    assert not page.locator('body[data-mist-extra]').count()
    assert page.locator('[data-mist-zone=sidebar]').evaluate(
        "el=>getComputedStyle(el,'::before').opacity") == '1'
    page.emulate_media(contrast='no-preference')
    page.wait_for_function("!document.querySelector('#clarity').disabled")
    assert slider.input_value()=='120'
    load(page)
    assert slider.input_value()=='120'
    assert page.locator('[data-mist-zone=reading]').evaluate(
        "el=>getComputedStyle(el,'::before').opacity") == '0'
    page.locator('#reset').evaluate('e=>e.click()')
    assert slider.input_value()=='88'
    page.evaluate('cleanup()')
    assert not page.locator('[style*="--mg-pane-alpha"],body[data-mist-extra]').count()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport={'width':1000,'height':680},reduced_motion='reduce')
        page.set_default_timeout(6000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        check(page)
        assert not errors,errors
        browser.close()
        print('PASS clarity, panel pixels, high contrast, reload and reset')
