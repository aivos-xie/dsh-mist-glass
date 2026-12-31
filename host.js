/*! dsh-wallpaper-engine · https://github.com/elysia395/dsh-wallpaper-engine

MIT License

Copyright (c) 2026 elysia395

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

 */
// Empty <source> placeholders in legacy WE HTML are not media URLs.
function mistWebHTML(html,props){
 // This optional plug-in fetches remote weather. It is not part of the
 // project's clock, particle engine or the local project identity check.
 if(props?.particles_image&&props.DefaultWallpaper&&props.PWLineStyle)
  html=html.replace(/<script\s+src=["'](?:\.\/)?js\/jquery\.leoweather\.min\.js["']\s*>\s*<\/script>/gi,'')
 return html.replace(/<source\b[^>]*\bsrc\s*=\s*(?:"null"|'null'|null)(?=[\s/>])[^>]*>/gi,'')
}
// Runs only inside an opaque sandbox. Send a reduced wallpaper raster, never UI data.
function mistWebRuntime(properties={}){
 // A legacy visualizer blurs a 4000px offscreen canvas once per
 // one-degree wedge. Draw the same wedges and blur the assembled wheel once.
 if(properties.pulseanimation&&properties.spiralpositionram&&properties.effect){
  const proto=CanvasRenderingContext2D.prototype,filter=Object.getOwnPropertyDescriptor(proto,'filter')
  if(filter?.set&&filter.configurable)Object.defineProperty(proto,'filter',{...filter,set(value){
   const c=this.canvas
   if(c.isConnected||c.width!==4000||c.height!==4000||value!=='blur(10px)')return filter.set.call(this,value)
   const restore=this.restore
   this.restore=()=>{
    delete this.restore;restore.call(this)
    this.save();filter.set.call(this,value)
    this.globalCompositeOperation='copy'
    this.drawImage(c,0,0);restore.call(this)
   }
  }})
 }
 // Older visualizers assign null to stop an inactive layer. The HTML setter
 // would turn it into a request for a file literally called "null".
 const media=HTMLMediaElement.prototype,src=Object.getOwnPropertyDescriptor(media,'src')
 if(src?.configurable)Object.defineProperty(media,'src',{...src,set(value){
  if(value==null||value==='null'){
   if(this.hasAttribute('src')){this.removeAttribute('src');this.load()}
  }else src.set.call(this,value)
 }})
 // Perfect Wallpaper uses a numeric String.fromCharCode expression to
 // read its original project identifier. Support only that data conversion.
 // No dynamic JS, network or file permissions are added. The project's own
 // identifier comparison and error path still run unchanged.
 const classic=properties.particles_image&&properties.DefaultWallpaper&&properties.PWLineStyle
 if(classic){
  const native=window.eval
  window.eval=value=>{
   if(typeof value!=='string')return value
   const match=value.length<=8192&&/^String\.fromCharCode\((\d{1,5}(?:,\d{1,5})*)\)$/.exec(value)
   if(!match)throw new EvalError('Dynamic code disabled in this wallpaper')
   window.eval=native
   return String.fromCharCode(...match[1].split(',').map(Number))
  }
 }
 for(const key of ['localStorage','sessionStorage'])try{void window[key]}catch{
  const values=new Map()
  Object.defineProperty(window,key,{value:{
   get length(){return values.size},
   key:i=>[...values.keys()][i]??null,
   getItem:k=>values.get(String(k))??null,
   setItem:(k,v)=>values.set(String(k),String(v)),
   removeItem:k=>values.delete(String(k)),
   clear:()=>values.clear()
  }})
 }
 for(const k of ['pushState','replaceState']){
  const set=history[k].bind(history)
  history[k]=(state,title)=>set(state,title)
 }
 for(const key of ['MediaProperties','MediaPlayback','MediaTimeline','MediaThumbnail','MediaStatus'])
  window['wallpaperRegister'+key+'Listener']=()=>{}
 // A quiet stereo test signal animates audio visualizers offline. This
 // frame has neither a microphone permission nor access to desktop audio.
 const listeners=new Set()
 let audioTimer
 window.wallpaperRegisterAudioListener=fn=>{
  if(typeof fn!=='function')return
  listeners.add(fn)
  if(!audioTimer)audioTimer=setInterval(()=>{
   if(document.hidden||!listeners.size)return
   const t=performance.now()/1000
   const band=Array.from({length:128},(_,i)=>{
    const x=i%64
    return (.125+.065*Math.sin(t*2.6-x*.23)+.045*Math.sin(x*.37+t*4.1+i*.01))/(1+x*.046)
   })
   for(const f of listeners)try{f(band.slice())}catch{listeners.delete(f)}
  },1000/24)
 }
 window.wallpaperUnregisterAudioListener=fn=>{
  listeners.delete(fn)
  if(!listeners.size){clearInterval(audioTimer);audioTimer=null}
 }
 const small=document.createElement('canvas')
 small.width=320;small.height=180
 const ctx=small.getContext('2d',{willReadFrequently:true})
 const cache=new Map()
 function image(url){
  if(!cache.has(url)){
   if(cache.size>12)cache.delete(cache.keys().next().value)
   const img=new Image();img.crossOrigin='anonymous';img.src=url;cache.set(url,img)
  }
  return cache.get(url)
 }
 function size(value,extent,auto){
  if(value?.endsWith('%'))return parseFloat(value)*extent/100
  return value?.endsWith('px')?parseFloat(value):auto
 }
 function draw(source,r,fit,position='50% 50%'){
  if(!r.width||!r.height)return
  let {left:x,top:y,width:w,height:h}=r
  const iw=source.naturalWidth||source.videoWidth||source.width,ih=source.naturalHeight||source.videoHeight||source.height
  if(!iw||!ih)return
  if(fit==='cover'||fit==='contain'){
   const ratio=(fit==='cover'?Math.max:Math.min)(w/iw,h/ih)
   w=iw*ratio;h=ih*ratio
  }else if(fit!=='fill'){
   const [a,b]=fit.split(' ')
   const destW=size(a,w,0),destH=size(b,h,0)
   w=destW||(destH?destH*iw/ih:iw)
   h=destH||(destW?destW*ih/iw:ih)
  }
  const [px,py]=position.split(' ')
  x+=size(px,r.width-w,(r.width-w)/2);y+=size(py,r.height-h,(r.height-h)/2)
  try{ctx.drawImage(source,x,y,w,h)}catch{}
 }
 // Resolve the common CSS gradients used as the base below animated particles.
 function gradient(css,r){
  if(!css.startsWith('linear-gradient('))return
  const direction=css.slice(16).split(',')[0].trim()
  const angle=direction.endsWith('deg')?parseFloat(direction):({'to right':90,'to top':0,'to left':270}[direction]??180)
  const dx=Math.sin(angle*Math.PI/180),dy=-Math.cos(angle*Math.PI/180)
  const half=(Math.abs(r.width*dx)+Math.abs(r.height*dy))/2
  const x=r.left+r.width/2,y=r.top+r.height/2
  const grad=ctx.createLinearGradient(x-half*dx,y-half*dy,x+half*dx,y+half*dy)
  const colors=[...css.matchAll(/(rgba?\([^)]+\))(?:\s+([0-9.]+%|[0-9.]+px))?/g)]
  if(colors.length<2)return
  colors.forEach((m,i)=>grad.addColorStop(Math.min(1,size(m[2],half*2,half*2*i/(colors.length-1))/(half*2)),m[1]))
  ctx.fillStyle=grad;ctx.fillRect(r.left,r.top,r.width,r.height)
 }
 function sample(){
  if(document.hidden||!document.body||!innerWidth||!innerHeight)return
  ctx.setTransform(small.width/innerWidth,0,0,small.height/innerHeight,0,0)
  ctx.clearRect(0,0,innerWidth,innerHeight)
  // Follow nested backgrounds in document order, including full-screen app roots.
  const layers=[]
  let inspected=0
  for(const el of document.querySelectorAll('html,body,body *')){
   if(++inspected>1600)break
   const page=el===document.body||el===document.documentElement
   const r=page?{left:0,top:0,width:innerWidth,height:innerHeight}:el.getBoundingClientRect()
   if(r.width<12||r.height<12||r.bottom<0||r.right<0||r.top>=innerHeight||r.left>=innerWidth)continue
   const style=getComputedStyle(el)
   if(style.visibility==='hidden'||!Number(style.opacity)||style.display==='none')continue
   const media=el.matches('canvas,img,video')
   if(!media&&style.backgroundImage==='none'&&style.backgroundColor==='rgba(0, 0, 0, 0)')continue
   layers.push({el,r,style,media,z:page?-1e6:Number(style.zIndex)||0})
   if(layers.length>=96)break
  }
  for(const {el,r,style,media} of layers.sort((a,b)=>a.z-b.z)){
   ctx.save()
   try{
    ctx.globalAlpha=Number(style.opacity)
    ctx.beginPath();ctx.rect(r.left,r.top,r.width,r.height);ctx.clip()
    ctx.fillStyle=style.backgroundColor;ctx.fillRect(r.left,r.top,r.width,r.height)
    const path=style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1]
    if(path)draw(image(path),r,style.backgroundSize,style.backgroundPosition)
    else gradient(style.backgroundImage,r)
    if(media)draw(el.tagName==='IMG'&&el.currentSrc?image(el.currentSrc):el,r,style.objectFit,style.objectPosition)
   }finally{ctx.restore()}
  }
  try{
   const data=ctx.getImageData(0,0,small.width,small.height).data
   // A sparse particle layer on a transparent canvas is not the backdrop.
   let filled=0
   for(let i=3;i<data.length;i+=4)if(data[i]>128)filled++
   if(filled<small.width*small.height*.55)return false
   parent.postMessage({mistLuma:data,aspect:innerWidth/innerHeight},'*',[data.buffer])
   return true
  }catch{small.width=320}
 }
 let timer,attempts=0
 function settle(){
  let ready=false
  try{ready=sample()}catch{}
  if(ready||++attempts>=5){
   if(!ready)parent.postMessage({mistWeb:'unreadable'},'*')
   cache.clear();return
  }
  timer=setTimeout(()=>requestAnimationFrame(settle),240)
 }
 addEventListener('message',e=>{
  if(e.source!==parent)return
  if(e.data?.mistControl==='position'&&!document.hidden){
   const {x,y}=e.data
   if(!Number.isFinite(x)||!Number.isFinite(y))return
   const init={clientX:x*innerWidth,clientY:y*innerHeight,bubbles:true,buttons:0}
   const target=document.elementFromPoint(init.clientX,init.clientY)||document.body
   target?.dispatchEvent(new PointerEvent('pointermove',{...init,pointerType:'mouse'}))
   target?.dispatchEvent(new MouseEvent('mousemove',init))
   return
  }
  if(e.data?.mistControl!=='sample')return
  clearTimeout(timer);attempts=0;requestAnimationFrame(settle)
 })
 addEventListener('load',()=>{
  // Some WE projects activate a scene synchronously and require its effect first.
  const ordered={}
  if(properties.effect)ordered.effect={value:properties.effect.value}
  for(const [name,property] of Object.entries(properties)){
   if(!property||name==='__proto__'||property.type==='text')continue
   // An explicit empty file lets particles choose their packaged default
   // instead of treating an uninitialized object as a file:/// path.
   if(property.type==='file'&&!property.value){
    if(classic&&(name==='particles_image'||name==='image'))ordered[name]={value:''}
   }
   else if(property.value!=null)ordered[name]={value:property.value}
  }
  setTimeout(()=>{
   // The stock Customizable Module Visualizer has every layer turned off
   // in project.json. Only supply a first band when this would be blank.
   const blank=['visual_bar_enabled','visual_bar2_enabled','background_enable',
    'foreground_enable','confetti_enable','clock_enable','grid_enabled']
   if(ordered.visualizer_enabled&&ordered.visual_bar_numberbars&&blank.every(k=>ordered[k]?.value===false)){
    ordered.visualizer_enabled={value:true}
    ordered.visual_bar_enabled={value:true}
    ordered.visual_bar_hideinactive={value:false}
   }
   if(classic){
    // The old release starts its network lookup even when weather is
    // hidden. The zero ("off") audio choice points at a nonexistent OGG.
    ordered.weather_show={value:false}
    delete ordered.weather_Format;delete ordered.weather_CityText
    if(!Number(ordered.MuiscModel?.value))delete ordered.MuiscModel
    const jq=window.jQuery,back=jq?.backstretch
    if(back)jq.backstretch=function(action,...args){
     if(action==='destroy'&&!document.querySelector('.backstretch'))return
     return back.call(this,action,...args)
    }
   }
   try{
    window.wallpaperPropertyListener?.applyGeneralProperties?.({fps:30})
    window.wallpaperPropertyListener?.applyUserProperties?.(ordered)
   }finally{parent.postMessage({mistWeb:'ready'},'*')}
  },0)
  timer=setTimeout(()=>requestAnimationFrame(settle),520)
 },{once:true})
}
// An out-of-process Chromium frame may have a 0 x 0 viewport even at
// DOMContentLoaded. Legacy projects size their canvases exactly once, and
// particle placement cannot converge on an empty rectangle. Start the actual
// document only after its first positive layout, keeping the URL and CSP.
function mistWebViewport(){
 return new Promise(resolve=>{
  function layout(){
   if(innerWidth>0&&innerHeight>0)resolve()
   else requestAnimationFrame(layout)
  }
  requestAnimationFrame(layout)
 })
}
function mistHostedWeb(html,props){
 const data=JSON.stringify([mistWebHTML(html,props),props||{}]).replaceAll('<','\\u003c')
 const run=async([html,props])=>{
  await mistWebViewport()
  document.open()
  mistWebRuntime(props)
  document.write(html)
  document.close()
 }
 return '<!doctype html><meta charset="utf-8"><script>(function(){'+mistWebViewport.toString()+'\n'+
  mistWebRuntime.toString()+'\n;('+run.toString()+')('+data+').catch(()=>parent.postMessage({mistWeb:"failed"},"*"))})();<\/script>'
}

