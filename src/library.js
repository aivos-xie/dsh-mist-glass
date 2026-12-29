// Background picker. Keep project code in a sandbox with an opaque origin.
const libraryLabel={video:'视频',web:'Web 实时',scene:'静态预览',image:'图片'}
const libraryMarkup=`
 <div class="mg-actions">
  <button id="mg-upload">＋ 图片 / 视频</button><button id="mg-folder">导入 WE 目录</button>
 </div>
 <input hidden id="mg-files" type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/avif,video/mp4,video/webm,video/ogg,.m4v">
 <input hidden id="mg-directory" type="file" webkitdirectory multiple>
 <div id="mg-local" hidden></div>
 <div id="mg-tools" hidden><button id="mg-pause">暂停</button><button id="mg-clear">移除导入</button></div>
 <div id="mg-note" aria-live="polite"></div>
 <div class="mg-line"><button id="mg-library" aria-expanded="false" aria-controls="mg-browser">Wallpaper Engine <small></small></button><button id="mg-refresh">刷新</button></div>
 <div id="mg-browser" hidden>
  <div class="mg-filters"></div><div class="grid" id="mg-collection"></div>
  <small>仅运行可信的 Web 壁纸。Scene 仅显示预览图。</small>
 </div>
 <div class="mg-line mg-heading">精选壁纸</div>`
const mgRead=file=>new Promise((resolve,reject)=>{
 const reader=new FileReader()
 reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)
})
function mgPath(rel,base=''){
 const url=new URL(rel.replaceAll('\\','/'),'https://project.invalid/'+base)
 if(url.origin!=='https://project.invalid')throw Error('仅支持目录内的资源')
 return decodeURIComponent(url.pathname.slice(1))
}
async function mgProject(files){
 const manifests=files.filter(f=>/\/project\.json$/i.test(f.webkitRelativePath)).sort((a,b)=>a.webkitRelativePath.length-b.webkitRelativePath.length)
 const manifest=manifests[0]
 if(!manifest||manifest.size>4194304||manifest.webkitRelativePath.split('/').length!==2)throw Error('请选择直接包含 project.json 的单个项目文件夹')
 const entries=new Map(files.map(f=>[f.webkitRelativePath.split('/').slice(1).join('/'),f]))
 const p=JSON.parse(await manifest.text()),kind=String(p.type).toLowerCase()
 if(!Object.hasOwn(libraryLabel,kind))throw Error('不支持此项目类型')
 const title=String(p.title||manifest.webkitRelativePath.split('/')[0]).slice(0,120)
 const preview=entries.get(mgPath(p.preview||''))
 const poster=preview&&/^image\/(jpeg|png|bmp|webp|avif|gif)$/.test(preview.type)&&preview.size<8388608?await mgRead(preview):''
 const entry=mgPath(kind==='scene'?p.preview||'':p.file||'')
 const file=entries.get(entry)
 if(!file)throw Error('项目入口或预览图缺失')
 if(kind==='web'){
  if(!/\.html?$/i.test(entry))throw Error('请选择包含 HTML 入口的未打包 Web 项目')
  const assets=[...entries].filter(([k])=>/\.(html?|css|m?js|png|jpg|jpeg|webp|gif|avif|woff2?|otf|ttf|json|svg|mp4|webm)$/i.test(k))
  if(assets.length>3000||assets.reduce((n,[,f])=>n+f.size,0)>96*1024**2)throw Error('目录过大，请从 Steam 本机库直接加载')
  return {kind,title,poster,entry,assets,props:p.general?.properties}
 }
 if(kind==='video')return mgVideo(file,title,poster)
 if(!/^image\/(jpeg|png|bmp|webp|avif|gif)$/.test(file.type)||file.size>32*1024**2)throw Error('项目没有可用的图片')
 return {kind,title,poster:await mgRead(file)}
}
async function mgVideo(file,title=file.name,poster=''){
 if(!/\.(mp4|m4v|webm|ogv)$/i.test(file.name))throw Error('请选择 MP4、WebM 或 OGV 视频')
 const url=URL.createObjectURL(file),video=document.createElement('video')
 try{
  await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>fail(Error('视频读取超时')),15000)
   video.onloadeddata=()=>{clearTimeout(timer);ok()}
   video.onerror=()=>{clearTimeout(timer);fail(Error('当前设备无法解码该视频'))}
   video.muted=true;video.src=url
  })
  if(!video.videoWidth)throw Error('文件没有画面')
  return {kind:'video',title,file,poster:poster||mgSample(video)}
 }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
