// Keep the host buttons, semantics, hit targets and React state. Only a
// decorative backing moves between rows and tabs.
function setupMotion(body) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const trackGroups='[data-conversation-tabs], [data-shortcut-modal="settings"] nav [class*="_navList"]'
  const handles='[data-composer-card], [data-slot="sidebar.session.action"] > button, [class*="_heroWorkspaceRow"] button, [data-message-bubble], #mist-open, #mist-panel, [data-shortcut-modal=settings] [class$="_selector"]'
  const switches='button[role=switch]:not([disabled],[aria-disabled=true]), #mist-panel input[type=checkbox]'
  const groups=new Set()
  const observer=new ResizeObserver(positionAll)
  let enabled=false,hover=null,tracked=null,lit=null,frame=0,location=null,drag=null,suppress=null
  function put(el,key,value) {
    const name='--mg-'+key
    if(el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value)
  }
  function remove(el,keys){if(el)for(const key of keys)el.style.removeProperty('--mg-'+key)}
  function reset(group) {
    if(!group)return
    delete group.dataset.mistTrack
    remove(group,['tx','ty','tw','th'])
  }
  function position(group,el,mode) {
    if(!el || !el.isConnected || !el.offsetWidth){reset(group);return}
    const parent=group.getBoundingClientRect(),r=el.getBoundingClientRect()
    // Settings may still be in the opening scale transition.
    const sx=parent.width/(group.offsetWidth||1)||1,sy=parent.height/(group.offsetHeight||1)||1
    put(group,'tx',(Math.round((r.left-parent.left)/sx)+group.scrollLeft)+'px')
    put(group,'ty',(Math.round((r.top-parent.top)/sy)+group.scrollTop)+'px')
    put(group,'tw',el.offsetWidth+'px');put(group,'th',el.offsetHeight+'px')
    if(group.dataset.mistTrack!==mode)group.dataset.mistTrack=mode
  }
  function positionAll() {
    if(!enabled)return
    for(const group of groups) {
      const tabs=group.hasAttribute('data-conversation-tabs')
      position(group,group.querySelector(tabs?'[role=tab][aria-selected=true]':'button[aria-current=true]'),tabs?'tabs':'nav')
    }
    if(hover&&tracked)position(tracked,hover,'hover')
  }
  function track(node) {
    const row=enabled&&!reduced.matches?node?.closest?.('[data-slot="sidebar"] [class*="_panelRow"]'):null
    if(row===hover)return
    const list=row?.closest('[class*="_panelList"]')
    if(tracked&&tracked!==list)reset(tracked)
    hover=row
    tracked=list
    if(hover&&tracked)position(tracked,hover,'hover')
  }
  function shine() {
    frame=0
    const e=location
    const target=e?.target?.closest?.(handles)
    if(lit!==target)remove(lit,['x','y'])
    lit=target
    if(lit){
      const r=lit.getBoundingClientRect()
      put(lit,'x',Math.round(e.clientX-r.left)+'px')
      put(lit,'y',Math.round(e.clientY-r.top)+'px')
    }
    track(e?.target)
  }
  function clear() {
    cancelAnimationFrame(frame);location=null;shine()
  }
  function pointer(e) {
    if(!enabled || reduced.matches || e.pointerType==='touch')return
    location=e
    if(!frame)frame=requestAnimationFrame(shine)
  }
  function focus(e) {
    if(e.target.matches?.(':focus-visible'))track(e.target)
  }
  function endFocus(){track(null)}
  function key(e) {
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing)return
    const group=e.target.closest?.('[data-conversation-tabs], #mist-panel nav, #mist-panel .ink-choice, [data-shortcut-modal="settings"] nav [class*="_navList"], #mist-panel .grid')
    if(!group||(!enabled&&!group.closest('#mist-panel')))return
    const row=group.matches('[class*="_navList"]'),grid=group.matches('.grid')
    const buttons=Array.from(group.querySelectorAll('button:not([disabled],[hidden])')).filter(b=>b.offsetWidth)
    const current=buttons.indexOf(e.target.closest('button'))
    if(current<0||buttons.length<2)return
    let dir
    if(e.key==='Home')dir=-current
    else if(e.key==='End')dir=buttons.length-current-1
    else if(e.key==='ArrowRight'&&(!row||innerWidth<768))dir=1
    else if(e.key==='ArrowLeft'&&(!row||innerWidth<768))dir=-1
    else if(e.key==='ArrowDown'&&(row||grid))dir=grid?3:1
    else if(e.key==='ArrowUp'&&(row||grid))dir=grid?-3:-1
    else return
    e.preventDefault();e.stopPropagation()
    const next=buttons[(current+dir+buttons.length)%buttons.length]
    next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'})
    if(!grid&&next!==e.target && !next.matches('[aria-pressed=true],[aria-selected=true],[aria-current=true]'))next.click()
  }
  function start(e) {
    suppress=null
    const el=e.target.closest?.(switches)
    if(!enabled||!el||!e.isPrimary||e.button!==0||e.defaultPrevented)return
    const on=el.matches(':checked,[aria-checked=true]')
    drag={el,on,id:e.pointerId,x:e.clientX,y:e.clientY,range:el.offsetWidth-el.offsetHeight,active:false}
    try{el.setPointerCapture(e.pointerId)}catch{}
  }
  function slide(e) {
    if(!drag||e.pointerId!==drag.id)return
    const delta=e.clientX-drag.x
    if(!drag.active&&Math.abs(delta)<4)return
    if(!drag.active&&Math.abs(e.clientY-drag.y)>Math.abs(delta)){cancel();return}
    drag.active=true
    drag.el.dataset.mistSliding=''
    const amount=Math.max(0,Math.min(drag.range,(drag.on?drag.range:0)+delta))
    drag.desired=amount>=drag.range*.5
    put(drag.el,'slide',amount+'px')
    drag.el.dataset.mistAim=String(drag.desired)
  }
  function cancel() {
    if(!drag)return
    const {el}=drag
    delete el.dataset.mistSliding;delete el.dataset.mistAim;remove(el,['slide'])
    drag=null
  }
  function release(e) {
    if(!drag||e.pointerId!==drag.id)return
    if(drag.active&&drag.desired===drag.on)suppress={el:drag.el,time:e.timeStamp}
    cancel()
  }
  // Suppress a click only when the user drags the thumb back to its starting
  // side. A completed swipe is the same single native click as a normal tap.
  function click(e) {
    if(suppress && e.detail && e.timeStamp-suppress.time<450 && suppress.el.contains(e.target)){
      e.preventDefault();e.stopImmediatePropagation()
    }
    suppress=null
  }
  function sync(on) {
    enabled=on
    const current=on?new Set(document.querySelectorAll(trackGroups)):new Set()
    for(const group of groups)if(!current.has(group)){
      observer.unobserve(group);groups.delete(group);reset(group)
    }
    for(const group of current)if(!groups.has(group)){
      observer.observe(group);groups.add(group)
    }
    positionAll()
    if(!on || (lit&&!lit.isConnected) || (hover&&!hover.isConnected))clear()
  }
  const listeners=[
    [body,'pointermove',pointer,{passive:true}],[body,'pointerleave',clear],[window,'blur',clear],
    [body,'focusin',focus],[body,'focusout',endFocus],[body,'keydown',key],
    [body,'pointerdown',start,true],[body,'pointermove',slide,true],[body,'pointerup',release,true],
    [body,'pointercancel',cancel,true],[body,'click',click,true],[window,'blur',cancel],
    [reduced,'change',clear],[window,'resize',positionAll]
  ]
  for(const args of listeners)args[0].addEventListener(...args.slice(1))
  return {sync,destroy(){
    for(const args of listeners)args[0].removeEventListener(...args.slice(1))
    sync(false);clear();cancel();observer.disconnect()
  }}
}
