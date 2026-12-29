// Interaction reference: https://github.com/Microqian2th/dsh-codex-effort-slider
// Preview the gesture locally, then commit once through the native directory.
// Use the model menu's own session slot. Its owner supplies the lock state and
// failure toast. The native model/effort buttons remain fully host-owned.
function setupEffort(ctx) {
  const name='conversation.input.model.options'
  const controls=new Set(),menus=new Set(),captions=new Set()
  let enabled=false,disposed=false,catalog
  // rc.5 used triggerEffort. rc.1 of the next release calls it triggerCaption.
  // A selection can change a single text node, even with the menu closed.
  const captionSelector='[data-slot="conversation.input.model"] button[aria-haspopup=menu] > :is([class*="_triggerEffort"],[class*="_triggerCaption"])'
  const known=new WeakMap()
  function tint(el) {
    const text=el.textContent.trim(),model=el.parentElement?.querySelector('[data-model-id]')?.dataset
    const info=known.get(el)
    // The shared catalog is already loaded by the host, even before the first
    // menu open. Older hosts expose it only through a session's directory.
    const reasoning=model&&effortOptions(catalog?.getSnapshot()?.value?.groups,model.providerId,model.modelId)
    const scale=reasoning?.levels.length?reasoning:
      (info&&model?.modelId===info.model&&model.providerId===info.provider?info:null)
    const i=scale?.levels.findIndex(level=>(level.name||level.id).trim()===text)
    const tone=i>=0?scale.tones[i]:effortHint(text)
    setEffortTone(el,el.hasAttribute('data-ces-seat-levels')?null:tone)
  }
  function retint(){for(const el of captions)tint(el)}
  const observeCaption=new MutationObserver(retint)
  function remember(menu,state) {
    if(!menu.id)return
    const el=[...captions].find(el=>el.parentElement?.getAttribute('aria-controls')===menu.id)
    if(!el||known.get(el)?.key===state.key)return
    known.set(el,state)
    tint(el)
  }
  function mark(menu,on) {
    const cells=on?[...menu.querySelectorAll(':scope > button[role=menuitem]')]:[]
    // In both host layouts, only the model and effort buttons are direct children.
    // Other options live in a separate slot. No parsing of localized labels.
    const effort=cells.find(el=>el.querySelector('[class*="_cellLabel"]')&&
      el.querySelector('[class*="_cellValue"]')&&!el.querySelector('[data-model-id]')&&el!==cells[0])
    const pane=on&&!cells.length&&!!menu.querySelector(':scope > [class*="_groups"] > [role=menuitemradio]')&&!menu.querySelector('[data-model-id]')
    menu.toggleAttribute('data-mist-model-root',cells.length>0)
    menu.toggleAttribute('data-mist-effort-pane',pane)
    for(const el of menu.querySelectorAll('[data-mist-effort-cell]'))if(el!==effort)delete el.dataset.mistEffortCell
    effort?.toggleAttribute('data-mist-effort-cell',true)
  }
  function sync(on) {
    enabled=on
    const found=on?[...document.querySelectorAll(captionSelector)]:[]
    if(found.length!==captions.size||found.some(el=>!captions.has(el))) {
      observeCaption.disconnect()
      for(const el of captions)setEffortTone(el,null)
      captions.clear()
      for(const el of found) {
        captions.add(el);tint(el)
        observeCaption.observe(el.parentElement,{childList:true,subtree:true,characterData:true,attributes:true,
          attributeFilter:['data-ces-seat-levels','data-provider-id','data-model-id']})
      }
    }
    const current=on?new Set(document.querySelectorAll('[data-model-menu][role=menu]')):new Set()
    for(const menu of menus)if(!current.has(menu)){mark(menu,false);menus.delete(menu)}
    for(const menu of current){mark(menu,true);menus.add(menu)}
    for(const control of controls)control.refresh(on)
  }
  // Optional services must not postpone the wallpaper or the menu position fix.
  if(typeof ctx.inject==='function'&&typeof require==='function') {
    ctx.inject(['slots','sessions','modelDirectories','remote','remote.session'],scope=>{
      const React=require('react')
      const source=scope.modelDirectories.catalogState
      if(source?.subscribe)scope.effect(()=>{
        catalog=source
        const unsubscribe=source.subscribe(retint)
        retint()
        return ()=>{unsubscribe();if(catalog===source)catalog=null}
      },'Mist effort colors')
      function EffortSlot(props) {
        const ref=React.useRef(null),entry=React.useRef(null)
        React.useLayoutEffect(()=>{
          if(disposed)return
          const id=props.mistSession
          const root=ref.current.closest('[data-model-menu][role=menu]')
          if(enabled&&root){mark(root,true);menus.add(root)}
          const control=effortControl(ref.current,()=>scope.modelDirectories.directoryFor(id),remember)
          entry.current=control
          controls.add(control)
          return ()=>{controls.delete(control);entry.current=null;control.destroy()}
        },[props.mistSession])
        React.useLayoutEffect(()=>entry.current?.refresh(enabled,props))
        return React.createElement('div',{ref,'data-mist-effort':'',hidden:true})
      }
      scope.slots.inject(name,()=>scope.slots.register({
        name,id:'mist-effort',order:-100,label:()=>'推理等级',inject:sessionId=>({mistSession:sessionId})
      },EffortSlot))
    })
  }
  return {sync,destroy(){
    disposed=true
    sync(false)
    for(const control of controls)control.destroy()
    controls.clear()
  }}
}

