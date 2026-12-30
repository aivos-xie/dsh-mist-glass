// WebWallGL is loaded lazily, inside its own opaque, script-only frame. No
// project bytes are ever turned into source code in the Harness document.
function mistSceneRuntime(){
 // Opaque origins throw even on a feature check. Select WebWallGL's
 // memory-only cache without granting the frame same-origin access.
 try{void window.caches}catch{Object.defineProperty(window,'caches',{value:undefined})}
 let player,started=false,paused=false,disposed=false,scriptWarning=false
 let fps=30,captured=false,capturing=false,captureTimer
 const send=(event,extra={})=>parent.postMessage({mistScene:event,...extra},'*')
 const setFps=value=>{
  fps=[15,30,60].includes(value)?value:30
  player?.setFps(fps)
 }
 function diagnostic(msg,level){
  if(!disposed&&!scriptWarning&&level!=='info'&&/^\[isolated-script\]|^scripts disabled: skipped/.test(msg)){
   scriptWarning=true
   send('restricted')
  }
 }
 // A readback is needed only once after the fade, or when requested. A
 // hidden/paused window must not permanently miss its first colour sample.
 function settle(){
  if(!captured&&!capturing&&!paused&&!disposed&&player){
   clearTimeout(captureTimer)
   captureTimer=setTimeout(capture,700)
  }
 }
 async function capture(){
  if(!player||capturing||disposed)return
  clearTimeout(captureTimer)
  capturing=true
  try{
   const image=await player.captureAsync(320)
   if(image&&player){captured=true;send('sample',{image})}
   else send('unreadable')
  }catch{send('unreadable')}
  finally{capturing=false}
 }
 const fail=e=>{
  if(disposed)return
  console.warn('[Mist Scene]',String(e?.message||e).slice(0,250))
  send('failed',{gl:/WebGL/i.test(e?.message||'')})
  dispose()
 }
 function dispose(){
  if(disposed)return
  disposed=true
  clearTimeout(captureTimer)
  player?.destroy({releasePkgCache:true})
  player=null
 }
 async function run({url,scene,project,files,scripts}){
  const assets=new Map(files?.map(([path,file])=>[path.toLowerCase(),file]))
  const paths=new Map()
  function read(path,signal){
   const name=path.replaceAll('\\','/').replace(/^(\.\/)+/,'')
   if(!name||name.includes(':')||name.split('/').some(part=>part==='..'||part==='.'||!part))return null
   if(signal?.aborted)throw signal.reason
   if(!paths.has(name))paths.set(name,(async()=>{
    const file=assets.get(name.toLowerCase())
    if(file)return new Uint8Array(await file.arrayBuffer())
    if(!url)return null
    const res=await fetch(url+name.split('/').map(encodeURIComponent).join('/'),{signal,credentials:'omit',redirect:'error'})
    return res.ok?new Uint8Array(await res.arrayBuffer()):null
   })().catch(e=>{paths.delete(name);throw e}))
   return paths.get(name)
  }
  project??=JSON.parse(new TextDecoder().decode(await read('project.json')))
  if(String(project.type).toLowerCase()!=='scene')throw Error('Expected a scene manifest')
  const source={
   key:'mist/'+String(project.workshopid||'local').replace(/\D/g,''),
   project:async()=>project,
   scenePkg:async signal=>{
    const bytes=await read(scene.entry,signal)
    if(!bytes)throw Error('Missing scene package')
    return bytes
   },
   sceneDir:async()=>scene.packed?null:{entry:scene.entry,read},
   dispose(){paths.clear();assets.clear()}
  }
  const result=await WebWallGL.mount(document.querySelector('main'),{
   source,fit:'cover',renderDpr:Math.min(devicePixelRatio,1.25),fps,volume:0,
   scriptTrust:scripts?'isolated':'off',localAssets:'off',autoQuality:true,bake:false,
   mountTimeoutMs:45000,onError:fail,onDiagnostic:scripts?diagnostic:undefined
  })
  if(disposed){result.destroy({releasePkgCache:true});return}
  player=result
  player.setFps(fps)
  if(paused)player.pause()
  send('ready',{firstFrame:Math.round(player.stats.firstFrameMs||0)})
  settle()
 }
 addEventListener('message',e=>{
  if(e.source!==parent||disposed)return
  const data=e.data
  switch(data?.mistControl){
   case 'start':
    if(started)return
    started=true;setFps(data.fps);run(data).catch(fail);break
   case 'pause':paused=true;clearTimeout(captureTimer);player?.pause();break
   case 'resume':paused=false;player?.resume();settle();break
   case 'fps':setFps(data.fps);break
   case 'sample':capture();break
   case 'position':if(!paused)player?.pushPointer(data.x,data.y,0);break
   case 'leave':player?.pointerLeave();break
   case 'destroy':dispose();break
  }
 })
 addEventListener('pagehide',dispose,{once:true})
 send('boot')
}
let mistEngineSource
async function mistUnpackScene(){
 const bytes=Uint8Array.from(atob(mistSceneBundle),s=>s.charCodeAt(0))
 const engine=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
 return engine.replace(/<\/script/ig,'<\\/script')
}
async function mistSceneDocument(item,scripts){
 const base=item.url||"'none'"
 if(item.url&&!/^http:\/\/127\.0\.0\.1:\d+\/[a-f\d-]{36}\/$/.test(base))throw Error('Invalid scene URL')
 mistEngineSource??=mistUnpackScene().catch(e=>{mistEngineSource=null;throw e})
 const engine=await mistEngineSource
 const nonce=crypto.randomUUID().replaceAll('-','')
 // WebWallGL's restricted worker inherits the creator's CSP and compiles
 // SceneScript with Function. Only this opaque, nonce-booted Scene frame
 // grants that capability. Neither Web projects nor the UI inherit it.
 const compile=scripts?" 'unsafe-eval'":""
 const csp="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src "+base+"; script-src 'nonce-"+nonce+"'"+compile+"; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; worker-src blob:; media-src data: blob:"
 return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">'+
 '<style>html,body,main,canvas{display:block;margin:0;width:100%;height:100%;overflow:hidden}</style><main></main>'+
 '<script nonce="'+nonce+'">'+engine+'\n;('+mistSceneRuntime.toString()+')();<\/script>'
}
