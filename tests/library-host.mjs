// Smoke-test the local library through the exact DSH registration interface.
// No project is launched and no private asset paths are printed.
import assert from 'node:assert/strict'
import {apply} from '../pkg/host.js'
let close,handler,unregistered=false
apply({effect(fn){close=fn()},webServer:{register(route){
 assert.equal(route.path,'/mist-glass/library')
 handler=route.handler
 return ()=>{unregistered=true}
}}})
async function inventory(headers={}){
 const req={method:'GET',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:3000','x-mist-library':'1',...headers}}
 const res={statusCode:200,setHeader(){},end(s){this.value=s}}
 await handler(req,res)
 return res
}
try{
 assert.equal((await inventory({'x-mist-library':''})).statusCode,403)
 const res=await inventory()
 assert.equal(res.statusCode,200)
 const items=JSON.parse(res.value)
 assert(Array.isArray(items))
 for(const x of items){
  assert(['video','web','scene','image'].includes(x.kind))
  assert.match(x.url,/^http:\/\/127\.0\.0\.1:\d+\//)
 }
 const v=items.find(x=>x.kind==='video')
 if(v){
  const head=await fetch(v.url,{method:'HEAD'})
  assert.equal(head.status,200)
  assert.match(head.headers.get('content-type'),/^video\//)
  const r=await fetch(v.url,{headers:{Range:'bytes=10-25'}})
  assert.equal(r.status,206)
  assert.equal((await r.arrayBuffer()).byteLength,16)
  const suffix=await fetch(v.url,{headers:{Range:'bytes=-64'}})
  assert.equal((await suffix.arrayBuffer()).byteLength,64)
  const empty=await fetch(v.url,{headers:{Range:'bytes=-'}})
  assert.equal(empty.status,416)
  assert.match(empty.headers.get('content-range'),/^bytes \*\/\d+$/)
 }
 const web=items.filter(x=>x.kind==='web')
 for(const w of web){
  const res=await fetch(w.url)
  assert.equal(res.status,200)
  assert.match(res.headers.get('content-security-policy'),/sandbox allow-scripts;/)
  const html=await res.text()
  assert(html.includes('mistWebRuntime')&&html.includes('mistWebViewport'))
 }
 const scenes=items.filter(x=>x.kind==='scene'&&x.scene)
 for(const scene of scenes){
  const manifest=await fetch(new URL('project.json',scene.url))
  assert.equal(manifest.status,200)
  assert.equal((await manifest.json()).type.toLowerCase(),'scene')
  const entry=await fetch(new URL(scene.scene.entry.split('/').map(encodeURIComponent).join('/'),scene.url),{method:'HEAD'})
  assert.equal(entry.status,200)
  assert(+entry.headers.get('content-length')>0)
  if(scene.scene.packed)assert.match(scene.scene.entry,/\.pkg$/i)
 }
 const next=JSON.parse((await inventory()).value)
 assert.deepEqual(next.map(x=>x.url),items.map(x=>x.url))
 console.log('OK inventory, refresh, local route and disposal',items.length,'projects, video:',!!v,'web:',web.length,'scene:',scenes.length)
}finally{close();assert(unregistered)}
