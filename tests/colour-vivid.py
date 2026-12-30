"""Check that 彩色字体 produces visibly coloured prose, including on bright waves."""
import numpy as np
from playwright.sync_api import sync_playwright
from browser import ImageColor, load, luminance


def check(page):
    load(page)
    page.evaluate("""() => {
      const feed=document.createElement('div')
      feed.dataset.chatFlow=''
      feed.innerHTML='<div class="demo_markdown"><p id="vivid-body">正文</p><a id="vivid-link">链接</a></div>'
      document.querySelector('[data-phase=active]').append(feed)
    }""")
    select=page.locator('.mg-families [data-family=colorful]')
    assert '彩色' in select.text_content()
    def tap(node):
        node.evaluate('e=>e.click()')
    def set_range(name,value):
        page.locator('#'+name).evaluate("""(e,v)=>{
          e.value=v
          for(const event of ['input','change'])e.dispatchEvent(new Event(event,{bubbles:true}))
        }""",value)
    def palette():
        return page.evaluate("""() => ['primary','secondary','caption','tertiary','dimmed','link']
          .map(role=>document.body.style.getPropertyValue('--mist-type-'+role))""")
    def settle():
        page.evaluate("""async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)}""")
    def wall(index):
        before=palette()
        tap(page.locator('#wall .grid:not(#mg-collection) .tile').nth(index))
        page.wait_for_function("old=>document.body.style.getPropertyValue('--mist-type-primary')!==old",arg=before[0])
        settle()
    set_range('fog',10)
    set_range('clarity',88)
    set_range('coverage',95)
    wall(4)
    original=palette()
    tap(select)
    settle()
    assert select.get_attribute('aria-pressed')=='true'
    assert np.max(np.abs(np.array(ImageColor(original[0]))-ImageColor(palette()[0])))>=30
    for index in [4,5,1,2,3,6,7,0]:
        if index!=4:
            wall(index)
        colours=palette()
        rgb=np.array([ImageColor(hexcode) for hexcode in colours])
        # A near-white colour can read as 100% HSL saturation. Check actual
        # channel differences, including secondary text and links.
        assert np.min(np.ptp(rgb[[0,1,5]],axis=1))>=24,(index,colours)
        assert len(set(colours))==6,(index,colours)
        y=luminance(rgb/255)
        if page.locator('body').get_attribute('data-mist-ink')=='light':
            assert min(y)>=.72 and all(np.diff(y[:5])<0),(index,colours,y)
        else:
            assert max(y)<=.04 and all(np.diff(y[:5])>0),(index,colours,y)
        painted=page.evaluate("""()=>['#vivid-body','#vivid-link','#editor']
          .map(s=>getComputedStyle(document.querySelector(s)).color)""")
        assert painted==[f"rgb({r}, {g}, {b})" for r,g,b in rgb[[0,5,0]]],(index,painted,colours)
        if index==4:
            assert rgb[0,2]-rgb[0,0]>50,(index,colours)
        if index==5:
            assert rgb[0,0]-rgb[0,1]>28 and rgb[0,2]>rgb[0,1],(index,colours)
    tap(page.locator('[data-ink=dark]'))
    settle()
    assert select.get_attribute('aria-pressed')=='true'
    assert page.locator('body').get_attribute('data-mist-ink')=='dark'
    assert np.ptp(ImageColor(palette()[0]))>=24
    tap(page.locator('[data-ink=auto]'))
    settle()
    assert palette()==colours
    set_range('coverage',0)
    settle()
    assert page.locator('[data-mist-zone=reading]').evaluate("e=>e.style.getPropertyValue('--mg-map')")=='none'
    set_range('coverage',95)
    settle()
    assert palette()==colours


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport={'width':1000,'height':680},reduced_motion='reduce')
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        check(page)
        assert not errors,errors
        browser.close()
        print('PASS colourful prose and links, 8 wallpapers, brightness lock and protection recovery')
