// The sky: the colour of the air itself in every direction (light.js and atmosphere.js), the sun or the moon, thin high cloud and rounded lower cloud
// with lit edges, and at night the milky way and a faint aurora. Drawn last among solid things, on a sphere round the eye, so it only fills what's left.
import * as THREE from 'three/webgpu';
import {Fn,If,uniform,float,vec2,vec3,vec4,texture,attribute,positionGeometry,positionWorld,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,screenSize,Loop,mix,clamp,dot,normalize,exp,pow,max,min,step,select} from 'three/tsl';
import {ss} from './shared.js';
import {stars} from '../sky.js';

export default class Sky{
  static id='sky';
  constructor(stage){this.stage=stage;this.cl=uniform(new THREE.Vector4());this.stars=uniform(0);this.moon=uniform(0);this.aurora=uniform(0);this.moonD=uniform(new THREE.Vector3(0,1,0));this.flat=uniform(new THREE.Vector4(0,0,0,0));
    const m=this.mat=new THREE.MeshBasicNodeMaterial();m.name='sky';m.side=THREE.BackSide;m.depthWrite=false;m.colorNode=this.paint();
    const mesh=this.mesh=new THREE.Mesh(new THREE.SphereGeometry(1,48,24),m);mesh.scale.setScalar(250000);mesh.frustumCulled=false;mesh.renderOrder=stage.ORDER.sky;mesh.name='sky';stage.add(this,mesh);
    // the stars: today's 2600, each a small soft point a pixel and a half or more across, fixed in the sky so they never crawl
    const st=stars(),n=st.pos.length/3,g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('aDir',new THREE.InstancedBufferAttribute(st.pos,3));g.setAttribute('aCol',new THREE.InstancedBufferAttribute(st.col,4));g.instanceCount=n;
    const sm=this.starMat=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});sm.name='stars';
    const dir=attribute('aDir','vec3'),col=attribute('aCol','vec4'),corner=positionGeometry.xy;
    sm.vertexNode=Fn(()=>{const p=cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(cameraPosition.add(dir.mul(200000)),1)).toVar(),px=col.w.sub(1.5).mul(.22).add(.85).mul(screenSize.y.div(1080).max(.7));
      p.xy.addAssign(corner.mul(px).div(screenSize).mul(2).mul(p.w));return p;})();
    sm.colorNode=Fn(()=>{const q=corner,a=exp(dot(q,q).mul(-3.2));return vec4(col.rgb.mul(this.stars).mul(ss(0,.16,dir.y)).mul(a).mul(col.w.mul(.55).add(.6)),1);})();
    const sp=this.starMesh=new THREE.Mesh(g,sm);sp.name='stars';sp.frustumCulled=false;sp.renderOrder=stage.ORDER.sky+1;stage.add(this,sp);}
  paint(){const S=this.stage.shared,L=this.stage.light,K=this;return Fn(()=>{const d=normalize(positionWorld.sub(cameraPosition)).toVar(),y=max(d.y,0).toVar();
    const sh=normalize(L.sunD.xz.add(1e-5)).toVar(),s=max(dot(d,L.sunD),0).toVar();
    // (one read of noise a cloud at the lowest level, evened out, or two)
    const fb=(p,l)=>this.stage.q.clouds?S.noise.sample(p).level(l).r.mul(.62).add(S.noise.sample(p.mul(3.1).add(.37)).level(l).g.mul(.38)):S.noise.sample(p).level(l).r.mul(.8).add(.1);
    const c=L.skyC(d).toVar();c.addAssign(L.glow.mul(pow(s,8)).mul(.10).mul(K.moon.oneMinus()));
    // the sun as the air lets it through, or the moon
    const st=max(dot(d,L.trueSun),0).toVar(),sc=L.atm.sunAt(L.trueSun).mul(1.75).mul(L.over.mul(-.985).add(1)).toVar();
    const sun=sc.mul(pow(st,900).mul(.9).add(pow(st,90).mul(.08))).add(sc.mul(ss(.99965,.99988,st)).mul(14));
    const ms=max(dot(d,K.moonD),0).toVar(),low=ss(.02,.3,K.moonD.y),mt=mix(vec3(1.7,.98,.55),vec3(1.35,1.4,1.5),low),mc=c.add(mix(vec3(.9,.7,.5),vec3(.75,.83,1),low).mul(pow(ms,1400).mul(.35).add(pow(ms,90).mul(.05))));
    const mp=d.sub(K.moonD.mul(dot(d,K.moonD))),moon=mix(mc,mt.mul(S.noise.sample(mp.xz.mul(55).add(mp.y.mul(31))).level(0).r.mul(.25).add(.82)),ss(.99985,.9999,ms));
    c.assign(select(K.moon.greaterThan(.5),moon,c.add(sun)));
    // a ring of light 22 degrees round the sun or the moon when thin ice cloud is up: reddish inside, bluish out
    const ang=st.acos().mul(180/Math.PI),ri=ang.sub(22).toVar(),ring=exp(ri.mul(ri).mul(-.7)).add(exp(ri.add(.9).mul(ri.add(.9)).mul(-1.1)).mul(.35));
    const hk=K.cl.y.mul(ss(.25,.6,K.cl.y)).mul(K.cl.z.oneMinus()).mul(ss(.0,.25,d.y.add(.1)));
    c.addAssign(sc.mul(vec3(1.05,.95,.9)).add(vec3(.02,.04,.08)).mul(ring).mul(hk).mul(.5).mul(mix(vec3(1.15,.95,.8),vec3(.85,.95,1.15),ss(-1.2,1.2,ri))));
    // the milky way, and slow curtains of aurora low in the north (read only when the stars are out)
    const a=d.xz.div(d.y.add(.35)),md=dot(d,normalize(vec3(.62,.30,-.72))).mul(3.4),mw=exp(md.mul(md).negate());
    If(K.stars.greaterThan(0),()=>{c.addAssign(vec3(.040,.046,.075).mul(mw).mul(S.noise.sample(a.mul(.35)).level(0).r.mul(1.1).add(.35)).mul(K.stars).mul(step(-.02,d.y)));
      If(K.aurora.greaterThan(0),()=>{const au=vec3(0).toVar(),T=S.T;Loop(14,({i})=>{const f=float(i).div(13),q=d.xz.div(max(d.y.add(.06),.05)).mul(f.mul(.42).add(1)),w=S.noise.sample(vec2(q.x.mul(.055).add(T.mul(.0011)),q.y.mul(.018).sub(T.mul(.0007)))).level(0).r;
          const z=w.sub(.5).mul(20);au.addAssign(exp(z.mul(z).negate()).mul(mix(vec3(.05,.55,.3),vec3(.3,.16,.62),f)).mul(exp(f.mul(-2.6))));});
        c.addAssign(au.mul(.085).mul(ss(-.05,.75,d.z.negate())).mul(ss(.01,.16,d.y)).mul(exp(y.mul(-1.2))).mul(K.stars).mul(K.aurora));});});
    // thin high cloud, then rounded lower cloud, brighter on the side that faces the light
    const p=d.xz.div(d.y.add(.09)).toVar(),q=p.mul(.055).add(S.drift.mul(.00004)).toVar();
    If(K.cl.y.greaterThan(0),()=>{const fa=fb(q.mul(vec2(1,2.3)).add(S.noise.sample(q.mul(.5)).level(1).rg.mul(.35)),1);
      const k=ss(.52,.92,fa.add(K.cl.y.mul(.22))).mul(K.cl.y).mul(ss(0,.13,d.y)).mul(step(.005,d.y));c.assign(mix(c,mix(L.hor.mul(1.02),L.sunC.mul(.34).add(L.shC.mul(.55)),.55).add(L.glow.mul(pow(s,5)).mul(.35)),k.mul(.72)));});
    If(K.cl.x.greaterThan(.01),()=>{const r=p.mul(.20).add(S.drift.mul(.00022)).add(4.7).toVar(),n=fb(r,0).toVar(),n2=fb(r.add(sh.mul(.020)),0),th=mix(.74,.30,K.cl.x).toVar(),k2=ss(th,th.add(.17),n).mul(ss(.015,.11,d.y)).mul(step(.005,d.y));
      const li=clamp(n.sub(n2).mul(4.2).add(.55),0,1),dn=ss(th,th.add(.45),n),lc=mix(L.shC.mul(.80).add(L.hor.mul(.12)),L.sunC.mul(.40).add(L.shC.mul(.45)),li.mul(dn.mul(-.45).add(1))).add(L.glow.mul(pow(s,6)).mul(.5).mul(dn.oneMinus()));
      c.assign(mix(c,lc,k2.mul(.92)));});
    c.assign(mix(c,mix(L.hor,L.shC.mul(.86),.5),K.cl.z.mul(.86)));c.assign(mix(c,L.hazeC(d),ss(0,-.05,d.y)));
    const o=min(L.airSky(c,d.mul(9e4),9e4),vec3(select(K.moon.greaterThan(.5),3,12)));return vec4(mix(o,K.flat.xyz,K.flat.w),1);})();}
  // the aurora: about four minutes in every forty of night, the first after an hour and more
  frame(f){const E=f.E,p=f.cam.p;this.mesh.position.set(p[0],p[1],p[2]);this.mesh.updateMatrixWorld();this.cl.value.set(E.puffs*(1-E.over*.3),E.high,E.over,0);this.stars.value=E.stars;this.moon.value=E.moon?1:0;const at=(E.t||0)/60;this.aurora.value=sj(.75,.9,Math.sin(at*.23+1.9)*Math.sin(at*.083+.6));if(E.moonD)this.moonD.value.set(E.moonD[0],E.moonD[1],E.moonD[2]);this.starMesh.visible=E.stars>.01;}
  dispose(){this.mesh.geometry.dispose();this.mat.dispose();this.starMesh.geometry.dispose();this.starMat.dispose();}
}
const sj=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
