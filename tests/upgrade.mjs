// Rehearse a local upgrade with unrelated bundles and a stale
// pnpm installation mirror. The user's desktop profile is never opened.
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
fs.mkdirSync(path.join(root,'checks','v3'),{recursive:true})
const base=fs.mkdtempSync(path.join(root,'checks','v3','模拟升级-'))
const profile=path.join(base,'profiles','desktop')
const id='dsh-mist-glass'
const dest='node_modules/'+id
const bundle=path.join(base,id)
const write=(f,s)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s)}
const at=rel=>path.join(profile,rel)
const run=(...args)=>execFileSync(process.execPath,['install.mjs','--home',base,...args],{cwd:root,encoding:'utf8',windowsHide:true,stdio:'pipe'})
const previous=process.argv[2]||'3.7.0'
assert(['3.2.1','3.3.0','3.3.1','3.4.0','3.5.0','3.6.0','3.6.1','3.6.2','3.7.0','3.8.0','3.8.1','3.8.2','3.8.3','3.8.4','3.8.5','3.9.0'].includes(previous))
const stale='3.1.0'
const {version:target,engines}=JSON.parse(fs.readFileSync(path.join(root,'package.json')))
const file=version=>id+'-'+version+'.tgz'
const spec=version=>'file:'+path.join(bundle,file(version)).replaceAll('\\','/')
const rel=version=>'file:../../'+id+'/'+file(version)
const yaml=version=>["lockfileVersion: '9.0'","","importers:","","  .:","    dependencies:","      "+id+":","        specifier: "+spec(version),"        version: "+rel(version),"      another-plugin:","        specifier: 1.0.0","        version: 1.0.0","","packages:","","  "+id+"@"+rel(version)+":","    resolution: {integrity: sha512-old, tarball: "+rel(version)+"}","    version: "+version,"    engines: {dsh: '>=0.3.0-rc.2 <0.4.0'}","","  another-plugin@1.0.0: {}","","snapshots:","","  "+id+"@"+rel(version)+": {}","  another-plugin@1.0.0: {}",""].join('\r\n')
const app={dependencies:{[id]:spec(previous),'another-plugin':'1.0.0'},dsh:{profile:{bundles:['another-plugin',id]}}}
const json=d=>JSON.stringify(d,null,2)+'\n'
const files=['lib/client.js','package.json','host.js','cordis.patch.yml']
fs.mkdirSync(bundle,{recursive:true})
for(const f of files)write(at(dest+'/'+f),execFileSync('tar',['-xOf',file(previous),'package/'+f],{cwd:root,maxBuffer:6e6,windowsHide:true}))
fs.linkSync(at(dest+'/lib/client.js'),path.join(base,'shared-link'))
write(at('package.json'),json(app))
write(at('pnpm-lock.yaml'),yaml(previous))
write(at('node_modules/.pnpm/lock.yaml'),yaml(stale))
write(at('node_modules/.modules.yaml'),json({hoistedLocations:{[id+'@'+rel(stale)]:[dest]}}))
const paths=['package.json','pnpm-lock.yaml','node_modules/.pnpm/lock.yaml','node_modules/.modules.yaml',...files.map(f=>dest+'/'+f)]
const before=paths.map(rel=>fs.readFileSync(at(rel)))
const origFiles=()=>{paths.forEach((rel,i)=>assert(fs.readFileSync(at(rel)).equals(before[i])))}
run('--dry-run')
origFiles()
assert(!fs.existsSync(path.join(bundle,file(target))))
const backup=run()
const folder=backup.match(/before-\d+/)[0]
console.log(backup)
assert(fs.readFileSync(path.join(base,'shared-link')).equals(before[4]),'shared hardlink changed')
app.dependencies[id]=spec(target)
assert.deepEqual(JSON.parse(fs.readFileSync(at('package.json'))),app)
const digest=createHash('sha512').update(fs.readFileSync(path.join(root,file(target)))).digest('base64')
for(const f of paths.slice(1,3))assert.equal(fs.readFileSync(at(f),'utf8'),yaml(target).replace('sha512-old','sha512-'+digest).replace('>=0.3.0-rc.2 <0.4.0',engines.dsh))
for(const f of files)assert(fs.readFileSync(at(dest+'/'+f)).equals(fs.readFileSync(path.join(root,f))))
assert(run().includes('Files to change: none'))
assert(run('--restore',folder,'--dry-run').includes('Restore'))
const upgraded=fs.readFileSync(at('package.json'))
fs.appendFileSync(at('package.json'),'\n')
assert.throws(()=>run('--restore',folder),/File changed after upgrade/)
assert(fs.readFileSync(at(dest+'/lib/client.js')).equals(fs.readFileSync(path.join(root,'lib/client.js'))))
write(at('package.json'),upgraded)
run('--restore',folder)
origFiles()
console.log('OK dry run, stale pnpm mirror, hard links, integrity, idempotency, concurrent changes and byte-for-byte rollback')
