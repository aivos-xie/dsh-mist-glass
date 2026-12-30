"""DockKit may paint a native light tab behind Mist's light text, or vice versa."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    page.set_content('''
    <div role="tablist" data-dockkit-strip>
      <div data-dockkit-strip-tabs>
        <div data-dockkit-tab role="tab" tabindex="0" aria-selected="true">示例.txt
          <button data-dockkit-tab-close>×</button>
        </div>
        <div data-dockkit-tab role="tab" tabindex="-1" aria-selected="false">终端</div>
      </div>
    </div>
    <span class="nativeTag">Native content</span>
    ''')
    for name in ['theme.css', 'file-tabs.css']:
        page.add_style_tag(path=str(ROOT / 'src' / name))
    # Load the native theme last, as may happen when the pane is first opened.
    page.add_style_tag(content='''
    :root{--dsw-alias-markdown-tag:#f1f3f5}
    [data-dockkit-tab][aria-selected=true],.nativeTag{background:var(--dsw-alias-markdown-tag)}
    [data-dockkit-tab]:hover{background:var(--dsw-alias-interactive-bg-hover)}
    [data-dockkit-tab-quiet][aria-selected=true]{background:none}
    ''')
    tabs = page.get_by_role('tab')
    def fill(el):
        return el.evaluate('el=>getComputedStyle(el).backgroundColor')

    native = 'rgb(241, 243, 245)'
    assert fill(tabs.first) == native
    page.evaluate("document.body.setAttribute('data-mist','')")
    for ink, rgb in [('light', '6, 20, 32'), ('dark', '247, 251, 255')]:
        page.evaluate('ink=>document.body.dataset.mistInk=ink', ink)
        tabs.first.hover()
        assert fill(tabs.first) == f'rgba({rgb}, 0.36)'
        assert fill(page.locator('.nativeTag')) == native
        page.mouse.move(0, 0)
    page.keyboard.press('Tab')
    assert tabs.first.evaluate("el=>el.matches(':focus-visible') && getComputedStyle(el).outlineWidth==='2px'")
    page.evaluate("document.body.setAttribute('data-mist-contrast','')")
    tabs.first.evaluate("el=>el.ariaSelected='false'")
    tabs.last.evaluate("el=>el.ariaSelected='true'")
    assert fill(tabs.first) == 'rgba(0, 0, 0, 0)'
    assert fill(tabs.last) == 'rgba(247, 251, 255, 0.72)'
    tabs.last.evaluate("el=>el.setAttribute('data-dockkit-tab-quiet','')")
    assert fill(tabs.last) == 'rgba(0, 0, 0, 0)'
    page.evaluate("document.body.removeAttribute('data-mist')")
    tabs.first.evaluate("el=>el.ariaSelected='true'")
    assert fill(tabs.first) == native
    browser.close()
    print('PASS DockKit selected, hover, keyboard focus, contrast, quiet and uninstall')
