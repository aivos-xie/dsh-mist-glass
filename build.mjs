import {readFileSync as read,writeFileSync as write} from 'node:fs'
const src=f=>read('src/'+f,'utf8')
const pics=['sea','dune',0,2,3,4,1,5].map(i=>'data:image/webp;base64,'+read('wall/'+i+'.webp').toString('base64'))
const styles=['liquid-glass.css','theme.css','conversation.css','settings.css','effort.css','panel.css','library.css','clear.css','letter-ink.css','motion.css'].map(src).join('\n')
const js=`/*! ${read("NOTICE-MIT.txt","utf8")} */
window.__ModuleLoader__.load({id:"dsh-mist-glass",factory(require){
const css=${JSON.stringify(styles)},pics=${JSON.stringify(pics)};
const optics={document,CSS,SVGFEDisplacementMapElement:window.SVGFEDisplacementMapElement,navigator,matchMedia:window.matchMedia.bind(window),ResizeObserver,devicePixelRatio};
${src('liquid-glass.js').replace('})(globalThis);','})(optics);').replace('root.addEventListener','window.addEventListener').replaceAll('root.removeEventListener','window.removeEventListener')}
${['web-runtime.js','letter-ink.js','contrast.js','menubar.js','motion.js','effort.js','library.js','client.js'].map(src).join('\n')}
return {name:'dsh-mist-glass',inject:['theme'],apply(ctx){ctx.effect(()=>start(ctx),'Mist glass')}}}});`
write('pkg/lib/client.js',js)



write('pkg/host.js', '/*! '+read('NOTICE-MIT.txt','utf8')+' */\n'+src('web-runtime.js')+'\n'+src('host.js'))
