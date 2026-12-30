"""Offline regression for the official Discover tab.

Use --installed to check against the CSS in the local official client bundle.
No Harness plugin code runs and fixture buttons only update the test document.
"""
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = Path.home() / ".dsh/profiles/desktop/node_modules/@deepseek-ai/dsh-client-ui-plugin-market"
NATIVE = """
:root {
  --dsw-radius-lg:16px; --dsw-radius-xl:20px; --dsw-radius-md:12px;
  --dsw-focus-ring-width:2px; --dsw-focus-ring-color:#285ad0;
  --dsw-alias-label-primary:#20222b; --dsw-alias-label-secondary:#484e5e;
  --dsw-alias-label-tertiary:#515968; --dsw-alias-link:#25499d;
  --dsw-alias-interactive-bg-hover:#e6edf9; --dsw-alias-border-l2:#b2b9c9;
  --dsw-alias-state-warn-primary:#814700; --dsw-alias-state-warn-tertiary:#ffe7b3;
  --dsw-alias-state-error-primary:#9a1e2b;
}
body { margin:0; font:14px/1.5 system-ui; color:var(--dsw-alias-label-primary) }
main { width:min(700px, calc(100% - 32px)); padding:20px; margin:0 auto }
[hidden] { display:none !important }
.control { border:1px solid #b2b9c9; border-radius:8px; padding:4px 10px; background:#fff; color:#20222b }
.control[aria-pressed="true"],.control[aria-expanded="true"] { background:#e2ebff }
[role="dialog"] { position:fixed; z-index:2; top:20%; left:25%; padding:20px; background:#fff }
#document pre { background:#172a27; color:#b0f0bf; border-radius:4px }
"""
# The fixture fallback keeps the native focus overlay and install action's own
# hit area. The installed mode adds the official CSS instead.
FALLBACK = """
.fixture_section,.fixture_detail { display:flex; flex-direction:column; gap:16px }
.fixture_toolbar,.fixture_categories,.fixture_detailHead,.fixture_versionRow { display:flex; align-items:center; gap:8px }
.fixture_cards,.fixture_versions { margin:0; padding:0; list-style:none }
.fixture_card { display:flex; position:relative; align-items:center; gap:14px; padding:8px; border-radius:var(--dsw-radius-xl) }
.fixture_card:hover { background:var(--dsw-alias-interactive-bg-hover) }
.fixture_icon { display:inline-flex; align-items:center; justify-content:center; width:48px; height:48px; flex:none }
.fixture_main { display:flex; flex:1; flex-direction:column; min-width:0 }
.fixture_cardOpen { padding:0; border:0; background:transparent; color:inherit; font:inherit; cursor:pointer }
.fixture_cardOpen::after { content:''; position:absolute; inset:0; border-radius:var(--dsw-radius-xl) }
.fixture_cardOpen:focus-visible { outline:none }
.fixture_cardOpen:focus-visible::after { outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color); outline-offset:2px }
.fixture_cardEnd { position:relative; z-index:1; flex:none }
.fixture_blocked { opacity:.5; cursor:not-allowed }
.fixture_error { color:var(--dsw-alias-state-error-primary) }
.fixture_notice { background:var(--dsw-alias-state-warn-tertiary); color:var(--dsw-alias-label-secondary) }
.fixture_notice > svg { color:var(--dsw-alias-state-warn-primary) }
.fixture_versionRow { border-bottom:0.5px solid var(--dsw-alias-border-l2); padding:8px 0 }
.fixture_link { color:var(--dsw-alias-link) }
"""
FIXTURE = """
<!doctype html><meta charset="utf-8"><html lang="zh-CN">
<body>
<main data-mist-zone="page">
  <div id="mount"></div>
  <template id="discover">
    <div class="fixture_section" data-plugin-tab="discover">
      <div id="listing">
        <div class="fixture_toolbar" data-discover-toolbar>
          <button id="sources" class="control fixture_marketButton" aria-haspopup="menu" aria-expanded="false">官方市场</button>
          <input type="search" class="fixture_search" aria-label="搜索插件">
        </div>
        <div class="fixture_categories" role="group" aria-label="分类">
          <button id="all" class="control" aria-pressed="true">全部</button>
          <button id="theme" class="control" aria-pressed="false">主题</button>
        </div>
        <p id="error" class="fixture_error" role="alert" hidden>市场获取失败</p>
        <ul class="fixture_cards" aria-busy="false">
          <li id="card" class="fixture_card" data-market-entry="not-installed-example">
            <span class="fixture_icon" aria-hidden="true">◎</span>
            <div class="fixture_main">
              <div class="fixture_titleRow">
                <button id="card-open" type="button" class="fixture_cardOpen" aria-label="查看未安装插件详情">示例插件</button>
              </div>
              <span id="card-description" class="fixture_description">来自市场的插件简介</span>
              <span class="fixture_meta">v2.1.0</span>
            </div>
            <div class="fixture_cardEnd">
              <button id="install" class="control" aria-label="安装示例插件">安装</button>
            </div>
          </li>
          <li id="blocked-card" class="fixture_card" data-market-entry="requires-new-runtime">
            <span class="fixture_icon" aria-hidden="true">◈</span>
            <div class="fixture_main">
              <div class="fixture_titleRow">
                <button id="blocked-open" type="button" class="fixture_cardOpen">需要新版 Harness 的插件</button>
              </div>
              <span class="fixture_description">需要升级后安装</span>
            </div>
            <div class="fixture_cardEnd">
              <button id="blocked-install" class="control fixture_blocked" aria-disabled="true" aria-label="安装不兼容插件">安装</button>
            </div>
          </li>
        </ul>
      </div>
      <template id="entry">
        <div class="fixture_detail" data-market-detail="not-installed-example">
          <button id="back" class="fixture_crumb" type="button">返回列表</button>
          <div id="detail-head" class="fixture_detailHead">
            <span class="fixture_icon" aria-hidden="true">◎</span>
            <div class="fixture_main"><h3 class="fixture_detailTitle">示例插件</h3></div>
            <button id="detail-install" class="control">安装</button>
          </div>
          <p class="fixture_detailDescription">兼容版本与来源</p>
          <div id="document" class="fixture_detailDocument"><pre><code>nativeApi()</code></pre></div>
          <section id="versions" class="fixture_detailSection">
            <h4>版本</h4>
            <ul class="fixture_versions">
              <li id="version" class="fixture_versionRow" data-market-version="2.1.0">
                <div class="fixture_main"><span class="fixture_strong">2.1.0</span></div>
                <button id="version-install" class="control">安装此版本</button>
              </li>
              <li id="unsupported-version" class="fixture_versionRow" data-market-version="3.0.0">
                <div class="fixture_main"><span class="fixture_strong">3.0.0</span><span class="fixture_meta">不兼容</span></div>
              </li>
            </ul>
          </section>
          <section id="facts" class="fixture_detailSection">
            <h4>来源</h4>
            <dl class="fixture_facts"><div><dt>主页</dt><dd><a class="fixture_link" href="#source">插件主页</a></dd></div></dl>
          </section>
        </div>
      </template>
    </div>
  </template>
  <template id="confirmation">
    <div id="confirm" role="dialog" aria-modal="true" aria-label="确认安装" class="fixture_dialog">
      <div class="fixture_dialogBody"><p class="fixture_notice" role="note">
        <svg id="warning-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path fill="currentColor" d="M8 1 16 15H0Z"></path>
        </svg>
        确认安装来源
      </p></div>
      <button id="cancel" class="control">取消</button>
    </div>
  </template>
  <div id="portal" data-dsh-market-portal></div>
  <div id="unrelated" data-market-entry="outside">非市场</div>
  <button id="unrelated-control" class="control" aria-pressed="true">另一页面的状态</button>
</main>
<script>
const byId = id => document.getElementById(id);
function showTemplate(id, parent) { parent.append(byId(id).content.cloneNode(true)); }
document.body.addEventListener('click', event => {
  const id = event.target.closest('button')?.id;
  if (id === 'sources') {
    byId(id).setAttribute('aria-expanded', String(byId(id).getAttribute('aria-expanded') === 'false'));
  } else if (id === 'theme') {
    byId('all').setAttribute('aria-pressed', 'false');
    byId('theme').setAttribute('aria-pressed', 'true');
  } else if (id === 'card-open') {
    byId('listing').hidden = true;
    showTemplate('entry', byId('listing').parentElement);
    byId('back').focus();
  } else if (id === 'back') {
    byId('back').parentElement.remove();
    byId('listing').hidden = false;
    byId('card-open').focus();
  } else if (['install', 'detail-install', 'version-install'].includes(id)) {
    showTemplate('confirmation', byId('portal'));
    byId('confirm').dataset.openedBy = id;
    byId('cancel').focus();
  } else if (id === 'cancel') {
    const opener = byId('confirm').dataset.openedBy;
    byId('confirm').remove();
    byId(opener).focus();
  }
});
</script>
"""


