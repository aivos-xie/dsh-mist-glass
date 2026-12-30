// Structured-clone the imported Blobs into an opaque frame. Resolve URLs
// only as needed. Unused videos never become base64 strings or decoded buffers.
function mistImportedWeb(){
 const policy=document.querySelector('meta[http-equiv]').outerHTML
 const post=state=>parent.postMessage({mistWeb:state},'*')
 async function start(e){
  if(e.source!==parent||e.data?.mistControl!=='files')return
  removeEventListener('message',start)
  try{
   const {entry,assets,props}=e.data
   const files=new Map(assets),names=new Map(assets.map(([k])=>[k.toLowerCase(),k]))
   const urls=new Map(),aliases=new Map()
   const types={css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',
    wasm:'application/wasm',svg:'image/svg+xml',woff:'font/woff',woff2:'font/woff2',otf:'font/otf',ttf:'font/ttf'}
   for(const [k] of assets){
    const alias=/^modules\/[^/]+\/release\/(img\/.*\.(?:png|jpe?g|webp|gif))$/i.exec(k)?.[1]?.toLowerCase()
    if(alias)aliases.set(alias,aliases.has(alias)?null:k)
   }
   function resolve(rel,path=entry){
    if(typeof rel!=='string'||!rel)return rel
    if(rel.startsWith('https://project.invalid/'))rel=rel.slice('https://project.invalid'.length)
    if(/^(?:#|[a-z][\w+.-]*:|\/\/)/i.test(rel))return rel
    let name
    try{name=mgPath(rel,path).toLowerCase()}catch{return rel}
    const key=names.get(name)||aliases.get(name)
    if(!key)return rel
    if(!urls.has(key)){
     const blob=files.get(key),mime=types[key.split('.').pop().toLowerCase()]
     urls.set(key,URL.createObjectURL(mime&&blob.type!==mime?blob.slice(0,blob.size,mime):blob))
    }
    return urls.get(key)+(rel.includes('#')?'#'+rel.split('#').at(-1):'')
   }
   const css=(text,path)=>typeof text==='string'?text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,(_,q,v)=>'url("'+resolve(v,path)+'")'):text
   const text=mistWebHTML(await files.get(entry).text(),props)
   const html=new DOMParser().parseFromString(text.replace(/<base\b[^>]*>/gi,''),'text/html')
   const routed=html.querySelector('app-root')&&/<base\b/i.test(text)
   if(routed)html.head.insertAdjacentHTML('afterbegin','<base href="https://project.invalid/">')
   for(const [key,blob] of assets){
    if(/\.css$/i.test(key))files.set(key,new Blob([css(await blob.text(),key)],{type:'text/css'}))
    // Older Angular routers see the path of about:srcdoc as an app route.
    // Present the package root to that getter in the temporary script Blob.
    if(routed&&/(^|\/)main(?:\.[a-f\d]+)?\.js$/i.test(key)&&blob.size<8388608){
     const js=(await blob.text())
      .replace(/return this\.location\.pathname(?=\})/g,'return this.location.protocol==="about:"?"/":this.location.pathname')
      .replace(/url\(([\w./-]+\.(?:png|webp|jpe?g|gif|svg))\)/gi,(_,p)=>'url('+resolve(p)+')')
     files.set(key,new Blob([js],{type:'text/javascript'}))
    }
   }
   for(const el of html.querySelectorAll('[src],link[href],[poster],[style],style')){
    for(const k of ['src','href','poster'])if(el.hasAttribute(k))el.setAttribute(k,resolve(el.getAttribute(k)))
    if(el.hasAttribute('style'))el.setAttribute('style',css(el.getAttribute('style')))
    if(el.localName==='style')el.textContent=css(el.textContent)
   }
   html.head.insertAdjacentHTML('afterbegin','<meta charset="utf-8">'+policy+'<meta name="referrer" content="no-referrer">')
   await mistWebViewport()
   document.open()
   // WE projects may set wallpaper images or load modules at runtime.
   function route(proto,key,convert){
    const prop=Object.getOwnPropertyDescriptor(proto,key)
    if(prop?.set&&prop.configurable)Object.defineProperty(proto,key,{...prop,set(v){prop.set.call(this,convert(v))}})
   }
   for(const ctor of [HTMLImageElement,HTMLMediaElement,HTMLSourceElement,HTMLScriptElement])route(ctor.prototype,'src',resolve)
   route(HTMLVideoElement.prototype,'poster',resolve)
   route(HTMLLinkElement.prototype,'href',resolve)
   route(CSSStyleDeclaration.prototype,'cssText',css)
   // CSS shorthand names are exotic IDL properties, not prototype setters.
   for(const [key,prop] of [['background','background'],['backgroundImage','background-image'],['maskImage','mask-image']]){
    Object.defineProperty(CSSStyleDeclaration.prototype,key,{configurable:true,
     get(){return this.getPropertyValue(prop)},set(v){this.setProperty(prop,css(v))}})
   }
   const attr=Element.prototype.setAttribute
   Element.prototype.setAttribute=function(key,value){
    if(/^(?:src|poster)$/i.test(key)||this.localName==='link'&&key==='href')value=resolve(value)
    if(key==='style')value=css(value)
    return attr.call(this,key,value)
   }
   const setStyle=CSSStyleDeclaration.prototype.setProperty
   CSSStyleDeclaration.prototype.setProperty=function(key,value,priority){
    return setStyle.call(this,key,/^background/i.test(key)?css(value):value,priority)
   }
   const fetchAsset=window.fetch.bind(window),open=XMLHttpRequest.prototype.open
   window.fetch=(url,init)=>fetchAsset(resolve(url),init)
   XMLHttpRequest.prototype.open=function(method,url,...args){return open.call(this,method,resolve(url),...args)}
   mistWebRuntime(props||{})
   document.write('<!doctype html>'+html.documentElement.outerHTML)
   document.close()
  }catch{post('failed')}
 }
 addEventListener('message',start)
 post('boot')
}
function mistWebDocument(){
 const csp="default-src 'none'; object-src 'none'; form-action 'none'; base-uri https://project.invalid/; script-src 'unsafe-inline' blob: data:; style-src 'unsafe-inline' blob: data:; font-src blob: data:; img-src data: blob:; media-src data: blob:; connect-src blob:; worker-src 'none'"
 const js=[mgPath,mistWebHTML,mistWebViewport,mistWebRuntime,mistImportedWeb].map(f=>f.toString()).join('\n')
 return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">'+
  '<script>(function(){'+js.replace(/<\/script/ig,'<\\/script')+'\nmistImportedWeb()})();<\/script>'
}
