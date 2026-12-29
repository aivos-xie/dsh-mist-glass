// In-place upgrade of an existing local 雾境 installation. Does not run package scripts.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {createHash, randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'

const {values:args}=parseArgs({options:{
  home:{type:'string'},'dry-run':{type:'boolean'},restore:{type:'string'}
}})
const root=path.dirname(fileURLToPath(import.meta.url))
const base=path.resolve(args.home||path.join(os.homedir(),'.dsh'))
const profile=path.join(base,'profiles','desktop')
const id='dsh-mist-glass'
const bundle=path.join(base,id)
const installed='node_modules/'+id+'/'
const read=fs.readFileSync
const exists=fs.existsSync
const text=f=>read(f,'utf8').replace(/^\uFEFF/,'')
const hash=(b,alg='sha256',enc='hex')=>createHash(alg).update(b).digest(enc)
const slash=s=>s.replaceAll('\\','/')
const payload=['lib/client.js','host.js','cordis.patch.yml','package.json']
const documents=['README.md','LICENSE','NOTICE-MIT.txt']
const locks=['pnpm-lock.yaml','node_modules/.pnpm/lock.yaml']
const modules='node_modules/.modules.yaml',manifest='package.json'
const allowed=new Set([...payload.map(f=>installed+f),...locks,modules,manifest])
const changes=[]
function checkFile(root,rel) {
  const f=path.join(root,rel)
  assert.equal(path.relative(fs.realpathSync(root),fs.realpathSync(f)).replaceAll('\\','/'),rel,'Unexpected symlink '+rel)
  assert(fs.lstatSync(f).isFile(),'Expected a file '+rel)
  return f
}
function plan(rel,data) {
  assert(allowed.has(rel),'Unexpected path '+rel)
  const dest=checkFile(profile,rel)
  const before=read(dest), after=Buffer.from(data)
  if(!before.equals(after))changes.push({rel,dest,before,after})
}
function checkedCopy(from,to){
  fs.mkdirSync(path.dirname(to),{recursive:true})
  fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL)
  assert(read(from).equals(read(to)))
}
// Rename a new file over the existing directory entry. pnpm can hard-link
// plugin files to other installations, so never write through a file handle.
function replace(dest,data){
  const tmp=dest+'.mist-'+randomUUID()
  try {
    fs.writeFileSync(tmp,data,{flag:'wx'})
    fs.renameSync(tmp,dest)
  } finally {
    if(exists(tmp))fs.unlinkSync(tmp)
  }
}
function transformLock(raw,spec,rel,meta,sri){
  const lines=raw.split('\n')
  const suffix=lines[0].endsWith('\r')?'\r':''
  const head=lines.findIndex(s=>s.trim()===id+':')
  assert(head>=0&&lines[head+1].trim().startsWith('specifier: file:')&&lines[head+2].trim().startsWith('version: file:../../'+id+'/'),'Unknown pnpm importer')
  const old=lines[head+2].trim().slice('version: '.length)
  assert(/^file:\.\.\/\.\.\/dsh-mist-glass\/dsh-mist-glass-\d+\.\d+\.\d+\.tgz$/.test(old),'Unknown package source')
  const pkg=lines.findIndex(s=>s.trim()===id+'@'+old+':')
  const snapshot=lines.findIndex(s=>s.trim()===id+'@'+old+': {}')
  assert(pkg>=0&&snapshot>pkg&&lines[pkg+1].includes('tarball: '+old+'}')&&lines[pkg+2].trim().startsWith('version: '),'Unknown lockfile layout')
  lines[head+1]='        specifier: '+spec+suffix
  lines[head+2]='        version: '+rel+suffix
  lines[pkg]='  '+id+'@'+rel+':'+suffix
  lines[pkg+1]='    resolution: {integrity: '+sri+', tarball: '+rel+'}'+suffix
  lines[pkg+2]='    version: '+meta.version+suffix
  if(lines[pkg+3].trim().startsWith('engines: {dsh: ')){
    assert(/^    engines: \{dsh: '[^']+'\}\r?$/.test(lines[pkg+3]),'Unknown engine declaration')
    lines[pkg+3]="    engines: {dsh: '"+meta.engines.dsh+"'}"+suffix
  }
  lines[snapshot]='  '+id+'@'+rel+': {}'+suffix
  const next=lines.join('\n')
  assert.equal(next.split(rel).length-1,4,'Unexpected references')
  return next
}
let archive,archivePath
function upgrade(){
  const meta=JSON.parse(text(path.join(root,'package.json')))
  assert(meta.name===id&&/^\d+\.\d+\.\d+$/.test(meta.version))
  const file=id+'-'+meta.version+'.tgz'
  const source=path.join(root,file)
  // Keep the archive argument ASCII-only. Windows tar builds may decode a
  // Unicode absolute path using the active code page, even though Node has
  // already resolved the path correctly. The working directory is Unicode-safe.
  const tar=(...a)=>execFileSync('tar',a,{cwd:root,maxBuffer:12*1024*1024,windowsHide:true})
  const list=tar('-tf',file).toString().trim().split(/\r?\n/).sort()
  assert.deepEqual(list,[...payload,...documents].map(f=>'package/'+f).sort(),'Unexpected archive contents')
  for(const f of documents){
    assert(tar('-xOf',file,'package/'+f).equals(read(path.join(root,f))),'Rebuild the archive first: '+f)
  }
  for(const f of payload){
    const content=tar('-xOf',file,'package/'+f)
    assert(content.equals(read(path.join(root,f))),'Rebuild the archive first: '+f)
    plan(installed+f,content)
  }
  const current=JSON.parse(text(path.join(profile,installed+'package.json')))
  const app=JSON.parse(text(path.join(profile,manifest)))
  assert.equal(current.name,id)
  assert(app.dsh.profile.bundles.includes(id),'Use Harness to enable the theme first.')
  assert(/^file:.*\/dsh-mist-glass\/dsh-mist-glass-\d+\.\d+\.\d+\.tgz$/.test(app.dependencies[id]),'Use the .tgz to install the theme first.')
  assert(['1.0.0','2.0.0','3.0.0','3.1.0','3.2.0','3.2.1','3.3.0','3.3.1',meta.version].includes(current.version),'Unrecognized current version')
  archive=read(source)
  archivePath=path.join(bundle,file)
  const spec='file:'+slash(archivePath)
  const rel='file:../../'+id+'/'+file
  const sri='sha512-'+hash(archive,'sha512','base64')
  for(const lock of locks)if(lock===locks[0]||exists(path.join(profile,lock))){
    plan(lock,transformLock(text(path.join(profile,lock)),spec,rel,meta,sri))
  }
  if(exists(path.join(profile,modules))){
    const raw=text(path.join(profile,modules))
    const next=raw.replace(/dsh-mist-glass@file:\.\.\/\.\.\/dsh-mist-glass\/dsh-mist-glass-\d+\.\d+\.\d+\.tgz/g,id+'@'+rel)
    if(raw.includes(id))assert(next.includes(id+'@'+rel),'Unknown module layout')
    plan(modules,next)
  }
  const prev=JSON.stringify(app.dependencies[id])
  const raw=text(path.join(profile,manifest))
  assert.equal(raw.split(prev).length,2,'Ambiguous dependency')
  const next=raw.replace(prev,()=>JSON.stringify(spec))
  app.dependencies[id]=spec
  assert.deepEqual(JSON.parse(next),app)
  plan(manifest,next)
  console.log('Mist '+current.version+' -> '+meta.version+' | '+profile)
  console.log('Package SHA-256',hash(archive))
}
function restore(name){
  assert(/^before-\d+$/.test(name),'Specify a backup folder name')
  const dir=path.join(bundle,name)
  const data=JSON.parse(text(checkFile(dir,'mist-upgrade.json')))
  assert.equal(data.profile,profile)
  assert.equal(data.name,id)
  assert.equal(new Set(data.entries.map(e=>e.rel)).size,data.entries.length)
  for(const item of data.entries){
    assert(allowed.has(item.rel))
    const f=checkFile(profile,item.rel)
    const old=read(checkFile(dir,item.rel))
    assert.equal(hash(old),item.before,'Backup is damaged '+item.rel)
    const now=hash(read(f))
    if(now===item.before)continue
    assert.equal(now,item.after,'File changed after upgrade, refusing to replace '+item.rel)
    plan(item.rel,old)
  }
  console.log('Restore',name)
}
function commit(){
  const copy=archivePath&&!exists(archivePath)
  if(archivePath&&!copy)assert(read(checkFile(bundle,path.basename(archivePath))).equals(archive),'A different build with the same version already exists')
  console.log('Files to change:',changes.map(f=>f.rel).join(', ')||'none')
  if(args['dry-run']||(!changes.length&&!copy))return
  if(copy)checkedCopy(path.join(root,path.basename(archivePath)),archivePath)
  if(!changes.length)return
  const backup=path.join(bundle,'before-'+Date.now())
  fs.mkdirSync(backup)
  const entries=[]
  for(const f of changes){
    assert(read(f.dest).equals(f.before),'Concurrent edit '+f.rel)
    checkedCopy(f.dest,path.join(backup,f.rel))
    entries.push({rel:f.rel,before:hash(f.before),after:hash(f.after)})
  }
  fs.writeFileSync(path.join(backup,'mist-upgrade.json'),JSON.stringify({name:id,profile,entries},null,2)+'\n',{flag:'wx'})
  console.log('Backup',backup)
  const done=[]
  try {
    for(const f of changes){
      assert(read(f.dest).equals(f.before),'Concurrent edit '+f.rel)
      replace(f.dest,f.after)
      done.push(f)
    }
    for(const f of changes)assert(read(f.dest).equals(f.after),'Verification failed '+f.rel)
  } catch(error) {
    for(const f of done.reverse()){
      if(read(f.dest).equals(f.after))replace(f.dest,f.before)
    }
    throw error
  }
  console.log('Verified all installed files.')
}
assert(fs.statSync(profile).isDirectory()&&fs.statSync(bundle).isDirectory())
assert(!fs.lstatSync(bundle).isSymbolicLink())
if(args.restore)restore(args.restore)
else upgrade()
commit()
