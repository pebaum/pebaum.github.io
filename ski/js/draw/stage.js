// The new picture: three.js r188 drawing with WebGPU, or with WebGL 2 where the browser has no WebGPU.
// One camera and one depth for everything, from the gloves 4 cm away to the mountains 280 km away.
// The parts of the picture are listed in PARTS, in the order they are called. docs/draw.md says how they plug in.
import * as THREE from 'three/webgpu';
import {pass} from 'three/tsl';
import {Shared,fill} from './shared.js';import {Light} from './light.js';import {Resolve} from './resolve.js';
import Sky from './sky.js';import Far from './far.js';import Ground from './ground.js';import Trees from './trees.js';import Lifts from './lifts.js';import Buildings from './buildings.js';import Body from './body.js';import Crowd from './crowd.js';import {Tracks,Spray} from './tracks.js';import Snowfall from './snowfall.js';import Map3D from './map3d.js';import Film from './film.js';
import {FILMS} from '../film.js';import {rand} from '../rand.js';

export const NEAR=.04,FAR=280000;
// what of the snow each level draws (ground.js), the smallest shapes dropped first. Light and shade, the tracks, the grooming near the skier and the sun's
// reach stay at every level. groom: ripples of the corduroy (1 to 3); floor: craters and needles under trees; lumps: lumps of old snow at one size or two,
// and their shadows; ripples: the wind's ripples and sastrugi; shadows: of the old tracks' walls; gloss: the sheen of crust and ice; glints: single crystals;
// woods: the far forest's detail; crags: the rock's layers, blocks and ice; sheen: the glow and sheen toward the sun and light through thin edges
const SNOW={
  basic:{grain:0,groom:1,floor:0,lumps:1,lumpShade:0,ripples:0,trackShade:0,gloss:0,sparkle:0,woods:1,crags:0,sheen:0},
  light:{grain:0,groom:2,floor:0,lumps:1,lumpShade:0,ripples:1,trackShade:0,gloss:0,sparkle:0,woods:1,crags:0,sheen:1},
  medium:{grain:1,groom:3,floor:1,lumps:2,lumpShade:0,ripples:1,trackShade:0,gloss:1,sparkle:1,woods:2,crags:1,sheen:1},
  high:{grain:1,groom:3,floor:1,lumps:2,lumpShade:1,ripples:1,trackShade:1,gloss:1,sparkle:1,woods:2,crags:1,sheen:1}};
// One row a picture level, the least first. Every part reads its fields from stage.q. What a level draws more simply is left out when its materials are
// built, and they are all built again when the level changes (level(), below): a short pause, as a level changes only in the menu or standing still.
// scale: the scene's share of the window's pixels each way. sharp: the film pass sharpens it by this much as it scales it up. glow: the size of the glow's
// passes against the window, 0 for none. detail: how near a square of ground may come before it splits; least: the smallest square; patch, farPatch: the
// quads along a side of a square, in the ground and the far mountains. trees: close shapes blend into the middle ones from morph[0] to morph[1]; a picture
// takes over at imp[0] times a tree's height, at least imp[1] and at most imp[2] metres; pictures out to far; shadow copies within `shadow` of the box;
// solid: thin parts as mass, for no edge smoothing; simple: less noise in their shading. shadow, shadowBox: the sun's wide shadow map and half its box in
// metres (0: none), drawn again every `every` frames; close, closeSize: the sharp map round the skier (0: none), drawn every frame. casts: lifts,
// buildings and cars throw shadows; farChairs: far chairs do. clouds: the sky's clouds at full detail. flakes: falling snow. chairs: chairs drawn whole
// within this many metres. slow: people and chairs far off move in turns, this many times less often than at High. round: how many sides the round
// things of lifts and buildings are made with (1: all)
export const QUALITY={
  basic:{name:'basic',scale:.55,msaa:0,sharp:.45,glow:0,detail:2,least:16,patch:16,farPatch:16,snow:SNOW.basic,
    trees:{morph:[3,6],imp:[2.4,24,60],far:700,shadow:60,solid:true,simple:true},
    shadow:1024,shadowBox:24,every:3,close:5,closeSize:1024,casts:false,farChairs:false,clouds:false,flakes:1500,chairs:80,slow:2,round:.6},
  light:{name:'light',scale:.6,msaa:0,sharp:.45,glow:0,detail:2.2,least:16,patch:24,farPatch:16,snow:SNOW.light,
    trees:{morph:[5,9],imp:[3.2,30,90],far:1000,shadow:80,solid:true,simple:false},
    shadow:1024,shadowBox:36,every:2,close:5,closeSize:1024,casts:true,farChairs:false,clouds:true,flakes:3000,chairs:110,slow:1,round:.6},
  medium:{name:'medium',scale:.7,msaa:4,sharp:.35,glow:0,detail:2.3,least:8,patch:32,farPatch:24,snow:SNOW.medium,
    trees:{morph:[6,11],imp:[4.4,42,130],far:1700,shadow:95,solid:false,simple:false},
    shadow:1536,shadowBox:48,every:2,close:7,closeSize:1536,casts:true,farChairs:false,clouds:true,flakes:6000,chairs:150,slow:1,round:1},
  high:{name:'high',scale:1,msaa:4,sharp:0,glow:.5,detail:3.2,least:8,patch:32,farPatch:32,snow:SNOW.high,
    trees:{morph:[7,14],imp:[5.2,50,160],far:2300,shadow:95,solid:false,simple:false},
    shadow:2048,shadowBox:60,every:1,close:7,closeSize:2048,casts:true,farChairs:true,clouds:true,flakes:11000,chairs:150,slow:1,round:1}};
