"""Compare text to the rendered pixels beneath several otherwise empty elements."""
from browser import *
from playwright.sync_api import sync_playwright
def surfaces(p):
    p.add_style_tag(content="""
      .x_root>div:first-child,.x_root>nav,.x_root>div:last-child,#editor,[data-conversation-tabs]{visibility:hidden}
      [data-shortcut-modal=settings] {border-radius:26px;overflow:hidden;display:grid;position:fixed;inset:60px 120px;grid-template-columns:178px auto;}
      [data-shortcut-modal=settings] .x_card {height:82%;margin:52px 20px;}
      .x_selector{display:block;width:45%;height:46px;margin:106px 30px}
      [data-phase=hero]{height:100%;position:relative;isolation:isolate}
      [data-phase=hero] [data-slot="conversation.header"]{visibility:hidden}
      [data-phase=hero] [data-composer-card]{top:51%;bottom:auto;}
      [data-phase=hero] .x_headline{position:absolute;top:39%;left:28%;width:44%;height:32px;}
      [data-phase=active] .x_headline{display:none}
      [data-message-bubble]{width:46%;height:62px;}
      [data-phase=hero] [data-message-bubble]{display:none}
      [data-shortcut-modal=settings][hidden]{display:none}
    """)
    p.evaluate("""()=>{
      document.querySelector('[data-phase=active]').insertAdjacentHTML('beforeend','<div class="x_headline"></div><div data-message-bubble></div>')
      document.body.insertAdjacentHTML('beforeend','<div role="dialog" data-shortcut-modal="settings" hidden><nav></nav><div class="x_options"><div class="x_card"><div class="x_selector"></div></div></div></div>')
    }""")
def probe(p,targets):
    p.wait_for_timeout(240)
    screen=raster(p.screenshot())
    results={}
    for name,(selector,token) in targets.items():
        area=p.locator(selector).first.evaluate("""(e,token)=>{
           const s=getComputedStyle(e),r=e.getBoundingClientRect()
           return [s.getPropertyValue('--mg-'+token).trim(),...[r.left,r.top,r.right,r.bottom].map(Math.round)]
        }""",token)
        c,l,t,r,b=area
        region=screen[t+8:b-8,l+22:r-22]
        fg=np.array(ImageColor(c))/255
        stats=contrast(region[::2,::2],fg)
        results[name]=round(float(np.percentile(stats,.4)),2)
    return results
def main():
    summary={}
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        p=b.new_page(viewport=dict(width=1000,height=680),reduced_motion='reduce')
        p.set_default_timeout(5000)
        load(p)
        # These probes compare ONE zone colour with every empty pixel. Exercise
        # the original frosted preset here. tests/ink.py checks the clear preset.
        p.evaluate("()=>{let x=document.querySelector('#clarity');x.value='0';x.dispatchEvent(new Event('input'))}")
        p.wait_for_timeout(120)
        surfaces(p)
        for i,name in enumerate(['sea','sand','sky','mint','blue','pink','sunset','teal','black','white','split','inverse','gray','gradient','stripe']):
            if i<8:
                p.keyboard.press('Alt+Shift+g');p.locator('#wall .tile').nth(i).click();p.keyboard.press('Escape');p.wait_for_timeout(220)
            else:
                input_picture(p,name)
            result=probe(p,dict(header=('header','sub'),bubble=('[data-message-bubble]','ink'),composer=('[data-composer-card]','sub')))
            p.evaluate("document.querySelector('[data-shortcut-modal=settings]').hidden=false")
            result.update(probe(p,dict(nav=('[data-shortcut-modal=settings] nav','ink'),description=('.x_card','sub'),selector=('.x_selector','ink'))))
            p.evaluate("""()=>{document.querySelector('[data-shortcut-modal=settings]').hidden=true;document.querySelector('[data-phase=active]').dataset.phase='hero'}""")
            result.update(probe(p,dict(title=('.x_headline','ink'),home=('[data-composer-card]','sub'))))
            if name=='stripe':
                for precision in (0,2):
                    p.locator(f'[data-precision="{precision}"]').evaluate('e=>e.click()')
                    result['title-'+str(precision)]=probe(p,dict(title=('.x_headline','ink')))['title']
            p.evaluate("document.querySelector('[data-phase=hero]').dataset.phase='active'")
            summary[name]=result
            print(name,result,flush=True)
        b.close()
    (ROOT/'checks/v3/surfaces.json').write_text(json.dumps(summary,indent=2),encoding='utf8')
    low=[(n,item,v) for n,line in summary.items() for item,v in line.items() if v<4.5]
    print('under 4.5',low)
    assert not low
if __name__=='__main__':main()
