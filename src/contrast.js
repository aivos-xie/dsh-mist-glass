// All measurements come from the selected local wallpaper. The transcript and
// the desktop are never read back. Rasterise the *visible* cover crop once.
function createContrast(body) {
  const source = document.createElement('canvas')
  const context = source.getContext('2d', {willReadFrequently:true})
  const matte = document.createElement('canvas')
  const paint = matte.getContext('2d')
  const marked = new Map()
  const linear = Array.from({length:256}, (_,i) => {
    const x=i/255
    return x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4
  })
  const lightness = (r,g,b) => .2126*linear[r]+.7152*linear[g]+.0722*linear[b]
  const clip = x => Math.min(255,Math.max(0,Math.round(x)))
  const observer = new ResizeObserver(schedule)
  const stronger = matchMedia('(prefers-contrast: more)')
  const zones = [
    ['sidebar','[data-slot="sidebar"] > [class*="_root"]'],
    ['reading','[data-slot="main.conversation"] > [data-phase]:not([data-phase="hero"])'],
    ['hero','[data-slot="main.conversation"] > [data-phase="hero"]'],
    ['corner','[data-phase="hero"] [data-sidebar-right-expand]'],
    ['page','[class*="_centerCol"] > [class*="_mainPanel"]:not(:has([data-slot="main.conversation"]))'],
    ['right','[data-rightbar-col]:has([data-sidebar-right-panel]:not([aria-hidden="true"]))'],
    ['caption','[data-windows-menu]'],
    ['toggle','[data-sidebar-toggle]'],
    ['sheet','[data-shortcut-modal="settings"]']
  ]
  let current='', decoded=null, pending=0, grid=null, frame=0, disposed=false, prefs
  let revision=0, key='', lastFallback=''
  function schedule() {
    if (!frame&&!disposed) frame=setTimeout(measure,16)
  }
  // Sample the same visible crop as the text contrast pass. A neutral picture
  // uses the original blue. Neither slider ever samples desktop or chat pixels.
  function hueOf(data) {
    let red=0,green=0,blue=0,total=0
    for(let i=0;i<data.length;i+=4) {
      const r=data[i],g=data[i+1],b=data[i+2]
      const weight=Math.max(r,g,b)-Math.min(r,g,b)
      red+=r*weight;green+=g*weight;blue+=b*weight;total+=weight
    }
    const peak=Math.max(red,green,blue),range=peak-Math.min(red,green,blue)
    if(!total||range<total*10)return 202
    const hue=peak===red?(green-blue)/range:peak===green?2+(blue-red)/range:4+(red-green)/range
    return Math.round(hue*60+360)%360
  }
  function analyse(w,h) {
    if(!decoded || !w || !h || !context) return null
    const id=[revision,w,h,prefs.fog,prefs.white,prefs.contrast,stronger.matches].join(':')
    if(key===id && grid) return grid
    const scale=Math.min(1,180/w,132/h)
    const cols=source.width=Math.max(1,Math.round(w*scale))
    const rows=source.height=Math.max(1,Math.round(h*scale))
    const f=Math.max(w/decoded.naturalWidth,h/decoded.naturalHeight),cw=w/f,ch=h/f
    context.imageSmoothingQuality='high'
    context.drawImage(decoded,(decoded.naturalWidth-cw)/2,(decoded.naturalHeight-ch)/2,cw,ch,0,0,cols,rows)
    context.fillStyle='rgba(0,7,13,'+(prefs.fog/100)+')'
    context.fillRect(0,0,cols,rows)
    context.fillStyle='rgba(255,255,255,'+(prefs.white/100)+')'
    context.fillRect(0,0,cols,rows)
    const data=context.getImageData(0,0,cols,rows).data
    const values=new Float32Array(cols*rows)
    const shade=new Uint8Array(values.length), tint=new Uint8Array(values.length)
    const high=prefs.contrast || stronger.matches
    // Leave headroom for secondary text and the inner reflection on controls.
    // Solve the two translucent mixtures in sRGB, testing contrast in linear RGB.
    function cover(r,g,b,luminous) {
      const bound=luminous ? (high ? .041 : .080) : (high ? .67 : .48)
      const target=luminous?[4,13,24]:[251,253,255]
      const enough=L=>luminous ? L<=bound : L>=bound
      if(enough(lightness(r,g,b))) return 0
      let lo=0,hi=1
      for(let n=0;n<6;n++) {
        const a=(lo+hi)*.5
        const L=lightness(clip(r+(target[0]-r)*a),clip(g+(target[1]-g)*a),clip(b+(target[2]-b)*a))
        if(enough(L)) hi=a
        else lo=a
      }
      return Math.round(hi*255)
    }
    for(let n=0;n<values.length;n++) {
      const i=n*4,r=data[i],g=data[i+1],b=data[i+2]
      values[n]=lightness(r,g,b)
      const y=.213*r+.715*g+.072*b
      const rr=clip(y+(r-y)*1.24),gg=clip(y+(g-y)*1.24),bb=clip(y+(b-y)*1.24)
      shade[n]=cover(rr,gg,bb,true)
      tint[n]=cover(rr,gg,bb,false)
    }
    key=id
    return grid={cols,rows,values,shade,tint,w,h,hue:hueOf(data)}
  }
  function box(rect) {
    const {cols,rows,w,h}=grid
    const x=Math.max(0,Math.min(cols-1,Math.floor(rect.left/w*cols)))
    const y=Math.max(0,Math.min(rows-1,Math.floor(rect.top/h*rows)))
    const endX=Math.max(x+1,Math.min(cols,Math.ceil(rect.right/w*cols)))
    const endY=Math.max(y+1,Math.min(rows,Math.ceil(rect.bottom/h*rows)))
    return {x,y,endX,endY}
  }
  function choose(area,previous,mode=prefs.ink) {
    if(mode!=='auto') return mode
    if(!grid||!area) return 'light'
    // Prefer whichever foreground has the greater geometric mean contrast
    // across the crop. A narrow dead band stops flicker during panel resizing.
    let sum=0,num=0
    for(let y=area.y;y<area.endY;y++) for(let x=area.x;x<area.endX;x++) {
      sum+=Math.log(grid.values[y*grid.cols+x]+.05)
      num++
    }
    const mid=Math.exp(sum/num)
    return mid>(previous==='dark' ? .226 : previous==='light' ? .248 : .237) ? 'dark' : 'light'
  }
  // A very small, soft alpha map. Keep wave ridges and the colour of the
  // dunes visible while protecting a paragraph that crosses a bright patch.
  function mask(area,ink,density=1) {
    if(!area || !paint) return 'none'
    const {cols,rows}=grid, bright=ink==='light'
    const levels=bright ? grid.shade : grid.tint
    const xStep=Math.max(1,Math.round((area.endX-area.x)/52))
    const yStep=Math.max(1,Math.round((area.endY-area.y)/40))
    const w=matte.width=Math.ceil((area.endX-area.x)/xStep)
    const h=matte.height=Math.ceil((area.endY-area.y)/yStep)
    const result=paint.createImageData(w,h),d=result.data
    let total=0
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const x0=area.x+x*xStep,y0=area.y+y*yStep
      let peak=0,sum=0,count=0
      for(let j=Math.max(0,y0-yStep);j<Math.min(rows,y0+2*yStep);j++)
        for(let i=Math.max(0,x0-xStep);i<Math.min(cols,x0+2*xStep);i++) {
          const a=levels[j*cols+i]
          peak=Math.max(peak,a);sum+=a;count++
        }
      const k=4*(y*w+x)
      d[k]=bright?4:251;d[k+1]=bright?13:253;d[k+2]=bright?24:255
      d[k+3]=Math.round((.76*peak+.24*sum/count)*density)
      total+=d[k+3]
    }
    if(!total) return 'none'
    paint.putImageData(result,0,0)
    return 'url("'+matte.toDataURL()+'")'
  }
  function tag(el,zone,ink,overlay,guard) {
    el.toggleAttribute('data-mist-guard',guard)
    if(el.dataset.mistInk!==ink) el.dataset.mistInk=ink
    if(el.dataset.mistZone!==zone) el.dataset.mistZone=zone
    if(el.style.getPropertyValue('--mg-map')!==overlay) el.style.setProperty('--mg-map',overlay)
  }
  function untag(el) {
    delete el.dataset.mistGuard
    delete el.dataset.mistInk
    delete el.dataset.mistZone
    el.style.removeProperty('--mg-map')
    observer.unobserve(el)
    marked.delete(el)
  }
  function measure() {
    frame=0
    if(disposed || !prefs || !body.hasAttribute('data-mist'))return
    const surface=document.querySelector('[data-slot="root"] > [class*="_frame"]')||body
    const rect=surface.getBoundingClientRect()
    const width=rect.width||innerWidth,height=rect.height||innerHeight
    try { grid=analyse(width,height) } catch { grid=null }
    const full=grid&&box({left:0,top:0,right:width,bottom:height})
    const ambient=choose(full,lastFallback)
    lastFallback=ambient
    const inset=navigator.windowControlsOverlay?.getTitlebarAreaRect?.()
    const strip=grid&&box({left:inset?.width||width-138,right:width,top:0,bottom:inset?.height||40})
    const caption=choose(strip)
    const pendingStyles=[]
    for (const [node,record] of marked) {
      if(!node.isConnected){untag(node);continue}
      const r=node.getBoundingClientRect()
      if(!r.width || !r.height)continue
      const left=r.left-rect.left, top=r.top-rect.top, right=left+r.width, bottom=top+r.height
      const a=grid&&box({left,top,right,bottom})
      const stamp=[key,prefs.clarity,prefs.ink,record.zone,a?.x,a?.y,a?.endX,a?.endY,!!grid].join('/')
      if(record.stamp===stamp)continue
      // Keep the alpha texture aligned to the full visible image. Only the
      // decision between light and dark type is based on the central content.
      const focus=a&&record.zone==='hero'?box({
        left:left+r.width*.17,right:right-r.width*.17,top:top+r.height*.27,bottom:bottom-r.height*.26
      }):a
      const ink=choose(focus,record.revision===revision?node.dataset.mistInk:null)
      record.stamp=stamp;record.revision=revision
      const clear=!prefs.contrast&&!stronger.matches&&['reading','sidebar','page','right'].includes(record.zone)?prefs.clarity/100:0
      pendingStyles.push([node,record.zone,ink,mask(a,ink,1-clear),clear>0&&ink!==choose(focus,null,'auto')])
    }
    if(body.dataset.mistInk!==ambient)body.dataset.mistInk=ambient
    const hue=String(grid?.hue??202)
    if(body.style.getPropertyValue('--mg-hue')!==hue)body.style.setProperty('--mg-hue',hue)
    const spectrum=hue<63||hue>=348?'sun':hue<178?'jade':hue<249?'ocean':'bloom'
    if(body.dataset.mistSpectrum!==spectrum)body.dataset.mistSpectrum=spectrum
    // The Windows host samples body colour on style mutations for its native
    // caption symbols. Its buttons sit over the far right of the wallpaper.
    const symbol=caption==='light'?'#ffffff':'#0b1625'
    if(body.style.getPropertyValue('--mg-caption')!==symbol)body.style.setProperty('--mg-caption',symbol)
    const capMap=mask(strip,caption)
    if(body.style.getPropertyValue('--mg-caption-map')!==capMap)body.style.setProperty('--mg-caption-map',capMap)
    for(const args of pendingStyles)tag(...args)
    document.getElementById('mist-panel')?.setAttribute('data-tone',ambient)
  }
  function sync() {
    if(!body.hasAttribute('data-mist')) {
      for(const el of marked.keys())untag(el)
      delete body.dataset.mistInk
      body.style.removeProperty('--mg-hue')
      delete body.dataset.mistSpectrum
      body.style.removeProperty('--mg-caption')
      body.style.removeProperty('--mg-caption-map')
      return
    }
    let changed=false
    const currentZones=new Set()
    for(const [zone,selector] of zones)for(const el of document.querySelectorAll(selector)) {
      currentZones.add(el)
      if(marked.get(el)?.zone!==zone){
        marked.set(el,{zone})
        observer.observe(el)
        changed=true
      }
    }
    for(const el of marked.keys())if(!currentZones.has(el)){untag(el);changed=true}
    if(changed)schedule()
  }
  function update(image,settings) {
    prefs=settings
    sync()
    if(current!==image) {
      current=image
      const id=++pending, next=new Image()
      next.onload=()=>{
        if(disposed||pending!==id)return
        decoded=next;revision++
        schedule()
      }
      next.onerror=()=>{
        if(disposed||pending!==id)return
        decoded=null;grid=null;revision++;schedule()
      }
      next.src=image
    }
    schedule()
  }
  stronger.addEventListener('change',schedule)
  window.addEventListener('resize',schedule)
  return {sync,update,destroy(){
    disposed=true;pending++
    clearTimeout(frame)
    window.removeEventListener('resize',schedule)
    stronger.removeEventListener('change',schedule)
    for(const el of marked.keys())untag(el)
    observer.disconnect()
    delete body.dataset.mistInk
    body.style.removeProperty('--mg-hue')
    delete body.dataset.mistSpectrum
    body.style.removeProperty('--mg-caption')
    body.style.removeProperty('--mg-caption-map')
    decoded=grid=null
  }}
}
