// dsh-market 1.89.x offers npm updates for official @deepseek-ai/* bundles on
// the packaged Desktop host. The Desktop plugin manager owns that scope and
// refuses to remove it, so an "Update all" or a recovered queue entry always
// ends as "not-removable". Filter those host-managed packages before the
// market sees them and make the update endpoint a safe no-op for stale UIs.
function setupMarketCompatibility(root=globalThis){
  const desktop=!!root.dshDesktop||root.location?.protocol==='dsh-app:'
  if(!desktop||typeof root.fetch!=='function'||typeof root.Response!=='function'||typeof root.Headers!=='function')return()=>{}
  const managed=name=>typeof name==='string'&&name.startsWith('@deepseek-ai/')
  const jsonResponse=(body,status=200)=>new root.Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8'}})
  const cleanStatus=status=>{
    if(!status||typeof status!=='object'||Array.isArray(status))return status
    const flagged=status.updateAvailable===true||status.restoreRequired===true
      ||['eligibleVersion','compatibleVersion','hostUpdateBlocked','heldUpdate','newerPrerelease','sourceMigration'].some(key=>status[key]!==undefined)
    if(!flagged)return status
    const next={...status,updateAvailable:false,latest:null,restoreRequired:false}
    for(const key of ['eligibleVersion','compatibleVersion','hostUpdateBlocked','heldUpdate','newerPrerelease','sourceMigration'])delete next[key]
    return next
  }
  function cleanUpdates(data){
    if(!data||typeof data!=='object'||!data.updates||typeof data.updates!=='object'||Array.isArray(data.updates))return false
    let changed=false
    for(const name of Object.keys(data.updates)){
      if(!managed(name))continue
      const next=cleanStatus(data.updates[name])
      if(next!==data.updates[name]){data.updates[name]=next;changed=true}
    }
    return changed
  }
  function cleanMap(container,key){
    const value=container?.[key]
    if(!value||typeof value!=='object'||Array.isArray(value))return false
    let changed=false
    for(const name of Object.keys(value))if(managed(name)){delete value[name];changed=true}
    return changed
  }
  function cleanList(container,key){
    if(!Array.isArray(container?.[key]))return false
    const before=container[key].length
    container[key]=container[key].filter(name=>!managed(name))
    return container[key].length!==before
  }
  function cleanInstalled(data){
    if(!data||typeof data!=='object'||Array.isArray(data))return false
    let changed=false
    for(const key of ['installed','activation','descriptions','repoIdentities','repoHints','installTimes','notes','installedCompatibility','patchDisabled'])
      if(cleanMap(data,key))changed=true
    for(const key of ['present','disabled','bundles','unbundled','blocked','updateExempt'])
      if(cleanList(data,key))changed=true
    return changed
  }
  function cleanUpdateSummary(data){
    if(!data||typeof data!=='object'||!Array.isArray(data.packages))return false
    const before=data.packages.length
    data.packages=data.packages.filter(item=>!managed(item?.name))
    if(data.packages.length!==before){data.updatable=data.packages.length;return true}
    return false
  }
  function cleanSingleUpdate(data){
    if(!data||typeof data!=='object'||!data.package||!managed(data.package.name))return false
    if(data.package.updateAvailable===false&&data.package.latestVersion==null)return false
    data.package={...data.package,updateAvailable:false,latestVersion:null}
    return true
  }
  // A refresh can happen between two market clients. Clear a persisted update
  // task left by an older build before the market's queue drain reads it.
  try{
    const queueKey='dshm-queue-v1',raw=root.localStorage?.getItem(queueKey)
    if(raw){
      const list=JSON.parse(raw)
      if(Array.isArray(list)){
        const kept=list.filter(item=>!(item?.kind==='update'&&managed(item.name)))
        if(kept.length!==list.length){
          if(kept.length)root.localStorage.setItem(queueKey,JSON.stringify(kept))
          else root.localStorage.removeItem(queueKey)
        }
      }
    }
  }catch{}
  try{
    const raw=root.sessionStorage?.getItem('dshm-updating')
    if(raw&&managed(JSON.parse(raw)?.name))root.sessionStorage.removeItem('dshm-updating')
  }catch{}
  const routes=new Map([
    ['/dsh-market/updates',cleanUpdates],
    ['/dsh-market/update-notifications',cleanUpdates],
    ['/dsh-market/installed',cleanInstalled],
    ['/dsh-market/status',cleanInstalled],
    ['/dsh-market/api/v1/updates/summary',cleanUpdateSummary],
    ['/dsh-market/api/v1/updates',cleanSingleUpdate]
  ])
  function pathOf(input){
    try{return new URL(typeof input==='string'?input:input?.url||String(input),root.location?.href||'dsh-app://app/').pathname}
    catch{return ''}
  }
  function requestName(init){
    let body=init?.body
    if(typeof body!=='string')return ''
    try{const value=JSON.parse(body);return typeof value?.name==='string'?value.name:''}catch{return ''}
  }
  const previous=root.fetch
  const wrapped=async function(input,init){
    const raw=typeof input==='string'?input:input?.url||''
    if(raw&&!raw.includes('/dsh-market/'))return previous.apply(this,arguments)
    const path=pathOf(input)
    if(path==='/dsh-market/update'&&managed(requestName(init)))return jsonResponse({ok:true,skipped:'current',hostManaged:true})
    const response=await previous.apply(this,arguments)
    const clean=routes.get(path)
    if(!clean||!response?.ok)return response
    let data
    try{data=await response.clone().json()}catch{return response}
    let changed=false
    try{changed=!!clean(data)}catch{return response}
    if(!changed)return response
    const headers=new root.Headers(response.headers)
    headers.delete('content-length')
    if(!headers.has('content-type'))headers.set('content-type','application/json; charset=utf-8')
    return new root.Response(JSON.stringify(data),{status:response.status,statusText:response.statusText,headers})
  }
  root.fetch=wrapped
  return()=>{if(root.fetch===wrapped)root.fetch=previous}
}
