"""Regression tests for the narrow dsh-market Desktop compatibility layer."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def run_desktop(page):
    page.route('http://market.test/', lambda route: route.fulfill(content_type='text/html', body='<!doctype html><body><script>window.dshDesktop={}</script></body>'))
    page.goto('http://market.test/')
    page.add_script_tag(path=str(ROOT / 'src' / 'market-compat.js'))
    page.evaluate("""() => {
      localStorage.setItem('dshm-queue-v1', JSON.stringify([
        {kind:'update', name:'@deepseek-ai/dsh-experimental-plugin-market-bundle'},
        {kind:'update', name:'ds-bot'},
        {kind:'install', name:'community-plugin', url:'https://example.test/plugin'}
      ]));
      sessionStorage.setItem('dshm-updating', JSON.stringify({name:'@deepseek-ai/dsh-experimental-plugin-market-bundle'}));
      const payloads = {
        '/dsh-market/updates': {updates: {
          '@deepseek-ai/dsh-experimental-plugin-market-bundle': {kind:'npm', version:'0.2.2-rc.5', latest:'0.4.0', updateAvailable:true, eligibleVersion:'0.4.0', compatibleVersion:'0.4.0'},
          'ds-bot': {kind:'npm', version:'0.4.6', latest:'0.5.0', updateAvailable:true, eligibleVersion:'0.5.0'}
        }},
        '/dsh-market/update-notifications': {enabled:true, checking:false, updateExempt:[], disabled:[], blocked:[], boot:'test', updates:{
          '@deepseek-ai/dsh-experimental-plugin-market-bundle': {kind:'npm', version:'0.2.2-rc.5', latest:'0.4.0', updateAvailable:true, eligibleVersion:'0.4.0'},
          'ds-bot': {kind:'npm', version:'0.4.6', latest:'0.5.0', updateAvailable:true}
        }},
        '/dsh-market/status': {boot:'test', installed:{
          '@deepseek-ai/dsh-experimental-plugin-market-bundle':'0.2.2-rc.5',
          'ds-bot':'0.4.6'
        }},
        '/dsh-market/installed': {installed:{
          '@deepseek-ai/dsh-experimental-plugin-market-bundle':'0.2.2-rc.5',
          'ds-bot':'0.4.6',
          'dshmarket':'1.89.3'
        }, bundles:['@deepseek-ai/dsh-experimental-plugin-market-bundle','ds-bot'], present:['@deepseek-ai/dsh-experimental-plugin-market-bundle','ds-bot'], activation:{
          '@deepseek-ai/dsh-experimental-plugin-market-bundle':{state:'active'}, 'ds-bot':{state:'active'}
        }, installTimes:{'@deepseek-ai/dsh-experimental-plugin-market-bundle':1, 'ds-bot':2}},
        '/dsh-market/api/v1/updates/summary': {checked:3, updatable:2, packages:[
          {name:'@deepseek-ai/dsh-experimental-plugin-market-bundle', latestVersion:'0.4.0'},
          {name:'ds-bot', latestVersion:'0.5.0'}
        ]},
        '/dsh-market/api/v1/updates': {package:{name:'@deepseek-ai/dsh-experimental-plugin-market-bundle', latestVersion:'0.4.0', updateAvailable:true}},
        'https://example.test/untouched': {ok:true}
      };
      window.__calls = [];
      window.fetch = async (input, init={}) => {
        const path = new URL(typeof input === 'string' ? input : input.url, location.href).pathname;
        window.__calls.push({path, method:init.method || 'GET'});
        if (path === '/dsh-market/update') return new Response(JSON.stringify({ok:true, updated:true}), {status:200, headers:{'content-type':'application/json'}});
        return new Response(JSON.stringify(payloads[path] ?? {ok:true}), {status:200, headers:{'content-type':'application/json'}});
      };
      window.__originalFetch = window.fetch;
      window.stopCompat = setupMarketCompatibility();
    }""")
    queue = page.evaluate("JSON.parse(localStorage.getItem('dshm-queue-v1'))")
    assert [item['name'] for item in queue] == ['ds-bot', 'community-plugin'], queue
    assert page.evaluate("sessionStorage.getItem('dshm-updating')") is None

    updates = page.evaluate("fetch('/dsh-market/updates').then(r=>r.json())")['updates']
    assert updates['@deepseek-ai/dsh-experimental-plugin-market-bundle']['updateAvailable'] is False
    assert updates['@deepseek-ai/dsh-experimental-plugin-market-bundle']['latest'] is None
    assert 'eligibleVersion' not in updates['@deepseek-ai/dsh-experimental-plugin-market-bundle']
    assert updates['ds-bot']['updateAvailable'] is True

    notice = page.evaluate("fetch('/dsh-market/update-notifications').then(r=>r.json())")
    assert notice['updates']['@deepseek-ai/dsh-experimental-plugin-market-bundle']['updateAvailable'] is False
    assert notice['updates']['ds-bot']['updateAvailable'] is True

    status = page.evaluate("fetch('/dsh-market/status').then(r=>r.json())")
    assert '@deepseek-ai/dsh-experimental-plugin-market-bundle' not in status['installed']
    assert status['installed']['ds-bot'] == '0.4.6'

    installed = page.evaluate("fetch('/dsh-market/installed').then(r=>r.json())")
    assert '@deepseek-ai/dsh-experimental-plugin-market-bundle' not in installed['installed']
    assert installed['installed']['ds-bot'] == '0.4.6'
    assert installed['bundles'] == ['ds-bot']
    assert installed['present'] == ['ds-bot']
    assert '@deepseek-ai/dsh-experimental-plugin-market-bundle' not in installed['activation']

    before = page.evaluate("window.__calls.length")
    guarded = page.evaluate("""fetch('/dsh-market/update',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'@deepseek-ai/dsh-experimental-plugin-market-bundle'})}).then(r=>r.json())""")
    assert guarded == {'ok': True, 'skipped': 'current', 'hostManaged': True}, guarded
    assert page.evaluate("window.__calls.length") == before
    passthrough = page.evaluate("""fetch('/dsh-market/update',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'ds-bot'})}).then(r=>r.json())""")
    assert passthrough == {'ok': True, 'updated': True}
    assert page.evaluate("window.__calls.length") == before + 1

    summary = page.evaluate("fetch('/dsh-market/api/v1/updates/summary').then(r=>r.json())")
    assert summary['updatable'] == 1 and [p['name'] for p in summary['packages']] == ['ds-bot'], summary
    single = page.evaluate("fetch('/dsh-market/api/v1/updates?name=x').then(r=>r.json())")
    assert single['package']['updateAvailable'] is False and single['package']['latestVersion'] is None, single
    untouched = page.evaluate("fetch('https://example.test/untouched').then(r=>r.json())")
    assert untouched == {'ok': True}

    page.evaluate("window.stopCompat()")
    assert page.evaluate("window.fetch === window.__originalFetch")
    before = page.evaluate("window.__calls.length")
    page.evaluate("fetch('/dsh-market/update',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'@deepseek-ai/dsh-experimental-plugin-market-bundle'})}).then(r=>r.json())")
    assert page.evaluate("window.__calls.length") == before + 1


def run_web(page):
    page.route('http://market.test/', lambda route: route.fulfill(content_type='text/html', body='<!doctype html><body></body>'))
    page.goto('http://market.test/')
    page.add_script_tag(path=str(ROOT / 'src' / 'market-compat.js'))
    result = page.evaluate("""async () => {
      window.fetch = async () => new Response(JSON.stringify({installed:{'@deepseek-ai/dsh-experimental-plugin-market-bundle':'0.2.2'}}),{status:200,headers:{'content-type':'application/json'}});
      const original = window.fetch;
      const stop = setupMarketCompatibility();
      const body = await fetch('/dsh-market/installed').then(r=>r.json());
      stop();
      return {unchanged:window.fetch===original, body};
    }""")
    assert result['unchanged'] is True
    assert '@deepseek-ai/dsh-experimental-plugin-market-bundle' in result['body']['installed']


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run_desktop(browser.new_page())
        run_web(browser.new_page())
        browser.close()
    print('PASS market desktop compatibility')
