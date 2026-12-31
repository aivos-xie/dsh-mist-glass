"""Exercise the native panel ranges, their painted rails and motion preferences."""
import numpy as np
from playwright.sync_api import sync_playwright
from browser import load, raster


def check(page):
    load(page)
    page.keyboard.press('Alt+Shift+g')
    page.locator('[data-tab=glass]').click()
    sliders = page.locator('#mist-panel input[type=range]')
    assert sliders.count() == page.locator('#mist-panel').get_by_role('slider').count() == 12
    assert sliders.evaluate_all("""inputs => inputs.every(input => {
        const track = input.closest('label').querySelector('.mg-slider-track')
        return track?.getAttribute('aria-hidden') === 'true'
            && getComputedStyle(track).pointerEvents === 'none'
            && input.nextElementSibling.value.startsWith(input.value)
    })""")

    slider = page.get_by_role('slider', name='面板通透度')
    slider.evaluate("e=>e.scrollIntoView({block:'center'})")
    track = page.locator('label:has(#clarity) .mg-slider-track')
    moving = """e=>e.getAnimations({subtree:true}).some(a=>
        a.playState==='running' && a.effect.getTiming().iterations===Infinity)"""

    def value():
        v = int(slider.input_value())
        assert slider.evaluate('e=>e.nextElementSibling.value') == f'{v}%'
        return v

    slider.press('Home')
    assert value() == 0
    assert not track.locator('.mg-slider-fill').is_visible()
    empty = raster(slider.screenshot())
    slider.press('ArrowRight')
    assert value() == 1
    slider.press('End')
    assert value() == 120
    assert track.evaluate(moving)
    # The illuminated thumb should extend above the rail at the upper end.
    thumb = raster(slider.screenshot())
    assert np.abs(thumb - empty)[6:9, -18:-10].mean() > .25

    # Seek two animation frames to verify the particles actually paint.
    def frame(phase):
        track.evaluate("""(e,phase)=>e.getAnimations({subtree:true}).forEach(a=>{
            a.pause()
            a.currentTime = phase * a.effect.getTiming().duration
        })""", phase)
        return raster(track.screenshot())

    full, later = frame(.2), frame(.7)
    track.evaluate('e=>e.getAnimations({subtree:true}).forEach(a=>a.play())')
    delta = np.abs(full - later)[:, 10:-32].max(axis=2)
    assert (delta > .15).sum() >= 10
    # Medians sample the warm and cool regions without counting white stars.
    h, w = full.shape[:2]
    left, right = [np.median(full[h//4:3*h//4, int(a*w):int(b*w)], axis=(0, 1))
                   for a, b in ((.08, .23), (.70, .81))]
    assert left[0] - left[2] > .25 and right[2] - left[2] > .25, (left, right)

    # Drag across the animated overlay with the real mouse, then click the rail.
    box = slider.bounding_box()
    x, y, width = box['x'], box['y'] + box['height']/2, box['width']
    page.mouse.move(x + width - 14, y)
    page.mouse.down()
    page.mouse.move(x + width/2, y, steps=8)
    page.mouse.up()
    assert abs(value() - 60) <= 1
    assert abs(track.locator('.mg-slider-fill').bounding_box()['width'] - w/2) <= 3
    page.mouse.click(x + 1, y)
    assert value() == 0
    page.emulate_media(reduced_motion='reduce')
    slider.press('End')
    assert value() == 120 and not track.evaluate(moving)
    coverage = page.get_by_role('slider', name='采样点保护范围')
    coverage.press('Home')
    assert coverage.evaluate('e=>e.nextElementSibling.value') == '0%'
    assert coverage.get_attribute('aria-valuetext') == '关闭局部保护'
    page.evaluate('cleanup()')
    assert not page.locator('.mg-slider-track').count()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={'width': 1000, 'height': 680})
        page.set_default_timeout(6000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        check(page)
        assert not errors, errors
        browser.close()
        print('PASS panel slider colours, particles, motion, keyboard, dragging and coverage')
