"""Run a reproducible stream + scroll and a slider burst against any built client.

No app data. Use --baseline to profile the previous build without asserting
the optimizations. Wall-clock samples are diagnostic, never a CI threshold.
"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import FIXTURE, ROOT

parser = argparse.ArgumentParser()
parser.add_argument('--client', type=Path, default=ROOT/'pkg/lib/client.js')
parser.add_argument('--baseline', action='store_true')
parser.add_argument('--json', type=Path)
args = parser.parse_args()

setup = """()=>{
 const feed=document.createElement('div')
 feed.dataset.chatFlow=''
 feed.id='long-feed'
 feed.style.cssText='width:90%;height:580px;overflow:auto;position:relative;font:15px/1.6 system-ui'
 document.querySelector('[data-phase=active]').append(feed)
 for(let i=0;i<180;i++){
   const turn=document.createElement('div')
   turn.dataset.chatFlowKind='assistant-step'
   const part='<p>让文字和背景保持清晰，滚动时不重新测量每个字。<strong>海岸摄影</strong> 14:30 到灯塔。<a href="#">查看说明</a></p>'
   turn.innerHTML='<div class="demo_markdown" data-text-interaction-source>'+part.repeat(6)+'</div>'
   feed.append(turn)
 }
 const last=feed.lastElementChild.firstElementChild.lastElementChild
 const tab=document.querySelector('[role=tab]')
 const editor=document.querySelector('[data-composer-input]')
 const rack=document.createElement('div')
 rack.dataset.composerInput=''
 editor.after(rack)
 const counts={scan:0,geometry:0,encode:0,filters:0}
 window.meter={feed,last,tab,rack,counts,clear(){for(const k in counts)counts[k]=0}}
 const q=Document.prototype.querySelectorAll, rect=Element.prototype.getBoundingClientRect
 Document.prototype.querySelectorAll=function(sel){
    if(sel.includes('data-composer-card'))counts.scan++
    return q.call(this,sel)
 }
 Element.prototype.getBoundingClientRect=function(){
    if(this===tab)counts.geometry++
    return rect.call(this)
 }
 const exportImage=HTMLCanvasElement.prototype.toDataURL
 HTMLCanvasElement.prototype.toDataURL=function(...args){counts.encode++;return exportImage.apply(this,args)}
 const build=Element.prototype.replaceChildren
 Element.prototype.replaceChildren=function(...args){
   if(this.localName==='filter')counts.filters++
   return build.apply(this,args)
 }
}"""
exercise = """async phase=>{
 const {counts,last,rack,feed,clear}=meter
 const next=()=>new Promise(requestAnimationFrame)
 const range=document.getElementById('refraction')
 const steps=phase==='stream'?90:24
 const frames=[]
 let t=await next()
 clear()
 const start=performance.now()
 for(let i=0;i<steps;i++){
    if(phase==='stream'){
      const run=document.createElement('span')
      run.textContent='测试'+i
      last.append(run)
      const input=document.createElement('span')
      input.textContent='输入 '+i
      rack.replaceChildren(input)
      feed.scrollTop+=11+(i%7)
    }else{
      for(let j=0;j<4;j++){
        range.value=1+(i*4+j)%29
        range.dispatchEvent(new Event('input',{bubbles:true}))
      }
    }
    const stamp=await next()
    frames.push(stamp-t)
    t=stamp
 }
 const elapsed=performance.now()-start
 if(phase==='drag')range.dispatchEvent(new Event('change',{bubbles:true}))
 await new Promise(r=>setTimeout(r,220))
 frames.sort((a,b)=>a-b)
 const tenth=x=>Math.round(x*10)/10
 return {...counts,steps,elapsed:tenth(elapsed),scroll:feed.scrollTop,characters:feed.textContent.length,
   p50:tenth(frames[Math.floor(steps*.5)]),p95:tenth(frames[Math.floor(steps*.95)]),
   range:+range.value,slow:frames.filter(f=>f>25).length}
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page(viewport=dict(width=1360,height=850))
    p.set_default_timeout(10000)
    errors=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.route('https://mist.invalid/**',lambda r:r.fulfill(body=FIXTURE,content_type='text/html'))
    p.goto('https://mist.invalid/')
    p.evaluate(setup)
    p.add_script_tag(path=str(args.client))
    p.wait_for_function("document.body.dataset.mistFamily && document.querySelector('[data-lg-optics]')")
    session=p.context.new_cdp_session(p)
    session.send('Performance.enable')
    def snapshot():
        return {m['name']:m['value'] for m in session.send('Performance.getMetrics')['metrics']}
    data={}
    for phase in ('stream','drag'):
        if phase=='drag':
            p.keyboard.press('Alt+Shift+g')
            p.locator('[data-tab=glass]').click()
            p.locator('#refraction').scroll_into_view_if_needed()
        p.wait_for_timeout(650)
        start=snapshot()
        row=p.evaluate(exercise,phase)
        end=snapshot()
        for key in ['LayoutCount','RecalcStyleCount','ScriptDuration','TaskDuration','LayoutDuration','RecalcStyleDuration']:
            delta=end[key]-start[key]
            row[key]=round(delta*1000,2) if key.endswith('Duration') else int(delta)
        data[phase]=row
        print(phase, row, flush=True)
    assert data['stream']['scroll']>1000 and data['stream']['characters']>35000
    assert p.evaluate("JSON.parse(localStorage.getItem('dsh.mist.v2')).refraction") == data['drag']['range']
    if not args.baseline:
        assert data['stream']['scan']==data['stream']['geometry']==data['stream']['encode']==0
        assert data['drag']['scan']==data['drag']['encode']==0
        assert data['drag']['filters']<=2
        # Moving back across the same edge widths should reuse the exact
        # displacement fields, without encoding another set of PNGs.
        fields=p.evaluate("""async ()=>{
          const slider=document.querySelector('#edge'), saved=slider.value
          const next=()=>new Promise(requestAnimationFrame)
          async function set(n) {
            slider.value=n
            slider.dispatchEvent(new Event('input',{bubbles:true}))
            await next()
            return [...document.querySelectorAll('filter feImage')].map(img=>img.getAttribute('href')).join(',')
          }
          await next()
          meter.clear()
          const first=[]
          for(let x=4;x<=30;x++)first.push(await set(x))
          const cold={...meter.counts}
          meter.clear()
          let identical=true
          for(let x=4;x<=30;x++)if(first[x-4]!==await set(x))identical=false
          const warm={...meter.counts}
          await set(saved)
          slider.dispatchEvent(new Event('change',{bubbles:true}))
          return {cold,warm,identical,distinct:new Set(first).size}
        }""")
        assert fields['identical'] and fields['distinct']>1 and fields['cold']['encode']>0,fields
        assert fields['warm']['encode']==fields['warm']['filters']==fields['warm']['scan']==0,fields
        print('edge fields', fields, flush=True)
    assert not errors,errors
    p.evaluate('cleanup()')
    if args.json:
        args.json.write_text(json.dumps(data,indent=2),encoding='utf8')
    browser.close()