export const LAYER={see:0,shadow:1};
export const ORDER={sky:1000,ropes:1100,smoke:1200,spray:1300,glow:1400,snowfall:1500};
const PARTS=[Sky,Far,Ground,Trees,Lifts,Buildings,Body,Crowd,Tracks,Spray,Snowfall,Map3D,Film];
// A material may read at most 16 textures: WebGL 2's limit, and what WebGPU gives unless asked for more. WebGPU asks for as many as the
// graphics chip has, so a material over 16 still draws there, but test.js fails it, because WebGL 2 can't draw it
export const TEXTURES=16;
async function limits(){try{const a=navigator.gpu&&await navigator.gpu.requestAdapter({powerPreference:'high-performance',featureLevel:'compatibility'});
  return a?{maxSampledTexturesPerShaderStage:a.limits.maxSampledTexturesPerShaderStage}:{};}catch{return{};}}

// Why the WebGL 2 path draws though WebGPU is there, or '' when WebGPU does. On Windows with a Qualcomm chip WebGL 2 draws the same picture about a quarter
// faster (Skyline, 1080p, High: 21 against 28 ms, docs/next.md). &webgpu and &webgl choose by hand
async function fallback(o){if(o.webgl)return'asked';if(o.webgpu||!navigator.gpu||!/windows/i.test(navigator.userAgentData?.platform||navigator.userAgent))return'';
  try{const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});return/qualcomm/i.test(a?.info?.vendor||'')?'faster on this chip':'';}catch{return'';}}
// Make the renderer. Returns a maker for the game, or null when the browser can't draw with either WebGPU or WebGL 2
export async function start(canvas,o={}){
  const why=await fallback(o);
  const renderer=new THREE.WebGPURenderer({canvas,antialias:false,alpha:false,depth:false,stencil:false,reversedDepthBuffer:true,forceWebGL:!!why,powerPreference:'high-performance',requiredLimits:why?{}:await limits()});renderer.why=why;
  renderer.onError=e=>console.error('graphics error:',e&&(e.message||e));
  try{await renderer.init();}catch(e){console.error(e);return null;}
  // without reversed depth (WebGL 2 lacking EXT_clip_control) a logarithmic depth still holds 4 cm and 280 km at once
  if(!renderer.reversedDepthBuffer)renderer.logarithmicDepthBuffer=true;
  renderer.toneMapping=THREE.NoToneMapping;renderer.setPixelRatio(1);
  // the sun's near shadows (light.js): on before any material is built, or the shadow nodes come out empty
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  // the stage moves three.js's frame on at every draw, so a frame drawn while the page's loop is held (tests) is drawn in full
  renderer.frameAutoUpdate=false;
  const make=(place,q)=>new Stage(renderer,place,q,o);make.webgpu=renderer.backend.isWebGPUBackend===true;return make;}

