// A foreground-only layer. Never wrap React's text nodes or read the desktop.
function createLetterInk(body,getImage,getPrefs){
 const names=['mist-snow','mist-night','mist-ice','mist-ocean']
 const noop=()=>{}
 if(!CSS.highlights||!window.Highlight||!window.StaticRange||!Intl.Segmenter)
  return {schedule:noop,clear:noop,destroy:noop,webFrame:noop}
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{willReadFrequently:true})
 const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'})
 const range=document.createRange(),visible=r=>r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.left<innerWidth&&r.top<innerHeight
 const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
 const skip='pre,code,kbd,samp,script,style,textarea,input,select,[contenteditable]:not([contenteditable=false]),[data-composer-card],[data-shortcut-modal],#mist-panel,[role=menu],[role=dialog],[data-code-block],[aria-hidden=true],[hidden],.katex,svg'
 const scope='[data-mist-zone=reading],[data-mist-zone=sidebar],[data-mist-zone=hero],[data-mist-zone=right],[data-mist-zone=page]'
 const forced=matchMedia('(forced-colors: active)')
 let glyphs=[],icons=new Map(),rectsDirty=true,frame=0,dead=false,timer=0,web=null,webOwner=null
 let pixels,cols,rows,sx,sy,ox,oy,previousImage,signature='',lastTime=-1
 const old=new WeakMap()
 function clear(){
  for(const name of names)CSS.highlights.delete(name)
  for(const node of icons.keys())node.removeAttribute('data-mist-icon')
  icons.clear();glyphs=[];rectsDirty=true;previousImage=null;signature=''
  clearTimeout(timer);timer=0
 }
 function schedule(layout=true){
  if(dead)return
  if(layout)rectsDirty=true
  if(!frame)frame=requestAnimationFrame(paint)
 }
 function webFrame(owner,data){
  if(dead)return
  if(!owner){web=webOwner=null;return}
  if(data instanceof Uint8ClampedArray&&data.length===128*72*4){
   web=data;webOwner=owner;schedule(false)
  }
 }
 // Cache the visible graphemes until a layout change. Binary subdivision skips
 // whole offscreen paragraphs before measuring individual glyphs.
 function measure(){
  const next=new Map()
  glyphs=[]
  for(const root of document.querySelectorAll(scope)){
   if(!visible(root.getBoundingClientRect())||root.parentElement?.closest(scope))continue
   const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
    acceptNode(n){
     if(n.nodeType===3)return n.length?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT
     if(n.tagName==='svg'){
      if(n.closest('button,[data-row-key],[class*="_actions"],[role=button]')&&!n.closest('[data-lg-defs]')){
       const r=n.getBoundingClientRect()
       if(visible(r)&&r.width<=48&&r.height<=48)next.set(n,{r,tone:icons.get(n)?.tone})
      }
      return NodeFilter.FILTER_REJECT
     }
     return n.matches(skip)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP
    }
   })
   let n
   while((n=walker.nextNode())){
    const el=n.parentElement
    if(!el||!visible(el.getBoundingClientRect()))continue
    const link=!!el.closest('a,[data-file-reference]')
    let history=old.get(n)
    if(!history){history=new Map();old.set(n,history)}
    function visit(start,end){
     range.setStart(n,start);range.setEnd(n,end)
     if(!visible(range.getBoundingClientRect()))return
     if(end-start>384){
      let mid=(start+end)>>1
      // Prefer line or word boundaries and never bisect surrogate pairs.
      const space=n.data.slice(mid,mid+48).search(/\s/)
      if(space>=0)mid+=space+1
      if(/[\uDC00-\uDFFF]/.test(n.data[mid]))mid++
      visit(start,mid);visit(mid,end);return
     }
     for(const part of segmenter.segment(n.data.slice(start,end))){
      if(!part.segment.trim())continue
      const a=start+part.index,b=a+part.segment.length
      range.setStart(n,a);range.setEnd(n,b)
      const r=range.getBoundingClientRect()
      if(visible(r))glyphs.push({n,a,b,r,link,history})
     }
    }
    visit(0,n.length)
   }
  }
  for(const node of icons.keys())if(!next.has(node))node.removeAttribute('data-mist-icon')
  icons=next;rectsDirty=false
 }
 function sample(settings,video,iframe){
  const surface=document.querySelector('[data-slot=root] > [class*="_frame"]')
  if(!surface)return false
  const rect=surface.getBoundingClientRect(),w=rect.width,h=rect.height
  if(!w||!h)return false
  const media=video||iframe
  ox=media?0:rect.left;oy=media?0:rect.top
  const width=media?innerWidth:w,height=media?innerHeight:h
  const image=video?.readyState>=2?video:getImage()
  const sig=[width,height,settings.fog,settings.white,settings.clarity,settings.saturation,!!iframe].join('/')
  if(iframe&&web&&webOwner===iframe){
   pixels=web;cols=128;rows=72;previousImage=null
   for(let k=0;k<pixels.length;k+=4)if(!pixels[k+3])pixels[k]=pixels[k+1]=pixels[k+2]=78
  }else{
   if(!image)return false
   if(image!==previousImage||sig!==signature||video&&lastTime!==video.currentTime){
    const iw=image.videoWidth||image.naturalWidth,ih=image.videoHeight||image.naturalHeight
    if(!iw||!ih)return false
    const scale=Math.max(width/iw,height/ih),cw=width/scale,ch=height/scale
    cols=Math.min(640,Math.ceil(width/3));rows=Math.min(400,Math.ceil(height/3))
    if(canvas.width!==cols||canvas.height!==rows){canvas.width=cols;canvas.height=rows}
    g.imageSmoothingQuality='medium'
    g.drawImage(image,(iw-cw)/2,(ih-ch)/2,cw,ch,0,0,cols,rows)
    pixels=g.getImageData(0,0,cols,rows).data
    previousImage=image;signature=sig;lastTime=video?.currentTime
   }
  }
  sx=cols/width;sy=rows/height
  return !!pixels
 }
 function tone(r,prior,mul,add){
  // Nine samples over the ink footprint. The middle value rejects thin
  // glints. A small dead band prevents repeated inversions around mid-grey.
  const x=(r.left+r.width*.5-ox)*sx,y=(r.top+r.height*.5-oy)*sy
  const dx=Math.max(.5,r.width*.31*sx),dy=Math.max(.5,r.height*.30*sy)
  let sum=0,lo=1,hi=0
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const k=(Math.min(rows-1,Math.max(0,Math.floor(y+j*dy)))*cols+Math.min(cols-1,Math.max(0,Math.floor(x+i*dx))))*4
   const value=.2126*linear[Math.round(pixels[k]*mul+add)]+.7152*linear[Math.round(pixels[k+1]*mul+add)]+.0722*linear[Math.round(pixels[k+2]*mul+add)]
   sum+=value;lo=Math.min(value,lo);hi=Math.max(value,hi)
  }
  const l=(sum-lo-hi)/7
  return l>(prior===1?.157:prior===0?.205:.18)?1:0
 }
 function paint(){
  frame=0;clearTimeout(timer);timer=0
  const s=getPrefs()
  if(dead||!s||s.ink!=='auto'||!body.hasAttribute('data-mist-clear')||forced.matches){clear();return}
  if(document.hidden)return
  const video=document.querySelector('#mist-media video'),iframe=document.querySelector('#mist-media iframe')
  if(video&&(!video.paused||video.readyState<2))timer=setTimeout(()=>schedule(false),120)
  try{if(!sample(s,video,iframe))return}catch{
   // A poster without CORS must not poison later clean video frames.
   canvas.width=0;previousImage=null;return
  }
  let changed=rectsDirty
  if(rectsDirty)measure()
  const density=1-s.clarity/100,white=density*s.white/100
  const mul=(1-white)*(1-s.fog/100)*(iframe?.79:1),add=255*white
  for(const glyph of glyphs){
   const value=tone(glyph.r,glyph.history.get(glyph.a),mul,add)
   glyph.history.set(glyph.a,value)
   const index=value+(glyph.link?2:0)
   if(glyph.index!==index){glyph.index=index;changed=true}
  }
  if(changed){
   const groups=names.map(()=>new Highlight())
   let run
   function commit(){
    if(!run||!run.n.isConnected||run.b>run.n.length)return
    groups[run.index].add(new StaticRange({startContainer:run.n,startOffset:run.a,endContainer:run.n,endOffset:run.b}))
   }
   for(const glyph of glyphs){
    if(run&&run.n===glyph.n&&run.index===glyph.index)run.b=glyph.b
    else{commit();run={...glyph}}
   }
   commit()
   names.forEach((name,i)=>CSS.highlights.set(name,groups[i]))
  }
  for(const [node,item] of icons){
   item.tone=tone(item.r,item.tone,mul,add)
   const value=item.tone?'dark':'light'
   if(node.dataset.mistIcon!==value)node.dataset.mistIcon=value
  }
 }
 const invalidate=()=>schedule()
 const mutations=new MutationObserver(records=>{
  if(records.some(m=>m.target.parentElement?.closest(scope)&&!m.target.parentElement.closest('#mist-panel,svg,[data-composer-card]')))schedule()
 })
 mutations.observe(body,{characterData:true,childList:true,subtree:true})
 document.addEventListener('scroll',invalidate,true)
 document.addEventListener('visibilitychange',invalidate)
 window.addEventListener('resize',invalidate)
 forced.addEventListener('change',invalidate)
 document.fonts?.addEventListener('loadingdone',invalidate)
 return {schedule,clear,webFrame,destroy(){
  dead=true;cancelAnimationFrame(frame);clear();mutations.disconnect()
  document.removeEventListener('scroll',invalidate,true)
  document.removeEventListener('visibilitychange',invalidate)
  window.removeEventListener('resize',invalidate)
  forced.removeEventListener('change',invalidate)
  document.fonts?.removeEventListener('loadingdone',invalidate)
 }}
}
