"""Authentic renderer screenshots of the isolated Harness sample chat."""
exec(open('tests/app.py',encoding='utf-8-sig').read())
sample_guard()
dismiss()
def idle():
    p.mouse.click(335,180)
    p.mouse.move(4,4)
    pause(220)
def note(name):
    print(name, p.evaluate("()=>[...document.querySelectorAll('[data-mist-zone]')].map(n=>n.dataset.mistZone+'='+n.dataset.mistInk)"))
    shot(name,620)
def preference():
    setting()
    p.locator('[data-shortcut-modal=settings] [class$="_options"]').first.evaluate("e=>e.scrollTop=402")
    p.mouse.move(3,3)
    pause(410)
def basic_check():
    assert p.locator('[data-mist-zone=reading]').count()
    assert p.locator('[data-composer-card][data-lg-optics=svg]').count()
    assert p.locator('[data-mist-zone=reading]').evaluate("""e=>getComputedStyle(e,'::before').backdropFilter.includes('blur(')""")
    assert p.locator('[data-message-bubble]').first.evaluate("e=>getComputedStyle(e).backdropFilter.includes('blur(')")
    assert p.locator('[data-turn-process]').first.evaluate("e=>getComputedStyle(e).backdropFilter.includes('blur(')")
    assert p.locator('[data-slot="conversation.header"] header').first.evaluate("e=>getComputedStyle(e).backdropFilter.includes('blur(')")
session(0)
wall(0)
idle()
basic_check()
note('final-sea')
menu=p.locator('[data-windows-menu] [role=menuitem]').first
press(menu);pause(410)
b=p.locator('#mist-menu [data-cmd=settings]').bounding_box()
p.mouse.move(b['x']+56,b['y']+16,steps=4)
note('final-menu')
press('#mist-menu [data-cmd=settings]');pause(510)
preference()
for sel in ['[data-shortcut-modal=settings]','[data-shortcut-modal=settings] nav','[data-shortcut-modal=settings] [class$="_card"]','[data-shortcut-modal=settings] [class$="_selector"]']:
    assert p.locator(sel).first.evaluate("e=>getComputedStyle(e).backdropFilter.includes('blur(')"),sel
note('final-settings')
press(p.locator('[data-shortcut-modal=settings] [class$="_selector"]').nth(2))
p.mouse.move(4,5)
note('final-popup')
dismiss()
idle()
press('#mist-open')
pause(450)
p.mouse.move(440,660)
note('final-wall')
press('#mist-panel [data-tab=glass]')
p.mouse.move(440,660)
note('final-options')
press('#mist-panel #close')
for idx,n in [(1,'sand'),(2,'sky'),(6,'sunset')]:
    wall(idx);idle()
    note('final-'+n)
    if idx==6:
        assert p.locator('[data-mist-zone=sidebar]').get_attribute('data-mist-ink')=='light'
        assert p.locator('[data-mist-zone=reading]').get_attribute('data-mist-ink')=='dark'
        preference();note('final-sunset-settings');dismiss()
wall(0);session(1);idle()
note('final-code')
session(0);idle()
print('gallery complete')
