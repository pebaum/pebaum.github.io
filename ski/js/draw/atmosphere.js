// The air, worked out the way light really crosses it: sunlight scattered by the air itself (blue) and by haze (white, bright around the sun),
// with the light that bounces many times, the Earth's shadow at dusk, and the sun reddening as it sinks.
// Three small tables are drawn on the graphics chip (after Hillaire 2020, "A scalable and production ready sky and atmosphere rendering technique"):
//   transmittance: how much sunlight gets through, by height and angle, made when the weather changes
//   many bounces:  light that has scattered more than once, made when the weather changes
//   sky:           the colour of the sky in every direction from the eye, made every frame from the two above
// Only full-screen passes, so it draws the same on WebGPU and WebGL 2. Distances in km inside, metres outside.
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,vec2,vec3,vec4,uv,If,Loop,mix,clamp,dot,max,min,abs,exp,sqrt,pow,acos,cos,sin,normalize,length,texture,select,PI} from 'three/tsl';

const RG=6360,RT=6460;                                             // the ground and the top of the air, km from the Earth's centre
export const SIZES={T:[256,64],M:[32,32],S:[192,108]};
const rt=(w,h,name)=>{const t=new THREE.RenderTarget(w,h,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});t.texture.name=name;t.texture.wrapS=t.texture.wrapT=THREE.ClampToEdgeWrapping;return t;};

