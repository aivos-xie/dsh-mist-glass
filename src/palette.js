// The build embeds src/model.json once in the theme factory. Keep sampling,
// colour search and the renderer on the same settings, including offline.
const mistFamilies=[...mistModel.families,...mistModel.extraFamilies]
const mistRoles=['primary','secondary','tertiary','caption','dimmed','link']
const mistLinear=Array.from({length:256},(_,i)=>{
 const x=i/255
 return x<=.04045?x/12.92:((x+.055)/1.055)**2.4
})
const mistLuma=(r,g,b)=>.2126*mistLinear[r]+.7152*mistLinear[g]+.0722*mistLinear[b]
// Keys contain only the built-in index, a replaceable import slot, or the
// catalogue's stable ID. Preferences never need a project path or file name.
const mistColourKeys=['family','ink','darkTone','lightTone','mode','precision','coverage','point']
function mistColourKey(prefs){
 return prefs.media||'paper-'+prefs.index
}
function mistColourPrefs(prefs){
 const key=mistColourKey(prefs)
 return Object.hasOwn(prefs.wallColours,key)?{...prefs,...prefs.wallColours[key]}:prefs
}
function mistValidateColours(value,defaults){
 const family=value?.family
 const point=value?.point
 const tone=k=>typeof value?.[k]==='string'&&/^#[\da-f]{6}$/i.test(value[k])?value[k]:defaults[k]
 return {
  precision:[0,1,2].includes(value?.precision)?value.precision:defaults.precision,
  coverage:Number.isInteger(value?.coverage)&&value.coverage>=0&&value.coverage<=100?value.coverage:defaults.coverage,
  point:Array.isArray(point)&&point.length===2&&point.every(v=>Number.isInteger(v)&&v>=0&&v<=100)?point.slice():null,
  mode:value?.mode==='colorful'?'colorful':'standard',
  family:family==='custom'||mistFamilies.some(f=>f.id===family)?family:'auto',
  ink:['auto','dark','light'].includes(value?.ink)?value.ink:'auto',
  darkTone:tone('darkTone'),lightTone:tone('lightTone')
 }
}
function mistPaletteMarkup(){
 const swatches=[{id:'auto',name:'随壁纸',mode:'standard'},{id:'colorful',name:'彩色字体',mode:'colorful'},...mistFamilies].map(f=>
  '<button type="button" data-family="'+f.id+'" '+(f.mode?'data-colour-mode="'+f.mode+'" ':'')+'aria-pressed="false"><i aria-hidden="true"'+
  (f.dark?' style="--pair-dark:'+f.dark+';--pair-light:'+f.light+'"':'')+'></i>'+f.name+'</button>')
 return '<div class="mg-palette-title">文字配色<span id="mg-colour" aria-live="polite"></span>'+
  '<button type="button" id="mg-scope" aria-pressed="false" aria-label="仅为这张壁纸单独保存文字配色">'+
  '<svg aria-hidden="true" width="13" height="15" viewBox="0 0 16 18" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none">'+
  '<path d="M3 16V3q0-1 1-1h8q1 0 1 1v13l-5-3.5z"/></svg>仅此壁纸</button></div>'+
  '<div class="mg-families" role="group" aria-label="文字配色" aria-describedby="mg-mode-note">'+swatches.join('')+
  '<div class="mg-custom"><button type="button" data-family="custom" aria-pressed="false"><i aria-hidden="true"></i>自定义</button>'+
  '<label title="自定义深色字"><input type="color" id="darkTone" aria-label="自定义深色字">深</label>'+
  '<label title="自定义浅色字"><input type="color" id="lightTone" aria-label="自定义浅色字">浅</label></div></div>'
}
const mistDistance=(a,b)=>Math.abs((a-b+540)%360-180)
const mistRGB=h=>[1,3,5].map(k=>parseInt(h.slice(k,k+2),16))
const mistHex=c=>'#'+c.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('')
function mistNearest(families,hue){
 return families.filter(f=>f.hue!==null).reduce((a,b)=>
  mistDistance(a.hue,hue)<=mistDistance(b.hue,hue)?a:b)
}
function mistWallpaper(data,luma){
 const model=mistModel
 const {analysis:p,contrast,split,families}=model
 const {offset,pivot,readable}=contrast
 const bins=new Float64Array(p.hueBins),levels=new Float64Array(p.levels)
 const cos=new Float64Array(bins.length),sin=new Float64Array(bins.length)
 const last=p.levels-1, samples=new Float64Array(data.length/4)
 const separation=readable*split.other
 const darkMax=(1+offset)/separation-offset,lightMin=offset*separation-offset
 let n=0,energy=0,count=0,darkEdge=0,lightEdge=1,between=0
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<p.alphaMin)continue
  const a=data[i+3]/255
  const r=data[i],g=data[i+1],b=data[i+2],top=Math.max(r,g,b)
  const delta=top-Math.min(r,g,b)
  const y=luma(r,g,b)
  samples[n++]=y
  count+=a;levels[Math.round(y*last)]+=a
  if(y<=darkMax)darkEdge=Math.max(darkEdge,y)
  else if(y>=lightMin)lightEdge=Math.min(lightEdge,y)
  else between+=a
  if(delta<p.minChroma||top<p.minValue)continue
  const h=top===r?(g-b)/delta:top===g?2+(b-r)/delta:4+(r-g)/delta
  const w=delta*a*Math.min(1,top/p.fullVote)
  const index=Math.round(h*(bins.length/6)+bins.length)%bins.length
  bins[index]+=w;energy+=w
  // Keep sub-bin angles without changing the legacy histogram or its ties.
  const angle=h*Math.PI/3
  cos[index]+=w*Math.cos(angle)
  sin[index]+=w*Math.sin(angle)
 }
 function percentile(q){
  let mass=0
  for(let k=0;k<levels.length;k++)if((mass+=levels[k])>=count*q)return k/last
  return 1
 }
 const chromatic=energy>count*p.energy
 let hue=p.fallbackHue,hueExact=hue
 if(chromatic){
  let peak=0,winner=0
  const mass=(values,i)=>{
   const bin=j=>values[(j+bins.length)%bins.length]
   return bin(i)+p.near*(bin(i-1)+bin(i+1))+p.far*(bin(i-2)+bin(i+2))
  }
  for(let i=0;i<bins.length;i++){
   const weight=mass(bins,i)
   if(weight>peak){peak=weight;winner=i}
  }
  hue=winner*360/bins.length
  const x=mass(cos,winner),y=mass(sin,winner)
  hueExact=x||y?(Math.atan2(y,x)*180/Math.PI+360)%360:hue
 }
 // New families are explicitly selectable. Keep automatic legacy IDs stable.
 const family=chromatic?mistNearest(families,hue):families.find(f=>f.hue===null)
 const log=y=>Math.log((y+offset)/p.crossover)
 let score=0
 for(let k=0;k<levels.length;k++)score+=levels[k]*log(k/last)
 const center=percentile(p.center)
 const ink=p.meanWeight*score/Math.max(1,count)+(1-p.meanWeight)*log(center)>0?'dark':'light'
 const profile={family,hue,hueExact,ink,center,low:percentile(p.low),high:percentile(p.high)}
 const gap=(lightEdge+offset)/(darkEdge+offset)
 // In the unmasked preset a mid-tone only works when both extremes can
 // reach the threshold simultaneously, even at the inner band edges.
 const seam=between<=count*split.transition&&gap>=Math.max(split.guardGap,readable*readable)
 // Only the optional continuous-hue solver needs the sorted distribution.
 // The DOM keeps the original unsorted pixels for its spatial mask.
 if(n){
  profile.samples=samples.subarray(0,n)
  if(profile.low<pivot&&profile.high>pivot&&seam)profile.bands={darkEdge,lightEdge,gap}
 }
 return profile
}
function mistTextColours(profile,prefs,enhanced,luma){
 const base=mistClassic(profile,prefs,enhanced,luma,mistModel)
 if(prefs.mode!=='colorful'||enhanced||prefs.family!=='auto'||!profile.samples)return base
 const support=mistGlassSupport(prefs,mistModel)
 if(support<1&&!profile.sorted){profile.samples.sort();profile.sorted=true}
 return mistColorful(profile,base,luma,mistModel,support)
}
function mistGlassSupport(prefs,model){
 const density=Math.min(1,(1-prefs.clarity/100)/(1-model.panel.clearPivot))
 return density*Math.min(1,(prefs.coverage??95)/95)
}
function mistClassic(profile,prefs,enhanced,luma,model){
 const {contrast:c,roles:r,split}=model
 const {tail,limit,pivot,readable,offset}=c
 const family=prefs.family==='custom'?{id:'custom',name:'自定义',dark:prefs.darkTone,light:prefs.lightTone}
  :mistFamilies.find(f=>f.id===prefs.family)||profile.family
 const ink=prefs.ink==='auto'?profile.ink:prefs.ink
 const pale=ink==='light'
 const mix=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f)
 const shade=mistRGB(family[ink]),{pole,fade}=r[ink]
 const link=mix(shade,r[ink].link,r.linkMix)
 const mixed=pale?profile.high>c.mixedLight:profile.low<c.mixedDark
 const lum=c=>luma(...c.map(Math.round))
 const locked=!enhanced&&prefs.family!=='auto'&&prefs.ink!=='auto'
 function palette(role,linkColour){
  // A fully pinned tone also owns its spelling, including hex letter case.
  return {family,ink,primary:locked?family[ink]:role(0),secondary:role(r.secondary),tertiary:role(r.tertiary),
   caption:role(r.caption),dimmed:role(r.dimmed),link:linkColour,mixed}
 }
 const bands=!enhanced&&prefs.clarity===100&&prefs.family==='auto'&&prefs.ink==='auto'&&profile.bands
 if(bands){
  // Between the bands the two edge contrasts multiply to gap. Equalise
  // them in log space, keeping at least AA on the selected ink's side.
  const {darkEdge,lightEdge,gap}=bands
  const best=Math.max(readable,Math.sqrt(gap))
  const opposite=r[pale?'dark':'light'].pole
  function balance(tint,f=0){
   const goal=best+(readable-best)*f/r.dimmed
   let lo=0,hi=1
   for(let i=0;i<split.steps;i++){
    const mid=(lo+hi)/2
    const y=lum(mix(tint,opposite,mid))
    const ratio=pale?(y+offset)/(darkEdge+offset):(lightEdge+offset)/(y+offset)
    if(ratio>=goal)lo=mid
    else hi=mid
   }
   return mistHex(mix(tint,opposite,lo))
  }
  const role=f=>balance(mix(shade,fade,f*split.fadeGain),f)
  return palette(role,balance(link))
 }
 // Include some of the brighter/darker part of the wallpaper when choosing
 // the colour of the whole page. A tiny isolated highlight cannot flip it.
 const extreme=pale?profile.high:profile.low
 // If the tail is beyond the ink, a stronger correction can move the
 // foreground towards that tail rather than away from it.
 const reversed=pale?extreme>lum(shade):extreme<lum(shade)
 const weight=reversed?c.fallbackTail:tail
 const density=enhanced?1:1-prefs.clarity/100
 const field=profile.center*(1-weight)+extreme*weight
 const anchor=pale?Math.max(c.lightFloor*density,Math.min(pivot,field)):Math.min(1-c.darkReduction*density,Math.max(pivot,field))
 // Solve one lightness correction for the full family. Per-role searches
 // can invert the hierarchy when secondary text is pushed past primary.
 const muted=mix(shade,fade,r.dimmed)
 // The desktop standard preset keeps the stronger 3.7 endpoints. Allow the
 // kit's softer reference colours only when the pane can supply contrast.
 const colorful=prefs.mode==='colorful'&&!enhanced&&prefs.family==='auto'
 const support=colorful?mistGlassSupport(prefs,model):0
 const colorCap=(pale||reversed)&&profile.high-profile.low>c.wide?c.wideLimit:c.colorfulLimit
 const cap=enhanced?1:limit+(colorCap-limit)*support
 const standard=mixed?c.mixedTarget:c.standardTarget
 const target=standard+(c.target-standard)*support
 function correction(tint){
  if(locked)return 0
  const ratio=t=>pale?(lum(t)+offset)/(anchor+offset):(anchor+offset)/(lum(t)+offset)
  if(ratio(tint)>=target)return 0
  if(ratio(mix(tint,pole,cap))<target)return cap
  let lo=0,hi=cap
  for(let i=0;i<c.steps;i++){
   const mid=(lo+hi)/2
   if(ratio(mix(tint,pole,mid))>=target)hi=mid
   else lo=mid
  }
  return hi
 }
 const floor=enhanced?c.enhancedMin:locked?0:(mixed?c.mixedMinimum:c.minimum)*(1-support)
 const amount=Math.max(floor,correction(muted))
 const role=f=>mistHex(mix(mix(shade,fade,enhanced?0:f),pole,amount))
 return palette(role,mistHex(mix(link,pole,Math.max(amount,correction(link)))))
}

