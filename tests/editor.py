"""Exercises the real Lexical editor only against the synthetic test profile."""
exec(open('tests/app.py',encoding='utf-8-sig').read())
sample_guard()
dismiss()
session(0)
app_menu=p.locator('[data-windows-menu] [role=menuitem]').first
edit_menu=p.locator('[data-windows-menu] [role=menuitem]').last
inp=p.locator('[data-composer-input]').first
def command(action,expected):
    press(edit_menu);pause(280)
    assert p.evaluate('document.activeElement.matches("[data-composer-input]")')
    press('#mist-menu [data-cmd='+action+']')
    pause(315)
    assert inp.text_content()==expected,(action,inp.text_content(),expected)
    print('OK',action)
press(inp)
p.keyboard.press('Control+a')
p.keyboard.press('Backspace')
pause(270)
try:
    p.keyboard.type('Harness',delay=30);pause(480)
    assert inp.text_content()=='Harness',inp.text_content()
    p.keyboard.press('Control+a');pause(150)
    command('delete','')
    command('undo','Harness')
    command('redo','')
    command('undo','Harness')
    command('selectAll','Harness')
    assert p.evaluate('document.getSelection().toString()')=='Harness'
    # Supply test text in the test renderer. Never read or overwrite the user's clipboard.
    p.evaluate("""()=>{window.previousClip=Object.getOwnPropertyDescriptor(navigator,'clipboard');Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:async()=>'雾境测试'}})}""")
    command('paste','雾境测试')
    command('undo','Harness')
finally:
    p.evaluate("""()=>{if(window.previousClip)Object.defineProperty(navigator,'clipboard',window.previousClip);else delete navigator.clipboard;delete window.previousClip}""")
    dismiss()
    inp.focus();p.keyboard.press('Control+a');p.keyboard.press('Backspace');pause(250)
r=app_menu.bounding_box()
p.mouse.move(r['x']+10,r['y']+10);p.mouse.down()
try:
    pause(400)
    b=p.locator('#mist-menu [data-cmd=settings]').bounding_box()
    p.mouse.move(b['x']+30,b['y']+8,steps=9)
finally:
    p.mouse.up()
pause(650)
assert p.locator('[data-shortcut-modal=settings]').count()
assert not p.locator('#mist-menu').count()
print('OK press and slide into Settings')
dismiss()
