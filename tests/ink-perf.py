"""Measure the real client on a scrollable synthetic transcript without reading any app data."""
from browser import FIXTURE,ROOT
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport=dict(width=1360,height=850))
    p.route('https://mist.invalid/**',lambda r:r.fulfill(body=FIXTURE,content_type='text/html'))
    p.goto('https://mist.invalid/')
    p.evaluate("""()=>{
      const feed=document.createElement('div')
      feed.id='feed'
      feed.dataset.chatFlow=''
      feed.style.cssText='width:785px;height:570px;overflow:auto;position:relative;font:15px/1.6 system-ui'
      document.querySelector('[data-phase=active]').append(feed)
      for(let i=0;i<240;i++){
        const e=document.createElement('p')
        e.textContent='玻璃效果与文字配色测试。'.repeat(16)
        feed.append(e)
      }
      window.traceInk=[]
    }""")
    src=(ROOT/'pkg/lib/client.js').read_text('utf8')
    marker='function mistWallpaper(data,luma){'
    assert src.count(marker)==1
    src=src.replace(marker,marker+'window.sampleCount=(window.sampleCount||0)+1;')
    p.evaluate("""()=>{
      window.textReads=0
      for (const method of ['getClientRects','getBoundingClientRect']) {
        const orig=Range.prototype[method]
        Range.prototype[method]=function(...args){textReads++;return orig.apply(this,args)}
      }
    }""")
    p.add_script_tag(content=src)
    p.wait_for_function("window.sampleCount>0 && document.body.dataset.mistFamily")
    p.wait_for_timeout(350)
    result=p.evaluate("""async()=>{
      const el=document.querySelector('#feed')
      const start=sampleCount,ink=()=>getComputedStyle(document.body).getPropertyValue('--mg-ink')
      const colours=new Set([ink()])
      textReads=0
      const pos=el.scrollTop
      for(let i=0;i<60;i++){
        el.scrollTop+=(i%5)+9
        el.lastChild.firstChild.appendData('流')
        await new Promise(requestAnimationFrame)
        colours.add(ink())
      }
      return {characters:el.textContent.length,scrolled:el.scrollTop-pos,
      samples:sampleCount-start,reads:textReads,colours:colours.size,highlights:CSS.highlights.size}
    }""")
    print(result)
    assert result['characters']>35000 and result['scrolled']>500
    assert result['samples']==result['reads']==result['highlights']==0
    assert result['colours']==1
    p.locator('[data-family=colorful]').evaluate('e=>e.click()')
    p.wait_for_function("CSS.highlights.size===8 && [...CSS.highlights.values()].every(h=>h.size>0)")
    result=p.evaluate("""async()=>{
      const el=document.querySelector('#feed')
      const start=sampleCount
      let peak=0
      for(let i=0;i<30;i++){
        el.scrollTop+=85
        el.lastChild.firstChild.appendData('流')
        await new Promise(requestAnimationFrame)
        peak=Math.max(peak,[...CSS.highlights.values()].reduce((sum,h)=>sum+h.size,0))
      }
      return {peak, samples:sampleCount-start,reads:textReads}
    }""")
    print('rainbow',result)
    assert 100 < result['peak'] < 5000 and result['samples']==result['reads']==0
    p.locator('[data-family=auto]').evaluate('e=>e.click()')
    p.wait_for_function('CSS.highlights.size===0')
    p.locator('#wall .grid:not(#mg-collection) .tile').nth(1).evaluate('e=>e.click()')
    p.wait_for_function("window.sampleCount>=2")
    b.close()