def market_styles():
    if "--installed" not in sys.argv:
        return "fixture", FALLBACK
    bundle = (PACKAGE / "lib/client.js").read_text("utf-8")
    match = re.search(r"const css\s*=\s*`(\.([\w-]+)_section\{[^`]+)`", bundle)
    assert match, "DiscoverSection CSS was not found inside the installed client"
    return match[2], match[1]


def run(page, prefix, native_market):
    page.route("**/*", lambda route: route.abort())
    page.set_content(FIXTURE.replace("fixture_", prefix + "_"))
    page.add_style_tag(content=NATIVE)
    for name in ("theme", "settings", "palette", "plugins"):
        page.add_style_tag(path=str(ROOT / "src" / f"{name}.css"))
    # Match the order where the optional module injects its stylesheet later.
    page.add_style_tag(content=native_market)

    def css(selector, prop, pseudo=None):
        return page.locator(selector).evaluate(
            "(node,[property,pseudo])=>getComputedStyle(node,pseudo).getPropertyValue(property)", [prop, pseudo]
        )

    def glass(selector):
        assert "gradient(" in css(selector, "background-image"), selector
        assert css(selector, "backdrop-filter") == "none", selector

    def native(selector, *props):
        return tuple(css(selector, prop) for prop in props)

    page.evaluate("document.body.setAttribute('data-mist', '')")
    assert page.locator("[data-plugin-tab=discover]").count() == 0
    # Discover and its data-only entries can arrive after the theme.
    page.evaluate("showTemplate('discover', byId('mount'))")
    for ink, warning, error in (
        ("light", "rgb(255, 220, 151)", "rgb(255, 184, 189)"),
        ("dark", "rgb(112, 64, 0)", "rgb(159, 20, 43)"),
    ):
        page.evaluate("ink=>document.body.dataset.mistInk=ink", ink)
        if ink == "dark":
            page.locator("#back").click()
        for card in ("#card", "#blocked-card"):
            glass(card)
            assert css(card, "border-radius") == "17px", card
        before_hover = native("#card", "background-image", "background-color")
        # The card-open button deliberately owns the full-card hit area. Force
        # the pointer move so this test observes the card hover state without
        # changing the component's click routing.
        page.locator("#card-description").hover(force=True)
        assert native("#card", "background-image", "background-color") != before_hover
        assert css("#blocked-install", "opacity") == "0.5"
        assert css("#blocked-install", "cursor") == "not-allowed"
        assert page.locator("#blocked-install").get_attribute("aria-disabled") == "true"
        page.evaluate("byId('blocked-install').click()")
        assert page.get_by_role("dialog").count() == 0
        assert css("#unrelated", "background-image") == "none"
        assert css("#unrelated-control", "background-image") == "none"

        page.locator("#install").click()
        assert page.get_by_role("dialog").get_attribute("data-opened-by") == "install"
        assert page.locator("[data-market-detail]").count() == 0
        assert "blur(" in css("#confirm", "backdrop-filter")
        assert css("#warning-icon", "color") == warning
        assert css("#confirm [role=note]", "background-color") != "rgb(255, 231, 179)"
        page.locator("#cancel").click()
        assert page.locator("#install").evaluate("node=>node===document.activeElement")

        page.evaluate("byId('error').hidden = false")
        assert css("#error", "color") == error
        assert css("#error", "color") != css("#card-description", "color")
        page.evaluate("byId('error').hidden = true")

        page.locator("#install").focus()
        page.keyboard.press("Shift+Tab")
        assert page.locator("#card-open").evaluate("node=>node.matches(':focus-visible')")
        assert css("#card-open", "outline-style", "::after") == "solid"
        assert css("#card-open", "outline-width", "::after") == "2px"
        if ink == "light":
            page.keyboard.press("Enter")
        else:
            # Click the description within the title button's full-card hit area.
            bounds = page.locator("#card-description").bounding_box()
            page.mouse.click(bounds["x"] + 4, bounds["y"] + bounds["height"] / 2)
        assert page.get_by_role("dialog").count() == 0
        for panel in ("#detail-head", "#versions", "#facts"):
            glass(panel)
        assert css("#version", "border-bottom-style") == "solid"
        assert page.locator("#unsupported-version button").count() == 0
        assert css("#document pre", "background-color") == "rgb(23, 42, 39)"
        assert css("#document pre", "color") == "rgb(176, 240, 191)"
        page.locator("#version-install").click()
        assert page.get_by_role("dialog").get_attribute("data-opened-by") == "version-install"
        page.locator("#cancel").click()

    page.locator("#back").click()
    assert "gradient(" in css("#all", "background-image")
    assert css("#theme", "background-image") == "none"
    page.locator("#theme").click()
    assert css("#all", "background-image") == "none"
    assert "gradient(" in css("#theme", "background-image")
    page.locator("#sources").click()
    assert page.locator("#sources").get_attribute("aria-expanded") == "true"
    assert "gradient(" in css("#sources", "background-image")

    page.evaluate("document.body.removeAttribute('data-mist')")
    page.mouse.move(0, 0)
    assert css("#card", "border-radius") == "20px"
    assert css("#card", "background-image") == "none"
    assert css("#sources", "background-image") == "none"
    assert css("#theme", "background-image") == "none"
    assert css("#theme", "background-color") == "rgb(226, 235, 255)"
    assert page.locator("#theme").get_attribute("aria-pressed") == "true"
    assert page.locator("#sources").get_attribute("aria-expanded") == "true"
    page.locator("#install").click()
    assert css("#confirm", "backdrop-filter") == "none"
    assert css("#confirm [role=note]", "background-color") == "rgb(255, 231, 179)"


if __name__ == "__main__":
    prefix, native_market = market_styles()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run(browser.new_page(reduced_motion="reduce"), prefix, native_market)
        browser.close()
    print("PASS official Discover with installed CSS" if "--installed" in sys.argv else "PASS offline Discover fixture")
