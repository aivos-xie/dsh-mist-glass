"""Run via check.py against test-app.ps1 -Effort. No inference request."""
exec(open('tests/app.py',encoding='utf-8-sig').read())
sample_guard()
p.set_default_timeout(6500)
session(1)
trigger=p.locator('[data-slot="conversation.input.model"] button[aria-haspopup=menu]').first
menu=p.locator('[data-model-menu]')
row=menu.locator('[data-mist-effort-cell]')
slider=menu.locator('[data-mist-effort]')
rail=menu.locator('.mg-effort-rail')
caption=trigger.locator('[class*="_triggerCaption"],[class*="_triggerEffort"]')
errors=[]
p.on('pageerror',lambda e:errors.append(str(e)))
def show():
    if not menu.count():press(trigger)
    menu.wait_for(state='visible')
    pause(180)
def model(name):
    show()
    if menu.get_attribute('role')=='menu':
        press(menu.locator(':scope > button[role=menuitem]').first)
    target=menu.locator('[data-provider-id=mist-demo][data-model-id='+name+']')
    target.wait_for(state='visible')
    press(target)
    menu.wait_for(state='detached')
    trigger.locator('[data-provider-id=mist-demo][data-model-id='+name+']').wait_for(state='attached')
    show()
def pos(index):
    rect=rail.bounding_box();r=rail.locator('.mg-effort-knob').evaluate('e=>e.offsetWidth/2')
    t=index/int(slider.get_attribute('aria-valuemax'))
    return rect['x']+r+(rect['width']-2*r)*t,rect['y']+rect['height']/2
def expect(level):
    p.wait_for_function("""level=>{
      const root=document.querySelector('[data-model-menu]'), el=root?.querySelector('[data-mist-effort]')
      return el?.getAttribute('aria-disabled')==='false' && el.getAttribute('aria-valuetext')===level &&
        !root.querySelector('[data-mist-preview]') &&
        root.querySelector('[data-mist-effort-cell] [class*="_cellValue"]')?.textContent===level
    }""",arg=level)
    assert caption.text_content()==level
    if level!='Off':
        assert caption.get_attribute('data-mist-strength')==menu.get_attribute('data-mist-strength')
    else:
        assert not caption.get_attribute('data-mist-strength')
def capture(name):
    p.mouse.move(70,95);pause(320)
    r=menu.bounding_box()
    x,y=int(r['x'])-38,int(r['y'])-24
    p.screenshot(path='checks/v33/'+name+'.png',clip={'x':x,'y':y,'width':int(r['width'])+76,'height':int(r['height'])+93},timeout=8000)
def wall_index(i):
    p.locator('#mist-panel .tile').nth(i).evaluate('e=>e.click()')
    pause(800)
def escape():
    p.keyboard.press('Escape')
    menu.wait_for(state='detached')
    pause(140)

# A fresh local directory contains a 4-stop, a 2-stop + Default, a non-reasoning,
# and a 7-stop model. All models are on the loopback-only mist-demo adapter.
model('flash')
slider.wait_for(state='visible')
assert slider.get_attribute('aria-valuemax')=='3'
assert rail.bounding_box()['height']==12
assert menu.evaluate("m=>getComputedStyle(m).position==='fixed'")
menu.locator('[class*="_material"][data-lg-optics=svg]').wait_for(state='attached')
rail.locator('.mg-effort-knob[data-lg-optics=svg]').wait_for(state='attached')
p.mouse.click(*pos(1));expect('Low')
p.mouse.move(*pos(1));p.mouse.down();p.mouse.move(*pos(3),steps=6)
pause(350)  # Wait through the post-selection catalog refresh while still dragging.
assert caption.inner_text()=='Low' and slider.get_attribute('aria-valuetext')=='Max'
p.keyboard.press('Escape');p.mouse.up();expect('Low')
p.mouse.move(*pos(1));p.mouse.down();p.mouse.move(*pos(3),steps=10);p.mouse.up();expect('Max')
wall_index(1);capture('mist-dune-max')
slider.press('ArrowLeft');expect('High')
wall_index(0);capture('mist-sea-high')
wall_index(4);capture('mist-ice-high')
escape()
assert caption.get_attribute('data-mist-strength')=='3'
show()
press(row)
menu.locator('[role=menuitemradio]').first.wait_for()
pause(160)
assert menu.evaluate("""m=>getComputedStyle(m).position==='fixed' &&
  [...m.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect()
     return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})""")
assert menu.locator('[aria-checked=true]').inner_text()=='High'
capture('mist-native-list')
press(menu.locator('[role=menuitemradio]').first)
menu.wait_for(state='detached')
show();expect('Off')
model('small')
assert slider.get_attribute('aria-valuemax')=='1'
p.mouse.click(*pos(1));expect('Medium')
model('basic')
assert not slider.is_visible() and not row.count()
model('full')
assert slider.get_attribute('aria-valuemax')=='6'
shades=[]
for i in (4,5,6):
    p.mouse.click(*pos(i))
    name=slider.get_attribute('aria-valuetext')
    expect(name)
    assert caption.get_attribute('data-mist-strength')==str(i-1)
    shades.append((caption.evaluate("e=>getComputedStyle(e).color"),
                   rail.locator('.mg-effort-fill').evaluate("e=>getComputedStyle(e).backgroundImage"),
                   rail.locator('.mg-effort-glints i:not([hidden])').count()))
    capture('mist-level-'+str(i))
    print(name,shades[-1][0],shades[-1][2])
assert all(len(set(column))==3 for column in zip(*shades)),shades
slider.press('Home');expect('Off')
slider.press('End');expect('Max')
model('flash')
p.mouse.click(*pos(2));expect('High')
escape()
assert not p.locator('.mg-effort-knob,[data-mist-effort-cell],.mg-effort-glints').count()
p.reload(wait_until='domcontentloaded',timeout=18000)
trigger.locator('[data-provider-id=mist-demo][data-model-id=flash]').wait_for(state='attached',timeout=15000)
assert caption.inner_text()=='High'
assert caption.get_attribute('data-mist-strength')=='3'
show();expect('High')
assert not errors,errors
print('OK real Harness menu, SVG, cancel, commit, native list, 2/4/7 stops, unsupported model, reload and caption')
