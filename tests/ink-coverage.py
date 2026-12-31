"""Check the built client's palette and mask limits against its eight wallpapers.

Coverage describes blank parts of the rendered panes, not glyphs or a pass rate
for an entire conversation. Keep the numbers visible without fitting to one crop.
"""
import base64
import io

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

from browser import ImageColor, contrast, input_picture, load, raster


def settle(page):
    # Let the committed palette and its glass masks paint before capture.
    page.evaluate("""async () => {
        for (let i = 0; i < 3; ++i) await new Promise(requestAnimationFrame)
    }""")


def select_wall(tile):
    tile.evaluate("""async button => {
        button.click()
        const image = new Image()
        image.src = document.body.style.getPropertyValue('--mist-wall').split('"')[1]
        await image.decode()
    }""")
    assert tile.get_attribute('aria-pressed') == 'true'
    settle(tile.page)


def clarity(page, value):
    page.locator('#clarity').evaluate("""(input, value) => {
        input.value = value
        input.dispatchEvent(new Event('input', {bubbles: true}))
        input.dispatchEvent(new Event('change', {bubbles: true}))
    }""", value)
    settle(page)


def panes(page):
    return page.evaluate("""() => {
        const body = document.body
        const roles = ['primary', 'secondary', 'tertiary', 'caption', 'dimmed', 'link']
        const palette = node => {
            const style = getComputedStyle(node)
            const colors = roles.map(role => style.getPropertyValue('--mist-type-' + role).trim())
            if (body.hasAttribute('data-mist-rainbow'))
                for(let i=0;i<8;i++)colors.push(style.getPropertyValue('--mg-rainbow-'+i).trim())
            return colors
        }
        const global = palette(body)
        return ['reading', 'sidebar'].map(zone => {
            const pane = document.querySelector('[data-mist-zone=' + zone + ']')
            const rect = pane.getBoundingClientRect()
            const local = palette(pane)
            const map = pane.style.getPropertyValue('--mg-map').trim()
            if (map !== 'none' && !getComputedStyle(pane, '::before').backgroundImage.includes(map))
                throw Error('The mask is not painted in ' + zone)
            if (!body.dataset.mistInk || pane.dataset.mistInk !== body.dataset.mistInk ||
                local.some((c,i) => !c || c !== global[i]) ||
                getComputedStyle(pane).getPropertyValue('--mg-ink').trim() !== global[0])
                throw Error('Inconsistent page palette in ' + zone)
            return {zone, colors: local, map,
                    rect: [rect.left, rect.top, rect.right, rect.bottom].map(Math.round)}
        })
    }""")


def peak_alpha(css):
    if css == 'none':
        return 0
    assert css.startswith('url("data:image/png;base64,'), css[:60]
    data = base64.b64decode(css.split(',', 1)[1].split('"')[0], validate=True)
    with Image.open(io.BytesIO(data)) as mask:
        return mask.convert('RGBA').getchannel('A').getextrema()[1] / 255


def measure(page, name):
    areas = panes(page)
    screen = raster(page.screenshot())
    peaks = []
    for area in areas:
        left, top, right, bottom = area['rect']
        # Skip the header, composer, sidebar controls, and curved borders.
        patch = screen[top+150:bottom-140:3, left+20:right-20:3]
        assert patch.size, (name, area['rect'])
        colors = np.array([ImageColor(c) for c in area['colors']]) / 255
        ratios = contrast(patch[:, :, None, :], colors)
        coverage = (ratios >= 4.5).mean(axis=(0, 1))
        peak = peak_alpha(area['map'])
        peaks.append(peak)
        print(f"{name} {area['zone']} {area['colors'][0]} primary={coverage[0]:.1%} "
              f"secondary={coverage[1]:.1%} worst-role={coverage.min():.1%} "
              f"primary-p10={np.percentile(ratios[..., 0], 10):.2f} mask-peak={peak:.1%}")
        assert coverage.min() >= .95, (name, area['zone'], coverage)
        assert peak <= .72 + .5/255, (name, area['zone'], peak)
    return areas[0]['colors'], max(peaks)


def check(page):
    load(page)
    tiles = page.locator('#wall .grid:not(#mg-collection) .tile')
    colorful = page.locator('[data-colour-mode=colorful]')
    clarity(page, 88)
    palettes = {}
    for mode in ('standard', 'colorful'):
        button = page.locator(f'[data-colour-mode={mode}]')
        button.evaluate('b => b.click()')
        assert button.get_attribute('aria-pressed') == 'true'
        palettes[mode] = []
        for i in range(8):
            tile = tiles.nth(i)
            select_wall(tile)
            name = tile.text_content().strip()
            colors, peak = measure(page, f'{mode} {name}')
            palettes[mode].append(colors)
            if name == '冰绡' and mode == 'colorful':
                assert peak > 0, 'Expected a protective map on the mixed wallpaper'
                clarity(page, 100)
                assert any(peak_alpha(a['map']) > 0 for a in panes(page))
                measure(page, 'colorful full clarity')
                clarity(page, 88)
                assert any(peak_alpha(a['map']) > 0 for a in panes(page))
    assert palettes['standard'] != palettes['colorful'], 'Mode switch had no effect'

    # Explicit choices override automatic colouring across wallpaper changes.
    for selector in ('[data-family=rose]', '[data-ink=light]'):
        page.locator(selector).evaluate('b => b.click()')
    for i in (0, 2):
        select_wall(tiles.nth(i))
        assert colorful.is_enabled() and colorful.get_attribute('aria-pressed') == 'false'
        assert panes(page)[0]['colors'][0] == '#ffc9e1'
    for selector in ('[data-family=colorful]', '[data-ink=auto]'):
        page.locator(selector).evaluate('b => b.click()')
    settle(page)
    assert colorful.is_enabled() and colorful.get_attribute('aria-pressed') == 'true'
    assert panes(page)[0]['colors'] == palettes['colorful'][2]
    page.emulate_media(contrast='more')
    page.wait_for_selector('body[data-mist-contrast]', state='attached')
    assert '暂停' in page.locator('#mg-mode-note').text_content() and colorful.get_attribute('aria-pressed') == 'true'
    page.emulate_media(contrast='no-preference')
    page.wait_for_selector('body:not([data-mist-contrast])', state='attached')
    settle(page)
    assert colorful.is_enabled() and panes(page)[0]['colors'] == palettes['colorful'][2]
    for mode in ('standard','colorful'):
        page.locator(f'[data-colour-mode={mode}]').evaluate('b=>b.click()')
        for paper in ('split','inverse','stripe','gradient'):
            input_picture(page, paper)
            for clear in (88,100):
                clarity(page,clear)
                colors, peak = measure(page,f'{mode} {paper} {clear}')
                assert len(colors)==(14 if mode=='colorful' else 6) and peak>0


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={'width': 1000, 'height': 680}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        check(page)
        assert not errors, errors
        browser.close()
