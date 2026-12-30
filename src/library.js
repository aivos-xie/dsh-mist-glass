// Background picker. Keep project code in a sandbox with an opaque origin.
const libraryLabel={video:'视频',web:'Web 实时',scene:'Scene 实时',image:'图片'}
const libraryMarkup=`
 <div class="mg-actions">
  <button id="mg-upload">＋ 图片 / 视频</button><button id="mg-folder">导入 WE 目录</button>
 </div>
 <input hidden id="mg-files" type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/avif,video/mp4,video/webm,video/ogg,.m4v">
 <input hidden id="mg-directory" type="file" webkitdirectory multiple>
 <div id="mg-tools" hidden>
  <button id="mg-pause">暂停</button><button id="mg-sample" title="用这一帧重新计算整页文字颜色">重新取色</button>
  <button id="mg-retry" hidden>重新加载</button>
 </div>
 <div id="mg-scene" hidden>
  <div class="mg-line"><span>场景帧率</span>
   <div role="group" aria-label="场景帧率上限"><button data-fps="15">15</button><button data-fps="30">30</button><button data-fps="60">60</button></div>
  </div>
  <label title="关闭后不执行 SceneScript。切换后会重新载入场景。">隔离运行场景脚本<input type="checkbox" role="switch" id="sceneScripts"></label>
 </div>
 <label id="mg-follow" title="只传递窗口内的相对位置，不传递鼠标按键、键盘或会话内容。" hidden>壁纸跟随鼠标<input type="checkbox" role="switch" id="followPointer"></label>
 <div id="mg-note" aria-live="polite"></div>
 <div class="mg-saved" hidden><div id="mg-local"></div><button id="mg-clear">移除导入</button></div>
 <div class="mg-line"><button id="mg-library" aria-expanded="false" aria-controls="mg-browser">Wallpaper Engine <small></small></button><button id="mg-refresh">刷新</button></div>
 <div id="mg-browser" hidden>
  <div class="mg-search"><input id="mg-search" aria-label="搜索本机壁纸" placeholder="搜索本机壁纸" type="search" autocomplete="off"><output id="mg-count" for="mg-search"></output></div>
  <div class="mg-filters" role="group" aria-label="壁纸类型"></div><div class="grid" id="mg-collection"></div>
  <small>仅运行可信的本地项目。Scene 加载期间显示预览，首次渲染后自动切入。</small>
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
 const p=JSON.parse((await manifest.text()).replace(/^\uFEFF/,'')),kind=String(p.type).toLowerCase()
 if(!Object.hasOwn(libraryLabel,kind))throw Error('不支持此项目类型')
 const title=String(p.title||manifest.webkitRelativePath.split('/')[0]).slice(0,120)
 const names=new Map([...entries.keys()].map(k=>[k.toLowerCase(),k]))
 const preview=entries.get(names.get(mgPath(p.preview||'').toLowerCase()))
 const poster=preview&&/^image\/(jpeg|png|bmp|webp|avif|gif)$/.test(preview.type)&&preview.size<8388608?await mgRead(preview):''
 if(kind==='scene'){
  const key=mgPath(p.file||'scene.json').toLowerCase()
  const entry=names.get(key)||names.get('scene.pkg')
  if(!entry||!/\.(?:pkg|json)$/i.test(entry)||/^project\.json$/i.test(entry))throw Error('缺失 Scene 入口或 scene.pkg')
  const packed=/\.pkg$/i.test(entry)
  const assets=[...entries].filter(([k])=>k===entry||(!packed&&/\.(?:json|tex(?:-json)?|mdl|mtl|obj|fbx|vert|frag|glsl|h|tga|png|jpe?g|webp|gif|bmp|avif|otf|ttf|woff2?|mp4|webm|wav|ogg|mp3|bin|vtx|vvd)$/i.test(k)))
  if(assets.length>10000||assets.reduce((n,[,f])=>n+f.size,0)>1024**3)throw Error('目录过大，请从 Steam 本机库直接加载')
  return {kind,title,poster,scene:{entry,packed},assets,project:p}
 }
 const entry=names.get(mgPath(p.file||'').toLowerCase())
 const file=entries.get(entry)
 if(!file)throw Error('项目入口或预览图缺失')
 if(kind==='web'){
  if(!/\.html?$/i.test(entry))throw Error('请选择包含 HTML 入口的未打包 Web 项目')
  const assets=[...entries].filter(([k])=>/\.(html?|css|m?js|ico|png|bmp|jpe?g|webp|gif|avif|woff2?|otf|ttf|json|svg|txt|wasm|mp4|m4v|webm|ogv)$/i.test(k))
  if(file.size>8388608||assets.some(([name,f])=>/\.css$/i.test(name)&&f.size>8388608))throw Error('HTML 或样式文件过大，请使用本机库')
  if(assets.length>10000||assets.reduce((n,[,f])=>n+f.size,0)>1024**3)throw Error('目录过大，请从 Steam 本机库直接加载')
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
function setupLibrary({panel,$,prefs,change,render,storage,body,tones,restored}){
 const collection=$('#mg-collection'),browser=$('#mg-browser'),toggle=$('#mg-library'),note=$('#mg-note'),local=$('#mg-local')
 const search=$('#mg-search'),playback=createMistPlayback({panel,$,prefs,change,tones,recover})
 let list=[],saved=null,filter='all',dead=false,loading=false,scanner,recovered
 const active=()=>prefs.media==='upload'?saved:list.find(x=>x.id===prefs.media)
 // Harness can restart its local service without reloading the window.
 // Refresh once per failed selection. A codec error with an unchanged
 // catalogue entry keeps its original fallback and never loops.
 function recover(item){
  if(dead||loading||!item?.url||item!==active()||item.id===recovered)return
  recovered=item.id
  refresh()
 }
 function sync(){
  const item=active(),next=body.hasAttribute('data-mist')&&['web','video','scene'].includes(item?.kind)?item:null
  if(next?.id!==recovered)recovered=null
  for(const b of panel.querySelectorAll('[data-media]'))b.setAttribute('aria-pressed',String(b.dataset.media===prefs.media))
  $('#mg-tools').hidden=!next
  $('.mg-saved').hidden=!saved
  playback.sync(next)
 }
 $('#mg-retry').onclick=()=>{recovered=null;playback.stop();render()}
 function tile(x,parent){
  const b=document.createElement('button'),span=document.createElement('span')
  b.className='tile';b.dataset.media=x.id;b.dataset.kind=x.kind;b.title=x.title
  b.setAttribute('aria-pressed',String(prefs.media===x.id))
  const label=x.kind==='scene'&&!x.scene?'Scene 预览':libraryLabel[x.kind]
  span.textContent=label+' · '+x.title;b.append(span)
  b.setAttribute('aria-label',span.textContent)
  if(x.poster){
   const thumb=document.createElement('img')
   thumb.alt='';thumb.loading='lazy';thumb.decoding='async';thumb.src=x.poster
   b.prepend(thumb)
  }
  b.onclick=()=>{if(prefs.media!==x.id||!prefs.enabled)change({media:x.id,enabled:true})}
  parent.append(b)
 }
 function results(){
  if(browser.hidden)return
  for(const b of panel.querySelectorAll('[data-filter]')){
   b.setAttribute('aria-pressed',String(b.dataset.filter===filter))
   if(b.dataset.filter==='image')b.hidden=!list.some(x=>x.kind==='image')
  }
  const query=search.value.normalize('NFKC').toLowerCase().trim().split(/\s+/)
  const visible=list.filter(x=>(filter==='all'||x.kind===filter)&&query.every(q=>x.title.normalize('NFKC').toLowerCase().includes(q)))
  $('#mg-count').textContent=visible.length+' / '+list.length
  const items=document.createDocumentFragment()
  for(const x of visible)tile(x,items)
  if(!visible.length){
   const empty=document.createElement('small');empty.style.gridColumn='1/-1'
   empty.textContent=loading?'正在扫描…':list.length?'没有匹配的壁纸。请更换关键词或筛选类型。':'未找到项目，可手动导入文件或目录。'
   items.append(empty)
  }
  collection.replaceChildren(items)
 }
 function draw(){
  $('#mg-folder').title=saved?'导入 WE 目录会替换已导入的视频或项目':'选择含 project.json 的目录'
  local.hidden=!saved;local.replaceChildren()
  if(saved)tile(saved,local)
  $('#mg-library small').textContent=list.length?' · '+list.length:''
  if(browser.hidden)collection.replaceChildren()
  else results()
 }
 search.oninput=()=>{results();collection.scrollTop=0}
 search.onkeydown=e=>{
  if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();search.value='';results()}
 }
 for(const [key,label] of Object.entries({all:'全部',video:'视频',web:'Web',scene:'Scene',image:'图片'})){
  const b=document.createElement('button');b.dataset.filter=key;b.textContent=label
  b.onclick=()=>{filter=key;results();collection.scrollTop=0};$('.mg-filters').append(b)
 }
 async function refresh(){
  if(loading)return
  loading=true;$('#mg-refresh').disabled=true;draw()
  try{
   scanner=new AbortController()
   const timer=setTimeout(()=>scanner.abort(),18000)
   let data
   try{
    const r=await fetch('/mist-glass/library',{headers:{'X-Mist-Library':'1'},cache:'no-store',signal:scanner.signal})
    if(!r.ok)throw Error()
    data=await r.json()
   }finally{clearTimeout(timer)}
   if(!Array.isArray(data)||dead)throw Error()
   // Preserve playback, pause state and the frozen colours on a library refresh.
   const old=active(),order=['video','web','image','scene']
   list=data.filter(x=>order.includes(x?.kind)&&typeof x.title==='string'&&typeof x.id==='string')
    .map(x=>old&&x.id===old.id&&JSON.stringify(old)===JSON.stringify(x)?old:x)
    .sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind))
   if(filter==='image'&&!list.some(x=>x.kind==='image'))filter='all'
   render()
   if(prefs.media&&prefs.media!=='upload'&&!active())note.textContent='原项目未找到，暂用图片背景。'
   else if(!active())note.textContent=''
  }catch{if(!dead&&(!browser.hidden||prefs.media&&prefs.media!=='upload'))note.textContent='本机库暂不可用，可手动导入文件或目录。'}
  finally{loading=false;if(!dead){$('#mg-refresh').disabled=false;draw()}}
 }
 toggle.onclick=()=>{browser.hidden=!browser.hidden;toggle.setAttribute('aria-expanded',String(!browser.hidden));draw();if(!browser.hidden&&!list.length)refresh()}
 $('#mg-refresh').onclick=()=>{browser.hidden=false;toggle.setAttribute('aria-expanded','true');refresh()}
 $('#mg-upload').onclick=()=>$('#mg-files').click()
 $('#mg-folder').onclick=()=>$('#mg-directory').click()
 async function save(item){
  item.id='upload'
  await storage('put',item,'media')
  if(dead)return
  saved=item;draw();change({media:item.id,enabled:true},'upload')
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
  try{const item=el.id==='mg-files'?await mgVideo(file):await mgProject(files);note.textContent='';await save(item)}
  catch(e){note.textContent=e.name==='Error'?e.message:'导入失败，请检查项目格式和本地存储空间。'}
  finally{$('#mg-folder').disabled=$('#mg-upload').disabled=$('#mg-clear').disabled=false}
 }
 $('#mg-directory').onchange=$('#mg-files').onchange=upload
 $('#mg-clear').onclick=async()=>{
  try{await storage('delete',null,'media');saved=null;draw();change({media:prefs.media==='upload'?'':prefs.media},'upload')}
  catch{note.textContent='移除失败'}
 }
 // Reconcile the last preferences before starting any saved project.
 restored.then(()=>{
  if(dead)return
  storage('get',null,'media').then(v=>{if(!dead&&v){saved=v;draw();render()}}).catch(()=>{})
  if(prefs.media&&prefs.media!=='upload')refresh()
 })
 return {sync,active,mount:playback.mount,frame:playback.frame,destroy(){
  dead=true;scanner?.abort();playback.destroy()
 }}
}
