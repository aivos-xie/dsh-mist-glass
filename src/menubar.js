// Harness opens an Electron Menu for each caption button. A client plugin
// cannot restyle that OS window. Offer a glass command surface and leave
// the exact original click available for desktop-only commands.
function setupMenubar(body,showTheme) {
  let host,shadow,skin,buttons=[],menu=null,origin=null,index=-1,active=-1,pass=false,enabled=false
  let lookup=null,searchTimer=0,word='',target=null,range=null,disconnected=false,pressed=-1,previous=null
  const app='[data-slot="sidebar.session.action"] > button'
  const launcher='[data-slot="settings.launcher"] button,[data-slot="sidebar.settings"] button[aria-haspopup="dialog"]'
  const edit='input:not([type="file"]):not([type="checkbox"]):not([type="range"]), textarea, [contenteditable="true"]'
  const findButton=e=>buttons.findIndex(b=>e.composedPath().includes(b))
  const isChinese=()=>document.documentElement.lang?.toLowerCase().startsWith('zh')!==false
  const label=(zh,en)=>isChinese()?zh:en
  const modal=()=>document.querySelector('[aria-modal="true"],dialog[open]')
  const art={
    new:'M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5 M10 14l1-4 8-8 3 3-8 8-4 1Z',
    settings:'M3 7h5m5 0h8M3 17h11m5 0h2M13 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm6 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
    theme:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 12 5-4 3 3 5-6 5 6M10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
    updates:'M20 11a8 8 0 1 0-2 6M20 5v6h-6 M12 8v8m-3-3 3 3 3-3',
    native:'M3 7h18M3 12h18M3 17h18',
    undo:'M9 5l-6 6 6 6M3 11h10a7 7 0 0 1 7 7',
    redo:'M15 5l6 6-6 6M21 11H11a7 7 0 0 0-7 7',
    cut:'M20 4 8 16m0-8 12 12M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    copy:'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5V3H5a2 2 0 0 0-2 2v10h2',
    paste:'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8m-8 4h6',
    delete:'M9 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-7-7zM12 9l6 6m0-6-6 6',
    selectAll:'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M8 8h8v8H8z'
  }
  function close(focus=false) {
    if(!menu)return
    buttons[index]?.setAttribute('aria-expanded','false')
    buttons[index]?.removeAttribute('aria-controls')
    menu.remove();menu=null;index=-1;active=-1;word=''
    clearTimeout(searchTimer)
    if(focus&&origin?.isConnected)origin.focus({preventScroll:true})
  }
  function native(which) {
    close()
    if(!buttons[which]?.isConnected)return
    pass=true
    try{buttons[which].click()}finally{pass=false}
  }
  function settings() {
    if(modal())return
    const b=document.querySelector(launcher)
    if(!b){native(0);return}
    if(b.getAttribute('aria-haspopup')==='dialog'){b.click();return}
    // The official account launcher owns this action. Select only its
    // settings item (stable named icon), never an item by ordinal.
    let tries=0
    function enter(){
      lookup=null
      if(disconnected || modal() || !b.isConnected)return
      const action=document.querySelector('[role=menu] [role=menuitem] [data-icon*="settings-outline"]')?.closest('[role=menuitem]')
      if(action){action.click();return}
      if(++tries<14)lookup=setTimeout(enter,18)
      // In another host version the launcher remains visible for selection.
    }
    if(b.getAttribute('aria-expanded')!=='true')b.click()
    enter()
  }
  function leaving(e) {
    if(e.target?.matches?.(edit))previous=e.target
    else if(e.target!==host)previous=null
  }
  function remember() {
    const editor=document.activeElement
    target=editor===host?(previous?.isConnected?previous:null):editor
    range=null
    const selection=document.getSelection()
    if(selection?.rangeCount && !target?.matches?.('textarea,input'))range=selection.getRangeAt(0).cloneRange()
  }
  function restore() {
    if(!target?.isConnected)return
    if(document.activeElement!==target)target.focus({preventScroll:true})
    if(range?.startContainer.isConnected&&range.endContainer.isConnected) {
      const s=document.getSelection()
      const r=s?.rangeCount?s.getRangeAt(0):null
      if(s && (!r||r.startContainer!==range.startContainer||r.startOffset!==range.startOffset||r.endContainer!==range.endContainer||r.endOffset!==range.endOffset)){
        s.removeAllRanges();s.addRange(range)
      }
    }
  }
  async function editing(id,trusted) {
    restore()
    if(target?.closest?.('iframe,webview,.xterm')){native(1);return}
    const editor=target
    const composer=editor?.matches?.('[data-composer-input][contenteditable="true"]')
    try{
      // Lexical owns the document and its history. A raw DOM delete looks
      // successful to Chromium, then Lexical reconciles the deleted text back.
      const inputType={delete:'deleteContentForward',undo:'historyUndo',redo:'historyRedo'}[id]
      if(composer&&inputType) {
        const change=new InputEvent('beforeinput',{inputType,bubbles:true,cancelable:true})
        if(!editor.dispatchEvent(change))return
      }
      if(id==='paste'){
        // A clipboard read is allowed only on the user's own Paste activation.
        if(!trusted || !editor?.matches(edit) || !navigator.clipboard?.readText){native(1);return}
        const value=await navigator.clipboard.readText()
        if(disconnected||!enabled||document.activeElement!==editor||!editor.isConnected)return
        if(value&&composer){
          const data=new DataTransfer()
          data.setData('text/plain',value)
          const paste=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true})
          if(!editor.dispatchEvent(paste))return
        }
        if(value && document.execCommand('insertText',false,value))return
      }else if(document.execCommand(id==='delete'?'forwardDelete':id))return
    }catch{}
    native(1)
  }
  function entries(n) {
    const more=[label('系统菜单…','System menu…'),'›','native',()=>native(n)]
    if(n===0) {
      const rows=[
        [label('新会话','New chat'),'Ctrl N','new',()=>document.querySelector(app)?.click(),!document.querySelector(app)||!!modal()],
        null,
        [label('设置…','Settings…'),'Ctrl ,','settings',settings,!!modal()],
        [label('壁纸与玻璃…','Wallpaper & glass…'),'Alt ⇧ G','theme',showTheme]
      ]
      if(window.dshDesktop?.updates?.open)rows.push([label('检查更新…','Check for updates…'),'','updates',()=>window.dshDesktop.updates.open().catch(()=>native(0)),!!modal()])
      rows.push(null,more)
      return rows
    }
    const editable=target?.matches?.(edit)&&!target.disabled&&!target.readOnly
    const selected=!!(range&&!range.collapsed)||!!(target?.selectionStart!==target?.selectionEnd)
    return [
      ['undo','撤销','Undo','Ctrl Z',!editable],
      ['redo','重做','Redo','Ctrl Y',!editable],null,
      ['cut','剪切','Cut','Ctrl X',!editable||!selected],
      ['copy','复制','Copy','Ctrl C',!selected],
      ['paste','粘贴文本','Paste text','Ctrl V',!editable],
      ['delete','删除','Delete','Del',!editable],
      null,['selectAll','全选','Select all','Ctrl A',false]
    ].map(r=>r&&[label(r[1],r[2]),r[3],r[0],trusted=>editing(r[0],trusted),r[4]]).concat([null,more])
  }
  function select(next) {
    if(!menu)return
    const items=menu.querySelectorAll('button')
    items[active]?.removeAttribute('data-active')
    active=next
    const el=items[active]
    if(!el||el.disabled){active=-1;menu.removeAttribute('aria-activedescendant');return}
    el.dataset.active=''
    menu.setAttribute('aria-activedescendant',el.id)
    el.scrollIntoView({block:'nearest'})
  }
  function cycle(step) {
    const items=menu.querySelectorAll('button')
    for(let i=0,idx=active;i<items.length;i++){
      if(idx<0)idx=step===1?-1:0
      idx=(idx+step+items.length)%items.length
      if(!items[idx].disabled){select(idx);break}
    }
  }
  function position() {
    if(!menu)return
    const r=buttons[index].getBoundingClientRect()
    menu.style.left=Math.max(6,Math.min(r.left,innerWidth-menu.offsetWidth-6))+'px'
    menu.style.top=(r.bottom+4)+'px'
  }
  function show(n,fromKey=false) {
    if(!enabled||n<0||!buttons[n])return
    if(!menu){remember();origin=buttons[n]}else close()
    index=n
    menu=document.createElement('div')
    menu.id='mist-menu';menu.setAttribute('role','menu')
    menu.setAttribute('aria-label',buttons[n].textContent)
    buttons[n].setAttribute('aria-expanded','true')
    buttons[n].setAttribute('aria-controls','mist-menu')
    buttons.forEach((button,i)=>button.tabIndex=i===n?0:-1)
    let order=0
    for(const item of entries(n)){
      if(!item){
        const line=document.createElement('div');line.setAttribute('role','separator');menu.append(line);continue
      }
      const [name,keys,id,action,disabled]=item
      const el=document.createElement('button'),number=order++
      el.type='button';el.tabIndex=-1;el.disabled=!!disabled;el.dataset.cmd=id
      el.setAttribute('role','menuitem');el.id='mist-cmd-'+id
      el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+art[id]+'"/></svg><span></span><kbd></kbd>'
      el.querySelector('span').textContent=name
      el.querySelector('kbd').textContent=keys
      if(id==='native')el.title=n===0?label('关于、管理 dsh 命令、开发者工具、退出','About, dsh, Developer Tools and Quit'):label('使用原生编辑命令','Native editing commands')
      el.addEventListener('pointermove',()=>{if(active!==number)select(number)})
      el.addEventListener('click',e=>{
        if(el.disabled)return
        close()
        action(e.isTrusted)
      })
      menu.append(el)
    }
    // Keep the active editor selection intact while navigating by mouse.
    menu.addEventListener('pointerdown',e=>e.preventDefault())
    menu.addEventListener('mousedown',e=>e.preventDefault())
    menu.addEventListener('pointerleave',()=>select(-1))
    body.append(menu);position()
    if(fromKey)cycle(1)
  }
  // Pressing a heading opens its menu without stealing the editor's focus.
  // On desktop a held press can also slide directly down into a command.
  function down(e) {
    const i=findButton(e)
    pressed=-1
    if(!enabled||pass||i<0||e.button!==0||!e.isTrusted||!e.isPrimary)return
    if(e.shiftKey){close();return}
    e.preventDefault();e.stopImmediatePropagation()
    pressed=i
    if(index===i)close()
    else show(i)
  }
  function up(e) {
    if(pressed<0||e.button!==0)return
    const command=e.target.closest?.('#mist-menu button:enabled')
    if(!command||!menu?.contains(command)){
      if(findButton(e)<0){pressed=-1;close()}
      return
    }
    pressed=-1
    if(command.dataset.cmd==='paste'&&e.isTrusted){close();editing('paste',true)}
    else command.click()
  }
  function activate(e) {
    const i=findButton(e)
    if(!enabled||pass||i<0)return
    if(e.shiftKey){pressed=-1;close();return}
    e.preventDefault();e.stopImmediatePropagation()
    if(pressed===i&&e.detail){pressed=-1;return}
    pressed=-1
    if(index===i)close()
    else show(i,e.detail===0)
  }
  function hover(e) {
    const i=findButton(e)
    if(menu && i>=0 && i!==index && e.pointerType!=='touch')show(i)
  }
  function outside(e) {
    pressed=-1
    if(menu&&!menu.contains(e.target)&&findButton(e)<0)close()
  }
  function dismiss(){pressed=-1;close()}
  function keys(e) {
    if(!enabled||e.isComposing)return
    if(e.altKey||e.ctrlKey||e.metaKey){if(!['Shift','Control','Alt','Meta'].includes(e.key))dismiss();return}
    const i=findButton(e)
    if(!menu){
      if(i<0||!['ArrowDown','ArrowUp'].includes(e.key)||e.shiftKey)return
      e.preventDefault();e.stopImmediatePropagation();show(i,true)
      if(e.key==='ArrowUp'){select(-1);cycle(-1)}
      return
    }
    if(e.key==='Tab'){close();return}
    const action=e.key
    e.preventDefault();e.stopImmediatePropagation()
    if(action==='Escape')close(document.activeElement===host)
    else if(action==='ArrowLeft'||action==='ArrowRight')show(1-index,true)
    else if(action==='ArrowDown'||action==='ArrowUp')cycle(action==='ArrowDown'?1:-1)
    else if(action==='Home'||action==='End'){select(-1);cycle(action==='Home'?1:-1)}
    else if(action==='Enter'||action===' '){
      const el=menu.querySelectorAll('button')[active]
      if(el?.dataset.cmd==='paste'&&e.isTrusted){close();editing('paste',true)}
      else el?.click()
    }else if(action.length===1) {
      clearTimeout(searchTimer);word+=action.toLowerCase()
      searchTimer=setTimeout(()=>word='',650)
      const match=Array.from(menu.querySelectorAll('button')).findIndex(el=>!el.disabled&&el.querySelector('span').textContent.toLowerCase().startsWith(word))
      if(match>=0)select(match)
    }
  }
  const bindings=[[window,'pointerdown',outside],[window,'pointerup',up],[window,'pointercancel',dismiss],[window,'focusout',leaving],[window,'keydown',keys],[window,'resize',position],[window,'blur',dismiss]]
  function detach(){
    dismiss();clearTimeout(lookup);lookup=null
    shadow?.removeEventListener('pointerdown',down,true)
    shadow?.removeEventListener('click',activate,true)
    shadow?.removeEventListener('pointerover',hover,true)
    skin?.remove()
    for(const [obj,name,fn] of bindings)obj.removeEventListener(name,fn,true)
    buttons=[];host=shadow=skin=target=origin=range=previous=null;enabled=false
  }
  function sync(on) {
    const el=document.querySelector('[data-windows-menu]')
    const root=el?.shadowRoot
    const btns=Array.from(root?.querySelectorAll('[role=menubar] [role=menuitem]')||[])
    const supported=btns.length===2
    const active=!!(supported&&on)
    if(el===host&&active===enabled&&buttons[0]===btns[0])return supported
    if(host)detach()
    if(!active)return supported
    enabled=true;host=el;shadow=root;buttons=btns
    skin=document.createElement('style')
    skin.textContent=`
     [role="menubar"]{padding:2px;background:none;box-shadow:none;backdrop-filter:none}
     [role="menubar"] button{height:28px;padding-inline:11px;border-radius:7px;font-weight:600;color:var(--mg-title-ink,var(--mg-ink));background:none}
     :host-context(body[data-mist-rainbow]) [role="menubar"] button{
       background-image:var(--mg-title-strip);background-clip:text;-webkit-text-fill-color:transparent
     }
     [role="menubar"] button:is(:hover,[aria-expanded=true]){background-color:color-mix(in srgb,currentColor 12%,transparent)}
     :host-context(body[data-mist-rainbow]) button:is(:hover,[aria-expanded=true]){box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 28%,transparent)}
     [role="menubar"] button:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
     @media(prefers-reduced-motion:no-preference){[role="menubar"] button{transition:background-color .16s,scale .2s}button:active{scale:.96}}`
    shadow.append(skin)
    shadow.addEventListener('pointerdown',down,true)
    shadow.addEventListener('click',activate,true)
    shadow.addEventListener('pointerover',hover,true)
    for(const [obj,name,fn] of bindings)obj.addEventListener(name,fn,true)
    return supported
  }
  return {sync,destroy(){disconnected=true;detach()}}
}
