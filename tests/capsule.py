"""Exercise the real client against a small settings rail, with no account."""
from browser import load, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page(viewport={'width': 960, 'height': 640})
    p.set_default_timeout(4000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    load(p)
    p.evaluate("""()=>{
      document.body.insertAdjacentHTML('beforeend',`
        <div data-shortcut-modal="settings" role="dialog" style="z-index:1000">
          <nav><div class="test_navList" style="display:grid;gap:4px">
            <button class="test_navCell" aria-current="true" style="height:40px">
              <span class="test_navLabel">通用设置</span>
            </button>
            <button class="test_navCell" style="height:40px">模型</button>
          </div></nav>
          <div class="test_options"><div>内容</div></div>
        </div>`)
    }""")
    group = p.locator('[data-mist-track=nav]')
    lens = group.locator('[data-mist-capsule]')
    lens.wait_for()
    p.wait_for_timeout(420)
    rows = group.locator('button')
    original = rows.first.bounding_box()
    field = lens.evaluate('e=>e.style.getPropertyValue("--lg-filter")')
    assert field and lens.evaluate("e=>getComputedStyle(e).pointerEvents==='none'")
    assert lens.get_attribute('aria-hidden') == 'true'
    p.evaluate("""()=>{
      const lens=document.querySelector('[data-mist-track=nav] [data-mist-capsule]')
      window.samples=[]
      window.probe=new MutationObserver(()=>samples.push(lens.style.transform))
      probe.observe(lens,{attributes:true,attributeFilter:['style']})
    }""")
    rows.last.hover()
    p.wait_for_timeout(550)
    assert p.evaluate("samples.some(s=>s && s!=='scale(1, 1)' && s!=='scale(1)')")
    assert rows.first.bounding_box() == original
    assert rows.first.get_attribute('aria-current') == 'true'
    assert lens.evaluate('e=>e.style.getPropertyValue("--lg-filter")') == field
    first = lens.bounding_box()
    assert abs(first['y'] - rows.last.bounding_box()['y']) < 2
    p.mouse.move(6, 10)
    p.wait_for_timeout(550)
    assert abs(lens.bounding_box()['y'] - original['y']) < 1
    p.evaluate("probe.disconnect()")
    p.emulate_media(reduced_motion='reduce')
    rows.last.hover()
    p.wait_for_timeout(150)
    assert abs(lens.bounding_box()['y'] - original['y']) < 1
    rows.last.click()
    p.wait_for_timeout(120)
    assert rows.last.get_attribute('aria-current') == 'true'
    assert abs(lens.bounding_box()['y'] - rows.last.bounding_box()['y']) < 1
    p.locator('#lens').evaluate('e=>e.click()')
    assert lens.evaluate('e=>getComputedStyle(e).backdropFilter.startsWith("blur(")')
    p.evaluate("cleanup()")
    assert not p.locator('[data-mist-capsule],[data-mist-track],svg filter').count()
    assert not errors, errors
    browser.close()
    print('PASS spring, hit areas, lens reuse, return, reduced motion, CSS fallback and cleanup')
