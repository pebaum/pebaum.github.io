// Falling snow near the eye: three boxes of flakes that move with you (a few metres, tens of metres, and far off), carried by the wind,
// each flake tumbling a little and drawn as a short streak along its path across the view, so speed and wind show.
// Gusts sweep through it as denser sheets. Lit by the sun where it reaches, glowing when the sun is behind it, and by the sky.
// Nothing in it changes at random from frame to frame: every flake's place is worked out from game time and its own number.
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,vec2,vec3,vec4,instanceIndex,positionGeometry,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,screenSize,varying,texture,
  mix,dot,length,normalize,max,min,pow,fract,sin,cos,mod,select,smoothstep} from 'three/tsl';
import {ss} from './shared.js';

const COUNT={light:3000,medium:6000,high:11000},BOX=[7,22,64],SHARE=[.30,.68];   // flakes for each quality; the three boxes, and where each begins in the list

export default class Snowfall{
  static id='snowfall';
  constructor(stage){this.stage=stage;const S=stage.shared,L=stage.light;this.fall=[0,0,0];this.amt=0;this.vel=[0,0,0];this.v=[0,-1,0];
    this.uOff=uniform(new THREE.Vector3());this.uVel=uniform(new THREE.Vector3());this.uAmt=uniform(0);this.uN=uniform(1);this.uBig=uniform(0);this.uFine=uniform(0);
    const g=this.geo=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    const m=this.mat=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});m.name='falling snow';
    const vCol=varying(vec4(0),'vSnow'),vUV=varying(vec2(0),'vSnowUV');
    const h=k=>fract(sin(float(instanceIndex).mul(k).add(k*.731)).mul(43758.5453));
    m.vertexNode=Fn(()=>{const i=float(instanceIndex),n=this.uN,box=select(i.lessThan(n.mul(SHARE[0])),float(BOX[0]),select(i.lessThan(n.mul(SHARE[1])),float(BOX[1]),float(BOX[2]))).toVar();
      const s=vec3(h(1.13),h(2.37),h(3.71)).toVar(),c=mod(s.mul(box).sub(this.uOff),box).sub(box.mul(.5)).toVar();
      // a gentle tumble, slower and wider for the big flakes of a flurry
      const T=S.T,fl=mix(.22,.42,this.uBig);c.addAssign(vec3(sin(T.mul(.9).add(i)),sin(T.mul(.7).add(i.mul(2))).mul(.5),cos(T.mul(.8).add(i))).mul(fl));
      const w=cameraPosition.add(c).toVar(),VP=cameraProjectionMatrix.mul(cameraViewMatrix),a=VP.mul(vec4(w,1)).toVar(),b=VP.mul(vec4(w.add(this.uVel.mul(.024)),1));
      const asp=vec2(screenSize.x.div(screenSize.y),1),d=b.xy.div(max(b.w,.2)).sub(a.xy.div(max(a.w,.05))).mul(asp),l=min(length(d),.09),tt=select(l.greaterThan(1e-4),d.div(max(l,1e-4)),vec2(1,0)),nn=vec2(tt.y.negate(),tt.x);
      const size=mix(.010,.022,s.z.mul(s.z)).mul(mix(1,2.2,this.uBig)).mul(mix(1,.45,this.uFine)).mul(mix(1,1.35,L.over)),wd=size.div(max(a.w,.05)).mul(1.5),w2=max(wd,float(1.7).div(screenSize.y)),q=positionGeometry.xy;
      const off=tt.mul(q.x).mul(w2.add(l.mul(.5))).add(nn.mul(q.y).mul(w2)).div(asp);
      // the light on it: the sun where it reaches, brighter with the sun behind it, and the sky
      const dir=normalize(c),cs=max(dot(dir,L.sunD),0),sun=L.reach(w.xz,1).mul(L.lit1),lit0=L.sunC.mul(sun).mul(pow(cs,5).mul(.9).add(pow(cs,24).mul(.35)).add(.3)).add(L.shC.mul(.72)).mul(1.5);
      // under a grey sky a flake is lit by the sky round it, a little less than the bright air behind it: grey specks against the sky, white against the trees, as the eye sees them
      const lit=mix(lit0,L.hazeC(dir).mul(.74),L.over.mul(.9));
      // gusts: denser sheets of snow sweeping through with the wind
      const gust=S.noise.sample(w.xz.add(S.drift.mul(vec2(1,.35)).mul(1.3)).div(46)).level(0).r,sheet=smoothstep(.25,.75,gust).mul(.9).add(.45);
      const dd=length(c),fade=ss(box.mul(.5),box.mul(.34),dd).mul(ss(.3,1.1,a.w)).mul(min(1,wd.div(w2))).mul(min(1,w2.div(w2.add(l.mul(.35))).mul(1.5)));
      vCol.assign(vec4(lit,this.uAmt.mul(fade).mul(sheet)));vUV.assign(q);
      return select(a.w.lessThan(.3),vec4(2,2,2,1),vec4(a.xy.add(off.mul(a.w)),a.z,a.w));})();
    m.colorNode=Fn(()=>{const r=dot(vUV,vUV),k=max(float(1).sub(r),0),al=vCol.w.mul(k.mul(k)).mul(.92);return vec4(vCol.rgb.mul(al),al);})();
    const mesh=this.mesh=new THREE.Mesh(g,m);mesh.name='falling snow';mesh.frustumCulled=false;mesh.renderOrder=stage.ORDER.snowfall;mesh.visible=false;stage.add(this,mesh);this.quality(stage.q);}
  quality(q){this.n=COUNT[q.name]||COUNT.high;this.uN.value=this.n;}
  // the game calls this every step, as it did today's Flakes: where the eye is, how it moves, the wind, how much snow falls
  step(dt,cam,vel,w,amt){const v=[w[0]*.8,-1.0-.02*Math.hypot(w[0],w[2]),w[2]*.8],P=BOX[0]*BOX[1]*BOX[2];for(let i=0;i<3;i++)this.fall[i]=(this.fall[i]+v[i]*dt)%P;
    this.cam=cam;this.vel=vel||[0,0,0];this.v=v;this.amt=amt;}
  frame(f){const on=this.amt>.02;this.mesh.visible=on;if(!on)return;const c=this.cam||f.cam.p,E=f.E;
    this.uOff.value.set(c[0]-this.fall[0],c[1]-this.fall[1],c[2]-this.fall[2]);this.uVel.value.set(this.v[0]-this.vel[0],this.v[1]-this.vel[1],this.v[2]-this.vel[2]);
    this.uAmt.value=Math.min(.95,.45+this.amt*.5);this.uFine.value=ssj(4,12,E.wind);this.uBig.value=E.wind<4?ssj(.05,.35,this.amt)*(1-ssj(.55,.8,this.amt)):0;
    this.geo.instanceCount=Math.floor(this.n*Math.min(1,.12+this.amt*.88));}
  dispose(){this.geo.dispose();this.mat.dispose();}
}
const ssj=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
