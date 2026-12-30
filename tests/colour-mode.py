"""Exercise the built theme's mode switch, overrides and scoped persistence."""
from browser import load
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 980, "height": 720}, reduced_motion="reduce")
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    standard = page.locator('[data-colour-mode="standard"]')
    colorful = page.locator('[data-colour-mode="colorful"]')
    modes = page.get_by_role("group", name="文字配色")
    note = page.locator("#mg-mode-note")
    scope = page.locator("#mg-scope")
    contrast = page.locator("#contrast")
    palette = """() => ['primary','secondary','tertiary','caption','dimmed','link']
      .map(role => getComputedStyle(document.body).getPropertyValue('--mist-type-'+role)).join('/')"""

    def open_panel():
        page.keyboard.press("Alt+Shift+g")
        page.locator("[data-tab=glass]").click()
        assert modes.get_by_role("button").count() == 17
        assert modes.get_by_role("button",name="彩色字体",exact=True).count()==1
        assert modes.get_attribute("aria-describedby") == "mg-mode-note"

    def prefs():
        return page.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2'))")

    def expect_mode(value, blocked=False):
        assert modes.locator('[aria-pressed=true]').count()==1
        assert standard.get_attribute("aria-pressed") == str(value == "standard").lower()
        assert colorful.get_attribute("aria-pressed") == str(value == "colorful").lower()
        assert colorful.is_enabled()
        assert page.locator('body[data-mist-contrast]').count()==int(blocked)
        assert page.locator('[data-type="clear"]').get_attribute("aria-pressed") == "true"

    def select_wall(index):
        page.locator("[data-tab=wall]").click()
        page.locator("#wall .grid:not(#mg-collection) .tile").nth(index).click()
        page.locator("[data-tab=glass]").click()

    load(page)
    # An old global record and a damaged wallpaper override must both default safely.
    page.evaluate("""() => localStorage.setItem('dsh.mist.v2',
      JSON.stringify({index:0, wallColours:{'paper-1':{mode:'bogus'}}}))""")
    load(page)
    open_panel()
    expect_mode("standard")
    # Non-default host sizes catch accidental hard-coded 14/15/16 px rules.
    page.evaluate("""() => {
      document.body.style.setProperty('--dsh-content-font-size','17px')
      document.body.style.setProperty('--dsh-content-font-size-secondary','15px')
      const root=document.createElement('div')
      root.setAttribute('data-chat-flow','')
      root.innerHTML='<div class="x_markdown" id="prose"><p>示例 <strong>重点</strong> <code>sample</code></p>'+
        '<table><tr><th>标题</th><td>正文</td></tr></table></div><div data-message-bubble>提问</div>'
      document.querySelector('[data-phase=active]').append(root)
      const css=document.createElement('style')
      css.textContent='.x_markdown,[data-message-bubble],[data-composer-input]{font:400 var(--dsh-content-font-size) system-ui}'+
        '.x_markdown td,.x_markdown th{font-size:var(--dsh-content-font-size-secondary)}'
      document.head.prepend(css)
    }""")
    for emphasis, step, weight in [('normal',0,'400'), ('bold',2,'600'), ('clear',1,'500')]:
        page.locator(f'[data-type={emphasis}]').click()
        styles = page.evaluate("""() => ['#prose p','[data-message-bubble]','#editor','#prose td','#prose th','#prose strong','#prose code'].map(s=>{
          const cs=getComputedStyle(document.querySelector(s))
          return [parseFloat(cs.fontSize),cs.fontWeight,cs.textShadow]
        })""")
        assert [s[0] for s in styles[:5]] == [17+step]*3+[15+step]*2, (emphasis,styles)
        assert all(s[1]==weight for s in styles[:4]), (emphasis,styles)
        assert [s[1] for s in styles[4:]] == ['700' if step else '600','700','400'], (emphasis,styles)
        assert all(s[2]=='none' for s in styles), (emphasis,styles)
    assert page.locator(".mg-families [data-family]").count() == 17
    baseline = page.evaluate(palette)
    standard.press("ArrowRight")
    assert colorful.evaluate('e=>document.activeElement===e')
    page.keyboard.press("Enter")
    expect_mode("colorful")
    assert prefs()["mode"] == "colorful"
    page.wait_for_function(f"before => ({palette})() !== before", arg=baseline)
    colorful.press("Home")
    page.keyboard.press("Enter")
    expect_mode("standard")
    colorful.click()
    expect_mode("colorful")

    # Choosing a fixed tint and returning to colorful takes one click each.
    page.locator("[data-family=indigo]").click()
    expect_mode("indigo")
    assert "固定" in note.inner_text()
    page.locator("[data-ink=light]").click()
    colorful.click()
    expect_mode("colorful")
    assert prefs()['ink']=='light' and prefs()['family']=='auto'
    page.locator("[data-ink=auto]").click()
    expect_mode("colorful")
    contrast.click()
    expect_mode("colorful", blocked=True)
    assert "增强对比度" in note.inner_text()
    contrast.click()
    expect_mode("colorful")
    page.emulate_media(contrast="more")
    page.wait_for_function("document.querySelector('#contrast').disabled")
    expect_mode("colorful", blocked=True)
    assert "系统" in note.inner_text()
    page.emulate_media(contrast="no-preference")
    page.wait_for_function("!document.querySelector('#contrast').disabled")
    expect_mode("colorful")

    select_wall(1)
    expect_mode("standard")
    assert scope.get_attribute("aria-pressed") == "true"
    scope.click()
    expect_mode("colorful")
    select_wall(0)
    scope.click()
    standard.click()
    expect_mode("standard")
    assert prefs()["mode"] == "colorful"
    assert prefs()["wallColours"]["paper-0"]["mode"] == "standard"
    select_wall(2)
    expect_mode("colorful")
    load(page)
    open_panel()
    expect_mode("colorful")
    select_wall(0)
    expect_mode("standard")
    scope.click()
    expect_mode("colorful")
    page.locator("#reset").click()
    expect_mode("standard")
    assert not prefs()["wallColours"]
    assert not errors, errors
    browser.close()
    print("OK colour modes, keyboard, live palette, locks, contrast, wallpaper preferences and reset")
