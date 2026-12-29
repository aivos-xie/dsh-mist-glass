function start(ctx){
 const body=document.body,style=document.createElement('style'),open=document.createElement('button'),panel=document.createElement('dialog')
 const key='dsh.mist.v2',defaults={media:"",clarity:88,enabled:true,index:0,blur:28,fog:10,saturation:170,white:10,edge:22,refraction:15,dispersion:.85,lens:true,ink:'auto',contrast:false,menus:true}
 const names=['深海','流沙','晴川','青岚','冰绡','绯缎','暮霞','潮汐','我的图片']
 let lastImage='',lastCustom=null
 let prefs={...defaults},custom='',alive=true,frame=0,db,settingsModal=null,settingsNav=null,settingsOptions=null,settingsEntry=null,settingsNavHook=null,settingsActive=false,settingsFrame=0
 let savedNav=[],savedPages=[]
 try{const prev=JSON.parse(localStorage.getItem('dsh.mist.v1'))
 if(!localStorage.getItem(key)&&prev?.index===6){prefs.index=8;prefs.fog=32}
 const v=JSON.parse(localStorage.getItem(key));if(v&&Number.isInteger(v.index)&&v.index>=0&&v.index<=8&&v.blur>=4&&v.blur<=52&&v.fog>=0&&v.fog<=90)Object.assign(prefs,v)}catch{}
 if(!['auto','dark','light'].includes(prefs.ink))prefs.ink='auto'
 for(const [k,min,max] of [['clarity',0,100],['blur',4,52],['fog',0,90],['saturation',100,240],['white',0,30],['edge',4,48],['refraction',0,32],['dispersion',0,2]])
  if(!Number.isFinite(prefs[k])||prefs[k]<min||prefs[k]>max)prefs[k]=defaults[k]
 const lenses=new Map(),reduce=matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce)')
 const tones=createContrast(body)
 style.id='mist-styles'
 style.textContent=css
 document.head.append(style)
 open.id='mist-open';open.title='雾境设置 (Alt+Shift+G)';open.setAttribute('aria-label',open.title)
 open.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="5"/><circle cx="9" cy="10" r="2"/><path d="m4 17 4-3 3 2 5-6 5 6"/></svg>'
 panel.id='mist-panel';panel.setAttribute('aria-label','雾境主题')
 panel.innerHTML=`<header><div><small class="caption"></small><strong class="current"></strong></div>
 <button aria-label="关闭" id="close"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg></button></header>
 <nav aria-label="主题选项"><button data-tab="wall" aria-controls="wall" aria-pressed="true">壁纸</button><button data-tab="glass" aria-controls="glass" aria-pressed="false">玻璃</button></nav>
 <section id="wall">${libraryMarkup}<div class="grid"><button class="import"></button></div>
 <input hidden id="mist-image" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/bmp">
 <button id="remove" hidden>移除本地图片</button><small class="mg-credit">壁纸功能参考 <a href="https://github.com/elysia395/dsh-wallpaper-engine" target="_blank" rel="noopener noreferrer">elysia395 / dsh-wallpaper-engine</a> · MIT</small></section>
 <section id="glass" hidden>
 <div class="ink-title">文字颜色</div>
 <div class="ink-choice" role="group" aria-label="文字颜色">
  <button data-ink="auto" aria-pressed="true">自动</button><button data-ink="dark" aria-pressed="false">深色字</button><button data-ink="light" aria-pressed="false">浅色字</button>
 </div>
 <p id="ink-note">根据壁纸明暗，分别调整侧栏和会话区的字色。</p>
 <label>面板通透度<input type="range" id="clarity" min="0" max="100"><output></output></label>
 <label>背景压暗<input type="range" id="fog" min="0" max="90"><output></output></label>
 <label>模糊半径<input type="range" id="blur" min="4" max="52"><output></output></label>
 <label>色彩饱和<input type="range" id="saturation" min="100" max="240"><output></output></label>
 <label>白色透光<input type="range" id="white" min="0" max="30"><output></output></label>
 <label>折射边缘<input type="range" id="edge" min="4" max="48"><output></output></label>
 <label>折射位移<input type="range" id="refraction" min="0" max="32"><output></output></label>
 <label>色散程度<input type="range" id="dispersion" min="0" max="2" step="0.05"><output></output></label>
 <label>增强对比度<input type="checkbox" role="switch" id="contrast"></label>
 <label>边缘折射<input type="checkbox" role="switch" id="lens"></label>
 <label id="menus-row">玻璃菜单<input type="checkbox" role="switch" id="menus"></label>
 <label>启用主题<input type="checkbox" role="switch" id="enabled"></label>
 <button id="reset">恢复默认</button></section><div role="status"></div>`
 body.append(panel)
 const $=s=>panel.querySelector(s),status=$('[role=status]'),file=$('#mist-image')
 const toggles=['enabled','lens','menus','contrast']
 const effort=setupEffort(ctx)
 const motion=setupMotion(body)
 const menus=setupMenubar(body,()=>open.click())
 for(const tab of panel.querySelectorAll('[data-tab]'))tab.onclick=()=>{
  for(const t of panel.querySelectorAll('[data-tab]')){
   t.setAttribute('aria-pressed',String(t===tab)); $('#'+t.dataset.tab).hidden=t!==tab
  }
  panel.dataset.mode=tab.dataset.tab
 }
 for(const button of panel.querySelectorAll('[data-ink]'))button.onclick=()=>change({ink:button.dataset.ink})
 panel.onclick=e=>{if(e.target===panel&&!settingsActive){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}}
 const tiles=names.map((title,i)=>{
  const b=document.createElement('button');b.className='tile';b.innerHTML='<span>'+title+'</span>'
  b.onclick=()=>change({media:"",index:i,enabled:true});$('.import').before(b);return b
 })
 function sync(){
  if(!alive)return
  if(frame)clearTimeout(frame)
  frame=0
  const place=document.querySelector('[data-slot="settings.launcher"]')?.parentElement
  const parent=place||body
  if(open.parentElement!==parent){open.classList.toggle('free',!place);parent.append(open)}
  const on=body.hasAttribute('data-mist')
  library.mount()
  syncSettings()
  effort.sync(on)
  $('#menus-row').hidden=!menus.sync(on&&prefs.menus)
  tones.sync()
  motion.sync(on)
  for(const [el,api] of lenses)if(!el.isConnected||!on||el.closest('[data-mist-effort][hidden]')){api.destroy();lenses.delete(el)}
  if(on)for(const el of document.querySelectorAll('[data-composer-card],[data-slot="sidebar.session.action"]>button,[data-slot="conversation.hero.agentPreset"] button,[data-sidebar-right-expand],[data-model-menu][data-menu-material] > [class*="_material"],[data-mist-effort]:not([hidden]) .mg-effort-knob')){
   if(!lenses.has(el))lenses.set(el,optics.LiquidGlass.mount(el,options(el)))
  }
 }
 function options(el){
  if(el.classList.contains('mg-effort-knob'))return {
   svg:prefs.lens?null:false,blur:Math.min(3,prefs.blur*.08),saturation:prefs.saturation,white:prefs.white,
   edge:Math.min(6,prefs.edge*.28),refraction:prefs.refraction*.28,dispersion:prefs.dispersion*.28
  }
  const small=el.tagName==='BUTTON'
  return {svg:prefs.lens?null:false,blur:prefs.blur,saturation:prefs.saturation,white:prefs.white,
   edge:small?Math.max(4,prefs.edge*.36):prefs.edge,
   refraction:small?prefs.refraction*.28:prefs.refraction,
   dispersion:small?prefs.dispersion*.35:prefs.dispersion}
 }
 function currentSettings(){
  const modal=document.querySelector('[data-shortcut-modal="settings"]')
  if(!modal)return null
  const nav=modal.querySelector('nav [class*="_navList"]')
  const options=modal.querySelector('[class$="_options"]')
  return nav&&options?{modal,nav,options}:null
 }
 function makeSettingsEntry(nav){
  const source=nav.querySelector('button[class*="_navCell"]')
  if(!source)return null
  const button=source.cloneNode(true),active=[...button.classList].find(c=>c.endsWith('_active'))
  if(active)button.classList.remove(active)
  button.removeAttribute('aria-current');button.removeAttribute('data-dsh-automatic-focus')
  button.dataset.mistSettingsEntry=''
  const label=button.querySelector('[class*="_navLabel"]')
  const icon=button.querySelector('[class*="_navIcon"]')
  if(label)label.textContent='雾境'
  if(icon)icon.innerHTML=open.querySelector('svg').outerHTML
  button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();enterSettingsPage()})
  if(settingsNavHook!==nav){settingsNavHook?.removeEventListener('click',nativeSettingsNavigation,true);settingsNavHook=nav;nav.addEventListener('click',nativeSettingsNavigation,true)}
  nav.append(button)
  return button
 }
 function nativeSettingsNavigation(e){
  if(settingsActive&&!e.target.closest?.('[data-mist-settings-entry]'))leaveSettingsPage()
 }
 function clearSettingsSelection(){
  for(const item of savedNav){if(!item.el.isConnected)continue
   if(item.aria===null)item.el.removeAttribute('aria-current');else item.el.setAttribute('aria-current',item.aria)
   if(item.active)item.el.classList.add(item.active);else item.el.classList.remove(...[...item.el.classList].filter(c=>c.endsWith('_active')))
  }
  savedNav=[]
 }
 function enterSettingsPage(){
  const found=currentSettings()
  if(!found)return false
  if(!settingsEntry||settingsEntry.parentElement!==found.nav){settingsEntry?.remove();settingsEntry=makeSettingsEntry(found.nav)}
  if(!settingsEntry)return false
  if(settingsModal!==found.modal||settingsOptions!==found.options){
   settingsModal=found.modal;settingsNav=found.nav;settingsOptions=found.options
   if(panel.open)panel.close()
   panel.removeAttribute('open');panel.classList.add('mist-embedded');panel.hidden=true
   found.options.append(panel)
  }
  if(!settingsActive){
   savedNav=[...found.nav.querySelectorAll('button:not([data-mist-settings-entry])')].map(el=>({el,aria:el.getAttribute('aria-current'),active:[...el.classList].find(c=>c.endsWith('_active'))}))
   savedPages=[...found.options.children].filter(el=>el!==panel).map(el=>({el,hidden:el.hidden,display:el.style.getPropertyValue('display'),priority:el.style.getPropertyPriority('display')}))
   for(const item of savedPages)item.el.style.setProperty('display','none','important')
   for(const item of savedNav){item.el.removeAttribute('aria-current');if(item.active)item.el.classList.remove(item.active)}
   settingsActive=true
  }
  settingsEntry.setAttribute('aria-current','true')
  const active=[...settingsEntry.classList].find(c=>c.endsWith('_active'))
  if(!active){const source=[...found.nav.querySelectorAll('button')].find(el=>el!==settingsEntry&&[...el.classList].some(c=>c.endsWith('_active')));const activeClass=source&&[...source.classList].find(c=>c.endsWith('_active'));if(activeClass)settingsEntry.classList.add(activeClass)}
  panel.hidden=false;panel.setAttribute('open','');found.options.scrollTop=0;panel.scrollTop=0
  requestAnimationFrame(()=>panel.querySelector('[data-tab][aria-pressed="true"]')?.focus({preventScroll:true}))
  return true
 }
 function leaveSettingsPage(){
  if(!settingsActive)return
  if(settingsEntry){settingsEntry.removeAttribute('aria-current');settingsEntry.classList.remove(...[...settingsEntry.classList].filter(c=>c.endsWith('_active')))}
  clearSettingsSelection()
  for(const item of savedPages){if(!item.el.isConnected)continue
   item.el.hidden=item.hidden
   if(item.display)item.el.style.setProperty('display',item.display,item.priority);else item.el.style.removeProperty('display')
  }
  savedPages=[];settingsActive=false;panel.removeAttribute('open');panel.hidden=true
 }
 function syncSettings(){
  const found=currentSettings()
  if(!found){
   if(settingsModal||settingsEntry||panel.classList.contains('mist-embedded')){
    leaveSettingsPage();settingsEntry?.remove();settingsEntry=null;settingsModal=settingsNav=settingsOptions=null
    settingsNavHook?.removeEventListener('click',nativeSettingsNavigation,true);settingsNavHook=null
    panel.removeAttribute('open');panel.hidden=false;panel.classList.remove('mist-embedded');body.append(panel)
   }
   return
  }
  if(settingsModal!==found.modal||settingsNav!==found.nav||!settingsEntry?.isConnected||panel.parentElement!==found.options){
   const reenter=settingsActive
   if(settingsActive){leaveSettingsPage();settingsEntry?.remove()}
   settingsModal=found.modal;settingsNav=found.nav;settingsOptions=found.options
   settingsEntry=makeSettingsEntry(found.nav)
   if(panel.parentElement!==found.options){
    if(panel.open)panel.close()
    panel.removeAttribute('open');panel.hidden=true;panel.classList.add('mist-embedded');found.options.append(panel)
   }
   if(reenter)enterSettingsPage()
  }
 }
 function render(){
  const item=library.active()
  const image=item?.poster|| (custom&&prefs.index===8?custom:pics[prefs.index]||pics[0])
  body.toggleAttribute('data-mist',!!prefs.enabled&&!reduce.matches)
  body.toggleAttribute('data-mist-contrast',!!prefs.contrast && !!prefs.enabled && !reduce.matches)
  body.dataset.mistPalette=['sea','sand','sky','mint','blue','pink','sunset','teal','local'][prefs.index]||'sea'
  panel.querySelector('.current').textContent=item?.title||names[prefs.index]
  panel.querySelector('.caption').textContent=item?libraryLabel[item.kind]:prefs.index===8?'本地图片':'精选壁纸'
  if(image!==lastImage){body.style.setProperty('--mist-wall','url("'+image+'")');lastImage=image}
  const clear=prefs.contrast?0:prefs.clarity/100
  $('#clarity').disabled=!!prefs.contrast
  $('#clarity').closest('label').title=prefs.contrast?'关闭增强对比度后可调整通透度':'调高可看清壁纸细节，调低可加强磨砂效果'
  body.toggleAttribute('data-mist-clear',!!clear&&body.hasAttribute('data-mist'))
  body.style.setProperty('--mg-density',1-clear)
  body.style.setProperty('--mg-pane-factor',.24*(1-clear)+.009*clear)
  body.style.setProperty('--mg-side-factor',.68*(1-clear)**1.5+.048*clear)
  body.style.setProperty('--mist-blur',prefs.blur+'px')
  body.style.setProperty('--mist-fog',prefs.fog/100)
  body.style.setProperty('--mist-saturation',prefs.saturation+'%')
  body.style.setProperty('--mist-mini-saturation',Math.round(100+(prefs.saturation-100)*.62)+'%')
  body.style.setProperty('--mist-pane-saturation',Math.round(100+(prefs.saturation-100)*.42)+'%')
  body.style.setProperty('--mist-pop-saturation',Math.round(100+(prefs.saturation-100)*.8)+'%')
  body.style.setProperty('--mist-glass-opacity',prefs.white/100)
  for(const k of toggles)$('#'+k).checked=prefs[k]
  for(const button of panel.querySelectorAll('[data-ink]'))button.setAttribute('aria-pressed',String(prefs.ink===button.dataset.ink))
  $('.ink-choice').dataset.choice=prefs.ink
  $('#ink-note').textContent=prefs.ink==='auto'?'根据壁纸明暗，分别调整侧栏和会话区的字色。':'固定使用'+(prefs.ink==='dark'?'深色':'浅色')+'文字，玻璃底色随壁纸调整。'
  for(const k of ['clarity','blur','fog','saturation','white','edge','refraction','dispersion']){const input=$('#'+k);input.value=prefs[k];input.style.setProperty('--progress',100*(prefs[k]-input.min)/(input.max-input.min)+'%');input.nextElementSibling.value=prefs[k]+(['clarity','fog','saturation','white'].includes(k)?'%':'px')}
  tiles.forEach((b,i)=>{const pic=pics[i]||custom;b.hidden=!pic;if(lastCustom===null||i===8&&custom!==lastCustom)b.style.backgroundImage=pic?'url("'+pic+'")':'';b.setAttribute('aria-pressed',String(!item&&i===(prefs.index===8&&!custom?0:prefs.index)))})
  lastCustom=custom
  $('#remove').hidden=!custom
  $('.import').textContent=custom?'更换本地图片':'导入'
  library.sync()
  tones.update(library.frame()||image,prefs)
  sync()
 }
 function change(diff){
  Object.assign(prefs,diff)
  try{localStorage.setItem(key,JSON.stringify(prefs))}catch{status.textContent='本次更改无法保存'}
  render()
  if(['lens','blur','saturation','white','edge','refraction','dispersion'].some(k=>k in diff))for(const [el,api] of lenses)api.update(options(el))
 }
 for(const k of toggles)$('#'+k).onchange=e=>change({[k]:e.target.checked})
 for(const k of ['clarity','fog','blur','saturation','white','edge','refraction','dispersion'])$('#'+k).oninput=e=>change({[k]:Number(e.target.value)})
 $('#reset').onclick=()=>change(defaults)
 $('#close').onclick=()=>settingsActive?leaveSettingsPage():panel.close()
 function openTheme(){
  if(settingsActive){leaveSettingsPage();return}
  if(panel.open&&!panel.classList.contains('mist-embedded')){panel.close();return}
  if(enterSettingsPage())return
  const launcher=document.querySelector('[data-slot="settings.launcher"] button')
  if(!launcher){panel.showModal();panel.scrollTop=0;return}
  const menuItem=()=>document.querySelector('[data-menu-material] [role="menuitem"][aria-keyshortcuts="Control+,"]')
  if(!menuItem()){
   const expanded=launcher.getAttribute('aria-expanded')
   launcher.click()
   if(!menuItem()&&expanded===null&&launcher.getAttribute('aria-expanded')===null){panel.showModal();panel.scrollTop=0;return}
  }
  let attempts=0,clicked=false
  const seek=()=>{
   if(!alive)return
   const modal=document.querySelector('[data-shortcut-modal="settings"]')
   if(modal){syncSettings();enterSettingsPage();return}
   const item=menuItem()
   if(item&&!clicked){clicked=true;item.click()}
   if(++attempts<12){settingsFrame=setTimeout(seek,45);return}
   if(!clicked){status.textContent='未能打开应用设置，已改用浮动主题面板。';panel.showModal();panel.scrollTop=0}
  }
  settingsFrame=setTimeout(seek,0)
 }
 open.onclick=openTheme
 function hot(e){if(e.altKey&&e.shiftKey&&e.code==='KeyG'&&!e.repeat){e.preventDefault();openTheme();return}if(e.key==='Escape'&&settingsActive){e.preventDefault();leaveSettingsPage()}}
 window.addEventListener('keydown',hot)
 const ready=new Promise((resolve,reject)=>{
  const req=indexedDB.open('dsh-mist-wall',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('wall')
  req.onsuccess=()=>{db=req.result;if(!alive)db.close();resolve(db)}
  req.onerror=reject
 })
 async function storage(action,value,id=0){
  const conn=await ready
  return new Promise((resolve,reject)=>{
   const tx=conn.transaction('wall',action==='get'?'readonly':'readwrite'),s=tx.objectStore('wall')
   const req=action==='put'?s.put(value,id):s[action](id)
   tx.oncomplete=()=>resolve(req.result);tx.onabort=reject
  })
 }
 const library=setupLibrary({panel,$,prefs,change,render,storage,body,tones})
 storage('get').then(v=>{if(alive&&typeof v==='string'&&/^data:image\/(webp|png|jpeg|avif|bmp);base64,[\w+/=]+$/.test(v)){custom=v;render()}}).catch(()=>status.textContent='无法访问本地图片库')
 $('.import').onclick=()=>file.click()
 $('#remove').onclick=async()=>{try{await storage('delete');if(alive){custom='';change({index:prefs.index===8?0:prefs.index})}}catch{status.textContent='移除失败'}}
 file.onchange=async()=>{
  const f=file.files[0];file.value='';if(!f)return
  status.textContent='';$('.import').disabled=$('#remove').disabled=true
  try{
   if(!/^image\/(png|jpeg|webp|avif|bmp)$/.test(f.type)||f.size>32*1024*1024)throw Error()
   const img=await createImageBitmap(f)
   const c=document.createElement('canvas'),scale=Math.min(1,3200/Math.max(img.width,img.height))
   c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
   const g=c.getContext('2d');g.fillStyle='#b9d9f0';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);img.close()
   const value=c.toDataURL('image/webp',.91)
   if(!alive)return
   await storage('put',value);if(alive){custom=value;change({media:"",index:8,enabled:true})}
  }catch{status.textContent='导入失败。请选择 32 MB 以内的 JPG、PNG、WebP、AVIF 或 BMP 图片，并检查存储空间。'}
  finally{$('.import').disabled=$('#remove').disabled=false}
 }
 // Ignore streaming text, SVG displacement maps, and our own panel changes.
 // A structural change is enough to reattach after a route, menu, or portal mounts.
 const watch=new MutationObserver(records=>{
  if(frame)return
  for(const m of records){
   if(m.target===panel||panel.contains(m.target)||m.target instanceof SVGElement)continue
   if(m.type==='attributes'||[...m.addedNodes,...m.removedNodes].some(n=>n.nodeType===1&&!(n instanceof SVGElement))){
    frame=setTimeout(sync,16)
    return
   }
  }
 })
 watch.observe(body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-phase','data-sidebar-collapsed','data-sidebar-drawer','aria-current','aria-selected','aria-checked','aria-hidden']})
 reduce.addEventListener('change',render)
 render()
 return ()=>{
  alive=false
  watch.disconnect();clearTimeout(frame);db?.close()
  window.removeEventListener('keydown',hot);reduce.removeEventListener('change',render)
  library.destroy();motion.destroy();menus.destroy();tones.destroy()
  for(const api of lenses.values())api.destroy()
  body.removeAttribute('data-mist');delete body.dataset.mistPalette;delete body.dataset.mistContrast
  delete body.dataset.mistClear
  for(const k of ['density','pane-factor','side-factor'])body.style.removeProperty('--mg-'+k)
  clearTimeout(settingsFrame)
  for(const k of ['wall','blur','fog','saturation','mini-saturation','pane-saturation','pop-saturation','glass-opacity'])body.style.removeProperty('--mist-'+k)
  settingsEntry?.remove();panel.classList.remove('mist-embedded')
  effort.destroy()
  if(panel.open)panel.close()
  open.remove();panel.remove();style.remove()
 }
}

