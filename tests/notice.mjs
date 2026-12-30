// Check the actual distributable and its offline engine, including notices.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {buildSceneEngine} from '../scene-engine.mjs'

const cwd=fileURLToPath(new URL('../',import.meta.url))
const data=rel=>read(new URL('../'+rel,import.meta.url))
const {name,version}=JSON.parse(data('pkg/package.json'))
const file=name+'-'+version+'.tgz'
const tar=(...a)=>execFileSync('tar',a,{cwd,windowsHide:true,maxBuffer:12*1024*1024})
const files=['cordis.patch.yml','host.js','lib/client.js','package.json']
assert.deepEqual(tar('-tf',file).toString().trim().split(/\r?\n/).sort(),files.map(s=>'package/'+s))
for(const f of files)assert(tar('-xOf',file,'package/'+f).equals(data('pkg/'+f)),f)
const client=data('pkg/lib/client.js').toString()
for(const rel of ['NOTICE-MIT.txt','vendor/webwallgl/LICENSE','vendor/webwallgl/NOTICE.txt','vendor/webwallgl/MPL-2.0.txt']){
 const fullText=data(rel).toString().trim()
 assert(fullText.length>500&&client.includes(fullText),rel)
}
assert(data('pkg/host.js').toString().includes(data('NOTICE-MIT.txt').toString().trim()))
const zip=client.match(/const mistSceneBundle="([a-zA-Z0-9+/=]+)";/)
assert(zip)
const engine=gunzipSync(Buffer.from(zip[1],'base64')).toString()
assert.equal(engine,buildSceneEngine(data('vendor/webwallgl/webwallgl.global.min.js')))
assert(client.includes("scriptTrust:scripts?'isolated':'off'"))
console.log('OK',file,'four files, full notices, bundled engine and reviewed isolated script adapters')
