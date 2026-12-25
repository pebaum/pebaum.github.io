// How every surface is lit: the sun, the sky, light off the snow, how far the sun reaches, the shadows of near things,
// the haze, the sea of cloud in the valleys, and the lamps. Every part lights itself through here, so one change relights the picture.
// The light on surfaces is painted, as in today's picture (js/shade.js and js/look.js): colours chosen for each hour. The sky and the haze
// come from the air itself (atmosphere.js) on a clear day, and lean on the painted colours under cloud and at night.
//   lit(colour, sun angle, facing up, sun reach, open sky, wrap)   the light on a surface
//   sunReach(p, k)   0..1, sun reaching ground point p here, near shadows included. k: 0 at the forest floor, 1 as tall as the trees. reach(p, k) without near shadows
//   litN(colour, normal, sun reach, open sky, wrap)   the same with the whole normal: the sky by direction, how much sky the spot sees, and the light
//      sent back by sunlit slopes nearby. Prefer it wherever the normal is known
//   air(colour, from eye, distance)   haze and the sea of cloud between the eye and a point. airSky() for the sky itself
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,vec2,vec3,vec4,texture,uv,If,Loop,Break,mix,clamp,dot,normalize,length,exp,pow,max,min,abs,log2,sin,cos,select,cameraPosition,positionWorld,shadow} from 'three/tsl';
import {ss,muv,rim,dataTex} from './shared.js';
import {Atmosphere} from './atmosphere.js';

