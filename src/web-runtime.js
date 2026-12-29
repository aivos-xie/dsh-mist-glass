// Runs only inside an opaque sandbox. Send a reduced wallpaper raster, never UI data.
function mistWebRuntime(properties){
 for(const k of ['pushState','replaceState']){
  const set=history[k].bind(history)
  history[k]=(state,title)=>set(state,title)
 }
 for(const key of ['Audio','MediaProperties','MediaPlayback','MediaTimeline','MediaThumbnail','MediaStatus'])
  window['wallpaperRegister'+key+'Listener']=()=>{}
 const small=document.createElement('canvas')
 small.width=128;small.height=72
 const ctx=small.getContext('2d',{willReadFrequently:true})
 const cache=new Map()
 function image(url){
  if(!cache.has(url)){
   if(cache.size>12)cache.delete(cache.keys().next().value)
   const img=new Image();img.crossOrigin='anonymous';img.src=url;cache.set(url,img)
  }
  return cache.get(url)
 }
 function draw(source,r,cover){
  if(!r.width||!r.height)return
  let {left:x,top:y,width:w,height:h}=r
  if(cover){
   const iw=source.naturalWidth||source.videoWidth,ih=source.naturalHeight||source.videoHeight
   if(!iw||!ih)return
   const ratio=Math.max(w/iw,h/ih)
   x+=(w-iw*ratio)/2;y+=(h-ih*ratio)/2;w=iw*ratio;h=ih*ratio
  }
  try{ctx.drawImage(source,x,y,w,h)}catch{}
 }
 function sample(){
  if(document.hidden||!document.body||!innerWidth||!innerHeight)return
  ctx.setTransform(128/innerWidth,0,0,72/innerHeight,0,0)
  ctx.clearRect(0,0,innerWidth,innerHeight)
  for(const el of [document.documentElement,document.body,...Array.from(document.body.children).slice(0,12)]){
   const style=getComputedStyle(el),r=el===document.body||el===document.documentElement?{left:0,top:0,width:innerWidth,height:innerHeight}:el.getBoundingClientRect()
   if(r.width<innerWidth*.4||r.height<innerHeight*.4||style.visibility==='hidden')continue
   ctx.fillStyle=style.backgroundColor;ctx.fillRect(r.left,r.top,r.width,r.height)
   const path=style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1]
   if(path)draw(image(path),r,style.backgroundSize==='cover')
  }
  for(const el of Array.from(document.querySelectorAll('canvas,video,img')).slice(0,28)){
   const r=el.getBoundingClientRect()
   if(r.width<30||r.height<30||r.bottom<0||r.right<0)continue
   const style=getComputedStyle(el)
   if(style.visibility==='hidden'||!Number(style.opacity))continue
   ctx.globalAlpha=Number(style.opacity)
   draw(el.tagName==='IMG'&&el.currentSrc?image(el.currentSrc):el,r,style.objectFit==='cover')
  }
  ctx.globalAlpha=1
  try{
   const data=ctx.getImageData(0,0,128,72).data
   parent.postMessage({mistLuma:data},'*',[data.buffer])
  }catch{small.width=128}
 }
 addEventListener('load',()=>{
  // Some WE projects activate a scene synchronously and require its effect first.
  const ordered=Object.hasOwn(properties,'effect')?{effect:properties.effect,...properties}:properties
  setTimeout(()=>{
   window.wallpaperPropertyListener?.applyGeneralProperties?.({fps:30})
   window.wallpaperPropertyListener?.applyUserProperties?.(ordered)
  },0)
  sample();setInterval(()=>requestAnimationFrame(sample),220)
 })
}
function mistWebScript(props){
 const json=JSON.stringify(props||{}).replaceAll('<','\\u003c')
 return '<script>('+mistWebRuntime.toString()+')('+json+');<\/script>'
}
