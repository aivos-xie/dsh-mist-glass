// Brief cuts only change the glass. A long reversal can also replace an
// unrepresentative opening frame, using the same tiny probes as the guard.
function guardMistVideo(video,prefs,tones,resample){
 const body=document.body,canvas=document.createElement('canvas')
 const {video:v,analysis:{crossover},contrast:{offset,readable,quantile},fallback:{severe}}=mistModel
 const cols=32,rows=20
 canvas.width=cols;canvas.height=rows
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),blocks=new Uint8Array(16)
 let timer,lastTime,previous,lowSince,goodSince,raisedAt,softSince,level=0
 let mismatchSince,lastProbe,previousInk,pattern=0
 function protect(next,problem=0,data){
  if(level===next&&pattern===problem)return
  level=next;pattern=problem
  tones.protect(level,problem?{cols,rows,data,pattern:problem}:null)
 }
 function reset(){
  previous=lowSince=goodSince=softSince=mismatchSince=null
  protect(0)
 }
 function check(){
  const colour=mistColourPrefs(prefs)
  if(colour.coverage===0||body.hasAttribute('data-mist-contrast')||!body.hasAttribute('data-mist'))return reset()
  if(video.paused||document.hidden||video.seeking||video.readyState<2||video.currentTime===lastTime)return
  const ink=tones.weakest()
  if(ink==null||!innerWidth||!innerHeight)return
  lastTime=video.currentTime
  const w=video.videoWidth,h=video.videoHeight,fit=Math.max(innerWidth/w,innerHeight/h)
  const cw=innerWidth/fit,ch=innerHeight/fit
  let data
  try{
   ctx.drawImage(video,(w-cw)/2,(h-ch)/2,cw,ch,0,0,cols,rows)
   ctx.fillStyle='rgba(0,7,13,'+prefs.fog/100+')'
   ctx.fillRect(0,0,cols,rows)
   ctx.fillStyle='rgba(255,255,255,'+prefs.white*Math.max(0,1-prefs.clarity/100)/100+')'
   ctx.fillRect(0,0,cols,rows)
   data=ctx.getImageData(0,0,cols,rows).data
  }catch{return destroy()} // Unreadable media can still play without the guard.
  const fg=ink+offset,polarity=body.dataset.mistInk,pale=polarity==='light'
  blocks.fill(0)
  let pass=0,opposite=0
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   const i=(y*cols+x)*4
   const bg=mistLuma(data[i],data[i+1],data[i+2])+offset
   if(pale?bg>crossover*1.25:bg<crossover*.8)opposite++
   if(Math.max(bg,fg)>=readable*Math.min(bg,fg)){
    pass++
    blocks[Math.floor(y*4/rows)*4+Math.floor(x*4/cols)]++
   }
  }
  const now=performance.now(),coverage=pass/(cols*rows)
  // Only refresh the spatial correction when a different part of the
  // picture becomes unreadable. Reuse this probe, without decoding a still.
  let problem=0
  for(let i=0;i<blocks.length;i++)
   if(blocks[i]*blocks.length/(cols*rows)<v.localCrashCoverage)problem|=1<<i
  // Ignore sparse highlights, near-midtones and time spent decoding, paused
  // or hidden. Recheck the full polarity decision before decoding a new still.
  if(previousInk!==polarity||now-lastProbe>v.probeMs*2.5)mismatchSince=null
  previousInk=polarity;lastProbe=now
  if(colour.ink==='auto'&&opposite>=cols*rows*.65&&coverage<severe){
   mismatchSince??=now
   if(now-mismatchSince>=v.adaptMs){
    mismatchSince=null
    if(mistWallpaper(data,mistLuma).ink!==polarity)resample()
   }
  }else mismatchSince=null
  const crash=coverage<v.crashCoverage||coverage<v.dropCeiling&&previous!=null&&previous-coverage>=v.dropCoverage
  previous=coverage
  const localDrop=!!problem
  if(coverage<1-quantile||localDrop){
   goodSince=null;lowSince??=now
   const desired=crash||coverage<severe?2:1
   if(desired===1)softSince??=now
   else softSince=null
   // Only a reversal across the whole frame needs a uniform safety layer.
   // Include partially failing frames even if no single block has crashed.
   const spatial=problem===0xffff?0:problem||0x10000
   if(desired>level&&(crash||(localDrop&&coverage<1-quantile)||now-lowSince>=v.sustainedMs)){
    raisedAt=now;protect(desired,spatial,data)
   }else if(level===desired||level===2&&desired===1&&now-softSince>=v.sustainedMs)
    protect(desired,spatial,data)
  }else{
   lowSince=softSince=null
   if(coverage<v.releaseCoverage)goodSince=null
   else goodSince??=now
   if(level&&goodSince!=null&&now-goodSince>=v.releaseMs&&now-raisedAt>=v.holdMs)protect(0)
  }
 }
 function start(){if(!timer&&!video.paused)timer=setInterval(check,v.probeMs)}
 function pause(){clearInterval(timer);timer=null;previous=lowSince=goodSince=softSince=mismatchSince=null}
 function destroy(){
  pause();reset()
  video.removeEventListener('playing',start)
  video.removeEventListener('pause',pause)
 }
 video.addEventListener('playing',start)
 video.addEventListener('pause',pause)
 start()
 return destroy
}