export class Atmosphere{
  constructor(S){this.S=S;
    // what the air is made of. mie: haze and ice in the air, raised by the weather
    this.mie=uniform(1);this.albedo=uniform(.55);this.sunDir=uniform(new THREE.Vector3(0,1,0));this.eyeH=uniform(1.6);
    this.tT=rt(...SIZES.T,'air: transmittance');this.tM=rt(...SIZES.M,'air: many bounces');this.tS=rt(...SIZES.S,'air: sky');
    this.T=texture(this.tT.texture);this.M=texture(this.tM.texture);this.Sky=texture(this.tS.texture);
    const mk=(n,node)=>{const m=new THREE.NodeMaterial();m.name=n;m.fragmentNode=node;return m;};
    this.mT=mk('air: transmittance',this.transmittanceNode());this.mM=mk('air: many bounces',this.manyNode());this.mS=mk('air: sky',this.skyNode());this.key='';}
  // ---------- the air at a height (km above the ground): scattering and extinction
  medium(h){const r=exp(h.div(-8)),m=exp(h.div(-1.2)).mul(this.mie),oz=max(0,float(1).sub(abs(h.sub(25)).div(15)));
    const sR=vec3(5.802e-3,13.558e-3,33.1e-3).mul(r),sM=float(3.996e-3).mul(m),ext=sR.add(float(4.4e-3).mul(m)).add(vec3(.65e-3,1.881e-3,.085e-3).mul(oz));return{sR,sM,ext};}
  // where a ray from ro (km, from the Earth's centre) in direction rd meets a sphere of radius R: the far hit, or -1
  static hit(ro,rd,R){const b=dot(ro,rd),c=dot(ro,ro).sub(R*R),d=b.mul(b).sub(c);return select(d.lessThan(0),float(-1),b.negate().add(sqrt(max(d,0))));}
  static hitNear(ro,rd,R){const b=dot(ro,rd),c=dot(ro,ro).sub(R*R),d=b.mul(b).sub(c),t=b.negate().sub(sqrt(max(d,0)));return select(d.lessThan(0).or(t.lessThan(0)),float(-1),t);}
  // ---------- table 1: transmittance by (height, angle), the parametrisation of Bruneton 2017
  transmittanceUV(r,mu){const H=Math.sqrt(RT*RT-RG*RG),rho=sqrt(max(0,r.mul(r).sub(RG*RG))),disc=r.mul(r).mul(mu.mul(mu).sub(1)).add(RT*RT),d=max(0,r.mul(mu).negate().add(sqrt(max(disc,0))));
    const dmin=float(RT).sub(r),dmax=rho.add(H);return vec2(d.sub(dmin).div(dmax.sub(dmin)),rho.div(H));}
  transmittanceNode(){return Fn(()=>{const H=Math.sqrt(RT*RT-RG*RG),u=uv().toVar(),rho=u.y.mul(H),r=sqrt(rho.mul(rho).add(RG*RG)).toVar(),dmin=float(RT).sub(r),dmax=rho.add(H),d=dmin.add(u.x.mul(dmax.sub(dmin))).toVar();
    const mu=clamp(select(d.lessThan(1e-4),float(1),float(H*H).sub(rho.mul(rho)).sub(d.mul(d)).div(r.mul(d).mul(2))),-1,1).toVar();
    const ro=vec3(0,r,0),rd=vec3(sqrt(max(0,float(1).sub(mu.mul(mu)))),mu,0),tMax=Atmosphere.hit(ro,rd,RT).toVar(),od=vec3(0).toVar(),N=40;
    Loop(N,({i})=>{const t=float(i).add(.5).div(N).mul(tMax),h=length(ro.add(rd.mul(t))).sub(RG);od.addAssign(this.medium(h).ext.mul(tMax.div(N)));});
    return vec4(exp(od.negate()),1);})();}
  trans(r,mu){return this.T.sample(this.transmittanceUV(r,mu)).level(0).rgb;}
  // ---------- table 2: light scattered many times, by (sun angle, height). Isotropic, summed over 64 directions
  manyNode(){return Fn(()=>{const u=uv().toVar(),muS=u.x.mul(2).sub(1).toVar(),r=float(RG).add(u.y.mul(RT-RG)).max(RG+1e-3).toVar(),ro=vec3(0,r,0).toVar();
    const sun=vec3(sqrt(max(0,float(1).sub(muS.mul(muS)))),muS,0).toVar(),Lsum=vec3(0).toVar(),Fsum=vec3(0).toVar(),SQ=8,N=20;
    Loop({start:0,end:SQ,type:'int',name:'ia'},({ia})=>{Loop({start:0,end:SQ,type:'int',name:'ja'},({ja})=>{const th=acos(float(1).sub(float(ia).add(.5).div(SQ).mul(2))),ph=float(ja).add(.5).div(SQ).mul(2*Math.PI),rd=vec3(sin(th).mul(cos(ph)),cos(th),sin(th).mul(sin(ph))).toVar();
      const tg=Atmosphere.hitNear(ro,rd,RG),tt=Atmosphere.hit(ro,rd,RT),tMax=select(tg.greaterThan(0),tg,tt).toVar(),dt=tMax.div(N),thr=vec3(1).toVar(),L=vec3(0).toVar(),F=vec3(0).toVar();
      Loop({start:0,end:N,type:'int',name:'ka'},({ka})=>{const t=float(ka).add(.3).div(N).mul(tMax),P=ro.add(rd.mul(t)).toVar(),pr=length(P),h=pr.sub(RG),md=this.medium(h),sc=md.sR.add(md.sM),st=exp(md.ext.mul(dt).negate());
        const mu=dot(P.div(pr),sun),Ts=this.trans(pr,mu),sh=select(Atmosphere.hitNear(P,sun,RG).greaterThan(0),float(0),float(1));
        const Sl=Ts.mul(sh).mul(sc).div(4*Math.PI),Sf=sc;
        L.addAssign(thr.mul(Sl.sub(Sl.mul(st)).div(md.ext)));F.addAssign(thr.mul(Sf.sub(Sf.mul(st)).div(md.ext)));thr.mulAssign(st);});
      // the snow below sends some back up
      If(tg.greaterThan(0),()=>{const P=ro.add(rd.mul(tg)),n=normalize(P),Ts=this.trans(float(RG),dot(n,sun));L.addAssign(thr.mul(Ts).mul(max(dot(n,sun),0)).mul(this.albedo).div(Math.PI));});
      Lsum.addAssign(L.div(SQ*SQ));Fsum.addAssign(F.div(SQ*SQ));});});
    return vec4(Lsum.div(vec3(1).sub(Fsum)),1);})();}
  many(r,muS){return this.M.sample(vec2(muS.mul(.5).add(.5),r.sub(RG).div(RT-RG))).level(0).rgb;}
  // ---------- table 3: the sky from the eye, every direction. Across: away from the sun's side, squeezed toward the sun. Down: from straight up to the horizon, then the ground
  skyNode(){return Fn(()=>{const [W,Hh]=SIZES.S,u=uv().toVar(),x=u.x.sub(.5/W).div(1-1/W).clamp(0,1),y=u.y.sub(.5/Hh).div(1-1/Hh).clamp(0,1),r=float(RG).add(this.eyeH).toVar();
    const vh=sqrt(max(r.mul(r).sub(RG*RG),0)),beta=acos(vh.div(r)),zh=float(Math.PI).sub(beta),cv=float(0).toVar();
    If(y.lessThan(.5),()=>{const c=float(1).sub(y.mul(2));cv.assign(cos(zh.mul(float(1).sub(c.mul(c)))));}).Else(()=>{const c=y.mul(2).sub(1);cv.assign(cos(zh.add(beta.mul(c.mul(c)))));});
    const cl=x.mul(x).mul(2).sub(1).negate(),sv=sqrt(max(0,float(1).sub(cv.mul(cv)))),rd=vec3(sv.mul(cl),cv,sv.mul(sqrt(max(0,float(1).sub(cl.mul(cl)))))).toVar();
    const s=this.sunDir,muS=s.y,sun=vec3(sqrt(max(0,float(1).sub(muS.mul(muS)))),muS,0).toVar();
    return vec4(this.march(vec3(0,r,0),rd,sun,32),1);})();}
  // light gathered along a ray from ro in direction rd, with the sun in direction sun (all in the frame of the eye: up is y)
  march(ro,rd,sun,N){const tg=Atmosphere.hitNear(ro,rd,RG),tt=Atmosphere.hit(ro,rd,RT),tMax=min(select(tg.greaterThan(0),tg,tt),400).toVar(),L=vec3(0).toVar(),thr=vec3(1).toVar();
    const c=dot(rd,sun),pR=float(3/(16*Math.PI)).mul(c.mul(c).add(1)),g=.8,pM=float(3/(8*Math.PI)*(1-g*g)/(2+g*g)).mul(c.mul(c).add(1)).div(pow(max(float(1+g*g).sub(c.mul(2*g)),1e-4),1.5));
    Loop(N,({i})=>{const a=float(i).div(N),b=float(i).add(1).div(N),t0=a.mul(a).mul(tMax),t1=b.mul(b).mul(tMax),dt=t1.sub(t0),t=mix(t0,t1,.3),P=ro.add(rd.mul(t)).toVar(),pr=length(P),h=pr.sub(RG);
      const md=this.medium(h),st=exp(md.ext.mul(dt).negate()),mu=dot(P.div(pr),sun),Ts=this.trans(pr,mu),sh=select(Atmosphere.hitNear(P,sun,RG).greaterThan(0),float(0),float(1));
      const ms=this.many(pr,mu),S=Ts.mul(sh).mul(md.sR.mul(pR).add(md.sM.mul(pM))).add(ms.mul(md.sR.add(md.sM)));
      L.addAssign(thr.mul(S.sub(S.mul(st)).div(md.ext)));thr.mulAssign(st);});
    return L;}
  // the sky toward world direction d (y up), from the table: radiance for a sun of brightness 1
  skyAt(d,sunD){const r=float(RG).add(this.eyeH),vh=sqrt(max(r.mul(r).sub(RG*RG),0)),beta=acos(vh.div(r)),zh=float(Math.PI).sub(beta),[W,Hh]=SIZES.S;
    const vz=acos(clamp(d.y,-1,1)),ground=vz.greaterThan(zh),y=select(ground,sqrt(max(vz.sub(zh).div(beta),0)).mul(.5).add(.5),float(1).sub(sqrt(max(float(1).sub(vz.div(zh)),0))).mul(.5));
    const hd=normalize(d.xz.add(vec2(1e-5,0))),hs=normalize(sunD.xz.add(vec2(1e-5,0))),cl=dot(hd,hs),x=sqrt(cl.mul(-.5).add(.5));
    return this.Sky.sample(vec2(x.mul(1-1/W).add(.5/W),y.mul(1-1/Hh).add(.5/Hh))).level(0).rgb;}
  // how much of the sun gets to the eye's height, through the air: its colour at the eye
  sunAt(sunD){return this.trans(float(RG).add(this.eyeH),sunD.y);}
  // the tables again when the air or the sun has changed; the sky table every frame it is asked
  update(R,{mie,albedo,sun,eyeY}){this.sunDir.value.copy(sun);this.eyeH.value=Math.max(.05,eyeY/1000);const k=`${mie.toFixed(2)} ${albedo.toFixed(2)}`;
    if(k!==this.key){this.key=k;this.mie.value=mie;this.albedo.value=albedo;this.S.run(this.mT,this.tT);this.S.run(this.mM,this.tM);}
    // the sky as it is seen is made again only when the sun or the eye's height has moved enough to show
    const s=this.seen;if(!s||k!==s.k||sun.dot(s.sun)<.9999996||Math.abs(eyeY-s.y)>8){this.seen={k,sun:sun.clone(),y:eyeY};this.S.run(this.mS,this.tS);}}
  dispose(){for(const t of[this.tT,this.tM,this.tS])t.dispose();for(const m of[this.mT,this.mM,this.mS])m.dispose();}
}
