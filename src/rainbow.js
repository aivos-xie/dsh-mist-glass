// Solve a complete wheel, including the reds and blues that are naturally
// much darker than green. Each stop participates in the pane contrast test.
function mistSpectrumColours(origin,ink){
 const pale=ink==='light'
 return Array.from({length:8},(_,i)=>{
  const hue=mistAngle(origin+i*45)
  const tint=t=>mistTint(hue,.94,t)
  let lo=0,hi=1
  for(let n=0;n<11;n++){
   const mid=(lo+hi)/2
   if(mistLuma(...tint(mid))<(pale?.61:.046))lo=mid
   else hi=mid
  }
  return mistHex(tint(pale?hi:lo))
 })
}

// Paint only. StaticRanges leave React's text nodes, the native selection,
// undo history and composition ranges alone. Keep offscreen conversations
// out of the highlight registry and never install observers in normal mode.
function createMistRainbow(body){
 let active
 function start(){
  const names=Array.from({length:8},(_,i)=>'dsh-mist-rainbow-'+i)
  const colours=names.map(name=>{
   const h=new Highlight()
   h.priority=-1
   CSS.highlights.set(name,h)
   return h
  })
  const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'})
  const skip='script,style,template,noscript,svg,math,canvas,iframe,textarea,select,#mist-media,.xterm,.monaco-editor'
  const elements=new Map()
  const anchors=new Map()
  const dirty=new Set()
  let frame=0,stopped=false,seed=0
  function clear(record){
   for(const [i,range] of record.ranges)colours[i].delete(range)
   record.ranges.length=0
  }
  function paint(el,record){
   clear(record)
   let index=record.offset
   for(const node of el.childNodes){
    if(node.nodeType!==3||!node.length)continue
    const data=node.data
    // Keep a pathological single text run bounded. Use wider bands for
    // very long paragraphs, always ending on a full grapheme boundary.
    const step=Math.ceil(data.length/2048)
    const segments=segmenter.segment(data)
    for(let start=0;start<data.length;){
     const tail=segments.containing(Math.min(start+step,data.length)-1)
     const end=tail.index+tail.segment.length
     if(step>1||/\S/.test(tail.segment)){
      const range=new StaticRange({startContainer:node,startOffset:start,endContainer:node,endOffset:end})
      const i=index++%colours.length
      colours[i].add(range)
      record.ranges.push([i,range])
     }
     start=end
    }
   }
  }
  const viewport=new IntersectionObserver(entries=>{
   for(const entry of entries){
    const group=anchors.get(entry.target)
    if(!group||group.visible===entry.isIntersecting)continue
    group.visible=entry.isIntersecting
    for(const el of group.nodes){
     const record=elements.get(el)
     if(group.visible)paint(el,record)
     else clear(record)
    }
   }
  // A nested scroller clips the root margin. Prepaint adjacent carousel
  // cards and the next few lines before they scroll into view.
  },{rootMargin:'160px',scrollMargin:'120px 420px'})
  function forget(el){
   const record=elements.get(el)
   if(!record)return
   clear(record)
   const {group}=record
   group.nodes.delete(el)
   if(!group.nodes.size){
    viewport.unobserve(group.anchor)
    anchors.delete(group.anchor)
   }
   elements.delete(el)
   dirty.delete(el)
  }
  function track(el){
   if(!el||elements.has(el))return
   // Harness slots (including the composer prompt) use display:contents.
   // They have no intersection box. Observe the surrounding control once.
   let anchor=el
   while(anchor.parentElement&&anchor.style.display==='contents')anchor=anchor.parentElement
   let group=anchors.get(anchor)
   if(!group){
    group={anchor,visible:false,nodes:new Set()}
    anchors.set(anchor,group)
    viewport.observe(anchor)
   }
   group.nodes.add(el)
   elements.set(el,{offset:seed++%colours.length,group,ranges:[]})
   if(group.visible)dirty.add(el)
  }
  function scan(root){
   if(root.nodeType!==1||root.closest(skip))return
   const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
    acceptNode(node){
     if(node.nodeType===3)return node.length?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP
     return node.matches(skip)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP
    }
   })
   while(walker.nextNode())track(walker.currentNode.parentElement)
  }
  function flush(){
   frame=0
   for(const el of dirty){
    const record=elements.get(el)
    if(!record)continue
    if(!el.isConnected||![...el.childNodes].some(n=>n.nodeType===3&&n.length))forget(el)
    else if(record.group.visible)paint(el,record)
   }
   dirty.clear()
  }
  const watch=new MutationObserver(mutations=>{
   for(const m of mutations){
    for(const node of m.removedNodes)if(node.nodeType===1){
     forget(node)
     for(const el of node.querySelectorAll('*'))forget(el)
    }
   }
   for(const m of mutations){
    const el=m.type==='characterData'?m.target.parentElement:m.target
    if(!el?.isConnected||el.closest(skip))continue
    if(m.type==='characterData'||[...m.addedNodes,...m.removedNodes].some(n=>n.nodeType===3)){
     track(el);dirty.add(el)
    }
    for(const node of m.addedNodes)if(node.isConnected)scan(node)
   }
   if(dirty.size&&!frame)frame=requestAnimationFrame(flush)
  })
  const style=document.createElement('style')
  style.textContent=names.map((name,i)=>
   '::highlight('+name+'){color:var(--mg-rainbow-'+i+');text-shadow:var(--mg-rainbow-edge)}').join('\n')
  document.head.append(style)
  watch.observe(body,{childList:true,characterData:true,subtree:true})
  scan(body)
  return {set(stops,title){
   for(const [i,hex] of stops.entries()){
    const token='--mg-rainbow-'+i
    if(body.style.getPropertyValue(token)!==hex)body.style.setProperty(token,hex)
   }
   const strip='linear-gradient(90deg,'+title.join(',')+')'
   if(body.style.getPropertyValue('--mg-title-strip')!==strip)body.style.setProperty('--mg-title-strip',strip)
   body.toggleAttribute('data-mist-rainbow',true)
  },stop(){
   if(stopped)return
   stopped=true
   watch.disconnect();viewport.disconnect();cancelAnimationFrame(frame)
   elements.clear();anchors.clear();dirty.clear()
   names.forEach((name,i)=>{
    if(CSS.highlights.get(name)===colours[i])CSS.highlights.delete(name)
    body.style.removeProperty('--mg-rainbow-'+i)
   })
   body.style.removeProperty('--mg-title-strip')
   body.removeAttribute('data-mist-rainbow')
   style.remove()
  }}
 }
 return {update(stops,title){
  if(!stops){active?.stop();active=null;return}
  if(!CSS.highlights||!window.Highlight||!window.StaticRange||!Intl.Segmenter)return
  active??=start()
  active.set(stops,title)
 }}
}