function mistFirst(samples,test){
 let lo=0,hi=samples.length
 while(lo<hi){
  const mid=Math.floor((lo+hi)/2)
  if(test(samples[mid]))hi=mid
  else lo=mid+1
 }
 return lo
}
// Both ends at exactly the threshold pass. Use audit's order of operations
// so a rounded quotient on a boundary agrees with the reference.
function mistFailures(samples,ink,{offset,readable}){
 const first=mistFirst(samples,y=>(ink+offset)/(y+offset)<readable)
 const end=mistFirst(samples,y=>(y+offset)/(ink+offset)>=readable)
 return {first,end,coverage:(samples.length-(end-first))/samples.length}
}
// HSL geometry in degrees. Sampling and contrast remain in linear luminance.
function mistHSL(hex){
 const [r,g,b]=mistRGB(hex).map(v=>v/255)
 const top=Math.max(r,g,b),bottom=Math.min(r,g,b)
 const delta=top-bottom,light=(top+bottom)/2
 if(!delta)return {hue:null,saturation:0}
 const sector=top===r?(g-b)/delta:top===g?2+(b-r)/delta:4+(r-g)/delta
 return {hue:(sector*60+360)%360,saturation:delta/(1-Math.abs(2*light-1))}
}
function mistTint(hue,saturation,light,limit=.5){
 const a=saturation*Math.min(light,1-light,limit)
 function channel(n){
  const k=(n+hue/30)%12
  return Math.round(255*(light-a*Math.max(-1,Math.min(k-3,9-k,1))))
 }
 return [channel(0),channel(8),channel(4)]
}
const mistAngle=hue=>(hue%360+360)%360
const mistHueOrigin=(profile,colorful)=>colorful.continuousHue?profile.hueExact??profile.hue:profile.hue
function mistEchoScore(profile,colours,model=mistModel){
 const {harmonies,saturation,weights,roleHueOffsets}=model.colorful
 const origin=mistHueOrigin(profile,model.colorful)
 const roles=Object.keys(saturation)
 let hue=0,fit=0,gradient=0,previous
 for(const [index,role] of roles.entries()){
  const tone=mistHSL(colours[role])
  const targetHue=origin+roleHueOffsets[index]
  if(tone.hue!==null)hue+=Math.max(...harmonies.map(([offset,weight])=>
   weight*(1-mistDistance(tone.hue,mistAngle(targetHue+offset))/180)))
  fit+=1-Math.abs(tone.saturation-saturation[role])
  if(previous){
   const target=saturation[role]-saturation[previous.role]
   const actual=tone.saturation-previous.value
   gradient+=target?Math.min(1,Math.max(0,actual/target)):0
  }
  previous={role,value:tone.saturation}
 }
 const {hue:h,saturation:s,gradient:g}=weights
 return (h*hue/roles.length+s*fit/roles.length+g*gradient/(roles.length-1))/(h+s+g)
}
// For sorted backgrounds, at most k failures means i dark passes and
// n-k-i light passes for some i. Intersect their luminance inequalities.
// This avoids sorting a full contrast array for every HSL trial.
function mistWindows(samples,k,ratio,offset){
 const ranges=[]
 for(let i=0;i<=samples.length-k;i++){
  const lo=i?(samples[i-1]+offset)*ratio-offset:0
  const hi=i+k<samples.length?(samples[i+k]+offset)/ratio-offset:1
  if(lo>hi)continue
  const last=ranges.at(-1)
  if(last&&last.hi>=lo)last.hi=hi
  else ranges.push({lo,hi})
 }
 return ranges
}
function mistTailRatio(samples,original,tail,offset){
 // The ratios on either side of the ink are already ordered. Merge only
 // through the audit quantile, keeping the original floating-point ratios.
 let right=mistFirst(samples,v=>v>=original),left=right-1,scoreAtTail
 for(let i=0;i<=tail;i++){
  const dark=left>=0?(original+offset)/(samples[left]+offset):Infinity
  const light=right<samples.length?(samples[right]+offset)/(original+offset):Infinity
  if(dark<light){scoreAtTail=dark;left--}
  else{scoreAtTail=light;right++}
 }
 return scoreAtTail
}
function mistColorful(profile,base,luma,model,support){
 const {samples}=profile
 const {offset,readable,quantile}=model.contrast
 const {harmonies,continuousHue,roleHueOffsets,saturation}=model.colorful
 const {adjustments,lightnessSteps,lightnessPhases,hueTolerance}=model.colorful
 const origin=mistHueOrigin(profile,model.colorful)
 const families=mistFamilies
 const candidates=new Set(harmonies.map(([shift])=>{
  const hue=mistAngle(origin+shift)
  return continuousHue?hue:mistNearest(families,hue).hue
 }))
 const tail=Math.floor(quantile*(samples.length-1))
 // Close to white or black, even 100% HSL saturation can look neutral.
 // On protected glass let each role move toward a visible tint. The
 // renderer computes the actual mask from the weakest resulting colour.
 // Fade this adjustment out as the user takes away contrast protection.
 const pale=base.ink==='light'
 const targets=pale?
  {primary:.773,secondary:.762,caption:.754,tertiary:.746,dimmed:.738,link:.74}:
  {primary:.027,secondary:.03,caption:.032,tertiary:.034,dimmed:.036,link:.035}
 // Gently turn pale violets toward rose, blues toward cyan and warm
 // colours toward gold. Keep dark blues rich by leaning toward indigo.
 const near=hue=>Math.max(0,1-mistDistance(origin,hue)/50)
 const bias=pale?26*near(297)-25*near(221)+14*near(32):12*Math.sin((origin-100)*Math.PI/180)
 const roles=Object.keys(saturation).map((role,i)=>{
  const raw=luma(...mistRGB(base[role]))
  const aim=raw+(targets[role]-raw)*support
  const rotation=roleHueOffsets[i]
  const accent=role==='link'?(pale&&bias<0?-18:18):rotation
  const shift=rotation+(bias+accent-rotation)*support
  if(support===1)return {role,aim,shift}
  const {first,end}=mistFailures(samples,aim,model.contrast)
  return {role,aim,shift,misses:end-first,p10:mistTailRatio(samples,aim,tail,offset)}
 })
 // Coverage uses integer failure counts. A second window limits failures
 // below each default role's actual p10 to the audit quantile index.
 const coverageWindows=new Map()
 function limits({misses,p10},strict){
  if(support===1){
   const safe=pale?[{lo:.73,hi:.785}]:[{lo:.025,hi:.038}]
   return {safe,body:safe}
  }
  const budget=strict?Math.min(tail,roles[0].misses,misses):misses
  if(!coverageWindows.has(budget))coverageWindows.set(budget,mistWindows(samples,budget,readable,offset))
  const safe=coverageWindows.get(budget)
  if(!safe.length)return null
  const body=strict&&p10<=readable?safe:mistWindows(samples,tail,p10,offset)
  return body.length?{safe,body,budget,p10}:null
 }
 function inside(ranges,value){
  const i=mistFirst(ranges,w=>w.hi>=value)
  return i<ranges.length&&ranges[i].lo<=value
 }
 // Keep the original role luminance where possible. Search the nearest
 // allowed value on this role's HSL ramp, testing rounded RGB bytes.
 function tone({role,aim,shift},hue,{safe,body,budget,p10},used){
  const target=mistAngle(hue+shift)
  const min=Math.max(safe[0].lo,body[0].lo)
  const max=Math.min(safe.at(-1).hi,body.at(-1).hi)
  if(min>max)return null
  for(const phase of lightnessPhases)for(const delta of adjustments){
   const s=saturation[role]+(1-saturation[role])*.5*support+delta
   if(s<=0||s>1)continue
   // Each RGB channel on a fixed HSL ramp is nondecreasing, including
   // after byte rounding. Start at the target, then walk out on both
   // sides. Preserve the lower-lightness tie break of the full scan.
   // Bound chroma on vivid yellows and cyans without changing the
   // luminance target or introducing discontinuities in the ramp.
   const tint=i=>mistTint(target,s,i/lightnessSteps,.5-.26*support)
   let lo=0,hi=Math.floor(lightnessSteps-phase)+1
   while(lo<hi){
    const mid=(lo+hi)>>>1
    if(luma(...tint(mid+phase))<aim)lo=mid+1
    else hi=mid
   }
   let best=null,distance=Infinity
   for(const step of [-1,1]){
    for(let i=lo+phase+(step<0?-1:0);i>=phase&&i<=lightnessSteps;i+=step){
     const rgb=tint(i)
     const value=luma(...rgb),error=Math.abs(value-aim)
     if(error>=distance||(step<0?value<min:value>max))break
     if(!inside(safe,value)||!inside(body,value))continue
     const hex=mistHex(rgb),h=mistHSL(hex).hue
     if(h===null||mistDistance(h,target)>hueTolerance||used.has(hex))continue
     distance=error;best=hex
     break
    }
   }
   if(best){
    if(support===1)return best
    // At a window endpoint, guard against an ulp lost in the inverse
    // inequality. Recheck only the selected RGB using audit's division.
    const value=luma(...mistRGB(best))
    const pass=mistFailures(samples,value,model.contrast)
    const tailPass=mistFailures(samples,value,{offset,readable:p10})
    if(pass.end-pass.first<=budget&&tailPass.end-tailPass.first<=tail)return best
   }
  }
  return null
 }
 // Unprotected backgrounds also need the raw wallpaper coverage and
 // tenth-percentile checks. Keep the original search at full clarity.
 for(const strict of support===1?[false]:[true,false]){
  const windows=roles.map(role=>limits(role,strict))
  if(windows.includes(null))continue
  let best=null,score=-Infinity
  for(const hue of candidates){
   const colours={...base},used=new Set()
   for(const [i,entry] of roles.entries()){
    const hex=tone(entry,hue,windows[i],used)
    if(!hex)break
    used.add(hex);colours[entry.role]=hex
   }
   if(used.size!==roles.length)continue
   const echo=mistEchoScore(profile,colours,model)-support*mistDistance(origin,hue)/180
   if(echo>score){score=echo;best=colours}
  }
  if(best){
   best.family=mistNearest(families,mistHSL(best.primary).hue)
   return best
  }
 }
 return base
}
