// All measurements come from the selected local wallpaper. The transcript and
// the desktop are never read back. Rasterise the *visible* cover crop once.
function createContrast(body) {
  const source = document.createElement('canvas')
  const context = source.getContext('2d', {willReadFrequently:true})
  // Retain only the small unexposed crop, never a second full-size image.
  // Sliders change its exposure, not its geometry.
  let crop, cropKey=''
  const matte = document.createElement('canvas')
  const paint = matte.getContext('2d',{willReadFrequently:true})
  const marked = new Map()
  const {panel,contrast,fallback:budget}=mistModel
  const lightness=mistLuma
  const clip = x => Math.min(255,Math.max(0,Math.round(x)))
  const observer = new ResizeObserver(schedule)
  const stronger = matchMedia('(prefers-contrast: more)')
  const rainbow=createMistRainbow(body)
  const zones = [
    ['sidebar','[data-slot="sidebar"] > [class*="_root"]'],
    ['reading','[data-slot="main.conversation"] > [data-phase]:not([data-phase="hero"])'],
    ['hero','[data-slot="main.conversation"] > [data-phase="hero"]'],
    ['corner','[data-phase="hero"] [data-sidebar-right-expand]'],
    ['page','[class*="_centerCol"] > [class*="_mainPanel"]:not(:has([data-slot="main.conversation"]))'],
    ['right','[data-rightbar-col]:has([data-sidebar-right-panel]:not([aria-hidden="true"]))'],
    ['sheet','[data-shortcut-modal="settings"]']
  ]
  let current='', decoded=null, pending=0, grid=null, frame=0, disposed=false, prefs
  let revision=0,key='',profileKey='',profile,loading=false
  const roles=mistRoles
  let paletteKey='',palette,protection=0,probe=null
  const fallback={family:mistFamilies[0],hue:mistModel.analysis.fallbackHue,ink:'light',center:.04,low:0,high:.08}
  function schedule() {
    if (!frame&&!disposed) frame=requestAnimationFrame(measure)
  }
  function analyse(w,h) {
    if(!decoded || !w || !h || !context) return null
    const id=[revision,w,h,prefs.precision,prefs.point,prefs.fog,prefs.white,prefs.clarity,prefs.contrast,stronger.matches].join(':')
    if(key===id && grid) return grid
    const detail=panel.sampleScales[prefs.precision]||1
    const scale=Math.min(1,detail*panel.cols/w,detail*panel.rows/h)
    const cols=Math.max(1,Math.round(w*scale))
    const rows=Math.max(1,Math.round(h*scale))
    const geometry=[revision,w,h,cols,rows].join(':')
    if(cropKey!==geometry){
      source.width=cols;source.height=rows
      const iw=decoded.naturalWidth||decoded.width,ih=decoded.naturalHeight||decoded.height
      const f=Math.max(w/iw,h/ih),cw=w/f,ch=h/f
      context.imageSmoothingQuality='high'
      context.fillStyle='#123443'
      context.fillRect(0,0,cols,rows)
      context.drawImage(decoded,(iw-cw)/2,(ih-ch)/2,cw,ch,0,0,cols,rows)
      crop=context.getImageData(0,0,cols,rows)
      cropKey=geometry
      const preview=document.getElementById('mg-sample-image')
      if(preview){
        preview.width=cols;preview.height=rows
        preview.getContext('2d')?.putImageData(crop,0,0)
        preview.parentElement.style.setProperty('--mg-sample-width',Math.round(220*cols/rows)+'px')
        preview.parentElement.disabled=false
        document.getElementById('mg-sample-count').textContent=cols+' × '+rows+' · '+(cols*rows).toLocaleString('zh-CN')+' 点'
      }
    }else context.putImageData(crop,0,0)
    context.fillStyle='rgba(0,7,13,'+(prefs.fog/100)+')'
    context.fillRect(0,0,cols,rows)
    const density=stronger.matches||prefs.contrast?1:1-prefs.clarity/100
    context.fillStyle='rgba(255,255,255,'+(prefs.white*density/100)+')'
    context.fillRect(0,0,cols,rows)
    const data=context.getImageData(0,0,cols,rows).data
    // A change of aspect ratio can replace most of the visible cover crop.
    const signature=[revision,prefs.precision,prefs.point,w/h,prefs.fog,prefs.white,density].join('/')
    if(profileKey!==signature){
      profile=mistWallpaper(data,lightness)
      // A chosen patch drives the hue only. Polarity and legibility
      // still use the entire wallpaper, including the opposite side.
      if(prefs.point){
        const [x,y]=prefs.point.map((v,i)=>Math.round(v*((i?rows:cols)-1)/100))
        const r=Math.max(1,Math.round(Math.min(cols,rows)*.035))
        const patch=context.getImageData(x-r,y-r,2*r+1,2*r+1)
        const {hue,hueExact,family}=mistWallpaper(patch.data,lightness)
        Object.assign(profile,{hue,hueExact,family})
      }
      profileKey=signature;paletteKey=''
    }
    key=id
    return {cols,rows,data,w,h,levels:new Uint8Array(cols*rows)}
  }
  function resolve(picture,enhanced){
    const signature=[picture===fallback,profileKey,prefs.family,prefs.ink,prefs.mode,
      prefs.darkTone,prefs.lightTone,prefs.clarity,prefs.coverage,enhanced].join('/')
    if(signature!==paletteKey){
      palette=mistTextColours(picture,prefs,enhanced,lightness)
      if(prefs.mode==='colorful'&&prefs.family==='auto'&&!enhanced){
        const hue=picture.hueExact??picture.hue
        palette.rainbow=mistSpectrumColours(hue,palette.ink)
        palette.inverse=mistSpectrumColours(hue,palette.ink==='light'?'dark':'light')
      }
      const ys=roles.map(k=>palette[k]).concat(palette.rainbow||[]).map(hex=>lightness(...mistRGB(hex)))
      palette.weakest=palette.ink==='light'?Math.min(...ys):Math.max(...ys)
      paletteKey=signature
    }
    return palette
  }
  // Solve for the actual weakest text colour on each sampled background.
  // A single bounded bisection per pixel replaces the full-frame alpha sweep.
  function prepare(colours,enhanced){
    if(!grid)return
    if(!enhanced&&prefs.coverage===0&&![...marked.values()].some(r=>r.zone==='sheet'))return
    const luminous=colours.ink==='light'
    const tone=luminous?panel.dark:panel.light
    const clear=enhanced?0:prefs.clarity/100
    const weakest=colours.weakest
    const {offset}=contrast
    const goal=panel.headroom
    const ideal=luminous?(weakest+offset)/goal-offset:(weakest+offset)*goal-offset
    // Preserve the stronger frosted preset and its headroom for controls.
    const frost=Math.max(0,1-clear/panel.clearPivot)
    const bound=enhanced?tone.enhanced:ideal+(tone.normal-ideal)*frost
    const saturation=Number.isFinite(prefs.saturation)?Math.round(100+(prefs.saturation-100)*.42)/100:panel.saturation
    const local=!enhanced&&prefs.coverage>0&&probe
    const stamp=[colours.ink,bound,saturation,local?.pattern].join('/')
    if(grid.stamp===stamp)return
    grid.stamp=stamp
    const target=tone.rgb
    const enough=L=>luminous ? L<=bound : L>=bound
    function cover(r,g,b) {
      if(enough(lightness(r,g,b)))return 0
      let lo=0,hi=1
      for(let n=0;n<panel.steps;n++) {
        const a=(lo+hi)*.5
        const L=lightness(clip(r+(target[0]-r)*a),clip(g+(target[1]-g)*a),clip(b+(target[2]-b)*a))
        if(enough(L))hi=a
        else lo=a
      }
      return Math.round(hi*255)
    }
    const {levels,data}=grid
    const [red,green,blue]=panel.luma
    function required(pixels,n){
      const i=n*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2]
      const y=red*r+green*g+blue*b
      return cover(clip(y+(r-y)*saturation),clip(y+(g-y)*saturation),clip(y+(b-y)*saturation))
    }
    for(let n=0;n<levels.length;n++)levels[n]=required(data,n)
    if(local){
      // Correct local video changes without changing the chosen ink or hue.
      const extra=Uint8Array.from({length:local.cols*local.rows},(_,i)=>required(local.data,i))
      for(let y=0,n=0;y<grid.rows;y++){
        const row=Math.floor((y+.5)*local.rows/grid.rows)*local.cols
        for(let x=0;x<grid.cols;x++,n++)
          levels[n]=Math.max(levels[n],extra[row+Math.floor((x+.5)*local.cols/grid.cols)])
      }
    }
  }
  function box(rect) {
    const {cols,rows,w,h}=grid
    const x=Math.max(0,Math.min(cols-1,Math.floor(rect.left/w*cols)))
    const y=Math.max(0,Math.min(rows-1,Math.floor(rect.top/h*rows)))
    const endX=Math.max(x+1,Math.min(cols,Math.ceil(rect.right/w*cols)))
    const endY=Math.max(y+1,Math.min(rows,Math.ceil(rect.bottom/h*rows)))
    return {x,y,endX,endY}
  }
  // Smooth only the tiny opacity field. Replicate its boundaries so there
  // are no seams at panel edges, including in narrow/collapsed layouts.
  function smoothAlpha(d,w,h){
    const rows=new Float32Array(w*h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const n=y*w+x,i=n*4+3
      rows[n]=(d[i-4*Math.min(x,2)]+4*d[i-4*Math.min(x,1)]+6*d[i]+
        4*d[i+4*Math.min(w-1-x,1)]+d[i+4*Math.min(w-1-x,2)])/16
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const n=y*w+x
      d[n*4+3]=(rows[n-w*Math.min(y,2)]+4*rows[n-w*Math.min(y,1)]+6*rows[n]+
        4*rows[n+w*Math.min(h-1-y,1)]+rows[n+w*Math.min(h-1-y,2)])/16
    }
  }
  // A very small, soft alpha map. Keep wave ridges and the colour of the
  // dunes visible while protecting a paragraph that crosses a bright patch.
  function mask(area,ink,clear,guard,coverage) {
    if(!area||!paint||coverage===0)return 'none'
    // Use the same ceiling for split scenes. A large dark or bright patch
    // may cover the whole sidebar. The pane percentile limits actual opacity.
    const {clearPivot}=panel
    // Saturated colours have less headroom in either direction after a cut.
    const strongCut=ink==='light'?palette.weakest<.8:palette.weakest>.03
    const cut=strongCut?mistModel.video.strongCutAlpha:mistModel.video.cutAlpha
    const pivot=guard===2?cut:budget.maxAlpha
    const cap=clear>=clearPivot?pivot:1-(1-pivot)*clear/clearPivot
    // A mixed frame may have a bright sky above dark ground. Use the live
    // spatial map there, reserving a full blanket for whole-frame cuts.
    const floor=probe?0:guard===2?pivot:guard===1?budget.softCap:0
    let limit=Math.round(cap*255)
    const minimum=Math.min(limit,Math.round(floor*255))
    if(!limit)return 'none'
    const {cols,rows,levels}=grid, bright=ink==='light'
    // The slider is a target percentile of sampled points, not a
    // guarantee about rendered text. Limit correction to what is needed
    // by that fraction of each pane. Strong video cuts have their own cap.
    if(coverage<100&&!guard){
      const counts=new Uint32Array(256)
      for(let y=area.y;y<area.endY;y++)for(let x=area.x;x<area.endX;x++)counts[levels[y*cols+x]]++
      const total=(area.endX-area.x)*(area.endY-area.y)
      let remaining=Math.ceil(total*coverage/100),alpha=0
      while(alpha<255&&(remaining-=counts[alpha])>0)alpha++
      if(!alpha)return 'none'
      limit=Math.min(limit,alpha)
    }
    const {rgb}=bright?panel.dark:panel.light
    // A frosted pane spreads light beyond a narrow stripe. Match its
    // coarser protection field while keeping fine detail on clear glass.
    const frosted=Math.max(0,1-prefs.clarity/100/clearPivot)
    const spread=1+frosted
    // Keep smoothing from exposing white or black seams on sharp stripes.
    const split=profile.low<budget.splitLow&&profile.high>budget.splitHigh
    const radius=panel.radius+(split?1:0)
    const peakBoost=split?panel.mean:panel.mean*frosted*.5
    const xStep=Math.max(1,Math.round(spread*(area.endX-area.x)/panel.maskCols))
    const yStep=Math.max(1,Math.round(spread*(area.endY-area.y)/panel.maskRows))
    const w=matte.width=Math.ceil((area.endX-area.x)/xStep)
    const h=matte.height=Math.ceil((area.endY-area.y)/yStep)
    const result=paint.createImageData(w,h),d=result.data
    let total=0
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const x0=area.x+x*xStep,y0=area.y+y*yStep
      let peak=0,sum=0,count=0
      for(let j=Math.max(0,y0-radius*yStep);j<Math.min(rows,y0+(1+radius)*yStep);j++)
        for(let i=Math.max(0,x0-radius*xStep);i<Math.min(cols,x0+(1+radius)*xStep);i++) {
          const a=levels[j*cols+i]
          peak=Math.max(peak,a);sum+=a;count++
        }
      const k=4*(y*w+x)
      d[k]=rgb[0];d[k+1]=rgb[1];d[k+2]=rgb[2]
      const alpha=(panel.peak+peakBoost)*peak+(panel.mean-peakBoost)*sum/count
      d[k+3]=Math.min(limit,Math.max(minimum,Math.round(alpha)))
      total+=d[k+3]
    }
    if(!total) return 'none'
    smoothAlpha(d,w,h)
    paint.putImageData(result,0,0)
    return 'url("'+matte.toDataURL()+'")'
  }
  // There is no material under the Windows title controls. Choose a single
  // foreground for each control group from its strip of the wallpaper.
  function titleInk(area,colours){
    if(!area)return colours.primary
    const {cols,data}=grid
    let score=0,n=0
    for(let y=area.y;y<area.endY;y++)for(let x=area.x;x<area.endX;x++){
      const i=4*(y*cols+x)
      score+=Math.log((lightness(data[i],data[i+1],data[i+2])+contrast.offset)/mistModel.analysis.crossover)
      n++
    }
    const light=score<0
    if((colours.ink==='light')===light&&Math.abs(score)>.5*n)return colours.primary
    return light?'#f6fbff':'#071322'
  }
  function tag(el,zone,ink,overlay) {
    if(el.dataset.mistInk!==ink) el.dataset.mistInk=ink
    if(el.dataset.mistZone!==zone) el.dataset.mistZone=zone
    if(el.style.getPropertyValue('--mg-map')!==overlay) el.style.setProperty('--mg-map',overlay)
  }
  function untag(el) {
    delete el.dataset.mistInk
    delete el.dataset.mistZone
    el.style.removeProperty('--mg-map')
    observer.unobserve(el)
    marked.delete(el)
  }
  function clearSample(){
    decoded?.close?.()
    decoded=grid=crop=null
    key=cropKey=''
    const preview=document.getElementById('mg-sample-image')
    if(preview){
      preview.parentElement.disabled=true
      preview.width=preview.width
      document.getElementById('mg-sample-count').textContent=''
    }
  }
  function measure() {
    frame=0
    if(disposed || loading || !prefs || !body.hasAttribute('data-mist'))return
    const surface=document.querySelector('[data-slot="root"] > [class*="_frame"]')||body
    const rect=surface.getBoundingClientRect()
    const width=rect.width||innerWidth,height=rect.height||innerHeight
    try { grid=analyse(width,height) } catch { clearSample() }
    const picture=grid&&profile||fallback
    const enhanced=prefs.contrast||stronger.matches
    const colours=resolve(picture,enhanced)
    prepare(colours,enhanced)
    const ambient=colours.ink
    const inset=navigator.windowControlsOverlay?.getTitlebarAreaRect?.()
    const strip=grid&&box({left:inset?.width||width-panel.captionWidth,right:width,top:0,bottom:inset?.height||panel.captionHeight})
    const menuStrip=grid&&box({left:0,right:155,top:0,bottom:inset?.height||panel.captionHeight})
    const live=!!document.getElementById('mist-media')?.matches('[data-state=ready]')
    const guard=live&&!enhanced&&prefs.coverage>0?protection:0
    if(guard&&body.dataset.mistProtection!==String(guard))body.dataset.mistProtection=String(guard)
    if(!guard)delete body.dataset.mistProtection
    const pendingStyles=[]
    for (const [node,record] of marked) {
      if(!node.isConnected){untag(node);continue}
      const r=node.getBoundingClientRect()
      if(!r.width || !r.height){record.stamp=null;continue}
      const left=r.left-rect.left, top=r.top-rect.top, right=left+r.width, bottom=top+r.height
      const a=grid&&box({left,top,right,bottom})
      const coverage=enhanced||record.zone==='sheet'?100:prefs.coverage
      const stamp=[key,grid?.stamp,ambient,record.zone,a?.x,a?.y,a?.endX,a?.endY,!!grid,guard,coverage].join('/')
      if(record.stamp===stamp)continue
      record.stamp=stamp
      const clear=enhanced||record.zone==='sheet'?0:prefs.clarity/100
      pendingStyles.push([node,record.zone,ambient,mask(a,ambient,clear,guard,coverage)])
    }
    if(body.dataset.mistInk!==ambient)body.dataset.mistInk=ambient
    for(const key of roles){
      const token='--mist-type-'+key
      if(body.style.getPropertyValue(token)!==colours[key])body.style.setProperty(token,colours[key])
    }
    if(body.dataset.mistFamily!==colours.family.id)body.dataset.mistFamily=colours.family.id
    const preview=document.getElementById('mg-colour')
    const name=(colours.rainbow?'彩虹':colours.family.name)+' · '+(ambient==='dark'?'深色':'浅色')
    if(preview&&preview.textContent!==name)preview.textContent=name
    if(preview&&preview.title!==colours.primary.toUpperCase())preview.title=colours.primary.toUpperCase()
    const hex=document.getElementById('mg-hex')
    if(hex&&hex.textContent!==colours.primary.toUpperCase())hex.textContent=colours.primary.toUpperCase()
    const hue=String(picture.hue)
    if(body.style.getPropertyValue('--mg-hue')!==hue)body.style.setProperty('--mg-hue',hue)
    const spectrum=hue<63||hue>=348?'sun':hue<178?'jade':hue<249?'ocean':'bloom'
    if(body.dataset.mistSpectrum!==spectrum)body.dataset.mistSpectrum=spectrum
    // The Windows host samples body colour on style mutations for its native
    // caption symbols. Its buttons sit over the far right of the wallpaper.
    const symbol=titleInk(strip,colours)
    if(body.style.getPropertyValue('--mg-caption')!==symbol)body.style.setProperty('--mg-caption',symbol)
    const title=titleInk(menuStrip,colours)
    if(body.style.getPropertyValue('--mg-title-ink')!==title)body.style.setProperty('--mg-title-ink',title)
    const titleLight=lightness(...mistRGB(title))>contrast.pivot
    rainbow.update(colours.rainbow,titleLight===(ambient==='light')?colours.rainbow:colours.inverse)
    for(const args of pendingStyles)tag(...args)
    document.getElementById('mist-panel')?.setAttribute('data-tone',ambient)
  }
  function protect(level,frame){
    if(disposed||protection===level&&probe===frame)return
    protection=level;probe=frame
    schedule()
  }
  function reset(){
    rainbow.update(null)
    protection=0;probe=null
    pending++;current=''
    loading=false
    clearSample()
    delete body.dataset.mistProtection
    profile=palette=null
    profileKey=paletteKey=''

    for(const el of marked.keys())untag(el)
    for(const k of roles)body.style.removeProperty('--mist-type-'+k)
    for(const k of ['hue','caption','title-ink'])body.style.removeProperty('--mg-'+k)
    for(const k of ['mistInk','mistSpectrum','mistFamily'])delete body.dataset[k]
    const preview=document.getElementById('mg-colour')
    if(preview){preview.textContent='';preview.removeAttribute('title')}
  }
  function sync() {
    if(!body.hasAttribute('data-mist')) {
      reset()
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
  async function loadImage(image,id){
    let next
    // A decoded <img> can still force Chromium to decode the WebP again
    // on a CPU canvas. A Blob-backed bitmap does that work asynchronously.
    const prefix='data:image/webp;base64,'
    if(image.startsWith(prefix)&&image.length<8*1024*1024&&Uint8Array.fromBase64&&window.createImageBitmap){
      try{
        const bytes=Uint8Array.fromBase64(image.slice(prefix.length))
        next=await createImageBitmap(new Blob([bytes],{type:'image/webp'}))
      }catch{} // Fall through for unsupported decoders.
    }
    if(!next&&!disposed&&id===pending){
      next=new Image()
      next.decoding='async'
      if(image.startsWith('http://127.0.0.1:'))next.crossOrigin='anonymous'
      next.src=image
      try{await next.decode()}catch{next=null}
    }
    if(disposed||id!==pending){next?.close?.();return}
    loading=false
    decoded=next;revision++
    schedule()
  }
  function update(image,settings,rescan=true) {
    prefs=mistColourPrefs(settings)
    // The extension above 100 fades the solved backdrop in CSS. Its base
    // exposure and the automatic ink decision stay at zero glass density.
    if(prefs.clarity>100)prefs={...prefs,clarity:100}
    if(rescan)sync()
    if(!body.hasAttribute('data-mist'))return
    if(current!==image){
      current=image
      clearSample()
      loading=true
      loadImage(image,++pending)
    }
    schedule()
  }
  stronger.addEventListener('change',schedule)
  window.addEventListener('resize',schedule)
  return {sync,update,protect,surfaces:()=>marked.keys(),weakest:()=>palette?.weakest,destroy(){
    disposed=true;pending++
    cancelAnimationFrame(frame)
    window.removeEventListener('resize',schedule)
    stronger.removeEventListener('change',schedule)
    reset()
    observer.disconnect()
    decoded=grid=profile=null
  }}
}
