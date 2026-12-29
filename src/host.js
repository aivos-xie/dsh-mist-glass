// Local Steam catalogue. Never expose a filesystem path or serve project scripts on DSH's origin.
import {promises as fs,createReadStream} from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash,randomUUID} from 'node:crypto'
export const name='dsh-mist-glass', inject=['webServer']
const mime={html:'text/html',htm:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif',bmp:'image/bmp',svg:'image/svg+xml',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',ogv:'video/ogg',wasm:'application/wasm',txt:'text/plain'}
const typeOf=f=>Object.hasOwn(mime,path.extname(f).slice(1).toLowerCase())?mime[path.extname(f).slice(1).toLowerCase()]:''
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
async function catalogue(grants,origin,tokens){
 const items=[],seen=new Set()
 for(const lib of await libraries())for(const folder of ['workshop/content/431960','common/wallpaper_engine/projects/myprojects','common/wallpaper_engine/projects/defaultprojects']){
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
    const token=tokens.get(file)||randomUUID();tokens.set(file,token)
    grants.set(token,{base,file,web,props:web?p.general?.properties:undefined})
    const rel=path.relative(base,file).split(path.sep).map(encodeURIComponent)
    if(web)rel[rel.length-1]=''
    return origin+'/'+token+'/'+rel.join('/')
   }
   let poster=''
   try{
    const thumb=await child(base,p.preview)
    if(/^image\/(jpeg|png|webp|avif|gif|bmp)$/.test(typeOf(thumb)))poster=grant(thumb)
   }catch{}
   let url=poster
   if(kind!=='scene'){
    const f=await child(base,p.file)
    if(!(await fs.stat(f)).isFile()||!(kind==='web'?typeOf(f)==='text/html':typeOf(f).startsWith(kind+'/')))continue
    url=grant(f,kind==='web')
   }
   if(url)items.push({id,kind,title:String(p.title||dir.name).slice(0,120),poster,url})
  }catch{}
 }
 return items
}
async function serve(req,res,grants,origin){
 const fail=code=>{res.statusCode=code;res.end()}
 if(req.headers.host!==origin.slice(7)||!['GET','HEAD'].includes(req.method))return fail(403)
 const [,key,...parts]=req.url.split('?')[0].split('/')
 const item=grants.get(key)
 if(!item)return fail(404)
 const entry=item.web&&parts.at(-1)===''
 const f=await child(item.base,entry?path.relative(item.base,item.file):decodeURIComponent(parts.join('/')))
 const type=typeOf(f)
 if(!type||(!item.web&&item.file!==f))return fail(404)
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
  const script=mistWebScript(item.props)
  const head=/<head(?:\s[^>]*)?>/i
  res.end(head.test(html)?html.replace(head,m=>m+script):'<!doctype html>'+script+html)
  return
 }
 const size=stat.size
 let start=0,end=size-1
 res.setHeader('Accept-Ranges','bytes')
 if(req.headers.range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
  if(m){start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));if(m[1]&&m[2])end=Math.min(end,Number(m[2]))}
  if(!m||start>end){res.setHeader('Content-Range','bytes */'+size);return fail(416)}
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
  const grants=new Map(),tokens=new Map()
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
    scanning??=catalogue(grants,origin,tokens).finally(()=>scanning=null)
    const list=await scanning
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify(list))
   }catch{res.statusCode=503;res.end()}
  }})
  return ()=>{closed=true;unregister?.();server.close();server.closeAllConnections();grants.clear()}
 },'Mist wallpaper library')
}
