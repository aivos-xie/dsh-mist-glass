from playwright.sync_api import sync_playwright
import sys
pw=sync_playwright().start()
browser=pw.chromium.connect_over_cdp('http://127.0.0.1:49763',timeout=5000)
pages=browser.contexts[0].pages
for i,q in enumerate(pages):print(i,q.url.split('?')[0][:70],q.locator('#mist-open').count(),q.locator('[data-slot=root]').count())
p=next((q for q in pages if q.locator('[data-slot=root]').count()),pages[-1])
exec(sys.argv[1])
pw.stop()
