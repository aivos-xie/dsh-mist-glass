import {readFileSync as read,writeFileSync as write,copyFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {buildSceneEngine} from './scene-engine.mjs'
const src=f=>read('src/'+f,'utf8')
const model=JSON.parse(src('model.json'))
const families=[...model.families,...model.extraFamilies]
if(!model.families.some(f=>f.hue===null)||new Set(families.map(f=>f.id)).size!==families.length||
 families.some(f=>!/^[a-z]+$/.test(f.id)||/[<>&"]/.test(f.name)||![f.light,f.dark].every(x=>/^#[0-9a-f]{6}$/i.test(x)))||
 !(model.panel.clearPivot>0&&model.panel.clearPivot<1&&model.fallback.maxAlpha<=1&&model.contrast.readable>1))
 throw Error('Invalid Mist colour model')
const engine=gzipSync(buildSceneEngine(read('vendor/webwallgl/webwallgl.global.min.js')),{level:9}).toString('base64')
const pics=['sea','dune',0,2,3,4,1,5].map(i=>'data:image/webp;base64,'+read('wall/'+i+'.webp').toString('base64'))
const styles=['liquid-glass.css','theme.css','conversation.css','settings.css','effort.css','panel.css','library.css','clear.css','palette.css','motion.css','plugins.css','file-tabs.css'].map(src).join('\n')
const js=`/*! ${read("NOTICE-MIT.txt","utf8")} */
/*! ${read("vendor/webwallgl/NOTICE.txt","utf8")}
${read("vendor/webwallgl/LICENSE","utf8")}
${read("vendor/webwallgl/MPL-2.0.txt","utf8")} */
window.__ModuleLoader__.load({id:"dsh-mist-glass",factory(require){
const mistSceneBundle=${JSON.stringify(engine)};
const mistModel=${JSON.stringify(model)};
const css=${JSON.stringify(styles)},pics=${JSON.stringify(pics)};
const optics={document,CSS,SVGFEDisplacementMapElement:window.SVGFEDisplacementMapElement,navigator,matchMedia:window.matchMedia.bind(window),ResizeObserver,devicePixelRatio};
${src('liquid-glass.js').replace('})(globalThis);','})(optics);').replace('root.addEventListener','window.addEventListener').replaceAll('root.removeEventListener','window.removeEventListener')}
${['web-runtime.js','web-import.js','scene.js','market-compat.js','palette.js','preferences.js','rainbow.js','contrast.js','menubar.js','motion.js','effort.js','playback.js','library.js','client.js'].map(src).join('\n')}
return {name:'dsh-mist-glass',inject:['theme'],apply(ctx){ctx.effect(()=>start(ctx),'Mist glass')}}}});`
write('lib/client.js',js)
write('host.js', '/*! '+read('NOTICE-MIT.txt','utf8')+' */\n'+src('web-runtime.js')+'\n'+src('host.js'))

// Stage only the four plugin files for npm pack.
mkdirSync('checks/package/lib',{recursive:true})
for(const file of ['package.json','host.js','lib/client.js','cordis.patch.yml'])
 copyFileSync(file,'checks/package/'+file)