const v3=()=>uniform(new THREE.Vector3()),v4=()=>uniform(new THREE.Vector4());
export class Light{
  static id='light';
  constructor(stage){this.stage=stage;const S=this.S=stage.shared;
    // the colours of the day, from look.js
    this.sunD=v3();this.sunC=v3();this.shC=v3();this.upC=v3();this.zen=v3();this.hor=v3();this.glow=v3();this.fa=v3();this.fs=v3();this.air4=v4();this.sea=v4();this.glint=uniform(0);
    this.over=uniform(0);this.night=uniform(0);this.lit1=uniform(1);this.puffs=uniform(0);this.ag=v3();this.agY=uniform(new THREE.Vector2(1500,2200));
    // the air itself: the sky's colour in every direction, worked out from how sunlight scatters
    this.atm=new Atmosphere(S);this.trueSun=uniform(new THREE.Vector3(0,1,0));this.skyK=uniform(9);this.aure=uniform(.65);this.dusk=uniform(0);
    // the lamps: one light map over the lit runs (rgb light, a strength for the night), empty until night skiing fills it
    this.tLamp=dataTex(new Uint8Array(4),1,1,THREE.RGBAFormat,THREE.UnsignedByteType,{name:'lamps'});this.lamp=texture(this.tLamp);this.lampOn=uniform(0);this.LAMP=.7;   // the lamps as lamps.js aims them (about 1.2 on the snow), brought down so a pool's middle sits at about 205 of 255
    // the sun's shadow of near things: trees, the skier, lifts and buildings mark themselves with stage.add(part, object, {shadow})
    const sun=this.sun=new THREE.DirectionalLight(0xffffff,1);sun.name='sun';sun.castShadow=true;sun.shadow.camera.layers.set(stage.LAYER.shadow);sun.shadow.bias=-.00005;sun.shadow.normalBias=.07;
    stage.renderer.shadowMap.enabled=true;stage.renderer.shadowMap.type=THREE.PCFShadowMap;
    // and a second, small box round the skier, with texels under a centimetre: shadows sharp where they touch what casts them (the feet, a pole's foot)
    const sun2=this.sun2=new THREE.DirectionalLight(0xffffff,1);sun2.name='sun, close';sun2.castShadow=true;sun2.shadow.camera.layers.set(stage.LAYER.shadow);sun2.shadow.bias=-.00004;sun2.shadow.normalBias=.012;
    stage.scene.add(sun,sun.target,sun2,sun2.target);this.box=v3();this.bx=v3();this.by=v3();this.bs=uniform(50);this.box2=v3();this.bs2=uniform(7);this.quality(stage.q);this.near=shadow(sun);this.near2=shadow(sun2);
    // how far the sun reaches over the mountain, baked when it moves: red with the ground alone, green with the forest and anything built
    this.bake=[0,1].map(i=>{const t=new THREE.RenderTarget(1024,1024,{type:THREE.UnsignedByteType,depthBuffer:false});t.texture.name='sun reach '+i;return t;});this.bk=0;this.bkey='';
    this.reachA=texture(this.bake[0].texture);this.reachB=texture(this.bake[1].texture);this.reachK=uniform(1);this.bakeMat=this.baker();
    // what every material reads: the reach as it stands (red, green) and the open sky (blue), one texture
    this.now=new THREE.RenderTarget(1024,1024,{type:THREE.UnsignedByteType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});this.now.texture.name='sun reach and open sky';this.reachT=texture(this.now.texture);
    // the same over the middle map, out to 25 km, for the far mountains: their valleys fall into the shadows of their ridges
    this.farT=new THREE.RenderTarget(1024,1024,{type:THREE.UnsignedByteType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});this.farT.texture.name='sun reach far';this.farReachT=texture(this.farT.texture);
    // how much of the sky each spot sees (red), worked out once from the heights and the forest; and the light that sunlit snow sends back, blurred over 50 m or so
    const rt=(n,type,name)=>{const t=new THREE.RenderTarget(n,n,{type,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});t.texture.name=name;return t;};
    this.svT=rt(1024,THREE.UnsignedByteType,'open sky');this.bT=[0,1,2].map(i=>rt(256,THREE.HalfFloatType,'light off the snow '+i));this.svKey='';
    this.sv=texture(this.svT.texture);this.bounce=texture(this.bT[2].texture);this.sums();this.bakers();
    this.nowMat=new THREE.NodeMaterial();this.nowMat.name='sun reach as it stands';this.nowMat.fragmentNode=Fn(()=>{const u=uv();return vec4(mix(this.reachA.sample(u).level(0).rg,this.reachB.sample(u).level(0).rg,this.reachK),this.sv.sample(u).level(0).r,this.bounce.sample(u).level(0).r);})();}
  // the wide map (q.shadow) is drawn again every q.every frames, the close one (q.close) every frame; a level may leave either out
  quality(q){const s=this.sun.shadow,c=s.camera,B=q.shadowBox||1,n=q.shadow||1;this.sun.castShadow=!!q.shadow;s.autoUpdate=false;s.mapSize.set(n,n);c.left=c.bottom=-B;c.right=c.top=B;c.near=1;c.far=1200;c.updateProjectionMatrix();this.B=B;
    const s2=this.sun2.shadow,c2=s2.camera,B2=this.B2=q.close||1,n2=q.close?q.closeSize:1;this.sun2.castShadow=!!q.close;s2.mapSize.set(n2,n2);c2.left=c2.bottom=-B2;c2.right=c2.top=B2;c2.near=520;c2.far=680;c2.updateProjectionMatrix();this.drawn=null;}
  sums(){const L=this,S=this.S;
    // today's lit(): sun with a wrap round the edge, and the sky above, darker where the sun already falls. Plus the lamps where they shine
    // the pink light on high ground facing the sun just after it has set (and before it rises): the peaks glow while the valley is blue
    this.afterglow=(alb,nl)=>alb.mul(L.ag).mul(ss(L.agY.x,L.agY.y,positionWorld.y)).mul(clamp(nl.add(.25),0,1));
    // the light with the whole normal N: the sun; the sky by direction, brighter on the side that faces the sun and bluer away from it, seen through
    // as much open sky as the spot has; and in the folds, the light that sunlit snow nearby sends back
    this.litNFn=Fn(([alb,N,vis,ao,wrap])=>{const p=positionWorld.xz,u=muv(p,S.map),w1=rim(p,S.map,250),nl=dot(N,L.sunD),d=clamp(nl.add(wrap).div(float(wrap).add(1)),0,1).toVar(),s=d.mul(vis).toVar();
      const V=mix(1,L.reachT.sample(u).level(0).b,w1).toVar(),sl=dot(N.xz,normalize(L.sunD.xz.add(vec2(1e-4,0)))).mul(L.lit1),dw=N.y.mul(-.5).add(.5);
      const sky=mix(L.upC,L.shC,N.y.mul(.5).add(.5)).add(L.shC.mul(.62).add(mix(L.hor,L.glow,.3).mul(.16)).mul(max(sl,0)).mul(.55)).sub(L.shC.mul(vec3(.2,.1,0)).mul(max(sl.negate(),0)).mul(.5)).max(0);
      const bnc=L.reachT.sample(u).level(0).a,back=L.sunC.mul(bnc).add(L.shC.mul(.9)).mul(.88).mul(max(V.oneMinus(),dw.mul(.5))).mul(.7).mul(w1);
      const c=alb.mul(L.sunC.mul(s).mul(d.oneMinus().mul(.3).add(1)).add(sky.mul(mix(1,V,.55)).add(back).mul(ao).mul(ss(0,.55,s).mul(-.48).add(1)))).toVar();
      c.addAssign(L.afterglow(alb,nl));If(L.lampOn.greaterThan(0),()=>{const lp=L.lamp.sample(u).level(0);c.addAssign(alb.mul(lp.rgb).mul(lp.a.mul(L.lampOn).mul(L.LAMP)).mul(N.y.mul(.4).add(.6)));});return c;});
    this.lit=Fn(([alb,nl,ny,vis,ao,wrap])=>{const d=clamp(nl.add(wrap).div(float(wrap).add(1)),0,1).toVar(),s=d.mul(vis).toVar();
      const c=alb.mul(L.sunC.mul(s).mul(d.oneMinus().mul(.3).add(1)).add(mix(L.upC,L.shC,ny.mul(.5).add(.5)).mul(ao).mul(ss(0,.55,s).mul(-.48).add(1)))).toVar();
      c.addAssign(L.afterglow(alb,nl));If(L.lampOn.greaterThan(0),()=>{const lp=L.lamp.sample(muv(positionWorld.xz,S.map)).level(0);c.addAssign(alb.mul(lp.rgb).mul(lp.a.mul(L.lampOn).mul(L.LAMP)).mul(ny.mul(.4).add(.6)));});return c;});
    // the sky toward d: the air's own colour on a clear day, the painted colours of look.js under cloud and at night
    this.painted=Fn(([d])=>{const y=max(d.y,0),h=normalize(d.xz.add(1e-5)),sh=normalize(L.sunD.xz.add(1e-5)),az=max(dot(h,sh),0);
      return mix(mix(L.hor,L.zen,float(1).sub(exp(y.mul(-3.1)))),L.glow,exp(y.mul(-5.5)).mul(pow(az,3).mul(.82).add(.18)).mul(.72));});
    // the sky's colours are look.js's, chosen by eye. The air adds what a painted gradient can't: the bright ring round the sun, and the warm band
    // under a low sun, as the light the air sends toward the eye beyond what it sends at the same height a quarter turn away from the sun
    this.skyC=Fn(([d])=>{const sh=normalize(L.trueSun.xz.add(vec2(1e-5,0))),hl=length(d.xz),q=vec3(sh.y.negate().mul(hl),d.y,sh.x.mul(hl));
      const ex=max(L.atm.skyAt(d,L.trueSun).sub(L.atm.skyAt(q,L.trueSun)),vec3(0)).mul(L.skyK);
      return L.painted(d).add(ex.mul(L.aure).mul(L.over.oneMinus()).mul(L.dusk.oneMinus()));});
    // haze is brighter toward the sun: the palette's own pale blues, so each ridge is a step lighter and bluer
    this.hazeC=Fn(([d])=>{const s=max(dot(d,L.sunD),0).toVar();return mix(L.fa,L.fs,s.mul(.25).add(pow(s,7).mul(.75)));});
    // the shadows of loose clouds, drifting over the hill with the wind. The clouds lie in a layer about 1.5 km up; each spot looks up toward the sun to find its cloud
    this.cloudShade=Fn(([p])=>{const o=float(1).toVar();If(L.puffs.mul(L.lit1).greaterThan(0),()=>{const q=p.add(L.sunD.xz.div(max(L.sunD.y,.12)).mul(1500)).sub(S.drift.mul(vec2(1,.35)).mul(1.0)).toVar();
      const a=S.noise.sample(q.div(2300)).level(0).r,b=S.noise.sample(vec2(q.x.mul(.8).sub(q.y.mul(.6)),q.x.mul(.6).add(q.y.mul(.8))).div(870).add(.37)).level(0).g,n=a.mul(.68).add(b.mul(.32));
      const th=mix(.78,.40,L.puffs);o.subAssign(ss(th,th.add(.16),n).mul(L.puffs.mul(.78)).mul(L.lit1));});return o;});
    this.seaTop=Fn(([p,l])=>{const q=p.add(S.drift.mul(.6)).toVar(),a=S.noise.sample(q.div(5200)).level(0).r,b=S.noise.sample(q.yx.div(1500).add(.3)).level(max(0,l.sub(1.8))).r,c=S.noise.sample(q.div(520).add(.1)).level(l).g;
      return L.sea.x.add(a.sub(.5).mul(190)).add(b.sub(.5).mul(130)).add(c.sub(.5).mul(52));});
    // haze between the eye and what it sees, then the sea of cloud lying in the valleys
    const air=sky=>Fn(([c0,rel,dist])=>{const col=vec3(c0).toVar(),d=rel.div(max(dist,1e-3)).toVar(),Ld=min(dist,60000),k=L.air4.y,y=d.y.mul(k).toVar(),cam=cameraPosition;
      const h=exp(max(cam.y.sub(L.air4.z),0).mul(k).negate()).toVar(),yL=y.mul(Ld);const od=L.air4.x.mul(h).mul(select(abs(yL).greaterThan(1e-4),exp(clamp(yL,-8,40).negate()).oneMinus().div(y),Ld)).toVar();
      if(sky)od.assign(min(od,L.air4.w));const hc=L.hazeC(d).toVar();col.assign(mix(col,hc,exp(max(od,0).negate()).oneMinus()));
      If(L.sea.y.greaterThan(.01),()=>{const top=L.sea.x.add(150),t1=min(dist,45000).toVar(),inside=cam.y.lessThan(L.seaTop(cam.xz,0)).toVar(),t=select(inside,0,1e9).toVar();
        If(inside.not().and(d.y.lessThan(-.002)),()=>{t.assign(max(top.sub(cam.y).div(d.y),0));const st=clamp(float(-300).div(d.y).div(9),6,1400).toVar();
          Loop(9,()=>{const q=cam.add(d.mul(t)).toVar(),g=q.y.sub(L.seaTop(q.xz,max(0,log2(t.mul(.006).add(.01))))).toVar();If(g.lessThan(0),()=>{Break();});t.addAssign(max(g.div(d.y.negate()).mul(.55),st.mul(.12)));});});
        If(t.lessThan(t1),()=>{const q=cam.add(d.mul(t)).toVar(),lo=max(0,log2(t.mul(.008).add(.01))).toVar(),e=max(46,t.mul(.012)).toVar(),a=L.seaTop(q.xz,lo).toVar();
          const n=normalize(vec3(a.sub(L.seaTop(q.xz.add(vec2(e,0)),lo)),e.mul(.62),a.sub(L.seaTop(q.xz.add(vec2(0,e)),lo)))).toVar();
          const path=select(inside.and(d.y.greaterThan(0)),min(t1,a.sub(cam.y).div(max(d.y,.02))),t1.sub(t)).toVar(),am=exp(path.mul(.0055).mul(L.sea.z).negate()).oneMinus().mul(L.sea.y).toVar();
          const w=ss(-.15,.95,dot(n,L.sunD).mul(.75).add(.25)).toVar(),c=L.sunC.mul(w).mul(.62).add(mix(L.upC,L.shC,.72).mul(mix(.66,.42,w))).toVar();c.addAssign(L.sunC.mul(pow(max(dot(d,L.sunD),0),6)).mul(.12));
          If(inside,()=>{c.assign(mix(L.fa,L.fs,.3).mul(.96));});c.assign(mix(c,hc,exp(t.mul(L.air4.x).mul(h).mul(.6).negate()).oneMinus()));col.assign(mix(col,c,clamp(am,0,1)));});});
      return col;});
    this.airFn=air(false);this.airSky=air(true);
    // how much sun reaches a spot at ground position p: the baked reach, and inside the shadow box the shadows of near things.
    // k: 0 for something at the forest floor (the forest's shade counts), 1 for something as tall as the trees
    // (each shadow map is read only where it counts: the close one inside its small box, the wide one round it, neither where no sun arrives anyway)
    this.reachNear=Fn(([p,k])=>{const u=muv(p,S.map).toVar(),b=L.reachT.sample(u).level(0).rg.toVar(),lit=rim(p,S.map,250).mul(L.lit1).toVar(),o=mix(b.y,b.x,k).toVar(),{shadow:wide,close}=L.stage.q;
      If(lit.greaterThan(0).and(b.x.greaterThan(0)),()=>{
        // the close map's weight at this pixel
        const near=()=>{const r2=positionWorld.sub(L.box2);return ss(.38,.48,max(abs(dot(r2,L.bx)),abs(dot(r2,L.by))).div(L.bs2).mul(.5)).oneMinus().mul(ss(75,60,abs(dot(r2,L.sunD)))).toVar();};
        if(!wide){const w2=near();If(w2.greaterThan(0),()=>{o.assign(mix(o,b.x.mul(L.near2),w2));});return;}
        const r=positionWorld.sub(L.box),w=ss(.40,.49,max(abs(dot(r,L.bx)),abs(dot(r,L.by))).div(L.bs).mul(.5)).oneMinus().mul(ss(560,480,abs(dot(r,L.sunD)))).toVar();
        If(w.greaterThan(0),()=>{const s=float(1).toVar();if(!close){s.assign(L.near);}else{const w2=near();
          If(w2.lessThan(1),()=>{s.assign(L.near);});If(w2.greaterThan(0),()=>{s.assign(mix(s,L.near2,w2));});}o.assign(mix(o,b.x.mul(s),w));});});
      return mix(1,o,lit).mul(L.cloudShade(p));});
    // the baked reach alone, for things that don't take near shadows
    this.reach=Fn(([p,k])=>{const u=muv(p,S.map).toVar(),b=L.reachT.sample(u).level(0).rg;return mix(1,mix(b.y,b.x,k),rim(p,S.map,250).mul(L.lit1)).mul(L.cloudShade(p));});}
  bakers(){const L=this,S=this.S,mk=(name,node)=>{const m=new THREE.NodeMaterial();m.name=name;m.fragmentNode=node;return m;};
    this.farMat=mk('sun reach far',Fn(()=>{const W=S.mapM.x.mul(S.mapM.y),p=uv().sub(.5).mul(W).toVar(),h0=S.bilMid(p,S.mapM).add(6).toVar(),dl=length(L.sunD.xz).toVar(),o=vec4(1).toVar();
      If(dl.greaterThan(1e-3),()=>{const d=L.sunD.xz.div(dl).toVar(),tn=L.sunD.y.div(dl).toVar(),a=float(1).toVar(),t=float(70).toVar();
        Loop(64,()=>{const q=p.add(d.mul(t)).toVar();If(max(abs(q.x),abs(q.y)).greaterThan(W.mul(.5)),()=>{Break();});const ray=h0.add(t.mul(tn)).toVar(),s=t.mul(.022).add(25);
          a.assign(min(a,ray.sub(S.bilMid(q,S.mapM)).div(s).mul(.5).add(.5)));t.assign(t.mul(1.07).add(40));If(ray.greaterThan(3200),()=>{Break();});});
        o.assign(vec4(ss(0,1,a),0,0,1));});return o;})());
    this.svMat=mk('open sky',Fn(()=>{const W=S.map.x.mul(S.map.y),p=uv().sub(.5).mul(W).toVar(),h0=S.bilH(p,S.map).add(1.2).toVar(),sum=float(0).toVar();
      Loop({start:0,end:12,type:'int',name:'ia'},({ia})=>{const a=float(ia).mul(Math.PI*2/12).add(.13),dir=vec2(cos(a),sin(a)).toVar(),mx=float(0).toVar(),t=float(4).toVar();
        Loop({start:0,end:14,type:'int',name:'ja'},()=>{const q=p.add(dir.mul(t)).toVar(),sf=texture(S.tSurf,muv(q,S.map)).level(0),top=S.bilH(q,S.map).add(sf.a.mul(45*.8).mul(ss(.12,.5,sf.g)));mx.assign(max(mx,top.sub(h0).div(t)));t.mulAssign(1.45);});
        sum.addAssign(float(1).div(mx.mul(mx).add(1)));});
      const cover=texture(S.tSurf,muv(p,S.map)).level(0).g;return vec4(sum.div(12).mul(cover.mul(-.2).add(1)),0,0,1);})());
    this.bMat=mk('light off the snow',Fn(()=>{const W=S.map.x.mul(S.map.y),p=uv().sub(.5).mul(W).toVar(),u=muv(p,S.map),g=texture(S.nH.texture,u).level(3).rg,N=normalize(vec3(g.x.negate(),1,g.y.negate()));
      const sf=texture(S.tSurf,u).level(2),r=L.reachT.sample(u).level(0).g;
      const e=max(dot(N,L.sunD),0).mul(r).mul(sf.g.mul(-.75).add(1)).mul(sf.r.mul(-.6).add(1));return vec4(e,0,0,1);})());
    const blur=(t,dx,dy)=>mk('light off the snow, blurred',Fn(()=>{const u=uv(),src=texture(t.texture),k=vec2(dx,dy).div(256),c=vec3(0).toVar();
      for(const[i,w]of[[-6,.03],[-4,.08],[-2,.16],[0,.46],[2,.16],[4,.08],[6,.03]])c.addAssign(src.sample(u.add(k.mul(i))).level(0).rgb.mul(w));return vec4(c,1);})());
    this.blurH=blur(this.bT[0],1,0);this.blurV=blur(this.bT[1],0,1);}
  // the open sky again when the snow lies differently; the light off the snow whenever the reach is baked again
  openSky(){const k=this.stage.place.ground.snow+'';if(k===this.svKey)return;this.svKey=k;this.S.run(this.svMat,this.svT);this.nowDue=true;}
  bounceBake(){const S=this.S,B=this.bT;S.run(this.bMat,B[0]);S.run(this.blurH,B[1]);S.run(this.blurV,B[2]);}
  // the sun reaching a far point p (beyond the 6 km map): the middle map's reach, and the clouds
  farReach(p){const S=this.S;return mix(1,this.farReachT.sample(muv(p,S.mapM)).level(0).r,rim(p,S.mapM,2500).mul(this.lit1)).mul(this.cloudShade(p));}
  // sunReach(p) and sunReach(p, k) with near shadows; sunReach(p, false) the baked reach alone
  sunReach(p,k=0){return k===false?this.reach(p,0):this.reachNear(p,k===true?0:k);}
  litN(alb,N,vis,ao=1,wrap=.3){return this.litNFn(alb,N,vis,ao,wrap);}
  // air(colour, rel, dist), or air(colour, rel, dist, true) for the sky
  air(c,rel,dist,sky=false){return(sky?this.airSky:this.airFn)(c,rel,dist);}
  // the reach is worked out on the graphics chip by walking toward the sun over the height map
  baker(){const L=this,S=this.S,mat=new THREE.NodeMaterial();mat.name='sun reach';mat.fragmentNode=Fn(()=>{const W=S.map.x.mul(S.map.y),p=uv().sub(.5).mul(W).toVar(),h0=S.bilH(p,S.map).toVar(),dl=length(L.sunD.xz).toVar(),o=vec4(1).toVar();
    If(dl.greaterThan(1e-3),()=>{const d=L.sunD.xz.div(dl).toVar(),tn=L.sunD.y.div(dl).toVar(),a=float(1).toVar(),b=float(1).toVar(),t=float(5).toVar();
      Loop(110,()=>{const q=p.add(d.mul(t)).toVar();If(max(abs(q.x),abs(q.y)).greaterThan(W.mul(.5)),()=>{Break();});const ray=h0.add(1).add(t.mul(tn)).toVar(),s=t.mul(.03).add(1.5).toVar(),u=muv(q,S.map).toVar();
        const g=S.bilH(q,S.map).toVar(),sf=texture(S.tSurf,u).level(0),up=max(sf.a.mul(45*.72).mul(ss(.12,.5,sf.g)),texture(S.tBuilt,u).level(0).r.mul(64));
        a.assign(min(a,ray.sub(g).div(s).mul(.5).add(.5)));b.assign(min(b,ray.sub(g.add(up)).div(s).mul(.5).add(.5)));t.assign(t.mul(1.045).add(2.2));If(ray.greaterThan(S.map.w),()=>{Break();});});
      o.assign(vec4(ss(0,1,a),ss(0,1,min(a,b)),0,1));});return o;})();return mat;}
  frame(f){const E=f.E,P=this.stage.place.place,s3=(u,a)=>u.value.set(a[0],a[1],a[2]);s3(this.sunD,E.sunD);s3(this.sunC,E.sunC);s3(this.shC,E.sh);s3(this.upC,E.up);s3(this.zen,E.zen);s3(this.hor,E.hor);s3(this.glow,E.glow);s3(this.fa,E.fa);s3(this.fs,E.fs);
    const sea=P.seaAt??1330;// falling snow closes the air in: about 600 m to see in a heavy snowfall, 300 m in a storm, so trees fade one behind another
    // and it comes in waves: heavier for a while, then thinner, so the far trees come and go (slowly, over a minute or so)
    const wave=1+.28*Math.sin(E.t*.11+1.3)*Math.sin(E.t*.047+.4),fall=E.snow*Math.sqrt(Math.max(E.over,0))*(2.1e-3+E.wind*1.2e-4)*wave;this.air4.value.set(E.thick*2.1e-5*(1+E.thick*.30)+fall,1/1500,P.valley??1000,1.1+E.over*3);this.sea.value.set(sea-60+E.sea*70,E.sea>.02?Math.min(1,E.sea*1.6):0,.6+E.sea,0);this.glint.value=E.over>.6?0:1.5*(1-E.over);
    this.over.value=E.over;this.night.value=E.night||0;this.puffs.value=Math.min(1,E.puffs*(1-E.over*.3))*ssj(-2,6,E.elev);
    const g=ssj(-5.5,-2.2,E.elev)*(1-ssj(-.6,1.6,E.elev))*(1-E.over);this.ag.value.set(1.15*g,.42*g,.55*g);const vy=P.valley??1000;this.agY.value.set(vy+420,vy+1100);this.lit1.value=1-ssj(.3,.9,E.over);s3(this.trueSun,E.trueSun);this.dusk.value=ssj(-3,-9,E.elev);
    this.atm.update(this.stage.renderer,{mie:.55+E.thick*.75,albedo:.6,sun:this.trueSun.value,eyeY:f.cam.p[1]});
    this.openSky();this.reachBake(E);if(this.bounceDue){this.bounceDue=false;this.bounceBake();this.S.run(this.nowMat,this.now);}this.follow(f);}
  // bake the reach again when the sun has really moved, and fade over to it
  reachBake(E){const k=E.trueSun.map(v=>v.toFixed(3)).join()+(E.moon?'m':'')+this.stage.place.ground.snow;if(k!==this.bkey){const first=!this.bkey;this.bkey=k;const b=this.bd||[9,0,0],d=E.sunD[0]*b[0]+E.sunD[1]*b[1]+E.sunD[2]*b[2];
      if(first||d<.99995){this.bd=E.sunD.slice();this.S.run(this.bakeMat,this.bake[1-this.bk]);this.S.run(this.farMat,this.farT);this.bk=1-this.bk;this.mixT=first||d<.9995?1:0;this.bounceDue=true;this.nowDue=true;}}
    this.mixT=Math.min(1,(this.mixT??1)+.05);const B=this.bake[this.bk].texture;const was=this.reachK.value;this.reachA.value=this.mixT>=1?B:this.bake[1-this.bk].texture;this.reachB.value=B;this.reachK.value=this.mixT;if(this.nowDue||was<1||this.mixT<1){this.nowDue=false;this.S.run(this.nowMat,this.now);}}
  // the shadow box follows the eye a little ahead, in whole texels so its edges never crawl. The wide map is drawn again every q.every frames, and at
  // once after a jump of the eye or a turn of the sun; its box, and the numbers that say where to read it, move only as it is drawn
  follow(f){const sun=this.sun,q=this.stage.q,z=f.E.sunD,c=f.cam.p,fw=f.cam.f,B=this.B;let x=[z[2],0,-z[0]];const l=Math.hypot(x[0],x[2])||1;x=[x[0]/l,0,x[2]/l];
    const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]],fl=Math.hypot(fw[0],fw[2])||1,d3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    if(q.shadow){const st=2*B/sun.shadow.mapSize.x,ctr=[c[0]+fw[0]/fl*B*.45,c[1],c[2]+fw[2]/fl*B*.45],D=this.drawn;
      if(!D||++this.since>=q.every||Math.hypot(ctr[0]-D.c[0],ctr[1]-D.c[1],ctr[2]-D.c[2])>3||d3(z,D.z)<.99995){this.since=0;this.drawn={c:ctr,z:[z[0],z[1],z[2]]};
        const a=Math.round(d3(ctr,x)/st)*st,b=Math.round(d3(ctr,y)/st)*st,d=d3(ctr,z),o=[x[0]*a+y[0]*b+z[0]*d,x[1]*a+y[1]*b+z[1]*d,x[2]*a+y[2]*b+z[2]*d];
        sun.target.position.set(o[0],o[1],o[2]);sun.position.set(o[0]+z[0]*600,o[1]+z[1]*600,o[2]+z[2]*600);sun.shadow.camera.up.set(y[0],y[1],y[2]);sun.updateMatrixWorld();sun.target.updateMatrixWorld();sun.shadow.needsUpdate=true;
        this.box.value.set(o[0],o[1],o[2]);this.bx.value.set(x[0],x[1],x[2]);this.by.value.set(y[0],y[1],y[2]);this.bs.value=B;}}
    else{this.bx.value.set(x[0],x[1],x[2]);this.by.value.set(y[0],y[1],y[2]);}
    // the close box: centred a little ahead of the eye and below it, so the feet and the snow just ahead are inside; whole texels again
    if(!q.close)return;
    const s2=this.sun2,B2=this.B2,st2=2*B2/s2.shadow.mapSize.x,c2=[c[0]+fw[0]/fl*B2*.3,c[1]-1.2,c[2]+fw[2]/fl*B2*.3],a2=Math.round(d3(c2,x)/st2)*st2,b2=Math.round(d3(c2,y)/st2)*st2,e2=d3(c2,z),o2=[x[0]*a2+y[0]*b2+z[0]*e2,x[1]*a2+y[1]*b2+z[1]*e2,x[2]*a2+y[2]*b2+z[2]*e2];
    s2.target.position.set(o2[0],o2[1],o2[2]);s2.position.set(o2[0]+z[0]*600,o2[1]+z[1]*600,o2[2]+z[2]*600);s2.shadow.camera.up.set(y[0],y[1],y[2]);s2.updateMatrixWorld();s2.target.updateMatrixWorld();
    this.box2.value.set(o2[0],o2[1],o2[2]);this.bs2.value=B2;if(!q.shadow)this.box.value.copy(this.box2.value);}   // the trees choose their shadow copies round this box
  snow(){this.bkey='';this.drawn=null;}
  era(){this.bkey='';this.drawn=null;}
  dispose(){this.tLamp.dispose();for(const t of[...this.bake,this.svT,...this.bT,this.now,this.farT])t.dispose();this.sun.dispose();this.sun2.dispose();this.atm.dispose();}
}
export default Light;
const ssj=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
