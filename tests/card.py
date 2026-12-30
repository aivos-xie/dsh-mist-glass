from browser import load,sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page()
 p.on('pageerror',lambda e:print(e))
 load(p)
 def settled_card():
  # The card animates its surface for 180 ms and its shadow for 240 ms.
  # Wait for the new frame and both transitions, including on a busy GPU.
  p.evaluate('()=>new Promise(requestAnimationFrame)')
  p.wait_for_function("""()=>!document.querySelector('[data-composer-card]').getAnimations()
    .some(a=>['background-color','box-shadow'].includes(a.transitionProperty) && a.playState!=='finished')""",timeout=3500)
 for v in [92,100,30]:
  p.evaluate("""v=>{for(const [k,n] of [['cardShadow',0],['cardClear',v],['cardBlur',v===100?0:12]]){let e=document.getElementById(k);e.value=n;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}}""",v)
  settled_card()
  state=(p.locator('[data-composer-card]').evaluate("e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).backdropFilter,getComputedStyle(e).getPropertyValue('--lg-blur')]"))
  assert state[2]==('0px' if v==100 else '12px'),state
  if v==100: assert state[0].endswith(', 0)'),state
 p.evaluate("document.getElementById('lens').click()")
 p.wait_for_timeout(450)
 assert 'blur(12px)' in p.locator('[data-composer-card]').evaluate('e=>getComputedStyle(e).backdropFilter')
 load(p)
 assert p.locator('#cardClear').input_value()=='30'
 assert p.locator('#cardBlur').input_value()=='12'
 assert p.locator('#cardShadow').input_value()=='0'
 settled_card()
 assert p.locator('[data-composer-card]').evaluate("e=>getComputedStyle(e).boxShadow.includes('rgba(6, 25, 50, 0)')")
 print('PASS')
 b.close()