// Named stops anchor familiar colors on sparse catalogs. They are hints only:
// ordering and selection always come from the adapter, never the display text.
function effortHint(name) {
  switch(name.trim().toLowerCase().replace(/[ _-]/g,'')) {
    case 'off':case 'none':case 'auto':case 'default':case '关闭':case '自动':case '默认':return null
    case 'minimal':case '最低':return 0
    case 'low':case 'light':case '低':return 1
    case 'medium':case 'mid':case '中':return 2
    case 'high':case 'on':case '高':return 3
    case 'extrahigh':case 'xhigh':case '极高':return 4
    case 'max':case 'maximum':case '最高':return 5
    case 'ultra':return 6
  }
}

// The terminal hue moves along a continuous, non-wrapping arc. Reserve room
// for every remaining stop, including unknown IDs above the highest anchor.
function effortTones(levels) {
  const hints=levels.map(level=>effortHint(level.id))
  const active=hints.filter(n=>n!==null)
  const count=active.length,step=Math.min(1,7/Math.max(1,count-1))
  const custom=active.every(n=>n===undefined)
  let i=0,last=-step
  return hints.map(hint=>{
    if(hint===null)return null
    const target=hint??(custom?(count===1?3:1+5*i/(count-1)):last+step)
    last=Math.min(7-(count-1-i)*step,Math.max(last+step,target))
    i++
    return Number(last.toFixed(5))
  })
}
function setEffortTone(el,tone,menu=false) {
  if(tone==null) {
    if(menu)el.dataset.mistStrength='neutral'
    else delete el.dataset.mistStrength
    el.style.removeProperty('--mg-tone')
  }else if(el.dataset.mistStrength!==String(tone)){
    el.dataset.mistStrength=String(tone)
    el.style.setProperty('--mg-tone',String(tone))
  }
}

// Automatic modes remain in the host list.
function effortOptions(groups,provider,model) {
  const reasoning=groups?.find(g=>g.id===provider)?.models?.find(m=>m.id===model)?.reasoning
  if(!Array.isArray(reasoning?.efforts))return
  const hideOff=['deepseek-account','deepseek-official'].includes(provider)&&reasoning.defaultEffort!=='off'
  const levels=reasoning.efforts.filter(level=>typeof level?.id==='string'&&level.id&&
    !(hideOff&&level.id==='off')&&!/^auto$/i.test(level.id)&&!/^auto$/i.test(level.name))
  if(new Set(levels.map(l=>l.id)).size!==levels.length)return
  return {levels,tones:effortTones(levels),defaultEffort:reasoning.defaultEffort}
}
function effortState(state) {
  const current=state?.current
  if(!current||state.routable===false)return
  const {provider,model}=current
  const options=effortOptions(state.groups,provider,model)
  if(!options||options.levels.length<2)return
  const {levels,tones}=options
  const selected=current.reasoningEffort??options.defaultEffort
  const index=levels.findIndex(level=>level.id===selected)
  const key=JSON.stringify([provider,model,selected,levels.map(l=>l.id)])
  // Harness refreshes the catalog shortly after a successful selection.
  // Its last valid choices remain usable during a reload, just like the native
  // list. A changed model/selection/catalog invalidates the gesture via key.
  return {key,levels,tones,index,provider,model,busy:!!state.pending||state.status==='selecting'}
}