// Local Steam catalogue. Never expose a filesystem path or serve project scripts on DSH's origin.
import {promises as fs,createReadStream} from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash,randomUUID} from 'node:crypto'
export const name='dsh-mist-glass', inject=['webServer']
const mime={html:'text/html',htm:'text/html',css:'text/css',ico:'image/x-icon',js:'text/javascript',mjs:'text/javascript',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif',bmp:'image/bmp',svg:'image/svg+xml',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',ogv:'video/ogg',wasm:'application/wasm',txt:'text/plain'}
const typeOf=f=>Object.hasOwn(mime,path.extname(f).slice(1).toLowerCase())?mime[path.extname(f).slice(1).toLowerCase()]:''
const sceneAsset=/\.(?:json|tex(?:-json)?|mdl|mtl|obj|fbx|vert|frag|glsl|h|tga|png|jpe?g|webp|gif|bmp|avif|otf|ttf|woff2?|mp4|webm|wav|ogg|mp3|bin|vtx|vvd)$/i
async function libraries(){
 const roots=new Set([path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Steam'),path.join(os.homedir(),'.local/share/Steam'),path.join(os.homedir(),'Library/Application Support/Steam')])
 if(process.platform==='win32')try{
  const {stdout}=await promisify(execFile)(path.join(process.env.SystemRoot,'System32/reg.exe'),['query','HKCU\\Software\\Valve\\Steam','/v','SteamPath'],{windowsHide:true,timeout:3000})
  const dir=stdout.match(/REG_SZ\s+([^\r\n]+)/)?.[1]
  if(dir)roots.add(path.normalize(dir))
 }catch{}
 const libs=new Set()
 for(const root of roots)try{
  const dir=await fs.realpath(path.join(root,'steamapps'))
  libs.add(dir)
  const vdf=await fs.readFile(path.join(dir,'libraryfolders.vdf'),'utf8')
  for(const m of vdf.matchAll(/"path"\s+"([^"]+)"/gi))libs.add(path.join(m[1].replaceAll('\\\\','\\'),'steamapps'))
 }catch{}
 return libs
}
async function child(root,rel){
 if(!rel||typeof rel!=='string'||rel.includes(':')||/^[\\/]|(^|[\\/])\.\.([\\/]|$)/.test(rel))throw Error()
 const f=await fs.realpath(path.join(root,rel))
 if(!f.startsWith(root+path.sep))throw Error()
 return f
}
async function projectResource(item,rel){
 try{return await child(item.base,rel)}catch(e){
  // Built-in effects and textures are shared by loose projects. Keep this
  // capability separate from Web pages, and confined to WE's assets folder.
  if(item.scene&&item.assets&&/^(effects|fonts|materials|models|particles|shaders)\//i.test(rel)&&sceneAsset.test(rel))
   return child(item.assets,rel)
  // Some projects load a module's relative images from the document root.
  // Use a unique published image; never guess among modules or remap scripts.
  if(!item.web||!/^img\/[\w .\/-]+\.(png|jpe?g|webp|gif)$/i.test(rel)||rel.includes('..'))throw e
  const modules=await child(item.base,'modules')
  let match
  for(const d of await fs.readdir(modules,{withFileTypes:true})){
   if(!d.isDirectory())continue
   let image
   try{image=await child(modules,d.name+'/release/'+rel)}catch{continue}
   if(match)throw e
   match=image
  }
  if(!match)throw e
  return match
 }
}
async function catalogue(origin,previous){
 const items=[],seen=new Set(),grants=new Map(),tokens=new Map()
 function tokenFor(file){
  const token=tokens.get(file)||previous.get(file)||randomUUID()
  tokens.set(file,token)
  return token
 }
 const dirs=await libraries()
 let assets
 for(const dir of dirs)try{assets=await child(dir,'common/wallpaper_engine/assets');break}catch{}
 for(const lib of dirs)for(const folder of ['workshop/content/431960','common/wallpaper_engine/projects/myprojects','common/wallpaper_engine/projects/defaultprojects']){
  let root,dirs
  try{root=await fs.realpath(path.join(lib,folder));dirs=await fs.readdir(root,{withFileTypes:true})}catch{continue}
  for(const dir of dirs)if(dir.isDirectory())try{
   const base=await child(root,dir.name)
   if(seen.has(base))continue
   seen.add(base)
   const manifest=await child(base,'project.json')
   if((await fs.stat(manifest)).size>4194304)continue
   const p=JSON.parse((await fs.readFile(manifest,'utf8')).replace(/^\uFEFF/,''))
   const kind=String(p.type).toLowerCase()
   if(!['video','web','scene','image'].includes(kind))continue
   const id=createHash('sha256').update(base).digest('hex').slice(0,24)
   const grant=(file,web=false)=>{
    const token=tokenFor(file)
    const rel=path.relative(base,file).split(path.sep).map(encodeURIComponent)
    if(web)rel[rel.length-1]=''
    grants.set(token,{base,file,web,entry:web?rel.join('/'):undefined,props:web?p.general?.properties:undefined})
    return origin+'/'+token+'/'+rel.join('/')
   }
   let poster=''
   try{
    const thumb=await child(base,p.preview)
    if(/^image\/(jpeg|png|webp|avif|gif|bmp)$/.test(typeOf(thumb)))poster=grant(thumb)
   }catch{}
   let url=poster,scene
   if(kind==='scene'){
    for(const rel of [p.file||'scene.json','scene.pkg'])try{
     if(!/\.(?:json|pkg)$/i.test(rel)||/^project\.json$/i.test(rel))continue
     const file=await child(base,rel)
     if(!(await fs.stat(file)).isFile())continue
     const entry=path.relative(base,file).split(path.sep).join('/')
     scene={entry,packed:/\.pkg$/i.test(entry)}
     const token=tokenFor(manifest)
     grants.set(token,{base,file,scene,assets})
     url=origin+'/'+token+'/'
     break
    }catch{}
   }else{
    const f=await child(base,p.file)
    if(!(await fs.stat(f)).isFile()||!(kind==='web'?typeOf(f)==='text/html':typeOf(f).startsWith(kind+'/')))continue
    url=grant(f,kind==='web')
   }
   if(url)items.push({id,kind,title:String(p.title||dir.name).slice(0,120),poster,url,scene})
  }catch{}
 }
 return {items,grants,tokens}
}
async function serve(req,res,grants,origin){
 const fail=code=>{res.statusCode=code;res.end()}
 if(req.headers.host!==origin.slice(7)||!['GET','HEAD','OPTIONS'].includes(req.method))return fail(403)
 const [,key,...parts]=req.url.split('?')[0].split('/')
 const item=grants.get(key)
 if(!item)return fail(404)
 if(req.method==='OPTIONS'){
  if(!(item.web||item.scene)||req.headers.origin!=='null'||!['GET','HEAD'].includes(req.headers['access-control-request-method']))return fail(403)
  res.setHeader('Access-Control-Allow-Origin','null')
  res.setHeader('Access-Control-Allow-Methods','GET, HEAD')
  res.setHeader('Access-Control-Allow-Headers','X-Requested-With, Content-Type, Range')
  return fail(204)
 }
 const entry=item.web&&parts.join('/')===item.entry
 const rel=entry?path.relative(item.base,item.file):decodeURIComponent(parts.join('/'))
 if(item.scene){
  res.setHeader('Access-Control-Allow-Origin','*')
  if(rel!=='project.json'&&rel!==item.scene.entry&&(item.scene.packed||!sceneAsset.test(rel)))return fail(404)
 }
 const f=await projectResource(item,rel)
 const type=item.scene?'application/octet-stream':typeOf(f)
 if(!type||(!item.web&&!item.scene&&item.file!==f))return fail(404)
 const stat=await fs.stat(f)
 if(!stat.isFile())return fail(404)
 res.setHeader('Content-Type',type)
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Access-Control-Allow-Origin','*')
 res.setHeader('Cache-Control','private, no-store')
 const prefix=origin+'/'+key+'/'
 if(type==='text/html'||type==='image/svg+xml'){
  res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; base-uri "+prefix+"; form-action 'none'; script-src 'unsafe-inline' "+prefix+"; style-src 'unsafe-inline' "+prefix+"; img-src data: blob: "+prefix+"; media-src blob: "+prefix+"; font-src data: "+prefix+"; connect-src "+prefix)
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), autoplay=()')
 }
 if(entry){
  if(stat.size>8388608)return fail(413)
  const html=await fs.readFile(f,'utf8')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.end(mistHostedWeb(html,item.props))
  return
 }
 const size=stat.size
 let start=0,end=size-1
 res.setHeader('Accept-Ranges','bytes')
 if(req.headers.range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
  if(m){start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));if(m[1]&&m[2])end=Math.min(end,Number(m[2]))}
  if(!m||(!m[1]&&!m[2])||start>end){res.setHeader('Content-Range','bytes */'+size);return fail(416)}
  res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
 }
 res.setHeader('Content-Length',end-start+1)
 if(req.method==='HEAD'||!size)return res.end()
 const stream=createReadStream(f,{start,end})
 res.once('close',()=>stream.destroy())
 stream.on('error',()=>res.destroy()).pipe(res)
}
export function apply(ctx){
 ctx.effect(()=>{
  let grants=new Map(),tokens=new Map()
  let origin='',scanning,closed=false
  const server=http.createServer((req,res)=>serve(req,res,grants,origin).catch(()=>{res.statusCode=404;res.end()}))
  const ready=new Promise(resolve=>{
   server.on('error',()=>resolve(false))
   server.listen(0,'127.0.0.1',()=>{origin='http://127.0.0.1:'+server.address().port;resolve(true)})
  })
  const unregister=ctx.webServer.register({kind:'exact',path:'/mist-glass/library',handler:async(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||req.method!=='GET'||req.headers['x-mist-library']!=='1'||(req.headers['sec-fetch-site']!=='same-origin'&&(req.headers['sec-fetch-site']||req.headers.origin))||!/^((localhost|127\.0\.0\.1|\[::1\])(:\d+)?)$/i.test(req.headers.host)){
    res.statusCode=403;res.end();return
   }
   try{
    if(!await ready||closed)throw Error()
    // Do not drop active resources mid-scan. Publish only the completed
    // catalogue and retire grants for projects no longer in the library.
    scanning??=catalogue(origin,tokens).then(next=>{
     if(closed)throw Error()
     grants=next.grants;tokens=next.tokens
     return next.items
    }).finally(()=>scanning=null)
    const list=await scanning
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify(list))
   }catch{res.statusCode=503;res.end()}
  }})
  return ()=>{closed=true;unregister?.();server.close();server.closeAllConnections();grants.clear();tokens.clear()}
 },'Mist wallpaper library')
}
