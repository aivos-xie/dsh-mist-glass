"""Offline marketplace text checks. --installed reads only dshmarket's CSS literal."""
import json
from pathlib import Path
import re
import sys

import numpy as np
from playwright.sync_api import sync_playwright

from browser import ROOT, contrast, input_picture, load, luminance, raster


MARKET = """
<div class="x_centerCol"><div class="x_mainPanel">
  <section class="mk_root" data-dsh-market-root data-dsh-market-plugins-tab="true">
    <div class="mk_stickyHead"><div class="mk_head">
      <div class="mk_headTop"><div class="mk_titleRow">
        <h1 class="mk_title" id="heading">插件市场</h1>
        <span class="mk_sub" id="hint">发现适合当前工作区的插件</span>
      </div></div>
      <div class="mk_tabs">
        <button class="mk_tab mk_on">发现</button>
        <button class="mk_tab" id="installed">已安装插件</button>
      </div>
      <div class="mk_searchField" data-ai>
        <input class="mk_searchInput" id="query" placeholder="搜索插件和主题">
      </div>
    </div></div>
    <div class="mk_grid">
      <article class="mk_card">
        <div class="mk_nm" id="name">雾境玻璃主题</div>
        <p class="mk_desc" id="description">根据壁纸调整文字的明暗和颜色</p>
      </article>
    </div>
  </section>
</div></div>
"""


def mount(page):
    prefix = 'mk'
    if '--installed' in sys.argv:
        bundle = Path.home()/'.dsh/profiles/desktop/node_modules/dshmarket/client/client.js'
        literal = bundle.read_text('utf-8').split('const css = ', 1)[1]
        css, _ = json.JSONDecoder().raw_decode(literal)
        prefix = re.search(r'\.([\w-]+)_root\{--dshm-', css)[1]
        page.add_style_tag(content=css)
    else:
        page.add_style_tag(content="""
            .mk_tab {background:transparent;color:var(--dsw-alias-label-secondary)}
            .mk_sub,.mk_desc {color:var(--dsw-alias-label-tertiary)}
            .mk_card {padding:12px}
        """)
    page.add_style_tag(content="""
        .x_centerCol {flex:1}
        .x_mainPanel {height:95%;padding:36px}
        #query {font:14px system-ui;width:100%;padding:8px 12px;border:0;border-radius:8px;
                background-color:var(--mg-control);color:var(--dsw-alias-label-primary)}
    """)
    page.locator('[data-slot="main.conversation"]').evaluate(
        '(node, html) => node.outerHTML = html', MARKET.replace('mk_', prefix+'_'))
    page.wait_for_selector('[data-mist-zone=page] [data-dsh-market-root]')
    page.locator('#clarity').evaluate("""el=>{
        el.value=100
        for(const event of ['input','change'])el.dispatchEvent(new Event(event))
    }""")


def strokes(pixels, light, rainbow, probe):
    # Even with solid wallpaper, tightly cropped bold headings can have more
    # ink than empty space. Sample the background quartile opposite the ink.
    bg = np.percentile(pixels, 25 if light else 75, axis=0)
    ratio = contrast(bg, pixels)
    right_side = (luminance(pixels) > luminance(bg)) == light
    strokes = pixels[right_side & (ratio >= 4.5)]
    assert len(strokes) >= 30, (probe, 'missing readable strokes', len(strokes), ratio.max())
    if rainbow:
        r, g, b = strokes[np.ptp(strokes, axis=1) > .08].T
        hue = np.arctan2(np.sqrt(3)*(g-b), 2*r-g-b)
        counts = np.histogram(hue, bins=18, range=(-np.pi, np.pi))[0]
        peaks = 0
        while counts.max() >= 4:
            counts[(counts.argmax()+np.arange(-1, 2)) % len(counts)] = 0
            peaks += 1
        assert peaks >= 3, (probe, 'visible hue peaks', peaks)


def run(page):
    page.route('**/*', lambda route: route.abort())
    load(page)
    mount(page)
    folder = ROOT/'checks'/'v39'
    folder.mkdir(parents=True, exist_ok=True)
    for mode in ('auto', 'locked', 'colorful'):
        family = 'auto' if mode=='locked' else mode
        page.locator('[data-family='+family+']').evaluate('el=>el.click()')
        for wall, ink in [('black','light'), ('white','dark')]:
            input_picture(page, wall)
            if mode=='locked':
                ink = 'dark' if ink=='light' else 'light'
                page.locator('[data-ink='+ink+']').evaluate('el=>el.click()')
            page.wait_for_function('v=>document.body.dataset.mistInk===v', arg=ink)
            page.mouse.move(3, 3)
            for value in ('', '查找工作区工具'):
                page.locator('#query').fill(value)
                page.locator('#query').blur()
                page.evaluate('document.fonts.ready')
                label = f'market-{mode}-{wall}-{"query" if value else "empty"}'
                screen = raster(page.screenshot(path=str(folder/(label+'.png'))))
                probes = ['query'] if value else ['heading','hint','installed','name','description','query']
                for probe in probes:
                    rect = page.locator('#'+probe).bounding_box()
                    x, y, w, h = (round(2*rect[k]) for k in ('x','y','width','height'))
                    patch = screen[y+2:y+h-2, x+2:x+w-2].reshape(-1, 3)
                    strokes(patch, ink=='light', mode=='colorful', (label, probe))
                assert page.locator('#query').input_value() == value
    page.evaluate('cleanup()')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport=dict(width=1100, height=640), device_scale_factor=2,
                                reduced_motion='reduce')
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        run(page)
        assert not errors, errors
        browser.close()
        print('PASS market header, tabs, cards, search prompt and query on light and dark walls')