function effortControl(slider,resolve,remember) {
  let owner,menu,cell,value,dir,unsubscribe,view,drag,saving,on=false,dead=false
  const clamp=t=>Math.min(1,Math.max(0,t))
  slider.setAttribute('role','slider')
  slider.tabIndex=0
  slider.innerHTML='<span class="mg-effort-rail" aria-hidden="true"><span class="mg-effort-fill"><span class="mg-effort-glints"></span></span><span class="mg-effort-ticks"></span><span class="mg-effort-knob"></span></span>'
  const rail=slider.firstElementChild,ticks=rail.querySelector('.mg-effort-ticks')
  const glints=rail.querySelector('.mg-effort-glints')
  // A bounded set of highlights moves within the filled portion only.
  const stars=[64,18,84,39,53]
  for(let i=0;i<24;i++) {
    const dot=document.createElement('i')
    const star=i%5===2,order=Math.floor(i/5)
    if(star)dot.className='star'
    const x=star?stars[order]:3+i*59%96,y=star?36+order*17%31:8+i*47%83
    dot.style.cssText='left:'+x+'%;top:'+y+'%;animation-delay:-'+(star?order*.91:i*1.47)+'s'
    glints.append(dot)
  }
  let sparkCount=-1
  function sparkle(tone) {
    const count=tone>=2.5?Math.round(12+3*(tone-3)):0
    if(count===sparkCount)return
    sparkCount=count
    glints.hidden=!count
    for(let i=0;i<glints.children.length;i++)glints.children[i].hidden=i>=count
  }
  function clearPreview() {
    if(value)delete value.dataset.mistPreview
  }
  function paint(index,position) {
    const {levels}=view
    const level=levels[index],text=level?.name||level?.id||value.textContent.trim()
    const t=level?index/(levels.length-1):0
    const tone=view.tones[index]
    setEffortTone(menu,tone,true)
    sparkle(tone)
    slider.style.setProperty('--mg-at',String(position??t))
    slider.toggleAttribute('data-default',!level)
    slider.toggleAttribute('data-drag',!!drag)
    slider.setAttribute('aria-valuenow',String(index))
    slider.setAttribute('aria-valuetext',text)
    if(drag||saving)value.dataset.mistPreview=text
    else clearPreview()
  }
  function release() {
    if(!drag)return
    const id=drag.id
    drag=null
    if(slider.hasPointerCapture(id))slider.releasePointerCapture(id)
  }
  function cancel() {
    if(!drag)return
    release()
    paint(view.index)
  }
  function hide() {
    release()
    clearPreview()
    if(menu)setEffortTone(menu,null)
    cell?.removeEventListener('keydown',key)
    cell=menu=value=view=saving=null
    delete slider.dataset.drag
    delete slider.dataset.pointer
    slider.hidden=true
  }
  function read() {
    try{return effortState(dir?.store.getSnapshot())}catch{return null}
  }
  function refresh(active=on,props=owner) {
    if(dead)return
    owner=props
    on=active
    const root=on&&slider.closest('[data-model-menu][role=menu]')
    const row=root&&root.querySelector('[data-mist-effort-cell]')
    const label=row&&row.querySelector('[class*="_cellValue"]')
    let current
    if(label&&!row.querySelector('[data-ces-part="host"]')) {
      try{current=resolve()}catch{/* The session can disappear before the portal. */}
    }
    if(dir!==current) {
      unsubscribe?.()
      unsubscribe=null
      hide()
      dir=current
      if(dir) {
        try{unsubscribe=dir.store.subscribe(()=>refresh())}
        catch{dir=null}
      }
    }
    const next=read()
    if(!next||!owner||!label||!slider.isConnected){hide();return}
    if(cell!==row||value!==label) {
      hide()
      menu=root;cell=row;value=label
      cell.addEventListener('keydown',key)
    }
    if(saving&&(next.model!==view.model||next.provider!==view.provider||next.levels[saving.index]?.id!==saving.id))saving=null
    const blocked=!!(next.busy||owner.locked||saving)
    if(drag&&(next.key!==view.key||blocked))release()
    view=next
    remember(menu,view)
    slider.hidden=false
    slider.setAttribute('aria-disabled',String(blocked))
    slider.setAttribute('aria-label',cell.querySelector('[class*="_cellLabel"]').textContent.trim())
    slider.setAttribute('aria-valuemin',String(next.index<0?-1:0))
    slider.setAttribute('aria-valuemax',String(next.levels.length-1))
    if(ticks.childElementCount!==next.levels.length) {
      ticks.replaceChildren(...next.levels.map(()=>document.createElement('i')))
    }
    if(!drag)paint(saving?.index??next.index)
  }
  function ready() {
    if(!view||saving||view.busy||owner.locked||slider.hidden||!slider.isConnected)return false
    let live
    try{live=resolve()}catch{return false}
    const latest=read()
    return live===dir&&latest?.key===view.key&&!latest.busy
  }
  async function commit(index) {
    if(!ready()||index===view.index||!view.levels[index]){refresh();return}
    const {provider,model,levels}=view
    const target=dir,op=saving={index,id:levels[index].id}
    refresh()
    if(saving!==op||target!==dir)return
    let result
    try{result=await target.select({provider,model,reasoningEffort:op.id})}catch{/* report through the menu owner */}
    if(dead||saving!==op)return
    saving=null
    refresh()
    if(!result?.ok)owner.reportFailure?.('未能切换推理等级，请重试。')
  }
  function preview(e) {
    const r=rail.getBoundingClientRect(),edge=rail.lastElementChild.offsetWidth/2
    const t=clamp((e.clientX-r.left-edge)/Math.max(1,r.width-2*edge))
    drag.index=Math.round(t*(view.levels.length-1))
    paint(drag.index,t)
  }
  function start(e) {
    if(drag||e.button!==0||!e.isPrimary||!ready())return
    e.preventDefault()
    slider.dataset.pointer=''
    slider.focus({preventScroll:true})
    slider.setPointerCapture(e.pointerId)
    drag={id:e.pointerId}
    preview(e)
  }
  function move(e) {
    if(drag&&drag.id===e.pointerId)preview(e)
  }
  function end(e) {
    if(!drag||drag.id!==e.pointerId)return
    preview(e)
    const index=drag.index
    release()
    commit(index)
  }
  function interrupt(e) {
    if(drag&&drag.id===e.pointerId)cancel()
  }
  function key(e) {
    delete slider.dataset.pointer
    if(e.key==='Escape'&&drag){e.preventDefault();e.stopPropagation();cancel();return}
    if(!ready()||drag||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return
    // On the native row leave Up/Down, Enter and Tab to Harness.
    const last=view.levels.length-1
    let index=view.index
    if(e.key==='Home')index=0
    else if(e.key==='End')index=last
    else if(e.key==='ArrowRight'||(e.target===slider&&e.key==='ArrowUp'))index++
    else if(e.key==='ArrowLeft'||(e.target===slider&&e.key==='ArrowDown'))index--
    else return
    e.preventDefault();e.stopPropagation()
    commit(Math.max(0,Math.min(last,index)))
  }
  const events={pointerdown:start,pointermove:move,pointerup:end,pointercancel:interrupt,lostpointercapture:interrupt,keydown:key,blur:cancel}
  for(const [type,fn] of Object.entries(events))slider.addEventListener(type,fn)
  window.addEventListener('blur',cancel)
  return {refresh,destroy(){
    if(dead)return
    dead=true
    unsubscribe?.()
    hide()
    for(const [type,fn] of Object.entries(events))slider.removeEventListener(type,fn)
    window.removeEventListener('blur',cancel)
    slider.replaceChildren()
  }}
}