const _m=new THREE.Matrix4(),_x=new THREE.Vector3(),_y=new THREE.Vector3(),_z=new THREE.Vector3();
// a mesh cut into squares `cell` metres wide: one mesh for each, sharing its corners (an instanced mesh: the copies standing in each square)
function squares(mesh,cell){const g=mesh.geometry,out=new Map(),list=(x,z)=>{const k=Math.floor(x/cell)+','+Math.floor(z/cell);let l=out.get(k);if(!l)out.set(k,l=[]);return l;};
  const copy=()=>{const h=new THREE.BufferGeometry();for(const[n,a]of Object.entries(g.attributes))h.setAttribute(n,a);return h;};
  if(mesh.isInstancedMesh){for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,_m);list(_m.elements[12],_m.elements[14]).push(i);}
    return[...out.values()].map(ids=>{const h=copy();h.setIndex(g.index);for(const[n,a]of Object.entries(g.attributes))if(a.isInstancedBufferAttribute)h.setAttribute(n,new THREE.InstancedBufferAttribute(new a.array.constructor(ids.flatMap(i=>[...a.array.subarray(i*a.itemSize,(i+1)*a.itemSize)])),a.itemSize,a.normalized));
      const m=new THREE.InstancedMesh(h,mesh.material,ids.length);ids.forEach((i,j)=>{mesh.getMatrixAt(i,_m);m.setMatrixAt(j,_m);});m.computeBoundingSphere();return m;});}
  const P=g.attributes.position,I=g.index.array;for(let t=0;t<I.length;t+=3){const[a,b,c]=[I[t],I[t+1],I[t+2]];list((P.getX(a)+P.getX(b)+P.getX(c))/3,(P.getZ(a)+P.getZ(b)+P.getZ(c))/3).push(a,b,c);}
  return[...out.values()].map(l=>{const h=copy();h.setIndex(new THREE.BufferAttribute(new Uint32Array(l),1));const box=new THREE.Box3();for(const i of l)box.expandByPoint(_x.fromBufferAttribute(P,i));
    h.boundingSphere=box.getBoundingSphere(new THREE.Sphere());h.boundingSphere.radius+=2;return new THREE.Mesh(h,mesh.material);});}
