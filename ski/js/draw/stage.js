// The new picture: three.js r188 drawing with WebGPU, or with WebGL 2 where the browser has no WebGPU.
// One camera and one depth for everything, from the gloves 4 cm away to the mountains 280 km away.
// The parts of the picture are listed in PARTS, in the order they are called. docs/draw.md says how they plug in.
import * as THREE from 'three/webgpu';
import {pass} from 'three/tsl';
import {Shared,fill} from './shared.js';import {Light} from './light.js';import {Resolve} from './resolve.js';
import Sky from './sky.js';import Far from './far.js';import Ground from './ground.js';import Trees from './trees.js';import Lifts from './lifts.js';import Buildings from './buildings.js';import Body from './body.js';import Crowd from './crowd.js';import {Tracks,Spray} from './tracks.js';import Snowfall from './snowfall.js';import Map3D from './map3d.js';import Film from './film.js';
import {FILMS} from '../film.js';import {rand} from '../rand.js';

export const NEAR=.04,FAR=280000;
// detail: how near a square of ground may come before it splits; least: the smallest square; trees drawn whole to treeNear, simpler to treeMid,
// and painted into the ground beyond; the sun's shadow box, half its width in metres
export const QUALITY={
  light:{name:'light',scale:.75,msaa:0,detail:2.4,least:16,treeNear:26,treeMid:170,treeFar:200,shadow:1024,shadowBox:36},
  medium:{name:'medium',scale:1,msaa:4,detail:2.8,least:8,treeNear:34,treeMid:260,treeFar:300,shadow:1536,shadowBox:48},
  high:{name:'high',scale:1,msaa:4,detail:3.2,least:8,treeNear:50,treeMid:380,treeFar:440,shadow:2048,shadowBox:60}};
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
  return(place,q)=>new Stage(renderer,place,q,o);}

const _m=new THREE.Matrix4(),_x=new THREE.Vector3(),_y=new THREE.Vector3(),_z=new THREE.Vector3();
export class Stage{
  constructor(renderer,place,level,o={}){this.isThree=true;this.renderer=renderer;this.place=place;this.o=o;this.webgpu=renderer.backend.isWebGPUBackend===true;this.rand=rand;this.LAYER=LAYER;this.ORDER=ORDER;
    this.q=QUALITY[level]||QUALITY.high;this.look={fov:1.2,fade:1,flash:0};this.film=FILMS[0];this.t=0;this.lampK=0;this.w=this.h=this.outW=this.outH=16;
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
    if(o.shadow){obj.castShadow=true;obj.layers.enable(LAYER.shadow);if(o.shadow==='only')obj.layers.disable(LAYER.see);}
    this.scene.add(obj);let l=this.objects.get(id);if(!l)this.objects.set(id,l=[]);l.push(obj);return obj;}
  remove(part,obj){const l=this.objects.get(part.constructor.id);if(l){const i=l.indexOf(obj);if(i>=0)l.splice(i,1);}obj.removeFromParent();}
  load(){this.shared.load();this.lamps(this.place);this.pending=[];for(const p of this.list){const r=p.load&&p.load();if(r&&r.then)this.pending.push(r);}}
  // everything compiled before the first frame, so skiing doesn't start with a stutter
  async ready(){await Promise.all(this.pending||[]);await this.renderer.compileAsync(this.scene,this.camera);performance.mark('ski:compiled');
    if(this.o.test){const m=await import('./test.js');m.attach(this);}}
  level(name){const q=QUALITY[name]||QUALITY.high;if(q===this.q)return;this.q=q;this.f.q=q;const sp=this.scenePass,rt=sp.renderTarget;sp.options.samples=q.msaa;rt.samples=q.msaa;Resolve.set(rt,this.webgpu);rt.dispose();sp.setResolutionScale(q.scale);
    this.light.quality(q);for(const p of this.list)p.quality&&p.quality(q);}
  resize(w,h){this.outW=w;this.outH=h;const R=this.renderer;R.setSize(w,h,false);this.w=Math.max(16,Math.round(w*this.q.scale));this.h=Math.max(16,Math.round(h*this.q.scale));this.f.w=this.w;this.f.h=this.h;for(const p of this.list)p.resize&&p.resize(this.w,this.h);}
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
