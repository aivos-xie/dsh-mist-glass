function start(ctx){
 const body=document.body,style=document.createElement('style'),open=document.createElement('button'),panel=document.createElement('dialog')
 const key='dsh.mist.v2',defaults={media:"",cardShadow:45,cardClear:92,cardBlur:3,clarity:88,enabled:true,index:0,blur:28,fog:10,saturation:170,white:10,edge:22,refraction:15,dispersion:.85,lens:true,ink:'auto',family:'auto',mode:'standard',type:'clear',contrast:false,menus:true,sceneFps:30,sceneScripts:true,followPointer:false,darkTone:'#233370',lightTone:'#bff3ec',precision:1,coverage:95,point:null}
 const names=['深海','流沙','晴川','青岚','冰绡','绯缎','暮霞','潮汐','我的图片']
 let lastImage='',lastCustom=null
 const prefs=mistInitialPreferences(key,defaults)
 let marketCompatibility=null
 function syncMarketCompatibility(on){
  if(on&&!marketCompatibility)marketCompatibility=setupMarketCompatibility()
  else if(!on&&marketCompatibility){marketCompatibility();marketCompatibility=null}
 }
 let custom='',alive=true,frame=0,db,settingsModal=null,settingsNav=null,settingsOptions=null,settingsEntry=null,settingsNavHook=null,settingsActive=false,settingsFrame=0
 let savedNav=[],savedPages=[]
 const lenses=new Map(),reduce=matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce)')
 const preferContrast=matchMedia('(prefers-contrast: more)')
 const tones=createContrast(body)
 style.id='mist-styles'
 style.textContent=css
 document.head.append(style)
 open.id='mist-open';open.title='雾境设置 (Alt+Shift+G)';open.setAttribute('aria-label',open.title)
 open.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="5"/><circle cx="9" cy="10" r="2"/><path d="m4 17 4-3 3 2 5-6 5 6"/></svg>'
 panel.id='mist-panel';panel.setAttribute('aria-label','雾境主题')
 panel.innerHTML=`<header><div><small class="caption"></small><strong class="current"></strong></div>
 <button id="mg-peek" type="button" title="按住查看会话效果，松开返回设置"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>按住预览</button>
 <button aria-label="关闭" id="close"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg></button></header>
 <nav aria-label="主题选项"><button data-tab="wall" aria-controls="wall" aria-pressed="true">壁纸</button><button data-tab="glass" aria-controls="glass" aria-pressed="false">玻璃</button></nav>
 <section id="wall">${libraryMarkup}<div class="grid"><button class="import"></button></div>
 <input hidden id="mist-image" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/bmp">
 <button id="remove" hidden>移除本地图片</button><small class="mg-credit">壁纸与配色参考 <a href="https://github.com/elysia395/dsh-wallpaper-engine" target="_blank" rel="noopener noreferrer">elysia395 / dsh-wallpaper-engine</a> · MIT<br>场景渲染采用 <a href="https://github.com/oneincase/webwallgl" target="_blank" rel="noopener noreferrer">oneincase / WebWallGL</a> · MIT<br>媒体解析采用 <a href="https://github.com/Vanilagy/mediabunny/tree/533c857a313b15f98af24ad916eeda27204c38ce" target="_blank" rel="noopener noreferrer">Mediabunny（源码）</a> · MPL 2.0</small></section>
 <section id="glass" hidden>
 <div class="mg-type-line">文字强调
  <div class="mg-type" role="group" aria-label="文字强调">
   <button type="button" data-type="normal" title="保留应用字号与字重">标准</button>
   <button type="button" data-type="clear" title="正文增大 1 像素，突出标题与导航">醒目</button>
   <button type="button" data-type="bold" title="正文增大 2 像素并加粗">加粗</button>
  </div>
 </div>
 <div class="ink-title">字色明暗</div>
 <div class="ink-choice" role="group" aria-label="文字颜色">
  <button data-ink="auto" aria-pressed="true">自动</button><button data-ink="dark" aria-pressed="false">深色字</button><button data-ink="light" aria-pressed="false">浅色字</button>
 </div>
 <p id="ink-note"></p>
 ${mistPaletteMarkup()}
 <p id="mg-mode-note" aria-live="polite"></p>
 <div id="mg-example"><b>山海之间</b><span>正文示例</span><span>辅助文字</span><span>链接</span><code id="mg-hex"></code></div>
 <div class="mg-sampling">
  <div class="mg-type-line"><div>采样精度<small id="mg-sample-count"></small></div>
   <div class="mg-type" role="group" aria-label="采样精度" aria-describedby="mg-sample-count">
    <button type="button" data-precision="0" title="取较少的点，缩短计算时间">轻量</button>
    <button type="button" data-precision="1">均衡</button>
    <button type="button" data-precision="2" title="更细致地识别小块明暗变化">精细</button>
   </div>
  </div>
  <label>保护范围<input type="range" id="coverage" min="0" max="100" step="1" aria-label="采样点保护范围" aria-describedby="mg-coverage-note"><output for="coverage"></output></label>
  <p id="mg-coverage-note"></p>
  <details id="mg-point">
   <summary>取色点 <span id="mg-position"></span></summary>
   <button type="button" id="mg-picker" disabled aria-label="在壁纸上选择取色点" aria-describedby="mg-select-note">
    <canvas id="mg-sample-image" aria-hidden="true"></canvas><i hidden></i>
   </button>
   <div class="mg-point-row"><p id="mg-select-note">点击或用方向键选择色相。整页文字跟随这个颜色，明暗仍按全图判断。</p>
    <button type="button" id="mg-full">全图取色</button>
   </div>
  </details>
 </div>
 <label>输入框通透度<input type="range" id="cardClear" min="0" max="100"><output></output></label>
 <label>输入框磨砂<input type="range" id="cardBlur" min="0" max="40"><output></output></label>
 <label>悬浮阴影<input type="range" id="cardShadow" min="0" max="100"><output></output></label>
 <label>面板通透度<input type="range" id="clarity" min="0" max="120" aria-describedby="mg-clarity-note"><output for="clarity"></output></label>
 <p id="mg-clarity-note">超过 100% 会减弱文字保护，120% 完全透出壁纸。</p>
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
 const toggles=['enabled','lens','menus','contrast','sceneScripts','followPointer']
 const peek=$('#mg-peek')
 const endPreview=()=>body.removeAttribute('data-mist-preview')
 peek.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  peek.setPointerCapture(e.pointerId)
  body.setAttribute('data-mist-preview','')
 }
 peek.onkeydown=e=>{
  if(e.code==='Space'||e.key==='Enter'){e.preventDefault();body.setAttribute('data-mist-preview','')}
 }
 peek.onpointerup=peek.onlostpointercapture=peek.onpointercancel=peek.onkeyup=peek.onblur=endPreview
 panel.addEventListener('close',endPreview)
 window.addEventListener('blur',endPreview)
 $('#mg-scope').onclick=()=>{
  const id=mistColourKey(prefs)
  if(Object.hasOwn(prefs.wallColours,id))delete prefs.wallColours[id]
  else prefs.wallColours[id]=mistValidateColours(prefs,defaults)
  change({})
 }
 const effort=setupEffort(ctx)
 const motion=setupMotion(body)
 const menus=setupMenubar(body,()=>open.click())
 for(const tab of panel.querySelectorAll('[data-tab]'))tab.onclick=()=>{
  for(const t of panel.querySelectorAll('[data-tab]')){
   t.setAttribute('aria-pressed',String(t===tab)); $('#'+t.dataset.tab).hidden=t!==tab
  }
  panel.dataset.mode=tab.dataset.tab
 }
 // Auto and colorful are two choices in the same palette. Keep the stored
 // mode field compatible with earlier previews, including wallpaper overrides.
 for(const button of panel.querySelectorAll('[data-family]'))button.onclick=()=>{
  const {family,colourMode}=button.dataset
  // Returning to either wallpaper mode must also release an old ink lock.
  change(colourMode?{family:'auto',mode:colourMode,ink:'auto'}:{family,mode:'standard'})
 }
 for(const button of panel.querySelectorAll('[data-ink]'))button.onclick=()=>change({ink:button.dataset.ink})
 for(const button of panel.querySelectorAll('.mg-type [data-type]'))button.onclick=()=>change({type:button.dataset.type})
 const precisionButtons=panel.querySelectorAll('[data-precision]')
 for(const button of precisionButtons)button.onclick=()=>change({precision:Number(button.dataset.precision)})
 const targetRange=$('#coverage'),picker=$('#mg-picker'),marker=$('#mg-picker i')
 // Keep input, label and output native. All the movement is on the
 // non-interactive rail underneath, with no timers or layout reads on drag.
 const ranges=[...panel.querySelectorAll('#glass input[type=range]:not(#coverage)')]
 for(const [i,input] of [targetRange,...ranges].entries()){
  const label=input.parentElement
  label.classList.add('mg-slider')
  label.style.setProperty('--mg-delay',-(i*.71%3)+'s')
  input.nextElementSibling.setAttribute('for',input.id)
  label.insertAdjacentHTML('beforeend','<span class="mg-slider-track" aria-hidden="true"><span class="mg-slider-fill"><span class="mg-slider-glints"><i class="star"></i><i class="star"></i><i class="star"></i></span></span></span>')
 }
 function paintSlider(input,value,unit){
  if(input.valueAsNumber!==value)input.value=value
  const at=(value-input.min)/(input.max-input.min)
  input.parentElement.style.setProperty('--mg-at',at)
  input.parentElement.classList.toggle('mg-empty',at===0)
  input.nextElementSibling.value=value+unit
 }
 const clampPoint=v=>Math.max(0,Math.min(100,Math.round(v)))
 function setPoint(x,y){
  if(picker.disabled)return
  change({point:[clampPoint(x),clampPoint(y)]})
 }
 picker.onclick=e=>{
  const rect=picker.getBoundingClientRect()
  if(!e.detail)return setPoint(50,50)
  setPoint(100*(e.clientX-rect.left)/rect.width,100*(e.clientY-rect.top)/rect.height)
 }
 picker.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!delta)return
  e.preventDefault()
  const [x,y]=mistColourPrefs(prefs).point||[50,50],step=e.shiftKey?1:5
  setPoint(x+step*delta[0],y+step*delta[1])
 }
 $('#mg-full').onclick=()=>change({point:null})
 function showCoverage(value){
  paintSlider(targetRange,value,'%')
  targetRange.setAttribute('aria-valuetext',value===0?'关闭局部保护':'目标 '+value+'%')
  const note=targetRange.disabled?'增强对比度已接管保护范围。':
   value?'目标是让 '+value+'% 的采样点达到文字对比度要求。通透度 100% 时仍会保护文字，设为 0% 可关闭。':'已关闭局部保护，明暗交界处可能较难阅读。'
  $('#mg-coverage-note').textContent=note
 }
 targetRange.oninput=()=>{
  const value=targetRange.valueAsNumber
  const target=prefs.wallColours[mistColourKey(prefs)]||prefs
  if(target.coverage===value)return
  target.coverage=value;showCoverage(value);persistence.save(true);preview(false,true)
 }
 panel.onclick=e=>{if(e.target===panel&&!settingsActive){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}}
 const tiles=names.map((title,i)=>{
  const b=document.createElement('button');b.className='tile';b.innerHTML='<span>'+title+'</span>'
  b.onclick=()=>change({media:"",index:i,enabled:true});$('.import').before(b);return b
 })
 function sync(){
  if(!alive)return
  if(frame)cancelAnimationFrame(frame)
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
  syncPaint(on)
  for(const [el,api] of lenses)if(!el.isConnected||!on||el.closest('[data-mist-effort][hidden]')){api.destroy();lenses.delete(el)}
  if(on)for(const el of document.querySelectorAll('[data-composer-card],[data-mist-capsule],[data-slot="sidebar.session.action"]>button,[data-slot="conversation.hero.agentPreset"] button,[data-sidebar-right-expand],[data-model-menu][data-menu-material] > [class*="_material"],[data-mist-effort]:not([hidden]) .mg-effort-knob')){
   if(!lenses.has(el))lenses.set(el,optics.LiquidGlass.mount(el,options(el)))
  }
 }
 function options(el){
  if(el.hasAttribute('data-mist-capsule'))return {
   svg:prefs.lens?null:false,blur:Math.min(2,prefs.blur*.055),saturation:prefs.saturation,white:prefs.white,
   edge:Math.min(10,prefs.edge*.4),refraction:prefs.refraction*.38,dispersion:prefs.dispersion*.32
  }
  if(el.classList.contains('mg-effort-knob'))return {
   svg:prefs.lens?null:false,blur:Math.min(3,prefs.blur*.08),saturation:prefs.saturation,white:prefs.white,
   edge:Math.min(6,prefs.edge*.28),refraction:prefs.refraction*.28,dispersion:prefs.dispersion*.28
  }
  const small=el.tagName==='BUTTON',card=el.hasAttribute('data-composer-card')
  return {svg:prefs.lens?null:false,blur:card?prefs.cardBlur:prefs.blur,saturation:prefs.saturation,white:prefs.white,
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
  endPreview()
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
 // Update the touched control synchronously. Keep filter geometry and
 // wallpaper analysis out of the high-frequency input event path.
 let previewFrame=0,dirtyLenses=false,dirtyColours=false,colourTimer=0
 // Body variables restyle the entire transcript. Mutating a live CSSRule
 // also slows later slider changes in Chromium. Cache the actual surfaces
 // during a mount and write only non-inherited paint values on large panes.
 function surfacePaint(){
  const values=new Map()
  let targets=new Set()
  function remove(el){for(const name of values.keys())el.style.removeProperty(name)}
  return {values,
   setProperty(name,value){
    if(values.get(name)===value)return
    values.set(name,value)
    for(const el of targets)el.style.setProperty(name,value)
   },
   bind(elements){
    const next=new Set(elements)
    for(const el of targets)if(!next.has(el))remove(el)
    for(const el of next)if(!targets.has(el))for(const [k,v] of values)el.style.setProperty(k,v)
    targets=next
   },
   clear(){for(const el of targets)remove(el);values.clear()}
  }
 }
 const cardPaint=surfacePaint(),dimmer=surfacePaint(),panes=surfacePaint(),glassPreview=surfacePaint()
 function syncPaint(on){
  const nodes=selector=>on?document.querySelectorAll(selector):[]
  const cards=nodes('[data-composer-card]'),headers=nodes('[data-slot="conversation.header"]>header')
  cardPaint.bind(cards)
  dimmer.bind(nodes('[data-slot=root]>[class*="_frame"],#mist-media,[data-shortcut-modal=settings]'))
  panes.bind([...tones.surfaces(),...headers,...nodes('[data-shortcut-modal=settings]>nav')])
  glassPreview.bind([...cards,...headers,...nodes('[data-mist-capsule],#mist-panel')])
 }
 function paintRange(input,global=body.style){
  const k=input.id,v=prefs[k]
  paintSlider(input,v,['cardShadow','cardClear','clarity','fog','saturation','white'].includes(k)?'%':'px')
  if(k==='cardShadow')cardPaint.setProperty('--mist-card-shadow',v/100)
  else if(k==='cardClear')cardPaint.setProperty('--mist-card-alpha',(100-v)/100)
  else if(k==='cardBlur')cardPaint.setProperty('--mist-card-blur',v+'px')
  else if(k==='clarity'){
   const enhanced=prefs.contrast||preferContrast.matches
   const clear=enhanced?0:Math.min(1,v/100)
   const alpha=enhanced?1:Math.min(1,(input.max-v)/(input.max-100))
   $('#mg-clarity-note').hidden=enhanced
   input.setAttribute('aria-valuetext',v+'%'+(v>100?'，增强通透':''))
   body.toggleAttribute('data-mist-clear',!!clear&&body.hasAttribute('data-mist'))
   body.toggleAttribute('data-mist-extra',alpha<1&&body.hasAttribute('data-mist'))
   panes.setProperty('--mg-density',1-clear)
   panes.setProperty('--mg-pane-alpha',alpha)
   panes.setProperty('--mg-pane-factor',(.24*(1-clear)+.009*clear)*alpha)
   panes.setProperty('--mg-side-factor',(.68*(1-clear)**1.5+.048*clear)*alpha)
  }else if(k==='blur'){
   global.setProperty('--mist-blur',v+'px')
   panes.setProperty('--mg-layer-blur',v+'px')
  }
  else if(k==='fog')dimmer.setProperty('--mist-fog',v/100)
  else if(k==='white'){
   global.setProperty('--mist-glass-opacity',v/100)
   panes.setProperty('--mg-layer-white',v/100)
  }
  else if(k==='saturation'){
   const mini=Math.round(100+(v-100)*.62)+'%',pane=Math.round(100+(v-100)*.42)+'%'
   global.setProperty('--mist-saturation',v+'%')
   global.setProperty('--mist-mini-saturation',mini)
   global.setProperty('--mist-pane-saturation',pane)
   global.setProperty('--mist-pop-saturation',Math.round(100+(v-100)*.8)+'%')
   panes.setProperty('--mg-layer-mini',mini)
   panes.setProperty('--mg-layer-saturation',pane)
  }
 }
 function updateLenses(){
  dirtyLenses=false
  for(const [el,api] of lenses)if(el.isConnected)api.update(options(el))
 }
 // Preview the active surfaces while dragging. Commit the full theme and
 // contrast map once on release or when the control has settled.
 function commitColours(){
  clearTimeout(colourTimer);colourTimer=0
  if(!alive)return
  for(const [name,value] of glassPreview.values)body.style.setProperty(name,value)
  glassPreview.clear()
  if(!dirtyColours)return
  dirtyColours=false
  tones.update(library.frame()||lastImage,prefs,false)
 }
 function preview(lens,colour){
  dirtyLenses||=lens
  dirtyColours||=colour
  if(dirtyColours||glassPreview.values.size){
   clearTimeout(colourTimer)
   colourTimer=setTimeout(commitColours,110)
  }
  if(dirtyLenses&&!previewFrame)previewFrame=requestAnimationFrame(()=>{
   previewFrame=0
   if(!alive)return
   if(dirtyLenses)updateLenses()
  })
 }
 for(const input of ranges)input.oninput=()=>{
  const k=input.id,v=input.valueAsNumber
  if(v===prefs[k])return
  prefs[k]=v
  paintRange(input,glassPreview)
  persistence.save(true)
  if(k==='cardClear'||k==='cardShadow')return
  preview(k!=='clarity'&&k!=='fog',k==='clarity'||k==='fog'||k==='white'||k==='saturation')
 }
 for(const tone of ['darkTone','lightTone'])$('#'+tone).oninput=e=>{
  const colour=prefs.wallColours[mistColourKey(prefs)]||prefs
  if(colour.family!=='custom')return change({family:'custom',[tone]:e.target.value})
  colour[tone]=e.target.value
  e.target.title=colour[tone].toUpperCase()
  $('.mg-custom').style.setProperty(tone==='darkTone'?'--pair-dark':'--pair-light',colour[tone])
  persistence.save(true)
  preview(false,true)
 }
 function render(){
  syncMarketCompatibility(!!prefs.enabled)
  const item=library.active()
  const image=(item?.kind==='image'&&item.url)||item?.poster||(custom&&prefs.index===8?custom:pics[prefs.index]||pics[0])
  body.toggleAttribute('data-mist',!!prefs.enabled&&!reduce.matches)
  if(body.hasAttribute('data-mist'))body.dataset.mistType=prefs.type
  else delete body.dataset.mistType
  for(const button of panel.querySelectorAll('.mg-type [data-type]'))button.setAttribute('aria-pressed',String(prefs.type===button.dataset.type))
  peek.hidden=!body.hasAttribute('data-mist')
  if(peek.hidden)endPreview()
  const highContrast=!!prefs.contrast||preferContrast.matches
  body.toggleAttribute('data-mist-contrast',highContrast&&body.hasAttribute('data-mist'))
  body.dataset.mistPalette=['sea','sand','sky','mint','blue','pink','sunset','teal','local'][prefs.index]||'sea'
  panel.querySelector('.current').textContent=item?.title||names[prefs.index]
  panel.querySelector('.caption').textContent=item?(item.kind==='scene'&&!item.scene?'Scene 预览':libraryLabel[item.kind]):prefs.index===8?'本地图片':'精选壁纸'
  if(image!==lastImage){body.style.setProperty('--mist-wall','url("'+image+'")');lastImage=image}
  $('#cardClear').disabled=highContrast
  $('#cardClear').title=highContrast?'关闭增强对比度后可调':''
  $('#clarity').disabled=highContrast
  $('#clarity').closest('label').title=preferContrast.matches?'系统已启用更高对比度':prefs.contrast?'关闭增强对比度后可调整通透度':'调高可看清壁纸细节，调低可加强磨砂效果'
  glassPreview.clear()
  for(const input of ranges)paintRange(input)
  for(const k of toggles)$('#'+k).checked=prefs[k]
  $('#contrast').checked=highContrast
  $('#contrast').disabled=preferContrast.matches
  $('#contrast').closest('label').title=preferContrast.matches?'跟随系统的更高对比度设置':'增强文字与玻璃底色的对比度'
  const colour=mistColourPrefs(prefs),individual=colour!==prefs
  for(const b of precisionButtons)b.setAttribute('aria-pressed',String(+b.dataset.precision===colour.precision))
  targetRange.disabled=highContrast
  showCoverage(colour.coverage)
  const point=colour.point
  $('#mg-position').textContent=point?'横向 '+point[0]+'% · 纵向 '+point[1]+'%':'全图自动'
  marker.hidden=!point
  if(point){marker.style.left=point[0]+'%';marker.style.top=point[1]+'%'}
  $('#mg-full').disabled=!point
  $('#mg-select-note').textContent=colour.family==='auto'?
   '点击或用方向键选择色相。明暗仍按全图判断。':'当前色系已固定。选「彩色字体」或「随壁纸」可按取色点配色。'
  const colorful=colour.family==='auto'&&colour.mode==='colorful'
  const selected=colorful?'colorful':colour.family
  const hint=colorful?(highContrast?'彩色字体已暂停，当前优先使用'+(preferContrast.matches?'系统高对比度。':'增强对比度。'):
   '整页文字逐字变色。壁纸主色决定彩虹的起始颜色。'):colour.family==='auto'?
   '文字跟随壁纸主色。点「彩色字体」可让每行文字呈现多种颜色。':'已固定文字色系。点「随壁纸」可恢复自动配色和明暗。'
  $('[data-family=auto]').title='按壁纸取色，同时恢复自动明暗'
  $('[data-family=colorful]').title='整页逐字彩虹配色，同时恢复自动明暗'
  if($('#mg-mode-note').textContent!==hint)$('#mg-mode-note').textContent=hint
  $('#mg-scope').setAttribute('aria-pressed',String(individual))
  $('#mg-scope').title=individual?'取消单独设置，恢复通用配色和采样':'开启后，配色、采样和取色点只应用到当前壁纸'
  for(const tone of ['darkTone','lightTone']){
   const field=$('#'+tone)
   if(field.value!==colour[tone])field.value=colour[tone]
   field.title=colour[tone].toUpperCase()
  }
  $('.mg-custom').style.setProperty('--pair-dark',colour.darkTone)
  $('.mg-custom').style.setProperty('--pair-light',colour.lightTone)
  for(const button of panel.querySelectorAll('[data-ink]'))button.setAttribute('aria-pressed',String(colour.ink===button.dataset.ink))
  for(const button of panel.querySelectorAll('[data-family]'))button.setAttribute('aria-pressed',String(selected===button.dataset.family))
  $('.ink-choice').dataset.choice=colour.ink
  $('#ink-note').textContent=(individual?'仅此壁纸 · ':'')+(colour.ink==='auto'
   ?'暗背景用浅色字，亮背景用深色字。'
   :'已锁定'+(colour.ink==='dark'?'深色':'浅色')+'字。点「自动」可根据壁纸亮度切换。')
  tiles.forEach((b,i)=>{const pic=pics[i]||custom;b.hidden=!pic;if(lastCustom===null||i===8&&custom!==lastCustom)b.style.backgroundImage=pic?'url("'+pic+'")':'';b.setAttribute('aria-pressed',String(!item&&i===(prefs.index===8&&!custom?0:prefs.index)))})
  lastCustom=custom
  $('#remove').hidden=!custom
  $('.import').textContent=custom?'更换本地图片':'导入'
  library.sync()
  dirtyColours=false;clearTimeout(colourTimer);colourTimer=0
  tones.update(library.frame()||image,prefs,false)
  sync()
 }
 function change(diff,forget){
  if(forget)delete prefs.wallColours[forget]
  const target=prefs.wallColours[mistColourKey(prefs)]
  if(target&&Object.keys(diff).every(k=>mistColourKeys.includes(k)))Object.assign(target,diff)
  else Object.assign(prefs,diff)
  persistence.save(('darkTone' in diff||'lightTone' in diff)&&!('index' in diff))
  render()
  if(['cardBlur','lens','blur','saturation','white','edge','refraction','dispersion'].some(k=>k in diff))updateLenses()
 }
 for(const k of toggles)$('#'+k).onchange=e=>change({[k]:e.target.checked})
 $('#reset').title='恢复默认设置和通用配色，清除各壁纸单独保存的配色'
 $('#reset').onclick=()=>change({...defaults,wallColours:{}})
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
  const conn=db||await ready
  return new Promise((resolve,reject)=>{
   const mode=action==='get'?'readonly':'readwrite'
   const options=action==='put'&&id===key?{durability:'strict'}:undefined
   const tx=conn.transaction('wall',mode,options),s=tx.objectStore('wall')
   const req=action==='put'?s.put(value,id):s[action](id)
   tx.oncomplete=()=>resolve(req.result);tx.onabort=reject
  })
 }
 const persistence=createMistPersistence({prefs,defaults,key,storage,render,status})
 for(const control of panel.querySelectorAll('input[type=range],input[type=color]'))control.addEventListener('change',()=>{
  commitColours()
  persistence.flush()
 })
 const library=setupLibrary({panel,$,prefs,change,render,storage,body,tones,restored:persistence.restored})
 storage('get').then(v=>{if(alive&&typeof v==='string'&&/^data:image\/(webp|png|jpeg|avif|bmp);base64,[\w+/=]+$/.test(v)){custom=v;render()}}).catch(()=>status.textContent='无法访问本地图片库')
 $('.import').onclick=()=>file.click()
 $('#remove').onclick=async()=>{try{await storage('delete');if(alive){custom='';change({index:prefs.index===8?0:prefs.index},'paper-8')}}catch{status.textContent='移除失败'}}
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
   await storage('put',value);if(alive){custom=value;change({media:"",index:8,enabled:true},'paper-8')}
  }catch{status.textContent='导入失败。请选择 32 MB 以内的 JPG、PNG、WebP、AVIF 或 BMP 图片，并检查存储空间。'}
  finally{$('.import').disabled=$('#remove').disabled=false}
 }
 // React also streams complete Markdown elements and replaces editor runs.
 // These subtrees contain no theme anchors. Changes to their parents and
 // portalled menus still reach sync, as do route and layout transitions.
 function hasElement(nodes){
  for(const node of nodes)if(node.nodeType===1&&!(node instanceof SVGElement))return true
  return false
 }
 const watch=new MutationObserver(records=>{
  if(frame)return
  for(const m of records){
   if(m.target instanceof SVGElement||panel.contains(m.target))continue
   if(m.type==='childList'&&!hasElement(m.addedNodes)&&!hasElement(m.removedNodes))continue
   if(m.target.closest('[data-chat-flow],[data-composer-input],[data-input-scroll]'))continue
   frame=requestAnimationFrame(sync)
   return
  }
 })
 watch.observe(body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-phase','data-sidebar-collapsed','data-sidebar-drawer','aria-current','aria-selected','aria-checked','aria-hidden']})
 reduce.addEventListener('change',render)
 preferContrast.addEventListener('change',render)
 render()
 return ()=>{
  alive=false
  syncMarketCompatibility(false)
  watch.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(previewFrame);clearTimeout(colourTimer);persistence.destroy();db?.close()
  window.removeEventListener('blur',endPreview)
  preferContrast.removeEventListener('change',render)
  window.removeEventListener('keydown',hot);reduce.removeEventListener('change',render)
  library.destroy();motion.destroy();menus.destroy();tones.destroy()
  syncPaint(false)
  for(const api of lenses.values())api.destroy()
  body.removeAttribute('data-mist');delete body.dataset.mistPalette;delete body.dataset.mistContrast
  delete body.dataset.mistClear;delete body.dataset.mistExtra;delete body.dataset.mistType
  clearTimeout(settingsFrame)
  for(const k of ['wall','blur','saturation','mini-saturation','pane-saturation','pop-saturation','glass-opacity'])body.style.removeProperty('--mist-'+k)
  leaveSettingsPage()
  settingsNavHook?.removeEventListener('click',nativeSettingsNavigation,true)
  settingsEntry?.remove();panel.classList.remove('mist-embedded')
  effort.destroy()
  if(panel.open)panel.close()
  open.remove();panel.remove();style.remove()
 }
}