export class Stage{
  constructor(renderer,place,level,o={}){this.isThree=true;this.renderer=renderer;this.place=place;this.o=o;this.webgpu=renderer.backend.isWebGPUBackend===true;this.rand=rand;this.LAYER=LAYER;this.ORDER=ORDER;
    this.q=QUALITY[level]||QUALITY.high;this.k=1;this.look={fov:1.2,fade:1,flash:0};this.film=FILMS[0];this.t=0;this.lampK=0;this.w=this.h=this.outW=this.outH=16;
    renderer.onDeviceLost=info=>{console.error('graphics device lost:',info&&info.message);this.onLost&&this.onLost(info);};
    const s=this.scene=new THREE.Scene();s.name='mountain';const c=this.camera=new THREE.PerspectiveCamera(60,1,NEAR,FAR);c.name='eye';
    this.shared=new Shared(this);this.light=new Light(this);
    this.scenePass=pass(s,c,{samples:this.q.msaa});this.scenePass.setResolutionScale(this.q.scale);Resolve.set(this.scenePass.renderTarget,this.webgpu);if(this.webgpu)this.resolve=new Resolve(this);
    this.pipeline=new THREE.RenderPipeline(renderer);this.pipeline.outputColorTransform=false;
    this.objects=new Map();this.list=[];this.part={};for(const P of PARTS){const p=new P(this);this.list.push(p);this.part[P.id]=p;}
    // what the game logic calls into, in place of today's Body, Tracks, Spray and Flakes
    this.kit={body:this.part.body,tracks:this.part.tracks,spray:this.part.spray,flakes:this.part.snowfall};this.trees=this.part.trees;
    this.planes=[[0,0,0],[0,0,0],[0,0,0],[0,0,0]];this.offset=[0,0,0];
    this.f={t:0,dt:0,cam:null,fov:1,near:NEAR,far:FAR,E:null,X:null,s:null,doll:null,view:'eyes',place,q:this.q,w:16,h:16,planes:this.planes};}
  // put an object in the picture for a part. shadow: true to cast the sun's shadow as well, 'only' to cast it and not be seen
  add(part,obj,o={}){const id=part.constructor.id;obj.userData.part=id;if(!obj.name)obj.name=id;
    // a material's shader is kept by the level it was built for too, so level() can have it built again
    const m=obj.material;if(m&&!m.userData.byLevel){m.userData.byLevel=true;const key=m.customProgramCacheKey;m.customProgramCacheKey=()=>key.call(m)+this.q.name;}
    if(o.shadow){obj.castShadow=true;obj.layers.enable(LAYER.shadow);if(o.shadow==='only')obj.layers.disable(LAYER.see);}
    this.scene.add(obj);let l=this.objects.get(id);if(!l)this.objects.set(id,l=[]);l.push(obj);return obj;}
  remove(part,obj){const l=this.objects.get(part.constructor.id);if(l){const i=l.indexOf(obj);if(i>=0)l.splice(i,1);}obj.removeFromParent();}
  // the shadow of a big spread-out thing: copies of it cut into squares, drawn only into the sun's shadow maps, so that only the squares near their
  // boxes are drawn there. The thing itself no longer casts. Returns the copies, which the part takes away with it
  shadowSquares(part,mesh){mesh.castShadow=false;return squares(mesh,80).map(c=>{c.name=mesh.name+', shadow';return this.add(part,c,{shadow:'only'});});}
  load(){this.shared.load();this.lamps(this.place);this.pending=[];for(const p of this.list){const r=p.load&&p.load();if(r&&r.then)this.pending.push(r);}}
  // everything compiled before the first frame, so skiing doesn't start with a stutter
  async ready(){await Promise.all(this.pending||[]);await this.renderer.compileAsync(this.scene,this.camera);performance.mark('ski:compiled');
    if(this.o.test){const m=await import('./test.js');m.attach(this);}}
  level(name){const q=QUALITY[name]||QUALITY.high;if(q===this.q)return;this.q=q;this.f.q=q;const sp=this.scenePass,rt=sp.renderTarget;sp.options.samples=q.msaa;rt.samples=q.msaa;Resolve.set(rt,this.webgpu);rt.dispose();sp.setResolutionScale(q.scale*this.k);
    this.light.quality(q);for(const p of this.list)p.quality&&p.quality(q);this.scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});}
  resize(w,h){this.outW=w;this.outH=h;this.renderer.setSize(w,h,false);this.sized();}
  // the scene's share of the level's resolution, .5 to 1 (js/power.js). Only the scene pass changes, so the canvas and the menu stay sharp
  fit(k){k=Math.min(1,Math.max(.5,+k||1));if(k===this.k)return;this.k=k;this.scenePass.setResolutionScale(this.q.scale*k);this.sized();}
  sized(){const s=this.q.scale*this.k;this.w=Math.max(16,Math.round(this.outW*s));this.h=Math.max(16,Math.round(this.outH*s));this.f.w=this.w;this.f.h=this.h;for(const p of this.list)p.resize&&p.resize(this.w,this.h);}
  snow(){this.shared.heights();this.light.snow();for(const p of this.list)p.snow&&p.snow();}
  era(place){this.place=place;this.f.place=place;this.shared.era(place);this.light.era(place);this.lamps(place);for(const p of this.list)p.era&&p.era(place);}
  // the night lamps' light over the lit runs (js/lamps.js), read in light.js: rgb colour, a strength over the map's scale. Empty and off where a place has none
  lamps(place){const L=this.light,M=place.lampMap;if(!L.tLamp)return;if(M)fill(L.tLamp,M.data,M.w,M.h);else if(L.tLamp.image.width!==1)fill(L.tLamp,new Uint8Array(4),1,1);this.lampK=M?M.scale??2:0;}
  // the eye: today's camera, with the same widening of view on narrow windows
  eye(cam){const c=this.camera,asp=this.w/this.h,ty=Math.tan(this.look.fov/2/Math.max(1,1.25/asp)),tx=ty*asp,{p,f,r,u}=cam;c.fov=2*Math.atan(ty)*180/Math.PI;c.aspect=asp;c.near=NEAR;c.far=FAR;c.updateProjectionMatrix();
    _m.makeBasis(_x.set(r[0],r[1],r[2]),_y.set(u[0],u[1],u[2]),_z.set(-f[0],-f[1],-f[2]));c.quaternion.setFromRotationMatrix(_m);const o=this.offset;c.position.set(p[0]+o[0],p[1]+o[1],p[2]+o[2]);c.updateMatrixWorld(true);
    // the four sides of the view, facing inward, for choosing what to draw
    const P=this.planes,nrm=(o,a,b,k)=>{const x=a[0]*k+b[0],y=a[1]*k+b[1],z=a[2]*k+b[2],l=Math.hypot(x,y,z)||1;o[0]=x/l;o[1]=y/l;o[2]=z/l;},neg=v=>[-v[0],-v[1],-v[2]];
    nrm(P[0],f,r,tx);nrm(P[1],f,neg(r),tx);nrm(P[2],f,u,ty);nrm(P[3],f,neg(u),ty);return c;}
  render(cam,E,X,dt){this.renderer.updateFrame(dt);this.t+=dt;const f=this.f;f.t=E.t;f.dt=dt;f.cam=cam;f.E=E;f.X=X;f.s=X.s||null;f.doll=X.doll||null;f.view=X.view||'eyes';
    this.eye(cam);f.fov=this.camera.fov*Math.PI/180;this.shared.frame(f);this.light.frame(f);if(this.light.lampOn)this.light.lampOn.value=this.lampK*(E.night||0);for(const p of this.list)p.frame(f);this.pipeline.render();}
  dispose(){for(const p of this.list)p.dispose&&p.dispose();this.light.dispose();this.shared.dispose();this.pipeline.dispose();}
}
