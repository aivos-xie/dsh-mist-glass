"""Measure the conversation tab rim and actual glyphs at 150% display scale."""
import json

import numpy as np
from playwright.sync_api import sync_playwright

from browser import ROOT, contrast, input_picture, load, luminance, raster


DPR = 1.5
OUT = ROOT / 'checks' / 'v391'
VERSION = json.loads((ROOT / 'pkg/package.json').read_text('utf8'))['version']


def sample(page, wall, svg):
    track = page.locator('[data-conversation-tabs]')
    lens = track.locator('[data-mist-capsule]')
    label = wall + ('-svg' if svg else '-css')
    page.mouse.move(0, 0)
    page.wait_for_function("""svg => {
        const lens = document.querySelector('[data-conversation-tabs] [data-mist-capsule]')
        const tab = lens.parentElement.querySelector('[aria-selected=true]')
        return (lens.dataset.lgOptics === 'svg') === svg &&
               Math.abs(lens.getBoundingClientRect().x - tab.getBoundingClientRect().x) < 1
    }""", arg=svg)
    page.evaluate("""async () => {
        await document.fonts.ready
        for (let i=0; i<5; i++) await new Promise(requestAnimationFrame)
    }""")
    effect, scales = lens.evaluate("""el => {
        const effect = getComputedStyle(el).backdropFilter
        const id = effect.match(/#([^"')]+)/)?.[1]
        const rays = document.getElementById(id)?.querySelectorAll('feDisplacementMap') || []
        return [effect, Array.from(rays, r => Number(r.getAttribute('scale')))]
    }""")
    if svg:
        assert len(set(scales)) == len(scales) == 3 and min(scales) > 0, (label, effect, scales)
    else:
        assert effect.startswith('blur(') and not scales, (label, effect)

    screen = raster(page.screenshot())
    track.screenshot(path=str(OUT / f'capsule-{VERSION}-{label}.png'))

    def crop(node):
        rect = node.bounding_box()
        x, y, w, h = (round(DPR * rect[k]) for k in ('x', 'y', 'width', 'height'))
        return screen[y:y+h, x:x+w]

    # Sample the straight middle of the two arcs. The first two device
    # pixels contain the specular outline. The inner padding is free of text.
    patch = crop(lens)
    middle = len(patch) // 2
    band = patch[middle-3:middle+4] * 255
    edges = [np.median(side[:, 3:8]) for side in (band, band[:, ::-1])]
    center = np.median(np.concatenate((band[:, 15:20], band[:, -20:-15])))
    print(f'{label}: rim={min(edges):.0f}, interior={center:.0f}, rays={scales}', flush=True)
    for tab in track.locator('[role=tab]').all():
        pixels = crop(tab)[5:-5, 20:-20].reshape(-1, 3)
        bg = np.median(pixels, axis=0)
        polarity = (luminance(pixels) < luminance(bg)) == (wall == 'white')
        strokes = polarity & (contrast(bg, pixels) >= 4.5)
        assert strokes.sum() >= 30, (label, tab.text_content(), strokes.sum())
    return center - min(edges)


def check(page):
    load(page)
    OUT.mkdir(parents=True, exist_ok=True)
    tabs = page.locator('[data-conversation-tabs] [role=tab]')
    toggle = page.locator('#lens')
    losses = {}
    for wall, ink in [('white', 'dark'), ('black', 'light')]:
        input_picture(page, wall)
        page.wait_for_function('ink => document.body.dataset.mistInk === ink', arg=ink)
        losses[wall] = sample(page, wall, True)
        toggle.evaluate('button => button.click()')
        tabs.last.click()
        assert tabs.last.get_attribute('aria-selected') == 'true'
        css_loss = sample(page, wall, False)
        assert css_loss < 16, (wall, 'CSS', css_loss)
        toggle.evaluate('button => button.click()')
        tabs.first.click()
        assert tabs.first.get_attribute('aria-selected') == 'true'
    page.evaluate('cleanup()')
    assert not page.locator('[data-mist-capsule], svg filter').count()
    # 3.9.0 lost about 40 levels on a white field, well beyond any small
    # change from antialiasing or the subtle shadow along the right edge.
    assert max(losses.values()) < 16, ('dark inset on the selected tab', losses)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={'width': 960, 'height': 640},
                                device_scale_factor=DPR, reduced_motion='reduce')
        page.set_default_timeout(6000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        check(page)
        assert not errors, errors
        browser.close()
        print('PASS tab rim, three SVG rays, CSS fallback, glyph contrast and cleanup')