// A single owner for the live background. Late decodes and messages from a
// previous selection must never change this selection's colour or status.
function createMistPlayback({panel,$,prefs,change,tones,recover}){
 const layer=document.createElement('div'),note=$('#mg-note')
 const pauseButton=$('#mg-pause'),sampleButton=$('#mg-sample'),retry=$('#mg-retry')
 layer.id='mist-media';layer.setAttribute('aria-hidden','true');layer.inert=true
 let current=null,video,stopGuard,objectUrl,job,paused=false,restricted=false,sceneScripts,sceneFps
 let sample='',pointerFrame=0,position=null,deadline,sampleTimer,requestTimer,webCheck,resampling=false
 const inactive=()=>paused||document.hidden
 const scene=()=>current?.kind==='scene'
 function control(mistControl,extra={}){
  layer.querySelector('iframe')?.contentWindow?.postMessage({mistControl,...extra},'*')
 }
 function pointer(e){
  if(!prefs.followPointer||!(scene()||current?.kind==='web')||layer.dataset.state!=='ready'||inactive())return
  if(e.target.closest?.('#mist-panel,[data-shortcut-modal]'))return
  position={x:Math.min(1,Math.max(0,e.clientX/innerWidth)),y:Math.min(1,Math.max(0,e.clientY/innerHeight))}
  if(!pointerFrame)pointerFrame=requestAnimationFrame(()=>{
   pointerFrame=0
   if(prefs.followPointer&&!inactive()&&position)control('position',position)
   position=null
  })
 }
 function cancelPointer(){cancelAnimationFrame(pointerFrame);pointerFrame=0;position=null}
 function leave(){cancelPointer();if(prefs.followPointer&&scene()&&!inactive())control('leave')}
 function tools(){
  const failed=layer.dataset.state==='fallback'
  pauseButton.hidden=!current||failed
  pauseButton.textContent=paused?'继续':'暂停'
  sampleButton.hidden=!current||failed
  sampleButton.disabled=resampling||layer.dataset.state!=='ready'||(paused&&current?.kind==='web')
  retry.hidden=!failed
  $('#mg-scene').hidden=!scene()||!current.scene
  $('#mg-follow').hidden=failed||!(scene()||current?.kind==='web')
  for(const button of panel.querySelectorAll('[data-fps]'))button.setAttribute('aria-pressed',String(+button.dataset.fps===prefs.sceneFps))
 }
 function status(){
  tools()
  if(!current||layer.dataset.state==='fallback')return
  if(inactive())note.textContent='已暂停'+(scene()?' Scene':current.kind==='web'?' Web 壁纸':'视频')
  else if(layer.dataset.state==='loading')note.textContent='正在加载'+(scene()?' Scene':current.kind==='web'?' Web 壁纸':'视频')+'…'
  else if(scene())note.textContent='Scene 实时渲染中 · '+(current.scene.packed?'场景包':'项目目录')+
   (!sceneScripts?' · 脚本已关闭':restricted?' · 部分脚本不受支持':'')
  else note.textContent=current.kind==='web'?'Web 实时渲染中':'视频播放中 · 静音循环'
 }
 function clearTimers(){
  clearTimeout(deadline);clearTimeout(sampleTimer);clearTimeout(requestTimer);clearTimeout(webCheck)
  resampling=false
 }
 function release(){
  clearTimers();cancelPointer();job?.abort()
  if(scene())control('destroy')
  if(video){
   stopGuard?.();stopGuard=null
   video.onerror=video.onloadeddata=video.onplaying=null;video.pause()
   video.removeAttribute('src');video.load();video=null
  }
  if(objectUrl)URL.revokeObjectURL(objectUrl)
  objectUrl=null;layer.replaceChildren()
 }
 function fail(message){
  if(!current||layer.dataset.state==='fallback')return
  release();layer.dataset.state='fallback'
  note.textContent=message+(current.poster?'，已保留预览图。':'，已保留图片背景。')
  if(current.poster)tones.update(current.poster,prefs)
  sample='';tools()
  recover(current)
 }
 function stop(){
  release();sample='';current=null;restricted=paused=false
  delete layer.dataset.state;layer.remove()
 }
 function ready(){
  clearTimeout(deadline);clearTimeout(webCheck);layer.dataset.state='ready'
  const iframe=layer.querySelector('iframe')
  if(iframe)iframe.style.opacity='1'
  status()
 }
 function accept(image,adaptive=false){
  if(sample&&!resampling&&!adaptive)return
  const manual=resampling
  clearTimeout(requestTimer);resampling=false
  sample=image;tones.update(sample,prefs)
  // Keep the current mask in place until the new still has decoded.
  if(video&&!adaptive){stopGuard?.();stopGuard=guardMistVideo(video,prefs,tones,()=>readVideo(true))}
  tools()
  if(manual)note.textContent='已按当前画面重新配色。'
 }
 function unreadable(){
  if(!resampling)return
  clearTimeout(requestTimer);resampling=false
  tools();note.textContent='没有读到可用画面，已保留原配色。'
 }
 function readVideo(adaptive=false){
  if(video&&video.readyState>=2)try{return accept(mgSample(video),adaptive)}catch{}
  unreadable()
 }
 function onFrame(e){
  const iframe=layer.querySelector('iframe')
  if(!iframe||e.source!==iframe.contentWindow||e.origin!=='null'||!current)return
  const data=e.data
  if(current.kind==='web'){
   switch(data?.mistWeb){
    case 'boot':
     if(!current.url&&!iframe.dataset.sent){
      iframe.dataset.sent='1'
      control('files',{entry:current.entry,assets:current.assets,props:current.props})
     }
     return
    case 'failed':fail('Web 入口加载失败');return
    case 'ready':ready();return
    case 'unreadable':unreadable();return
   }
   const d=data?.mistLuma
   if(sample&&!resampling||!(d instanceof Uint8ClampedArray)||d.length!==320*180*4)return
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180
   canvas.getContext('2d').putImageData(new ImageData(d,320,180),0,0)
   const visible=document.createElement('canvas')
   visible.width=320;visible.height=Number.isFinite(data.aspect)?Math.min(640,Math.max(45,Math.round(320/data.aspect))):180
   visible.getContext('2d').drawImage(canvas,0,0,visible.width,visible.height)
   accept(visible.toDataURL('image/webp',.90))
   return
  }
  if(!scene())return
  switch(data?.mistScene){
   case 'boot':
    control('start',{url:current.url,scene:current.scene,files:current.assets,project:current.project,scripts:sceneScripts,fps:sceneFps})
    if(inactive())control('pause')
    break
   case 'ready':ready();break
   case 'restricted':restricted=true;status();break
   case 'unreadable':unreadable();break
   case 'sample':
    if(typeof data.image==='string'&&data.image.length<1e6&&/^data:image\/(?:jpeg|png|webp);base64,/.test(data.image))accept(data.image)
    break
   case 'failed':fail(data.gl?'当前设备无法启用 WebGL':'当前 Scene 无法渲染');break
  }
 }
 function mount(){
  const root=document.querySelector('[data-slot="root"] > [class*="_frame"]')
  if(root&&current&&layer.parentNode!==root)root.prepend(layer)
 }
 async function startFrame(){
  if(scene()&&!current.scene)return fail(current.id==='upload'?'请重新导入旧版 Scene 目录':'缺失 Scene 入口')
  job=new AbortController()
  const {signal}=job
  layer.dataset.state='loading'
  status()
  deadline=setTimeout(()=>fail(scene()?'Scene 加载超时':'Web 加载超时'),scene()?55000:22000)
  try{
   const iframe=document.createElement('iframe')
   iframe.title=scene()?'Scene 壁纸':'Web 壁纸'
   iframe.setAttribute('sandbox','allow-scripts');iframe.referrerPolicy='no-referrer'
   iframe.allow="camera 'none'; microphone 'none'; geolocation 'none'; autoplay 'none'"
   iframe.style.opacity='0'
   if(scene())iframe.srcdoc=await mistSceneDocument(current,sceneScripts)
   else if(current.url){
    // Chromium also fires load for an unreachable frame. A healthy Web
    // entry posts ready immediately after load, before its colour sample.
    iframe.addEventListener('load',()=>{
     if(!signal.aborted&&layer.dataset.state==='loading')
      webCheck=setTimeout(()=>{if(!signal.aborted&&layer.dataset.state==='loading')recover(current)},1200)
    },{once:true})
    iframe.src=current.url
   }
   else iframe.srcdoc=mistWebDocument()
   if(!signal.aborted)layer.replaceChildren(iframe)
  }catch{if(!signal.aborted)fail(scene()?'场景引擎初始化失败':'Web 入口加载失败')}
 }
 function playback(){
  if(!current||layer.dataset.state==='fallback')return
  if(scene()){
   if(layer.firstChild)control(inactive()?'pause':'resume')
   else if(!inactive()&&layer.dataset.state!=='loading')startFrame()
  }else if(video){
   const v=video
   if(inactive())v.pause()
   else v.play().catch(e=>{if(v===video&&e.name!=='AbortError')fail('视频无法播放')})
  }else if(current.kind==='web'){
   if(inactive()){release();layer.dataset.state='paused'}
   else if(!layer.firstChild)startFrame()
  }
  status()
 }
 function startVideo(){
  const v=video=document.createElement('video')
  v.muted=v.defaultMuted=v.loop=v.playsInline=true
  v.crossOrigin='anonymous'
  layer.dataset.state='loading'
  v.onerror=()=>{if(v===video)fail('无法播放此视频，请检查文件或编码')}
  v.onloadeddata=()=>{
   if(v!==video)return
   ready()
   // Start with a representative frame just past the opening cut.
   sampleTimer=setTimeout(()=>{if(v===video&&!sample)readVideo()},460)
  }
  deadline=setTimeout(()=>fail('视频加载超时'),20000)
  v.src=current.url||(objectUrl=URL.createObjectURL(current.file))
  layer.append(v)
 }
 function sync(next){
  layer.dataset.ink=mistColourPrefs(prefs).ink
  if(next===current&&(!scene()||sceneScripts===prefs.sceneScripts)){
   if(scene()&&sceneFps!==prefs.sceneFps){sceneFps=prefs.sceneFps;control('fps',{fps:sceneFps});status()}
   tools();return
  }
  const keepPaused=paused&&(next===current||!!next?.url&&next.id===current?.id)
  stop();note.textContent=''
  current=next;paused=keepPaused
  sceneScripts=prefs.sceneScripts;sceneFps=prefs.sceneFps
  layer.dataset.type=current?.kind||''
  if(!current){tools();return}
  mount()
  if(current.kind==='video')startVideo()
  playback()
 }
 pauseButton.onclick=()=>{paused=!paused;playback()}
 sampleButton.onclick=()=>{
  if(!current||sampleButton.disabled)return
  resampling=true;tools()
  note.textContent='正在读取当前画面…'
  requestTimer=setTimeout(unreadable,3500)
  if(video)readVideo();else control('sample')
 }
 for(const button of panel.querySelectorAll('[data-fps]'))button.onclick=()=>change({sceneFps:+button.dataset.fps})
 window.addEventListener('message',onFrame)
 window.addEventListener('pointermove',pointer,{passive:true})
 window.addEventListener('pointerleave',leave)
 document.addEventListener('visibilitychange',playback)
 return {sync,stop,mount,frame:()=>sample,destroy(){
  stop()
  window.removeEventListener('message',onFrame)
  window.removeEventListener('pointermove',pointer)
  window.removeEventListener('pointerleave',leave)
  document.removeEventListener('visibilitychange',playback)
 }}
}
