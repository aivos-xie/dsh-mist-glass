// localStorage gives an immediate first render. Chromium may batch its disk
// writes for a while after many switches. Keep the latest preferences in a
// second, transactional record alongside the imported media, never in a URL.
function mistReadPreferences(value,defaults){
 const prefs={...defaults,wallColours:{},savedAt:0}
 if(!value||!Number.isInteger(value.index)||value.index<0||value.index>8)return prefs
 prefs.index=value.index
 for(const [k,v] of Object.entries(defaults)){
  if(typeof v==='boolean'&&typeof value[k]==='boolean')prefs[k]=value[k]
 }
 for(const [k,min,max] of [['cardShadow',0,100],['cardClear',0,100],['cardBlur',0,40],['clarity',0,120],['blur',4,52],['fog',0,90],['saturation',100,240],['white',0,30],['edge',4,48],['refraction',0,32],['dispersion',0,2]])
  if(Number.isFinite(value[k])&&value[k]>=min&&value[k]<=max)prefs[k]=value[k]
 if([15,30,60].includes(value.sceneFps))prefs.sceneFps=value.sceneFps
 if(['normal','clear','bold'].includes(value.type))prefs.type=value.type
 if(typeof value.media==='string'&&/^(?:upload|[a-f0-9]{24})$/.test(value.media))prefs.media=value.media
 Object.assign(prefs,mistValidateColours(value,defaults))
 for(const [key,scope] of Object.entries(value.wallColours||{})){
  if(/^(?:paper-[0-8]|upload|[a-f0-9]{24})$/.test(key)&&scope&&typeof scope==='object')
   prefs.wallColours[key]=mistValidateColours(scope,defaults)
 }
 if(Number.isSafeInteger(value.savedAt)&&value.savedAt>0)prefs.savedAt=value.savedAt
 return prefs
}
function mistInitialPreferences(key,defaults){
 let record
 try{
  const raw=localStorage.getItem(key)
  if(raw)record=JSON.parse(raw)
  else if(JSON.parse(localStorage.getItem('dsh.mist.v1'))?.index===6)record={index:8,fog:32}
 }catch{}
 return mistReadPreferences(record,defaults)
}
function createMistPersistence({prefs,defaults,key,storage,render,status}){
 let changed=false,disposed=false,timer,queued,localSaved=true
 function cache(text){
  try{localStorage.setItem(key,text);return true}catch{return false}
 }
 const restored=storage('get',null,key).then(raw=>{
  if(disposed||changed||typeof raw!=='string')return
  const recent=mistReadPreferences(JSON.parse(raw),defaults)
  if(recent.savedAt<=prefs.savedAt)return
  Object.assign(prefs,recent)
  cache(JSON.stringify(prefs))
  render()
 }).catch(()=>{})
 function flush(){
  clearTimeout(timer)
  if(!queued)return
  const text=queued,failedLocal=!localSaved,at=prefs.savedAt
  queued=null
  storage('put',text,key).catch(()=>{
   if(!disposed&&failedLocal&&at===prefs.savedAt)status.textContent='本次更改无法保存'
  })
 }
 function save(batch){
  if(disposed)return
  changed=true
  prefs.savedAt=Math.max(Date.now(),prefs.savedAt+1)
  queued=JSON.stringify(prefs)
  localSaved=cache(queued)
  clearTimeout(timer)
  if(batch)timer=setTimeout(flush,140)
  else flush()
 }
 window.addEventListener('pagehide',flush)
 document.addEventListener('visibilitychange',flush)
 return {restored,save,flush,destroy(){
  disposed=true;flush()
  window.removeEventListener('pagehide',flush)
  document.removeEventListener('visibilitychange',flush)
 }}
}
