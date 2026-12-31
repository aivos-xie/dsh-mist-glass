/* LiquidGlass — native DOM backdrop, optional SVG edge refraction. No dependencies.
 * Load liquid-glass.css first. Keep controls inside the element, outside any filter.
 */
(function(root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const defaults = Object.freeze({
    blur:28, saturation:170, white:10, rim:true,
    edge:22, refraction:15, dispersion:0.85
  });
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const num = (v,def,a,b) => Number.isFinite(+v) ? clamp(+v,a,b) : def;
  function resolve(input={}) {
    const s = {...defaults,...input};
    return {
      blur:num(s.blur,28,0,80), saturation:num(s.saturation,170,0,350),
      white:num(s.white,10,0,100), rim:!!s.rim,
      edge:num(s.edge,22,1,100), refraction:num(s.refraction,15,0,100),
      dispersion:num(s.dispersion,0.85,0,4)
    };
  }
  function svg(tag, attrs, parent) {
    const node = document.createElementNS(NS,tag);
    for(const [key,val] of Object.entries(attrs)) node.setAttribute(key,String(val));
    if(parent) parent.append(node);
    return node;
  }

  // R,G are the signed vector, centered at 128. Alpha is kept opaque to avoid
  // premultiplication shrinking the displacement. Blue mixes in the sharper rim.
  function makeMaps(w,h,r,band) {
    const scale = Math.min(1,1280/Math.max(w,h),Math.sqrt(520000/(w*h)));
    const cols = Math.max(1,Math.round(w*scale)), rows = Math.max(1,Math.round(h*scale));
    const canvas = document.createElement('canvas');
    canvas.width = cols; canvas.height = rows;
    // This field is written on the CPU, encoded once, and never presented.
    // Avoid a GPU upload and a synchronous readback for each edge change.
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const vector = ctx.createImageData(cols,rows);
    const v = vector.data;
    const pixels = new Uint32Array(v.buffer,v.byteOffset,v.byteLength/4);
    // Between the rounded corners every pixel in a scanline has the
    // same vertical displacement and no horizontal displacement. Copy
    // the first interior pixel verbatim, also for scaled or odd widths.
    const margin = Math.max(1,Math.ceil(Math.max(r,band)*cols/w));
    const repeat = cols-2*margin-1;
    const wx = w/2, hy = h/2;
    for (let j=0,k=0; j<rows; j++) {
      const y = (j+.5)*h/rows - hy, qy = Math.abs(y) - hy + r;
      for (let i=0; i<cols; i++,k+=4) {
        if (repeat>0 && i===margin+1) {
          const first=k/4;
          pixels.fill(pixels[first-1],first,first+repeat);
          i+=repeat; k+=4*repeat;
        }
        const x = (i+.5)*w/cols - wx, qx = Math.abs(x) - wx + r;
        const ax = Math.max(0,qx), ay = Math.max(0,qy);
        const len = Math.sqrt(ax*ax+ay*ay);
        const d = r - len - Math.min(0,Math.max(qx,qy));
        v[k] = v[k+1] = 128; v[k+3]=255;
        if (d >= band) continue;
        const nx = Math.sign(x) * (len > 1e-5 ? ax/len : +(qx>=qy));
        const ny = Math.sign(y) * (len > 1e-5 ? ay/len : +(qy>qx));
        const t = clamp(1-d/band,0,1);
        // A rounded shoulder with a rapid change of slope near the tangent.
        const displacement = t*t*(0.32+0.68*t);
        v[k]   = 128 - 127*nx*displacement;
        v[k+1] = 128 - 127*ny*displacement;
        v[k+2] = 255 * (t*t*(3-2*t)) * 0.82;
      }
    }
    ctx.putImageData(vector,0,0);
    return canvas.toDataURL('image/png');
  }

  // Reuse exact geometry when menus remount or the composer returns to a
  // previous line count. Only encoded, generated fields enter this small LRU.
  const fields=new Map();
  let fieldChars=0;
  function fieldFor(size,w,h,r,band) {
    const cached=fields.get(size);
    if (cached) {
      fields.delete(size);
      fields.set(size,cached);
      return cached;
    }
    const field=makeMaps(w,h,r,band);
    // Many small fields are cheap to retain when scrubbing the edge
    // slider back and forth. Bound large fields by their encoded size.
    const budget=2*1024*1024;
    if (field.length>budget) return field;
    while (fields.size>=160 || fieldChars+field.length>budget) {
      const oldest=fields.keys().next().value;
      fieldChars-=fields.get(oldest).length;
      fields.delete(oldest);
    }
    fields.set(size,field);
    fieldChars+=field.length;
    return field;
  }
  const graphs=new WeakMap();
  function setAttr(node,name,value) {
    const text=String(value);
    if (node.getAttribute(name)!==text) node.setAttribute(name,text);
  }
  // Refract the raw pixels under the rim. The interior keeps the requested
  // Gaussian blur. Compose the two BEFORE the CSS saturation / white / light.
  function setFilter(filter,maps,w,h,s,depth) {
    const spread = Math.min(depth*.25,s.dispersion);
    const split=spread>=.01;
    const graph=graphs.get(filter);
    // Only crossing the single-ray / RGB boundary changes the primitive tree.
    if (graph && graph.split===split) {
      const {image,frost,clear,rays}=graph;
      for (const node of [filter,image]) {
        setAttr(node,'width',w);
        setAttr(node,'height',h);
      }
      if (graph.maps!==maps) {
        image.setAttribute('href',maps);
        graph.maps=maps;
      }
      setAttr(frost,'stdDeviation',s.blur);
      setAttr(clear,'stdDeviation',Math.min(s.blur,1.05));
      rays.forEach((ray,i)=>setAttr(ray,'scale',2*(split?depth+(i-1)*spread:depth)));
      return image;
    }
    filter.replaceChildren();
    const primitive = (name,attrs) => svg(name,attrs,filter);
    const bounds = {x:0,y:0,width:w,height:h};
    for(const [k,v] of Object.entries(bounds)) filter.setAttribute(k,v);
    const frost=primitive('feGaussianBlur',{in:'SourceGraphic',stdDeviation:s.blur,edgeMode:'duplicate',result:'frost'});
    const image=primitive('feImage',{...bounds,href:maps,preserveAspectRatio:'none',result:'field'});
    const clear=primitive('feGaussianBlur',{in:'SourceGraphic',stdDeviation:Math.min(s.blur,1.05),edgeMode:'duplicate',result:'clear'});
    const rays=[];
    function sample(amount,result) {
      rays.push(primitive('feDisplacementMap',{
        in:'clear',in2:'field',scale:amount*2,
        xChannelSelector:'R',yChannelSelector:'G',result
      }));
    }
    if (!split) sample(depth,'refracted');
    else {
      // Screen only the colour components. On translucent backdrops,
      // compositing three partially opaque rays stacks their alpha and
      // produces a dark fringe. Apply the central ray's alpha just once.
      for (let i=0;i<3;i++) {
        sample(depth+(i-1)*spread,'ray'+i);
        const matrix = Array(20).fill(0);
        matrix[6*i]=1; matrix[19]=1;
        primitive('feColorMatrix',{in:'ray'+i,type:'matrix',values:matrix.join(' '),result:'ch'+i});
      }
      for(let i=1;i<=2;i++) primitive('feBlend',{
        in:i===1?'ch0':'rg',in2:'ch'+i,mode:'screen',result:i===1?'rg':'rgb'
      });
      primitive('feComposite',{in:'rgb',in2:'ray1',operator:'in',result:'refracted'});
    }
    primitive('feColorMatrix',{in:'field',type:'matrix',result:'rim',
      values:'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0'});
    primitive('feComposite',{in:'refracted',in2:'rim',operator:'in',result:'bevel'});
    primitive('feComposite',{in:'bevel',in2:'frost',operator:'over'});
    graphs.set(filter,{split,maps,image,frost,clear,rays});
    return image;
  }


  // One signed distance field for the body and the drops. The same field controls
  // the mask, projected normals, specular edge and shadow. No overlapping borders.
  // Coordinates are local to the panel's upper-left. Only active during a morph.
  function motionLayer(el,w,h,r,band,id,settings,useFilter,mode) {
    // Only filter the rectangle swept by this particular gesture. Leave extra
    // room for the shadow, but keep it out of the expensive backdrop capture.
    const size=Math.min(w,h*3.4);
    const inset=mode==='split'?0:Math.ceil(mode==='intro'?size*.11+3:w*.22+8);
    const rise=Math.ceil(mode==='split'?size*.21+3:mode==='intro'?size*.30+3:w*.36+10);
    const shadow=28, padX=inset+shadow, padTop=rise+shadow;
    const width=w+inset*2, height=h+rise;
    const totalW=width+2*shadow, totalH=height+2*shadow;
    const maxPixels=260000;
    const scale=Math.min(Math.min(root.devicePixelRatio||1,1.5),Math.sqrt(maxPixels/(totalW*totalH)));
    const cols=Math.max(1,Math.round(width*scale)), rows=Math.max(1,Math.round(height*scale));
    const dx=width/cols,dy=height/rows;
    const sx=Math.ceil(shadow/dx), sy=Math.ceil(shadow/dy);
    const wrap=document.createElement('span');
    wrap.setAttribute('aria-hidden','true');
    wrap.className='lg-motion';
    wrap.style.cssText='left:' + -inset+'px;top:' + -rise+'px;width:'+width+'px;height:'+height+'px';
    const layer=document.createElement('span');
    layer.className='lg-material';
    wrap.append(layer);
    const canvas = (parent,sw=cols,sh=rows) => {
      const c=document.createElement('canvas');
      c.width=sw; c.height=sh;
      if(parent) parent.append(c);
      const ctx=c.getContext('2d',{willReadFrequently:true});
      const image=ctx.createImageData(sw,sh);
      return {c,ctx,image,data:image.data};
    };
    const mask=canvas(), vector=useFilter?canvas():null, gloss=canvas(wrap,cols+2*sx,rows+2*sy);
    gloss.c.style.cssText='left:'+(-sx*dx)+'px;top:'+(-sy*dy)+'px;width:'+((cols+2*sx)*dx)+'px;height:'+((rows+2*sy)*dy)+'px';
    const url = (channel) => {
      channel.ctx.putImageData(channel.image,0,0);
      return channel.c.toDataURL('image/png');
    };
    el.prepend(wrap);
    if(getComputedStyle(el).position==='static') el.setAttribute('data-lg-position','');
    el.setAttribute('data-lg-moving','');
    let mapNode,filter;
    if(useFilter) {
      const defs = svg('svg',{width:0,height:0,'aria-hidden':'true'},wrap);
      const fid=id+'-live';
      filter=svg('filter',{id:fid,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',
        'color-interpolation-filters':'sRGB'},svg('defs',{},defs));
      layer.style.setProperty('--lg-live-filter','url("#'+fid+'")');
    }
    const gw=gloss.c.width,gh=gloss.c.height;
    const body=new Float32Array(gw*gh*3);
    const W=w/2,H=h/2;
    for(let j=0,m=0;j<gh;j++) {
      const y=(j-sy+.5)*dy-rise-H,qy=Math.abs(y)-H+r;
      for(let i=0;i<gw;i++) {
        const x=(i-sx+.5)*dx-inset-W,qx=Math.abs(x)-W+r;
        const ax=Math.max(qx,0), ay=Math.max(qy,0), l=Math.sqrt(ax*ax+ay*ay);
        body[m++]=r-l-Math.min(0,Math.max(qx,qy));
        body[m++]=Math.sign(x)*(l>1e-5 ? ax/l : +(qx>=qy));
        body[m++]=Math.sign(y)*(l>1e-5 ? ay/l : +(qy>qx));
      }
    }
    const v=vector?.data,a=mask.data,b=gloss.data;
    const aa=Math.max(.88,dx);
    function fill(drops,x0,x1,y0,y1) {
      for(let j=y0;j<y1;j++) {
        const y=(j-sy+.5)*dy-rise;
        for(let i=x0,p=j*gw+x0;i<x1;i++,p++) {
          const x=(i-sx+.5)*dx-inset;
          let d=body[p*3],nx=body[p*3+1],ny=body[p*3+2],localBand=band;
          for(let z=0;z<drops.length;z++){
            const drop=drops[z],rx=x-drop.x,ry=y-drop.y;
            const len=Math.sqrt(rx*rx+ry*ry)||.0001;
            const dist=drop.r-len, k=drop.join;
            if(dist<d-k) continue;
            const f=clamp(.5+.5*(dist-d)/k,0,1);
            d=d+(dist-d)*f+k*f*(1-f);
            nx+=(rx/len-nx)*f;
            ny+=(ry/len-ny)*f;
            localBand+=f*(Math.min(band,drop.r*.29)-localBand);
          }
          const n=4*p;
          const inside=clamp(.5+d/aa,0,1);
          if(i>=sx && i<cols+sx && j>=sy && j<rows+sy) {
            const c=((j-sy)*cols+i-sx)*4;
            a[c+3]=255*inside;
            if(v) {
              const t=clamp(1-d/localBand,0,1), delta=127*t*t*(.32+.68*t)*localBand/band;
              v[c]=128-nx*delta;
              v[c+1]=128-ny*delta;
              v[c+2]=255*t*t*(3-2*t)*(.3+.52*localBand/band);
              v[c+3]=255;
            }
          }
          b[n+3]=0;
          if(d>2.5 || d < -shadow) continue;
          if(d<0) {
            const falloff=clamp(1+d/shadow,0,1);
            b[n]=1; b[n+1]=6; b[n+2]=13;
            b[n+3]=255*(.10+.21*Math.max(ny,0))*falloff*falloff*(1-inside);
          } else if(settings.rim && d<2.5) {
            const facing=clamp(-nx-ny,-1,1);
            b[n]=b[n+1]=b[n+2]=255;
            b[n+3]=255*clamp((1.03-d)/aa+.5,0,1)*inside*(.20+.35*Math.max(facing,0));
          }
        }
      }
    }
    fill([],0,gw,0,gh);
    let last;
    function draw(input) {
      const drops=input.slice(0,6).map(p=>{
        const radius=num(p.r,Math.min(h,w)*.2,.1,Math.min(h*.49,w*.15));
        return {
          x:num(p.x,w/2,-inset+radius,w+inset-radius),
          y:num(p.y,0,-rise+radius,h-radius),
          r:radius,join:num(p.join,radius*.82,.1,radius*1.5)
        };
      });
      let x0=gw,x1=0,y0=gh,y1=0;
      for(const ball of drops) {
        const reach=ball.r+ball.join+Math.max(band,36)+3;
        x0=Math.min(x0,Math.floor((ball.x+padX-reach)/dx));
        x1=Math.max(x1,Math.ceil((ball.x+padX+reach)/dx));
        y0=Math.min(y0,Math.floor((ball.y+padTop-reach)/dy));
        y1=Math.max(y1,Math.ceil((ball.y+padTop+reach)/dy));
      }
      const dirty=[Math.max(0,x0),Math.min(gw,x1),Math.max(0,y0),Math.min(gh,y1)];
      if(last) fill(drops,Math.min(last[0],dirty[0]),Math.max(last[1],dirty[1]),
        Math.min(last[2],dirty[2]),Math.max(last[3],dirty[3]));
      else fill(drops,...dirty);
      last=dirty;
      if(filter) {
        const data=url(vector);
        if(mapNode) mapNode.setAttribute('href',data);
        else mapNode=setFilter(filter,data,width,height,{...settings,dispersion:0},Math.min(settings.refraction,band*1.2));
      }
      layer.style.maskImage='url("'+url(mask)+'")';
      gloss.ctx.putImageData(gloss.image,0,0);
    }
    return {draw,mode, destroy(){
      wrap.remove();
      el.removeAttribute('data-lg-moving');
      el.removeAttribute('data-lg-position');
    }};
  }
  // Normalized keyframes, measured from the 720 px wide composition. No SVG or
  // CSS animation of the content: only the panel's silhouette changes.
  function pose(name,t,w,h) {
    const u=clamp(t,0,1);
    const ease=(a,b,value=u)=>{
      const f=clamp((value-a)/(b-a),0,1);
      return f*f*(3-2*f);
    };
    const size=Math.min(w,h*3.4);
    if(name==='intro'){
      if(u<.36) {
        const drift=ease(.06,.36);
        return [{x:w*(.96-.16*drift),y:size*(-.215+.337*drift),r:size*.079}];
      }
      if(u<.52 || u>=1) return [];
      const rise=ease(.52,.687),slide=ease(.66,.925),sink=ease(.905,1);
      return [{x:w*(.825-.83*slide+.155*sink),y:size*(.137-.254*rise+.25*sink),r:size*.101,join:size*.070}];
    }
    if(u<=0 || u>=1) return [];
    return [.325,.685].map((x,i)=>{
      const v=u-i*.072;
      const a=ease(0,.19,v);
      const b=ease(.24,.553,v);
      const c=ease(.565,.927,v);
      return {x:w*x, y:size*(.108-.064*a-.18*b+.244*c),r:size*.065,join:size*.059};
    });
  }

  let sequence = 0;
  const mounted = new WeakMap();
  const syntax = !!root.document && !!root.CSS?.supports('backdrop-filter','url("#lg-test")')
    && typeof root.SVGFEDisplacementMapElement !== 'undefined';
  // A browser can parse the URL without ever applying it to the backdrop.
  // Prefer CSS outside the tested engine, with svg:true as an explicit opt-in.
  const canFilter = syntax && /(?:Chrome|Chromium)\//.test(root.navigator?.userAgent || '');
  const canMask = !!root.CSS?.supports('mask-image','linear-gradient(#000,#000)');
  const canBlur = !!root.CSS?.supports('backdrop-filter','blur(1px)') ||
    !!root.CSS?.supports('-webkit-backdrop-filter','blur(1px)');
  const reduced = root.matchMedia?.('(prefers-reduced-transparency: reduce), (forced-colors: active)');
  const still = root.matchMedia?.('(prefers-reduced-motion: reduce)');
  function mount(el,input={}) {
    if (!el?.style) throw TypeError('LiquidGlass.mount expects an element');
    if (mounted.has(el)) return Object.keys(input).length ? mounted.get(el).update(input) : mounted.get(el);
    const wasGlass = el.classList.contains('lg-glass');
    const props = ['--lg-filter','--lg-blur','--lg-saturation','--lg-white'];
    const original = props.map(p=>[p,el.style.getPropertyValue(p),el.style.getPropertyPriority(p)]);
    const prevRim = el.getAttribute('data-lg-rim');
    el.classList.add('lg-glass');
    let opts = resolve(input), container, filter, key='', maps, raf=0, observer;
    let svgEnabled=canFilter, live, active=[], activeMode, geom, running=0, disposed=false;
    const id = 'lg-optics-' + (++sequence) + '-' + Math.random().toString(36).slice(2,8);

    function property(name,value) {
      if (el.style.getPropertyValue(name)!==value) el.style.setProperty(name,value);
    }
    function applyGeometry(w,h,r) {
      const band = Math.min(opts.edge,Math.min(w,h)*.36,Math.max(2,r));
      geom=[w,h,r,band];
      if (!w || !h || !svgEnabled || !syntax || !opts.refraction || reduced?.matches) {
        el.removeAttribute('data-lg-optics');
        el.style.removeProperty('--lg-filter');
        if (active.length) api.drops(active,activeMode);
        return api;
      }
      if (!container) {
        container=svg('svg',{width:0,height:0,'aria-hidden':'true',focusable:'false'});
        container.style.cssText='position:absolute;pointer-events:none;overflow:hidden;left:0;top:0';
        const tree = el.getRootNode();
        (tree.nodeType===11 ? tree : document.body).append(container);
        filter=svg('filter',{id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',
          'color-interpolation-filters':'sRGB'},svg('defs',{},container));
      }
      const size = [w,h,r,band].join(',');
      if (key!==size) {
        key=size;
        maps=fieldFor(size,w,h,r,band);
      }
      setFilter(filter,maps,w,h,opts,Math.min(opts.refraction,band*1.2));
      property('--lg-filter','url("#'+id+'")');
      setAttr(el,'data-lg-optics','svg');
      if (active.length) api.drops(active,activeMode);
      return api;
    }
    function refresh() {
      if(disposed) return api;
      live?.destroy(); live=null;
      const w=el.offsetWidth, h=el.offsetHeight;
      const radius=getComputedStyle(el).borderTopLeftRadius;
      const r = Math.min(w*.5,h*.5,Math.max(0,(parseFloat(radius)||0)*(radius.endsWith('%')?Math.min(w,h)/100:1)));
      return applyGeometry(w,h,r);
    }
    function schedule() {
      if (!raf) raf = requestAnimationFrame(()=>{raf=0;refresh()});
    }
    const api = {
      get settings(){return {...opts}},
      get backend(){return el.getAttribute('data-lg-optics') || 'css'},
      get playing(){return !!running},
      refresh,
      frame(name,t) {
        return api.drops(pose(name,t,geom[0],geom[1]),name==='intro'?'intro':'split');
      },
      play(name='split',{duration=name==='intro'?2600:1700,onFinish}={}) {
        api.stop();
        if (disposed || still?.matches || reduced?.matches || !canMask || !canBlur) {
          onFinish?.(); return api;
        }
        let start;
        function tick(time) {
          if(start===undefined) start=time;
          const progress=(time-start)/Math.max(1,duration);
          if(progress<1) {
            api.frame(name,progress);
            running=requestAnimationFrame(tick);
          } else { api.stop(); onFinish?.(); }
        }
        running=requestAnimationFrame(tick);
        return api;
      },
      stop() {
        if(running) cancelAnimationFrame(running);
        running=0;
        return api.drops([]);
      },
      drops(points=[],mode='custom') {
        if(disposed) return api;
        active=points;
        activeMode=mode;
        if(!points.length || !geom[0] || !geom[1] || reduced?.matches || !canMask || !canBlur) {
          live?.destroy(); live=null;
        } else {
          if(live && live.mode!==mode){live.destroy();live=null;}
          if(!live) live=motionLayer(el,...geom,id,opts,api.backend==='svg',mode);
          live.draw(points);
        }
        return api;
      },
      update(next={}) {
        if(disposed) return api;
        const previous=opts, wasEnabled=svgEnabled;
        if ('svg' in next) svgEnabled=next.svg==null?canFilter:!!next.svg;
        opts=resolve({...opts,...next});
        property('--lg-blur',opts.blur+'px');
        property('--lg-saturation',opts.saturation+'%');
        property('--lg-white',opts.white+'%');
        setAttr(el,'data-lg-rim',opts.rim?'on':'off');
        // ResizeObserver handles actual size changes. Dragging a slider
        // needn't force style and layout reads on every mounted control.
        if (observer && geom && !active.length && wasEnabled===svgEnabled) {
          if (previous.edge!==opts.edge || !!previous.refraction!==!!opts.refraction) {
            return applyGeometry(geom[0],geom[1],geom[2]);
          }
          if (api.backend==='svg' && (previous.blur!==opts.blur ||
              previous.dispersion!==opts.dispersion || previous.refraction!==opts.refraction)) {
            setFilter(filter,maps,geom[0],geom[1],opts,Math.min(opts.refraction,geom[3]*1.2));
          }
          return api;
        }
        return refresh();
      },
      destroy() {
        if (disposed) return;
        api.stop();
        disposed=true;
        if (raf) cancelAnimationFrame(raf);
        observer?.disconnect();
        reduced?.removeEventListener?.('change',schedule);
        still?.removeEventListener?.('change',api.stop);
        root.removeEventListener('resize',schedule);
        container?.remove();
        el.removeAttribute('data-lg-optics');
        if(prevRim==null) el.removeAttribute('data-lg-rim');
        else el.setAttribute('data-lg-rim',prevRim);
        if (!wasGlass) el.classList.remove('lg-glass');
        for(const [prop,val,priority] of original) {
          if(val) el.style.setProperty(prop,val,priority);
          else el.style.removeProperty(prop);
        }
        mounted.delete(el);
      }
    };
    if ('ResizeObserver' in root) {
      observer=new ResizeObserver(schedule);
      observer.observe(el);
    } else root.addEventListener('resize',schedule,{passive:true});
    reduced?.addEventListener?.('change',schedule);
    still?.addEventListener?.('change',api.stop);
    mounted.set(el,api);
    return api.update(input);
  }
  root.LiquidGlass = Object.freeze({mount,resolve,defaults,canFilter});
})(globalThis);
