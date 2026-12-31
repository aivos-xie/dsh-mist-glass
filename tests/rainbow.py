"""Check the built theme's actual text pixels on controlled local wallpapers."""
import numpy as np
from playwright.sync_api import sync_playwright
from browser import ROOT, contrast, input_picture, load, luminance, raster


def setup_probes(page):
    page.add_style_tag(content="""
        .x_centerCol {width:34%}
        .x_mainPanel {height:95%;padding:24px}
        [data-chat-flow] {padding:24px}
        .x_panelRow {background:none}
        .probe {display:block;width:max-content;font:700 22px/1.5 system-ui}
        #editor {font:700 21px/1.25 system-ui}
    """)
    page.evaluate("""() => {
        document.querySelector('.x_panelRow').innerHTML =
            '<span id="nav-text" class="probe">插件市场工作区</span>'
        document.querySelector('.x_frame').insertAdjacentHTML('beforeend',
            '<div class="x_centerCol"><div class="x_mainPanel"><section data-dsh-market-root>'+
            '<article class="x_card"><span class="probe" id="market-text">安装插件发现更多</span>'+
            '</article></section></div></div>')
        document.querySelector('[data-phase=active]').insertAdjacentHTML('beforeend',
            '<div data-chat-flow><div class="x_markdown">'+
            '<p class="probe" id="chat-text">整行彩色正文随壁纸切换</p>'+
            '<p class="probe" id="latin-text">Mist Glass Rainbow</p>'+
            '<p class="probe" id="mixed-text">中文 é 👨‍👩‍👧‍👦 Hello 🌈</p>'+
            '<p class="probe" id="stream-text">新</p></div></div>')
        document.querySelector('[data-composer-card]').insertAdjacentHTML('beforeend',
            '<div data-composer-placeholder class="probe" id="prompt-text">'+
            '<span data-slot="conversation.input.placeholder" style="display:contents">发消息或创建任务</span></div>')
        const lines=[...document.querySelectorAll('.probe')]
        const original=lines.map(e=>[e,e.firstChild,e.textContent])
        window.intact=()=>original.every(([e,node,value])=>
            e.isConnected && e.firstChild===node && e.childNodes.length===1 &&
            e.textContent===(e.id==='stream-text' ? '新消息正在生成中' : value))
    }""")
    page.wait_for_selector('[data-mist-zone=page]')


def check_line(page, screen, selector, light, rainbow=True, minimum=4):
    box = page.locator(selector).bounding_box()
    x, y, w, h = (round(box[k]) for k in ('x', 'y', 'width', 'height'))
    pixels = screen[y:y+h, x:x+w].reshape(-1, 3)
    # Solid test backdrops keep foreground strokes separable from the glass.
    # Measure rendered pixels, as ::highlight does not change the element's color.
    fg = pixels[luminance(pixels) > .45] if light else pixels[luminance(pixels) < .14]
    assert len(fg) >= 30, (selector, 'missing or wrong-polarity strokes', len(fg))
    ratio = np.percentile(contrast(np.median(pixels, axis=0), fg), 75)
    assert ratio >= 4.5, (selector, 'contrast', ratio)
    r, g, b = fg[np.ptp(fg, axis=1) >= .085].T
    hue = np.arctan2(np.sqrt(3)*(g-b), 2*r-g-b)
    bins = np.histogram(hue, bins=18, range=(-np.pi, np.pi))[0]
    # Count separated hue peaks, ignoring antialiasing around one hue.
    peaks = 0
    while bins.max() >= 4:
        bins[(bins.argmax()+np.arange(-1, 2)) % len(bins)] = 0
        peaks += 1
    assert (peaks >= minimum if rainbow else peaks <= 1), (selector, 'hue peaks', peaks)


