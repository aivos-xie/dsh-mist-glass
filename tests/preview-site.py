"""Validate the GitHub Pages preview and capture marketplace screenshots."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
SHOTS = DOCS / 'assets' / 'screenshots'
SHOTS.mkdir(parents=True, exist_ok=True)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def save_webp(png, path, quality=90):
    Image.open(BytesIO(png)).convert('RGB').save(path, 'WEBP', quality=quality, method=6)


def run():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(DOCS)))
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            page = browser.new_page(viewport={'width': 1600, 'height': 1050}, device_scale_factor=1)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{port}/?wall=sea&hue=auto&type=clear', wait_until='networkidle')
            page.wait_for_function("document.fonts && document.fonts.status === 'loaded'")
            page.wait_for_timeout(300)

            assert page.locator('#harness').count() == 1
            assert page.locator('.sidebar').is_visible()
            assert page.locator('.composer').is_visible()
            assert page.locator('#stage-shell').get_attribute('data-compare') == 'new'

            # Wallpaper, ink, text weight, compare mode and sliders.
            page.locator('#toolbar-walls [data-wall="dune"]').click()
            assert page.locator('#current-wall-name').inner_text() == '流沙'
            assert page.locator('body').get_attribute('data-ink') == 'light'
            page.locator('#toolbar-hues [data-hue="gold"]').click()
            assert page.locator('body').get_attribute('data-hue') == 'gold'
            page.locator('[data-type="bold"]').first.click()
            assert page.locator('body').get_attribute('data-type') == 'bold'
            page.locator('#compare-toggle').click()
            assert page.locator('#stage-shell').get_attribute('data-compare') == 'old'
            page.locator('#compare-toggle').click()
            assert page.locator('#stage-shell').get_attribute('data-compare') == 'new'
            page.locator('#blur-range').evaluate("e=>{e.value=36;e.dispatchEvent(new Event('input',{bubbles:true}))}")
            assert page.locator('body').evaluate("e=>e.style.getPropertyValue('--preview-blur')") == '36px'

            # Settings drawer opens and closes.
            page.locator('#settings-toggle').click()
            assert page.locator('#settings-drawer').is_visible()
            page.locator('#settings-close').click()
            assert page.locator('#settings-drawer').is_hidden()

            # Fullscreen preview class/API toggles without trapping the test page.
            page.locator('#fullscreen-toggle').click()
            page.wait_for_timeout(150)
            assert page.locator('#stage-shell').evaluate("e=>e.classList.contains('fullscreen')")
            if page.evaluate("!!document.fullscreenElement"):
                page.evaluate("document.exitFullscreen()")
            else:
                page.locator('#fullscreen-toggle').click()
            page.wait_for_timeout(150)
            assert not page.locator('#stage-shell').evaluate("e=>e.classList.contains('fullscreen')")

            # Reset visual settings before deterministic screenshot capture.
            page.evaluate("""() => {
              const input=document.querySelector('#blur-range'); input.value=28; input.dispatchEvent(new Event('input',{bubbles:true}));
              previewApp.setType('clear');
            }""")

            captures = [
                ('preview-sea.webp', 'sea', 'auto', False, 'clear'),
                ('preview-dune.webp', 'dune', 'gold', False, 'clear'),
                ('preview-ice.webp', '3', 'aqua', True, 'clear'),
                ('preview-rose.webp', '1', 'rose', False, 'bold'),
            ]
            for filename, wall, hue, settings, type_value in captures:
                page.evaluate("""([wall,hue,settings,type])=>{
                  previewApp.setSettings(false);
                  previewApp.setWallpaper(wall);
                  previewApp.setHue(hue);
                  previewApp.setType(type);
                  previewApp.setSettings(settings);
                }""", [wall, hue, settings, type_value])
                page.wait_for_timeout(450)
                png = page.locator('#stage-shell').screenshot()
                save_webp(png, SHOTS / filename)

            assert not errors, errors
            browser.close()

            # Responsive smoke check.
            browser = pw.chromium.launch()
            mobile = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
            mobile.goto(f'http://127.0.0.1:{port}/', wait_until='networkidle')
            assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert mobile.locator('#stage-shell').is_visible()
            browser.close()
    finally:
        server.shutdown()
    print('PASS preview website and screenshots')


if __name__ == '__main__':
    run()