function mgSample(video){
 const c=document.createElement('canvas')
 c.width=320;c.height=Math.max(1,Math.min(640,Math.round(320*video.videoHeight/video.videoWidth)))
 c.getContext('2d').drawImage(video,0,0,c.width,c.height)
 return c.toDataURL('image/webp',.78)
}
async function mgDocument(item,signal){
 let html,base='',policy=''
 if(item.url){
  const url=new URL(item.url)
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
  if(!response.ok)throw Error()
  html=await response.text()
  const root=url.origin+'/'+url.pathname.split('/')[1]+'/'
  base='<base href="'+new URL('.',url).href+'">'
  policy=root
 }else{
  const assets=new Map(item.assets),urls=new Map()
  html=await assets.get(item.entry).text()
  for(const [key,file] of assets){
   if(signal.aborted)throw Error()
   if(!/\.(html?|css)$/i.test(key))urls.set(key,await mgRead(file))
  }
  const resolve=(rel,path)=>{try{return urls.get(mgPath(rel,path))||rel}catch{return rel}}
  const css=(text,path)=>text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,(_,q,v)=>'url("'+resolve(v,path)+'")')
  for(const [key,file] of assets)if(/\.css$/i.test(key))urls.set(key,await mgRead(new Blob([css(await file.text(),key)],{type:'text/css'})))
  html=css(html,item.entry).replace(/\b(src|href|poster)\s*=\s*(["'])(.*?)\2/gi,(_,attr,q,rel)=>attr+'='+q+resolve(rel,item.entry)+q)
 }
 const props=JSON.stringify(item.props||{}).replaceAll('<','\\u003c')
 const csp="default-src 'none'; object-src 'none'; form-action 'none'; base-uri "+(policy||"'none'")+"; script-src 'unsafe-inline' "+(policy||'data:')+"; style-src 'unsafe-inline' data: "+policy+"; font-src data: "+policy+"; img-src data: blob: "+policy+"; media-src data: blob: "+policy+"; connect-src "+(policy||"'none'")
 return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">'+base+
 '<script>for(const k of ["pushState","replaceState"]){const set=history[k].bind(history);history[k]=(state,title)=>set(state,title)};window.wallpaperRegisterAudioListener=()=>{};window.wallpaperRegisterMediaPropertiesListener=()=>{};window.wallpaperRegisterMediaPlaybackListener=()=>{};window.wallpaperRegisterMediaTimelineListener=()=>{};window.wallpaperRegisterMediaThumbnailListener=()=>{};window.wallpaperRegisterMediaStatusListener=()=>{};window.addEventListener("load",()=>setTimeout(()=>window.wallpaperPropertyListener?.applyUserProperties?.('+props+'),0));<\/script>'+html
}
function setupLibrary({panel,$,prefs,change,render,storage,body,tones}){
 const collection=$('#mg-collection'),browser=$('#mg-browser'),toggle=$('#mg-library'),note=$('#mg-note'),local=$('#mg-local')
 const layer=document.createElement('div')
 layer.id='mist-media';layer.setAttribute('aria-hidden','true');layer.inert=true
 let list=[],saved=null,current=null,filter='all',paused=false,dead=false,sample='',video,url,timer,job,loading=false
 // The host cannot sample a sandboxed canvas. Match a uniform scrim instead.
 const matte=document.createElement('canvas')
 matte.width=matte.height=1
 matte.getContext('2d').fillStyle='#354456'
 matte.getContext('2d').fillRect(0,0,1,1)
 const webTone=matte.toDataURL()
 matte.getContext('2d').fillStyle='#e4eaf2'
 matte.getContext('2d').fillRect(0,0,1,1)
 const webPale=matte.toDataURL()
 const active=()=>prefs.media==='upload'?saved:list.find(x=>x.id===prefs.media)
 function mount(){
  const root=document.querySelector('[data-slot="root"] > [class*="_frame"]')
  if(root&&current&&layer.parentNode!==root)root.prepend(layer)
 }
 function stop(){
  job?.abort();clearInterval(timer)
  if(video){video.onerror=null;video.pause();video.removeAttribute('src');video.load();video=null}
  if(url)URL.revokeObjectURL(url)
  url=null;sample='';layer.replaceChildren();layer.remove();current=null
 }
 function playback(){
  if(!current)return
  const pause=paused||document.hidden
  if(video){
   const v=video
   if(pause)v.pause()
   else v.play().catch(e=>{if(v===video&&e.name!=='AbortError')note.textContent='视频无法播放，已保留预览图。'})
  }
  if(current.kind==='web'){
   if(pause){job?.abort();layer.replaceChildren()}
   else if(!layer.firstChild){
    job?.abort();job=new AbortController()
    const signal=job.signal
    mgDocument(current,signal).then(doc=>{
     if(signal.aborted)return
     const iframe=document.createElement('iframe')
     iframe.title='Web 壁纸';iframe.setAttribute('sandbox','allow-scripts');iframe.referrerPolicy='no-referrer'
     iframe.allow="camera 'none'; microphone 'none'; geolocation 'none'; autoplay 'none'"
     iframe.srcdoc=doc;layer.replaceChildren(iframe)
    }).catch(()=>{if(!signal.aborted)note.textContent='Web 入口加载失败，请刷新或重新导入。'})
   }
  }
 }
 function sync(){
  const item=active(),next=body.hasAttribute('data-mist')&&['web','video'].includes(item?.kind)?item:null
  for(const b of panel.querySelectorAll('[data-media]'))b.setAttribute('aria-pressed',String(b.dataset.media===prefs.media))
  $('#mg-tools').hidden=!next&&!saved
  $('#mg-clear').hidden=!saved
  $('#mg-pause').hidden=!next
  layer.dataset.type=next?.kind||''
  layer.dataset.ink=prefs.ink
  if(next===current)return
  stop();paused=false;$('#mg-pause').textContent='暂停';note.textContent=''
  if(!next)return
  current=next;mount()
  if(next.kind==='video'){
   video=document.createElement('video')
   video.muted=video.defaultMuted=video.loop=video.playsInline=true
   video.crossOrigin='anonymous'
   video.onerror=()=>{note.textContent='无法播放此视频，请检查文件或编码。'}
   video.src=next.url||(url=URL.createObjectURL(next.file))
   layer.append(video)
   const capture=()=>{
    if(!video||video.paused||video.readyState<2)return
    try{sample=mgSample(video);tones.update(sample,prefs)}catch{clearInterval(timer)}
   }
   video.onloadeddata=capture;timer=setInterval(capture,3000)
  }
  playback()
 }
 function tile(x,parent){
  const b=document.createElement('button'),span=document.createElement('span')
  b.className='tile';b.dataset.media=x.id;b.dataset.kind=x.kind;b.title=x.title
  b.setAttribute('aria-pressed',String(prefs.media===x.id))
  span.textContent=libraryLabel[x.kind]+' · '+x.title;b.append(span)
  if(x.poster)b.style.backgroundImage='url("'+x.poster+'")'
  b.onclick=()=>{note.textContent='';change({media:x.id,enabled:true})}
  parent.append(b)
 }
 function draw(){
  $('#mg-folder').title=saved?'导入 WE 目录会替换已导入的视频或项目':'选择含 project.json 的目录'
  local.hidden=!saved;local.replaceChildren()
  if(saved)tile(saved,local)
  $('#mg-library small').textContent=list.length?' · '+list.length:''
  collection.replaceChildren()
  if(browser.hidden)return
  for(const b of panel.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===filter))
  const visible=list.filter(x=>filter==='all'||x.kind===filter)
  for(const x of visible)tile(x,collection)
  if(!visible.length){const empty=document.createElement('small');empty.style.gridColumn='1/-1';empty.textContent=loading?'正在扫描…':'未找到项目，可手动导入 WE 目录。';collection.append(empty)}
 }
 for(const [key,label] of Object.entries({all:'全部',video:'视频',web:'Web',scene:'静态预览'})){
  const b=document.createElement('button');b.dataset.filter=key;b.textContent=label
  b.onclick=()=>{filter=key;draw()};$('.mg-filters').append(b)
 }
 async function refresh(){
  if(loading)return
  loading=true;$('#mg-refresh').disabled=true;note.textContent='';draw()
  try{
   const r=await fetch('/mist-glass/library',{headers:{'X-Mist-Library':'1'},signal:AbortSignal.timeout(15000)})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(!Array.isArray(data)||dead)throw Error()
   list=data.sort((a,b)=>['video','web','image','scene'].indexOf(a.kind)-['video','web','image','scene'].indexOf(b.kind))
   render()
   if(prefs.media&&prefs.media!=='upload'&&!active())note.textContent='原项目未找到，暂用图片背景。'
  }catch{if(!dead&&(!browser.hidden||prefs.media&&prefs.media!=='upload'))note.textContent='本机库暂不可用，可手动导入文件或目录。'}
  finally{loading=false;$('#mg-refresh').disabled=false;draw()}
 }
 toggle.onclick=()=>{browser.hidden=!browser.hidden;toggle.setAttribute('aria-expanded',String(!browser.hidden));draw();if(!browser.hidden&&!list.length)refresh()}
 $('#mg-refresh').onclick=()=>{browser.hidden=false;toggle.setAttribute('aria-expanded','true');refresh()}
 $('#mg-upload').onclick=()=>$('#mg-files').click()
 $('#mg-folder').onclick=()=>$('#mg-directory').click()
 async function save(item){
  item.id='upload'
  await storage('put',item,'media')
  if(dead)return
  saved=item;draw();change({media:item.id,enabled:true})
 }
 async function upload(e){
  const el=e.target,files=Array.from(el.files);el.value=''
  if(!files.length)return
  const file=files[0]
  if(el.id==='mg-files'&&file.type.startsWith('image/')){
   const dt=new DataTransfer();dt.items.add(file);$('#mist-image').files=dt.files
   return $('#mist-image').onchange()
  }
  note.textContent='正在读取本地文件…'
  $('#mg-folder').disabled=$('#mg-upload').disabled=$('#mg-clear').disabled=true
  try{await save(el.id==='mg-files'?await mgVideo(file):await mgProject(files));note.textContent=''}
  catch(e){note.textContent=e.name==='Error'?e.message:'导入失败，请检查项目格式和本地存储空间。'}
  finally{$('#mg-folder').disabled=$('#mg-upload').disabled=$('#mg-clear').disabled=false}
 }
 $('#mg-directory').onchange=$('#mg-files').onchange=upload
 $('#mg-clear').onclick=async()=>{
  try{await storage('delete',null,'media');saved=null;draw();change({media:prefs.media==='upload'?'':prefs.media})}
  catch{note.textContent='移除失败'}
 }
 $('#mg-pause').onclick=()=>{paused=!paused;$('#mg-pause').textContent=paused?'继续':'暂停';playback()}
 document.addEventListener('visibilitychange',playback)
 storage('get',null,'media').then(v=>{if(!dead&&v){saved=v;draw();render()}}).catch(()=>{})
 if(prefs.media&&prefs.media!=='upload')refresh()
 return {sync,active,mount,frame:()=>current?.kind==='web'?(prefs.ink==='dark'?webPale:webTone):sample,destroy(){dead=true;stop();document.removeEventListener('visibilitychange',playback)}}
}
