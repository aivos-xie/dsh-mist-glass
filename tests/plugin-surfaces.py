"""Offline Chromium fixture. Pass --installed to add the local plugin styles.
Only CSS literals are read, no plugin scripts or live settings are loaded.
"""
from pathlib import Path
import ast
import json
import re
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = """
<body data-mist data-mist-ink="light">
<div data-mist-zone="page">
  <section data-dsh-market-root data-dsh-market-plugins-tab="true" class="test_root">
    <div id="market-fresh" class="test_head">顶部</div>
    <div data-dshm-stuck="true" class="test_head"><button id="market" class="test_tab test_on">发现</button><div id="market-error" class="test_err">更新失败</div></div>
    <div id="marketcard" class="test_card test_cardEnter">插件市场</div>
  </section>
  <section data-plugin-tab="discover"><ul class="discover_cards"><li id="entry" class="discover_card" data-market-entry="demo"><button id="entry-open" class="discover_cardOpen">插件</button><span class="discover_cardEnd"><button id="entry-install" aria-disabled="true">安装</button></span></li></ul></section>
  <section data-dsh-market-root class="test_root"><article id="missing" class="test_irow test_irowMissing">未安装条目</article><article id="blocked" class="test_card test_cardBlocked">失败条目</article></section>
  <section id="fullmarket" data-dsh-market-root data-dsh-market-plugins-tab="true" data-dsh-market-tab="themes" data-dsh-market-fullscreen="true" class="test_root"><div id="full-sticky" class="test_stickyHead">全屏主题</div></section>
  <section class="dshpp-page">
    <nav class="dshpp-page-tabs"><button id="purge" aria-selected="true">状态</button></nav>
    <div id="sw" class="dshpp-sw is-on"><div id="warn" class="dshpp-warn">提示</div></div>
  </section>
  <section class="q2 q2-studio">
    <nav class="q2-nav"><button id="view" aria-pressed="true">图库</button></nav>
    <section class="q2-reference" id="reference"></section>
    <div class="q2-alert" id="error">错误</div>
    <div class="q2-overlay" id="overlay"><div class="q2-confirm" id="confirm">确认</div></div>
  </section>
  <div id="bot" class="bt-pane"><div class="bt-set-card" id="settings">选项</div></div>
  <section class="h3page"><nav class="h3nav"><button id="h3tab" aria-pressed="true">视频库</button></nav><article id="h3card" class="h3card"><div class="h3thumb"></div></article></section>
  <dialog id="h3dialog" class="h3dialog">详情</dialog>
  <button id="wide-switch" role="switch" aria-checked="false"><span>启用插件</span></button>
  <button id="thumb-switch" role="switch" aria-checked="true"><span class="host_thumb"></span></button>
  <div class="test_card" id="outside"></div>
</div>
</body>
"""


def local_styles():
    modules = Path.home() / '.dsh/profiles/desktop/node_modules'
    def read(path):
        return (modules / path).read_text('utf-8')
    market = read('dshmarket/client/client.js').split('const css = ', 1)[1]
    css, _ = json.JSONDecoder().raw_decode(market)
    prefix = re.search(r'\.([\w-]+)_root\{--dshm-', css)[1]
    purge = read('dsh-purge-community/client.js')
    for name in ['native', 'page']:
        literal = purge.split(f'var {name}_default = ', 1)[1].splitlines()[0]
        css += ast.literal_eval(literal.rstrip(';'))
    css += read('dsh-qwen-studio/lib/client.js').split('const STYLE = `', 1)[1].split('`;', 1)[0]
    css += read('ds-bot/client.js').split('var SHELL_CSS = `', 1)[1].split('`;', 1)[0]
    # Use the compiled module CSS. The source module contains uncompiled class
    # names and cannot reproduce the selector specificity used by Harness.
    discover = read('@deepseek-ai/dsh-client-ui-plugin-market/lib/client.js')
    start = discover.index('const css=`') + len('const css=`')
    end = discover.index('`;const tagId=', start)
    discover_css = discover[start:end]
    css += discover_css
    discover_prefix = re.search(r'\.([\w-]+)_cards\{', discover_css)[1]
    return css, prefix, discover_prefix


def run(page):
    installed, prefix, discover_prefix = local_styles() if '--installed' in sys.argv else ('', 'test', 'discover')
    page.route('**/*', lambda route: route.abort())
    fixture = FIXTURE.replace('test_', prefix + '_').replace('discover_', discover_prefix + '_')
    page.set_content(fixture)
    for name in ('theme', 'settings', 'palette', 'plugins'):
        page.add_style_tag(path=str(ROOT / 'src' / (name + '.css')))
    if installed:
        page.add_style_tag(content=installed)
    def style(selector, prop):
        return page.locator(selector).evaluate('(e,p)=>getComputedStyle(e).getPropertyValue(p)', prop)
    def alpha(selector):
        value = style(selector, 'background-color').strip()
        if value.startswith('rgba('):
            return float(value.rsplit(',', 1)[1].rstrip(') '))
        return 0.0 if value in ('transparent', 'rgba(0, 0, 0, 0)') else 1.0
    for ink in ['dark', 'light']:
        page.evaluate('v=>document.body.dataset.mistInk=v', ink)
        for tab in ['#market', '#view', '#purge']:
            assert style(tab, 'border-radius') == '999px', tab
            assert 'gradient' in style(tab, 'background-image'), tab
        for card in ['#marketcard', '#entry', '#sw', '#reference', '#settings']:
            assert style(card, 'border-radius') == '17px', card
            assert style(card, 'backdrop-filter') == 'none', card
        assert float(style('#missing', 'opacity')) < 1
        assert style('#market-error', 'border-radius') == '12px'
        assert style('#market-error', 'border-top-style') == 'solid'
        assert style('#market-error', 'color') != style('#marketcard', 'color')
        assert alpha('#market-fresh') < 0.15
        assert 'blur(' in style('#market', 'backdrop-filter')
        assert alpha('#fullmarket') < 0.25
        assert 'gradient' in style('#fullmarket', 'background-image')
        assert 'blur(' in style('#fullmarket', 'backdrop-filter')
        assert 'blur(' in style('#full-sticky', 'backdrop-filter')
        if installed:
            assert style('#blocked', 'border-top-color') != style('#marketcard', 'border-top-color')
            page.locator('#entry-open').focus()
            assert page.locator('#entry-open').evaluate('(e)=>getComputedStyle(e, "::after").content') not in ('none', 'normal')
        assert style('#h3card', 'border-radius') == '17px'
        assert 'blur(' in style('#h3card', 'backdrop-filter')
        assert style('#h3tab', 'border-radius') == '999px'
        assert float(style('#wide-switch', 'width').rstrip('px')) > 40
        assert style('#thumb-switch', 'width') == '40px'
        for modal in ['#overlay', '#confirm', '#bot', '[data-dshm-stuck]']:
            assert 'blur(' in style(modal, 'backdrop-filter'), modal
        if installed:
            assert style('#warn', 'color') != style('#error', 'color')
            assert style('#warn', 'color') != style('#sw', 'color')
        assert style('#outside', 'border-radius') != '17px'
    page.evaluate('document.body.removeAttribute("data-mist")')
    assert style('#sw', 'border-radius') != '17px'
    assert style('#view', 'border-radius') != '999px'
    print('PASS plugin surfaces', 'with installed CSS' if installed else 'fixture')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run(browser.new_page(reduced_motion='reduce'))
        browser.close()
