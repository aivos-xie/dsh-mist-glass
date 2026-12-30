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
    <div data-dshm-stuck="true" class="test_head"><button id="market" class="test_tab test_on">发现</button></div>
    <div id="marketcard" class="test_card test_cardEnter">插件市场</div>
  </section>
  <section data-plugin-tab="discover"><li id="entry" data-market-entry="demo">插件</li></section>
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
    css += read('@deepseek-ai/dsh-client-ui-plugin-market/src/client/DiscoverSection.module.css')
    return css, prefix


def run(page):
    installed, prefix = local_styles() if '--installed' in sys.argv else ('', 'test')
    page.route('**/*', lambda route: route.abort())
    page.set_content(FIXTURE.replace('test_', prefix + '_'))
    for name in ('theme', 'settings', 'palette', 'plugins'):
        page.add_style_tag(path=str(ROOT / 'src' / (name + '.css')))
    if installed:
        page.add_style_tag(content=installed)
    def style(selector, prop):
        return page.locator(selector).evaluate('(e,p)=>getComputedStyle(e).getPropertyValue(p)', prop)
    for ink in ['dark', 'light']:
        page.evaluate('v=>document.body.dataset.mistInk=v', ink)
        for tab in ['#market', '#view', '#purge']:
            assert style(tab, 'border-radius') == '999px', tab
            assert 'gradient' in style(tab, 'background-image'), tab
        for card in ['#marketcard', '#entry', '#sw', '#reference', '#settings']:
            assert style(card, 'border-radius') == '17px', card
            assert style(card, 'backdrop-filter') == 'none', card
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
