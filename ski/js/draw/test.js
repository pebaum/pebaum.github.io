// Test and bench hooks for the new picture. Loaded only with &test or &bench, so normal play never pays for them.
// window.ski.test is the list in docs/draw.md; window.bench.run is what tools/test/bench.mjs calls. Frames step 1/60 s on a fixed clock,
// with the game's own "Take me down" skier when the mode is ride, the same as the harness's own driver does for today's picture.
import * as THREE from 'three/webgpu';
import {seed as seedRand} from '../rand.js';
import {TEXTURES} from './stage.js';

const DT=1/60,ZERO={steer:0,brake:0,tuck:0,push:0,jump:0};
const r2=v=>v===null||v===undefined||!Number.isFinite(v)?null:Math.round(v*100)/100;
const st=a=>{if(!a||!a.length)return null;const s=[...a].sort((x,y)=>x-y),n=s.length,p=q=>s[Math.min(n-1,Math.max(0,Math.ceil(q/100*n)-1))];return{n,mean:r2(s.reduce((x,y)=>x+y,0)/n),p50:r2(p(50)),p90:r2(p(90)),p99:r2(p(99)),max:r2(s[n-1])};};

export function attach(stage){
  const S=window.__ski,R=stage.renderer,G=()=>window.game,webgpu=stage.webgpu;
  // the page's own frame loop can be held back, with or without the harness's early script
  let held=false;const queue=[],native=S?S.nativeRAF:window.requestAnimationFrame.bind(window);
  if(!S){const own=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>{if(held){queue.push(cb);return 0;}return own(cb);};}
  const next=()=>new Promise(r=>native(r));
  // WebGL 2 reads pixels back by polling a fence each frame through requestAnimationFrame: let only those calls through while the game stays held
  const loose=async f=>{const m=S?S.raf.mode:held;if(S)S.raf.mode='pass';else held=false;try{return await f();}finally{if(S)S.raf.mode=m;else held=m;}};
  const timer=new THREE.GPUTimer(R);
  const gpuDone=async()=>{if(webgpu)await R.backend.device.queue.onSubmittedWorkDone();else{const gl=R.backend.gl;gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));}};
  const play=()=>{const g=G();g.step(DT,ZERO);g.events.length=0;g.draw(DT);};
  const objects=id=>stage.objects.get(id)||[];
  const kept=new Map();
  let extra=0,hooked=false,inScene=false;
  const ids=()=>[...stage.objects.keys()];
  // timer results arrive only after three.js reads its queries back, which it does once a frame: keep asking until all are in
  const settle=async ps=>{const out=new Array(ps.length).fill(null);let left=ps.length;ps.forEach((p,i)=>Promise.resolve(p).then(v=>{out[i]=v;left--;},()=>{left--;}));for(let k=0;k<240&&left>0;k++){R.backend.resolveTimestamps();await next();}return out;};
  const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[a.length>>1]:null;};
  // the real frame, redrawn without moving: its graphics time (middle of n) and what it asks for
  async function frame(n){const ps=[];let c=null;for(let k=0;k<n;k++){await next();timer.begin();G().draw(0);ps.push(timer.end());R.backend.resolveTimestamps();const i=R.info.render;c=c||{calls:i.drawCalls,tris:i.triangles,points:i.points};}
    if(c.calls<2)throw new Error('the scene was not drawn: '+c.calls+' draw calls');return{ms:med((await settle(ps)).map(v=>v&&v.delta)),...c};}
  // what each part costs: the whole frame, less the frame with that part left out. Parts aren't independent (leave out the ground and more sky shows), so the shares don't add up exactly
  async function parts(n=10){const vis=new Map();for(const[,l]of stage.objects)for(const o of l)vis.set(o,o.visible);const back=()=>{for(const[o,v]of vis)o.visible=v;};
    const full=await frame(n),out={'(whole frame)':full},less=(a,b)=>({ms:a.ms!==null&&b.ms!==null?a.ms-b.ms:null,calls:a.calls-b.calls,tris:a.tris-b.tris,points:a.points-b.points});
    try{for(const id of ids()){for(const o of objects(id))o.visible=false;out[id]=less(full,await frame(n));back();}
      for(const o of vis.keys())if((o.layers.mask&1)===0)o.visible=false;out['(near shadows)']=less(full,await frame(n));back();
      for(const o of vis.keys())o.visible=false;out['(nothing drawn: clearing, glow, film)']=await frame(n);}finally{back();}return out;}  const T={
    version:1,stage,
    // 1. the clock and the seed
    seed(n){seedRand(n);if(S&&S.reseed)S.reseed(n);},
    step(dt=DT,input={}){const g=G();g.step(dt,input==='pilot'?g.pilot&&g.run&&!g.doll?g.pilot.drive(g.s,dt):ZERO:{...ZERO,...input});g.events.length=0;},
    render(){G().draw(0);},
    hold(){if(S)S.raf.mode='hold';else held=true;},
    release(){if(S){S.raf.mode='pass';for(const[,cb]of S.raf.queue.splice(0))native(cb);}else{held=false;for(const cb of queue.splice(0))native(cb);}},
    // 2. a moment: run or spot, day, snow, film, quality, view. Everything that builds up over time starts again
    setup(m={}){const g=G(),p=g.place,gr=p.ground;T.seed(m.seed??1);stage.fit(1);stage.offset[0]=stage.offset[1]=stage.offset[2]=0;
      Object.assign(g,{t:0,slope:undefined,fovK:0,lean:0,vSm:null,back:0,doll:null,up:0,stood:0,fell:0,offS:undefined,off:undefined,lookT:undefined,fp_:null,ft:null,fy:undefined,camPitch:null,hide:false});
      g.gaze=[0,0];g.events.length=0;g.look.t=0;g.look.drift=0;stage.t=0;stage.look.flash=0;stage.trees.last=null;stage.light.bkey='';stage.light.mixT=1;g.tracks.wipe();g.spray.d.fill(0);
      // the people start again from their own seed on the lifts' clock: 'none', 'few', 'busy' or 'holiday' when the moment says, else as the menu chose
      g.lt=0;if(g.crowd){if(m.people)g.crowd.set(m.people);g.crowd.era=undefined;}
      if(m.quality)T.quality(m.quality);if(m.snow!==undefined&&Math.abs(gr.snow-m.snow)>.004)g.depth(m.snow);
      g.help(m.help||'easy');g.film(m.film||'clean');g.look.set(m.sky||'blue',true);g.mode=m.mode||'free';g.calm=m.calm??.6;g.view=m.view&&m.view!=='photo'&&m.view!=='menu'?m.view:'eyes';
      const first=()=>Math.max(0,p.runs.findIndex(r=>r.name===p.place.first));let ri=-1;if(m.run){ri=p.runs.findIndex(r=>r.name===m.run);if(ri<0)throw new Error('no run called '+m.run);}else if(m.pick)ri=pick(m.pick);else if(!m.xz&&m.lift===undefined)ri=first();
      if(ri>=0)g.start(ri);if(m.xz)g.drop(m.xz[0],m.xz[1]);if(m.yaw!==undefined){g.s.yaw=m.yaw;g.camYaw=m.yaw;}if(m.speed!==undefined){const y=g.s.yaw;g.s.v=[Math.sin(y)*m.speed,0,-Math.cos(y)*m.speed];}
      // `along` metres down the run, facing down it; or under a lift, `at` of the way up it (half by default), facing up it, the eye raised `up` metres to a chair's height
      if(m.along!==undefined&&g.run){const r=g.run,a=r.at(m.along),b=r.at(m.along+6);g.put(a[0],a[1],Math.atan2(b[0]-a[0],-(b[1]-a[1])));}
      if(m.lift!==undefined){const L=(p.lifts||[])[m.lift];if(!L)throw new Error('no lift '+m.lift+' here');const t=m.at??.5,x=L.a[0]+(L.b[0]-L.a[0])*t,z=L.a[1]+(L.b[1]-L.a[1])*t,y=Math.atan2(L.b[0]-L.a[0],-(L.b[1]-L.a[1]));g.drop(x,z);g.s.yaw=y;g.camYaw=y;}
      if(m.up)stage.offset[1]=m.up;
      if(m.look)g.gaze=m.look.slice();g.look.hour=m.hour===undefined||m.hour==='best'?(ri>=0?g.best(ri).t:12.25):m.hour;
      // the light and the snow for this hour and weather, all at once: the run's start settled the snow for the hour before
      const E=g.look.make();g.line(E);g.E=E;g.events.length=0;g.snow.settle(g.look.hour,E,gr.snow);stage.look.fade=1;
      // out of the menu's 3D map, as after the flight into the eyes, unless the moment is the menu
      if(stage.map){stage.map.fl=null;stage.map.k=m.view==='menu'?1:0;}
      return{run:ri>=0?p.runs[ri].name:null,hour:g.look.hour,x:g.s.x.map(v=>+v.toFixed(2)),yaw:+g.s.yaw.toFixed(3)};},
    // 3. pictures read back: the finished frame (RGBA8, top row first) and the light before the film (floats)
    async capture(){const w=stage.outW,h=stage.outH;if(!T._ldr||T._ldr.width!==w||T._ldr.height!==h){T._ldr?.dispose();T._ldr=new THREE.RenderTarget(w,h,{type:THREE.UnsignedByteType,depthBuffer:false});}
      const keep=R.getRenderTarget();R.setRenderTarget(T._ldr);G().draw(0);R.setRenderTarget(keep);const d=await loose(()=>R.readRenderTargetPixelsAsync(T._ldr,0,0,w,h));return{w,h,data:webgpu?d:flip(d,w,h,4)};},
    async captureLinear(){const rt=stage.scenePass.renderTarget,w=rt.width,h=rt.height,d=await loose(()=>R.readRenderTargetPixelsAsync(rt,0,0,w,h)),f=new Float32Array(d.length);
      if(d instanceof Uint16Array)for(let i=0;i<d.length;i++)f[i]=THREE.DataUtils.fromHalfFloat(d[i]);else f.set(d);return{w,h,data:webgpu?f:flip(f,w,h,4)};},
    // 4 and 5. counts and graphics time, for each part drawn on its own, and for the sun's shadow map
    parts,frame,
    counts(){const i=R.info.render;return{calls:i.drawCalls,tris:i.triangles,points:i.points};},
    // textures each material reads, by shader stage, counted in the shaders three.js made for this backend. A material over TEXTURES in any stage can't be drawn on WebGL 2
    textures(){const out=new Map(),re=webgpu?/\bvar\s+\w+\s*:\s*texture_(?!storage_)\w+/g:/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?[iu]?sampler\w*\s+\w+/g,count=s=>s?(s.match(re)||[]).length:0;
      for(const ro of R._objects._renderObjects){let s;try{s=ro.getNodeBuilderState();}catch{continue;}const n={vertex:count(s.vertexShader),fragment:count(s.fragmentShader)};
        const m=ro.material,k=(ro.object.userData.part||'?')+' / '+(m.name||m.type),o=out.get(k);if(!o||Math.max(n.vertex,n.fragment)>Math.max(o.vertex,o.fragment))out.set(k,n);}
      const all=[...out].map(([name,n])=>({name,...n})).sort((a,b)=>Math.max(b.vertex,b.fragment)-Math.max(a.vertex,a.fragment));return{limit:TEXTURES,over:all.filter(t=>t.vertex>TEXTURES||t.fragment>TEXTURES),all};},
    // 6. the body as drawn
    body(){const g=G(),c=stage.camera,sc=stage.light.sun.shadow.camera;return{eye:g.body.eye||null,camera:c.position.toArray(),firstPerson:!g.body.full,
      parts:objects('body').filter(o=>!o.userData.proxy).map(o=>({name:o.name,matrix:o.matrixWorld.toArray(),positions:o.geometry?.attributes.position?.array||null,indices:o.geometry?.index?.array||null})),
      projections:[{name:'eye',near:c.near,far:c.far,fov:c.fov,aspect:c.aspect},{name:'sun shadow',near:sc.near,far:sc.far,left:sc.left,right:sc.right,top:sc.top,bottom:sc.bottom}]};},
    // 7. signal colours: parts that have them switch them on. Each part's number is its place in this list
    partIds:()=>ids(),
    signal(on){stage.signal=!!on;for(const p of stage.list)p.signal&&p.signal(!!on);},
    // 8. answers without the graphics chip
    ground:{height:(x,z)=>stage.place.ground.height(x,z)-(stage.part.tracks.depthAt?stage.part.tracks.depthAt(x,z):0)},
    tree(i){const t=stage.place.ground.trees;return t&&i<t.n?{x:t.x[i],y:t.y?t.y[i]:null,z:t.z[i],h:t.s[i]}:null;},
    treeCount:()=>stage.place.ground.trees?.n||0,
    flatSky(rgb){stage.part.sky.flat.value.set(...(rgb||[0,0,0]),rgb?1:0);},
    // 9. breaking it on purpose. The body sets its own parts' visibility every frame, so hiding it goes through the game, as the photo mode does
    hide(id,on=true){if(id==='body')G().hide=!!on;for(const o of objects(id))o.visible=!on;},
    drawRange(id,start,count){for(const o of objects(id))o.geometry?.setDrawRange(start,count);},
    moveTree(i,dx,dz){const t=stage.place.ground.trees;t.x[i]+=dx;t.z[i]+=dz;stage.trees.cells();stage.trees.settle();},
    material(id,mat){for(const o of objects(id)){if(!o.material)continue;if(mat){if(!kept.has(o))kept.set(o,o.material);o.material=mat;}else if(kept.has(o)){o.material=kept.get(o);kept.delete(o);}}},
    hole(x,z,r){stage.part.ground.hole.value.set(x||0,z||0,r||0,r?1:0);},
    offset(dx=0,dy=0,dz=0){stage.offset[0]=dx;stage.offset[1]=dy;stage.offset[2]=dz;},
    // 10. quality by name
    quality(name){stage.level(name);stage.fit(1);stage.resize(stage.outW,stage.outH);return stage.q.name;},
    // 14. as a weaker machine: the chip does the scene's work n times over, the glow and the film once (tools/test/fit.mjs)
    slow(n){extra=Math.max(0,Math.round(n)-1);if(!hooked){hooked=true;repeat();}return extra+1;},
    // 11 and 12. loading marks, and what draws
    marks:()=>Object.fromEntries(performance.getEntriesByType('mark').filter(m=>m.name.startsWith('ski:')).map(m=>[m.name,+m.startTime.toFixed(1)])),
    adapter:adapterOf(R)};
  function pick(rule){const g=G(),p=g.place,gr=p.ground;let best=-1,bv=-Infinity;p.runs.forEach((r,i)=>{const P=r.points;let len=0;for(let k=1;k<P.length;k++)len+=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);if(len<500)return;let v;
      if(rule==='densest-forest'){let n=0,m=0,s=0;for(let k=0;k<P.length&&s<800;k++){if(k)s+=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);m++;gr.near(P[k][0],P[k][1],25,()=>n++);}v=n/Math.max(1,m);}
      else if(rule==='steepest'||rule==='flattest'){let s=0,k=1;for(;k<P.length&&s<400;k++)s+=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);const d=(gr.height(P[0][0],P[0][1])-gr.height(P[k-1][0],P[k-1][1]))/Math.max(1,s);v=rule==='steepest'?d:-d;}
      else if(rule==='longest')v=len;else throw new Error('no rule '+rule);if(v>bv){bv=v;best=i;}});if(best<0)throw new Error('no run fits '+rule);return best;}
  window.ski=window.ski||{};window.ski.test=T;
  // WebGPU: each of the scene's render passes is recorded and run again. WebGL 2: each of its draws is drawn again where it just drew (equal depth
  // passes, the blend keeps what's there), so vertices and pixels cost as much again while the picture stays the same
  function repeat(){const sp=stage.scenePass,run=sp.updateBefore.bind(sp);sp.updateBefore=f=>{inScene=true;try{return run(f);}finally{inScene=false;}};
    if(webgpu){const dev=R.backend.device,make=dev.createCommandEncoder.bind(dev),calls=Object.getOwnPropertyNames(GPURenderPassEncoder.prototype).filter(m=>!['constructor','end','label'].includes(m));
      dev.createCommandEncoder=d=>{const enc=make(d),begin=enc.beginRenderPass.bind(enc);
        enc.beginRenderPass=desc=>{const pass=begin(desc);if(!inScene||!extra)return pass;
          const again={...desc,colorAttachments:[...desc.colorAttachments].map(a=>a&&{...a}),depthStencilAttachment:desc.depthStencilAttachment&&{...desc.depthStencilAttachment},timestampWrites:undefined,occlusionQuerySet:undefined},log=[],end=pass.end.bind(pass);
          for(const m of calls){const f=pass[m].bind(pass);pass[m]=(...a)=>{log.push([m,a]);return f(...a);};}
          pass.end=()=>{end();for(let i=0;i<extra;i++){const p=begin(again);for(const[m,a]of log)p[m](...a);p.end();}};return pass;};
        return enc;};return;}
    const gl=R.backend.gl,q=p=>gl.getParameter(p),O={},now={mask:q(gl.DEPTH_WRITEMASK),func:q(gl.DEPTH_FUNC),blend:gl.isEnabled(gl.BLEND),
      mix:[q(gl.BLEND_SRC_RGB),q(gl.BLEND_DST_RGB),q(gl.BLEND_SRC_ALPHA),q(gl.BLEND_DST_ALPHA)],eq:[q(gl.BLEND_EQUATION_RGB),q(gl.BLEND_EQUATION_ALPHA)]};
    const track={depthMask:m=>now.mask=m,depthFunc:f=>now.func=f,enable:c=>{if(c===gl.BLEND)now.blend=true;},disable:c=>{if(c===gl.BLEND)now.blend=false;},
      blendFunc:(s,d)=>now.mix=[s,d,s,d],blendFuncSeparate:(...a)=>now.mix=a,blendEquation:e=>now.eq=[e,e],blendEquationSeparate:(...a)=>now.eq=a};
    for(const[m,note]of Object.entries(track)){const f=O[m]=gl[m].bind(gl);gl[m]=(...a)=>{note(...a);return f(...a);};}
    for(const m of['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']){const f=gl[m].bind(gl);gl[m]=(...a)=>{f(...a);if(!inScene||!extra)return;
      O.depthMask(false);O.depthFunc(now.func===gl.GREATER?gl.GEQUAL:now.func===gl.LESS?gl.LEQUAL:now.func);O.enable(gl.BLEND);O.blendEquationSeparate(gl.FUNC_ADD,gl.FUNC_ADD);O.blendFuncSeparate(gl.ZERO,gl.ONE,gl.ZERO,gl.ONE);
      for(let i=0;i<extra;i++)f(...a);
      O.depthMask(now.mask);O.depthFunc(now.func);if(!now.blend)O.disable(gl.BLEND);O.blendEquationSeparate(...now.eq);O.blendFuncSeparate(...now.mix);};}}
  if(window.__slow)T.slow(window.__slow);
  // 13. the bench: the same routes and the same numbers as tools/test/bench.mjs reads
  window.bench={version:1,async run(spec,o={}){const{warmup=120,frames=600,sync=240,count=60,seed=1}=o;T.hold();const where=T.setup({...spec,seed});
    const iv=[];{let last=null;for(let k=0;k<61;k++){const now=await next();if(last!==null)iv.push(now-last);last=now;}}iv.sort((a,b)=>a-b);const refreshMs=+iv[iv.length>>1].toFixed(3);
    for(let k=0;k<warmup;k++){await next();play();}
    // the display's own pace
    const P={interval:[],js:[],gpu:[],pend:[]},heap0=performance.memory?performance.memory.usedJSHeapSize:null;{let last=null;for(let k=0;k<frames;k++){const now=await next();if(last!==null)P.interval.push(now-last);last=now;const a=performance.now();timer.begin();play();const p=timer.end();R.backend.resolveTimestamps();P.js.push(performance.now()-a);P.pend.push(p);}}
    const res=await settle(P.pend);let disjoint=0;for(const v of res)if(v&&Number.isFinite(v.delta))P.gpu.push(v.delta);else disjoint++;const heap1=performance.memory?performance.memory.usedJSHeapSize:null;
    const paced={frames,fps:P.interval.length?r2(1000*P.interval.length/P.interval.reduce((a,b)=>a+b,0)):null,refreshMs,missed:r2(100*P.interval.filter(v=>v>refreshMs*1.5).length/Math.max(1,P.interval.length)),interval:st(P.interval),js:st(P.js),gpu:st(P.gpu),timer:P.gpu.length>0,gpuSamples:P.gpu.length,disjoint,heapChangeMB:heap0&&heap1?r2((heap1-heap0)/1e6):null};
    // each frame on its own, waiting for the graphics chip to finish it
    const C={cost:[],js:[]};for(let k=0;k<sync;k++){await next();const a=performance.now();play();const b=performance.now();await gpuDone();C.cost.push(performance.now()-a);C.js.push(b-a);}
    // what each frame asks the graphics chip to do
    const per=[];for(let k=0;k<count;k++){await next();play();const i=R.info.render;per.push({calls:i.drawCalls,tris:i.triangles,points:i.points});}if(per.length&&per[0].calls<2)throw new Error('the scene was not drawn');
    // what each part costs, by leaving it out of the same frame
    const pt=await parts(Math.max(6,Math.min(30,count>>1))),byShader={},ms={};for(const[k,v]of Object.entries(pt)){byShader[k]={calls:r2(v.calls),tris:v.tris};if(v.ms!==null)ms[k]=r2(v.ms);}
    return{where,engine:'three.js r'+THREE.REVISION+(webgpu?' WebGPU':' WebGL 2'),adapter:T.adapter,size:[stage.outW,stage.outH],quality:stage.q.name,paced,sync:{frames:sync,cost:st(C.cost),js:st(C.js)},
      draws:{frames:count,calls:st(per.map(f=>f.calls)),tris:st(per.map(f=>f.tris)),points:st(per.map(f=>f.points)),byShader},passes:{ms,method:'one frame redrawn: the whole frame, and for each part the whole frame less the frame without it'}};}};}function flip(d,w,h,c){const o=new d.constructor(d.length),row=w*c;for(let y=0;y<h;y++)o.set(d.subarray((h-1-y)*row,(h-y)*row),y*row);return o;}
function adapterOf(R){const b=R.backend,why=R.why||'';if(b.isWebGPUBackend){const i=b.device&&b.device.adapterInfo;return{backend:'webgpu',vendor:i?.vendor||'',architecture:i?.architecture||'',description:i?.description||'',isFallbackAdapter:!!i?.isFallbackAdapter,compatibility:!!b.compatibilityMode,features:[...(b.device?.features||[])]};}
  const gl=b.gl,x=gl.getExtension('WEBGL_debug_renderer_info');return{backend:'webgl2',why,vendor:x?gl.getParameter(x.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),renderer:x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),reversedDepth:R.reversedDepthBuffer,isFallbackAdapter:/swiftshader|llvmpipe|basic render/i.test(x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL):'')};}