def run(page):
    load(page)
    setup_probes(page)
    output = ROOT / 'checks' / 'rainbow'
    output.mkdir(parents=True, exist_ok=True)

    def glass():
        page.keyboard.press('Alt+Shift+g')
        page.locator('[data-tab=glass]').click()

    def expect_ink(ink):
        page.wait_for_function("ink => document.body.dataset.mistInk === ink", arg=ink)

    def snapshot(name):
        page.mouse.move(4, 4)
        page.evaluate("""async () => {
            await document.fonts.ready
            for(let i=0;i<6;i++) await new Promise(requestAnimationFrame)
        }""")
        return raster(page.screenshot(path=str(output / (name+'.png'))))

    input_picture(page, 'black')
    expect_ink('light')
    glass()
    page.locator('[data-ink=dark]').click()
    expect_ink('dark')
    page.locator('[data-family=auto]').click()
    assert page.locator('[data-ink=auto]').get_attribute('aria-pressed') == 'true'
    assert page.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2')).ink") == 'auto'
    expect_ink('light')
    page.keyboard.press('Escape')
    probes = ['#nav-text', '#market-text', '#chat-text', '#latin-text', '#prompt-text']
    for wallpaper, ink in [('white', 'dark'), ('black', 'light')]:
        input_picture(page, wallpaper)
        expect_ink(ink)
        screen = snapshot('auto-'+wallpaper)
        for selector in probes:
            check_line(page, screen, selector, ink=='light', rainbow=False)

    editor = page.locator('#editor')
    value = '保留输入 Mist Glass 雾境'
    editor.fill(value)
    editor.evaluate('e => e.setSelectionRange(0, 4)')
    # Dispatch in place, so opening a modal cannot itself move input focus.
    page.locator('[data-family=colorful]').evaluate('e => e.click()')
    page.evaluate("document.querySelector('#stream-text').firstChild.appendData('消息正在生成中')")
    snapshot('selection')
    assert editor.input_value() == value
    assert editor.evaluate('e => document.activeElement === e')
    assert editor.evaluate('e => [e.selectionStart,e.selectionEnd]') == [0, 4]
    editor.blur()
    probes.extend(['#stream-text', '#editor'])
    for wallpaper, ink in [('black', 'light'), ('white', 'dark')]:
        if wallpaper == 'white':
            input_picture(page, wallpaper)
        expect_ink(ink)
        screen = snapshot('rainbow-'+wallpaper)
        for selector in probes:
            check_line(page, screen, selector, ink=='light')
        assert page.evaluate('intact()')

    page.locator('[data-windows-menu] [role=menuitem]').first.click()
    page.wait_for_selector('#mist-menu')
    check_line(page, snapshot('menu'), '#mist-menu [data-cmd=theme] span', False, minimum=3)
    action=page.locator('#mist-menu [data-cmd=theme]')
    action.hover()
    assert action.get_attribute('data-active') is not None
    check_line(page, raster(page.screenshot()), '#mist-menu [data-cmd=theme] span', False, minimum=3)
    page.keyboard.press('Escape')
    page.evaluate("""() => {
        const text=document.querySelector('#mixed-text').firstChild
        getSelection().setBaseAndExtent(text,0,text,text.length)
        document.querySelector('[data-family=auto]').click()
    }""")
    screen = snapshot('restored')
    assert page.evaluate("getSelection().toString() === document.querySelector('#mixed-text').textContent")
    for selector in probes:
        check_line(page, screen, selector, False, rainbow=False)
    assert page.evaluate('intact()')
    assert page.evaluate("!CSS.highlights.size && !document.body.style.getPropertyValue('--mg-title-strip')")
    page.evaluate("""() => {
        const strip=document.createElement('div')
        strip.style.cssText='position:fixed;top:300px;left:330px;width:210px;overflow:auto;display:flex'
        strip.innerHTML='<span style="flex:none;width:240px">最近收录</span><span id="next-card" style="flex:none">下一张推荐卡片</span>'
        document.body.append(strip)
    }""")
    page.locator('[data-family=colorful]').evaluate('e=>e.click()')
    if page.evaluate("'scrollMargin' in IntersectionObserver.prototype"):
        page.wait_for_function("""() => [...CSS.highlights.values()].some(h=>
            [...h].some(r=>r.startContainer.parentElement.id==='next-card'))""")
    page.set_viewport_size(dict(width=1000,height=680))
    menu='[data-windows-menu] [role=menuitem]'
    for name in ('split','inverse'):
        input_picture(page,name)
        screen=snapshot('title-'+name)
        box=page.locator(menu).first.bounding_box()
        left,top,w,h=(round(box[k]) for k in ('x','y','width','height'))
        patch=screen[top:top+h,left:left+w].reshape(-1,3)
        assert (contrast(np.median(patch,axis=0),patch)>4.5).sum()>25,name
    page.evaluate('cleanup()')
    assert page.evaluate("!CSS.highlights.size && !document.body.hasAttribute('data-mist-rainbow')")


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={'width':1400,'height':780}, reduced_motion='reduce')
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        run(page)
        assert not errors, errors
        browser.close()
        print('PASS automatic polarity, multicolour pixels, menu, streamed text, DOM and input safety')
