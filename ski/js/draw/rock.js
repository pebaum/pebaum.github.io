// Rock and cliffs. The ground (ground.js) draws the whole 6 km map, cliffs included; rock is a look on that ground,
// worked out here so the ground's shader can ask for it:
//   rockLook(stage, i)   i: {p: vec2 (x,z), y: altitude, N: surface normal, dist: from the eye, vis: sun reach, ao: open sky}
//                        returns {col: lit colour (before haze), k: 0..1 how much rock shows}
// Call it outside any If: it reads textures with their own level of detail, which WebGPU allows only where every pixel takes the same path.
// What you see is what you ski on: the relief here is light and shade only, nothing taller than a few centimetres.
//
// A cliff is drawn as it is built: layers of rock stacked up the face, each a few metres thick and dipping a little, split into blocks by
// cracks. Each layer is a step: a steep riser, then a ledge that holds snow. Gullies of snow run down between buttresses, water has stained
// dark streaks down the risers, icicles hang under the lips of the ledges, and lichen grows on the steep faces.
// Everything is measured along the face and up it, so a steep face never stretches, and anything smaller than a pixel fades to its average.
import {float,vec2,vec3,texture,mix,max,min,abs,dot,cross,normalize,length,floor,fract,pow,clamp,fwidth,cameraPosition,reflect} from 'three/tsl';
import {ss,h21,muv,rim} from './shared.js';

// the rock where the snow can't hold, for the ground's shader
export function rockLook(stage,i){
  const S=stage.shared,L=stage.light,T=S.tNoise,nr=u=>texture(T,u).r,ng=u=>texture(T,u).g;
  const p=vec2(i.p).toVar(),y=float(i.y).toVar(),N=normalize(vec3(i.N)).toVar(),vis=float(i.vis),ao=float(i.ao),sn=S.snow.y;
  const P=vec3(p.x,y,p.y),V=normalize(cameraPosition.sub(P)).toVar(),w1=rim(p,S.map,260).toVar(),sf=texture(S.tSurf,muv(p,S.map));
  // ---- the face: c runs along it, b up through the layers, which dip gently and wander
  const hz=max(length(N.xz),1e-4).toVar(),t2=vec2(N.z.negate(),N.x).div(hz).toVar(),t3=vec3(t2.x,0,t2.y),up=normalize(cross(t3,N)).toVar(),side=ss(.2,.55,hz).toVar();
  const c=dot(p,t2).toVar(),b=y.add(dot(p,vec2(.12,-.08))).add(nr(vec2(c,y).div(300)).sub(.5).mul(14)).toVar();
  const fb=max(fwidth(b),fwidth(c)).add(1e-4).toVar();                                 // metres a pixel covers here: what is smaller fades to its average
  const dBig=ss(3.5,.9,fb).toVar(),dLayer=ss(.8,.2,fb).toVar(),dFine=ss(.1,.025,fb).toVar();
  // at a lower level (q.snow.crags): buttresses, gullies and snow only, without the layers, blocks, stains and ice
  if(!stage.q.snow.crags){const gw=nr(vec2(c.div(140),b.div(160)).add(.21)),gully=ss(mix(.06,.2,gw),0,abs(fract(c.div(23).add(nr(vec2(b.div(90),c.div(400))).sub(.5).mul(1.4))).sub(.5)).sub(.32)).mul(dBig).toVar();
    const big=vec2(nr(vec2(c,b).div(70)),nr(vec2(b,c).div(70).add(.4))).sub(.5).mul(dBig).toVar(),n=normalize(N.add(t3.mul(big.x.mul(.9))).add(up.mul(big.y.mul(.5)))).toVar(),mot=nr(vec2(c.div(30),b.div(22)));
    const snow=clamp(max(gully,ss(mix(.78,.5,sn),mix(.95,.72,sn),n.y.add(mot.sub(.5).mul(.2)))),0,1).toVar(),lit=L.lit(mix(mix(vec3(.075,.074,.078),vec3(.25,.24,.225),mot),vec3(.9,.915,.94),snow),dot(n,L.sunD),n.y,vis,ao,mix(.05,.3,snow));
    const rocky=sf.r.mul(sn.mul(-.45).add(1.25)).add(texture(T,p.div(210)).g.sub(.5).mul(.45)).add(nr(vec2(c.div(60),b.div(40))).sub(.5).mul(.4)).sub(gully.mul(.3)),ew=max(fwidth(rocky).mul(.7),.015);
    const k=max(ss(float(.57).sub(ew),float(.57).add(ew),rocky).mul(ss(.06,.1,sf.r)).mul(w1),w1.oneMinus().mul(ss(1.05,1.7,hz.div(max(N.y,.05)))).mul(.75));
    return {col:mix(lit,L.lit(vec3(.34,.40,.50),dot(N,L.sunD),N.y,vis,ao.mul(.9),.05),w1.oneMinus().mul(.72)),k};}
  // layers about 4 m thick: a riser, a lip, a ledge, and the dark recess at the back of the ledge
  const q=b.div(4.1).add(nr(vec2(b.div(60),.37)).sub(.5).mul(1.6)).toVar(),layer=floor(q).toVar(),f=fract(q).toVar(),lh=h21(vec2(layer,3.7)).toVar();
  const edge=mix(.5,.66,h21(vec2(layer,9.2))).toVar(),run=ss(.34,.58,nr(vec2(c.div(22),layer.mul(.173)))).toVar();
  const tread=ss(edge,edge.add(.06),f).mul(run).mul(dLayer).toVar(),lip=ss(edge.sub(.14),edge,f).mul(ss(edge.add(.02),edge,f)).mul(run).mul(dLayer).toVar();
  const back=ss(.9,1,f).mul(run).mul(dLayer).toVar();
  // buttresses and the gullies of snow between them
  const gq=c.div(23).add(nr(vec2(b.div(90),c.div(400))).sub(.5).mul(1.4)).toVar(),gw=nr(vec2(c.div(140),b.div(160)).add(.21)).toVar();
  const gully=ss(mix(.06,.2,gw),0,abs(fract(gq).sub(.5)).sub(.32)).mul(dBig).toVar();
  // blocks: cracks every few metres along each layer, every block leaning its own way
  const jq=c.div(mix(2.8,6,lh)).add(lh.mul(17)).toVar(),blk=floor(jq).toVar(),gj=fract(jq).toVar();
  const crack=ss(.05,0,min(gj,gj.oneMinus())).mul(dFine).toVar(),ta=nr(vec2(c.div(9),b.div(7)).add(.13)).sub(.5).mul(1.6).toVar(),tb=nr(vec2(b.div(7),c.div(9)).add(.71)).sub(.5).mul(1.6).toVar();
  // ---- the normal the light sees: buttresses, each block's lean, the steps of the layers, and grain
  const big=vec2(nr(vec2(c,b).div(70)),nr(vec2(b,c).div(70).add(.4))).sub(.5).mul(dBig).toVar();
  const gr=vec2(ng(vec2(c,b).div(4)),ng(vec2(b,c).div(4).add(.31))).sub(.5).mul(dFine).toVar(),top=vec2(ng(p.div(4.4)),ng(p.yx.div(4.4).add(.6))).sub(.5).toVar();
  const n2=N.add(t3.mul(big.x.mul(.9).add(ta.mul(dLayer).mul(.8)).add(gr.x.mul(.6))).add(up.mul(big.y.mul(.5).add(tb.mul(dLayer).mul(.5)).add(gr.y.mul(.6)))).mul(side)).toVar();
  n2.addAssign(up.mul(tread.mul(2.2).sub(lip.mul(.45)).sub(back.mul(.6))).mul(side));
  n2.addAssign(t3.mul(fract(gq).sub(.5).mul(gully).mul(-1.2)).mul(side));
  n2.addAssign(vec3(top.x,0,top.y).mul(side.oneMinus()).mul(.7));
  const n=normalize(n2).toVar();
  // ---- the stone: grey, each layer a little different, rust in places, dark wet streaks down from the lips, lichen on the steep faces
  const grain=ng(mix(p.div(2.4),vec2(c,b).div(2.4),side)).toVar(),mot=nr(vec2(c.div(30),b.div(22)).add(lh)).toVar();
  const alb=mix(vec3(.075,.074,.078),vec3(.25,.24,.225),lh.mul(.45).add(mot.mul(.55))).mul(grain.mul(.5).add(.75)).toVar();
  alb.mulAssign(nr(vec2(c.div(6),b.div(5)).add(.4)).mul(.3).add(.85));
  alb.assign(mix(alb,vec3(.20,.14,.095),ss(.6,.8,nr(vec2(c.div(13),b.div(9)).add(.5))).mul(.4)));
  const wet=ss(.48,.7,nr(vec2(c.div(2.2),b.div(30)).add(lh.mul(.3)))).mul(ss(0,edge,f)).mul(tread.oneMinus()).mul(side).mul(sn.mul(.6).add(.4)).toVar();
  alb.mulAssign(wet.mul(-.6).add(1));
  const lichen=ss(.6,.74,ng(vec2(c,b).div(3.4).add(.17))).mul(ss(.55,.15,n.y)).mul(wet.oneMinus()).mul(dFine.mul(.5).add(.5)).toVar();
  alb.assign(mix(alb,mix(vec3(.30,.31,.12),vec3(.36,.38,.33),ss(.4,.6,grain)),lichen.mul(.4)));
  // ---- snow: on the ledges, down the gullies, in the cracks, and dusted on anything that looks up. Deep winter plasters more of it
  const looks=ss(mix(.78,.5,sn),mix(.95,.72,sn),mix(N.y,n.y,dLayer).add(grain.sub(.5).mul(.3).mul(dFine)).add(mot.sub(.5).mul(.2)));
  const snow=clamp(max(max(tread.mul(ss(.1,.4,sn.add(run.mul(.2)))),gully),looks).add(crack.mul(ss(.2,.7,n.y.add(.45))).mul(.6)),0,1).toVar();
  // icicles hang from the lips of the ledges where water seeps
  const ic=c.mul(3.1).toVar(),icol=floor(ic),tip=edge.mul(mix(.62,.93,h21(vec2(icol,layer.add(9.1))))).toVar();
  const ice=ss(.26,.06,abs(fract(ic).sub(.5))).mul(ss(tip,tip.add(.04),f)).mul(ss(edge,edge.sub(.03),f)).mul(ss(.5,.75,h21(vec2(icol.mul(.37),layer)))).mul(run).mul(dFine).mul(side).mul(ss(.15,.4,sn)).toVar();
  const ao2=ao.mul(crack.mul(-.5).add(1)).mul(back.mul(-.5).add(1)).mul(lip.mul(-.35).add(1)).mul(big.y.mul(.5).add(.9)).toVar();
  const albAll=mix(mix(alb,vec3(.9,.915,.94),snow),vec3(.55,.67,.8),ice.mul(.8)).toVar();
  const lit=L.lit(albAll,dot(n,L.sunD),n.y,vis,ao2,mix(.05,.3,snow)).toVar();
  // ice and wet stone catch the sun
  lit.addAssign(L.sunC.mul(pow(max(dot(reflect(V.negate(),n),L.sunD),0),40)).mul(ice.mul(.9).add(wet.mul(.1))).mul(vis));
  // far toward the map's edge the rock turns to the calm colour of far.js
  const out=mix(lit,L.lit(vec3(.34,.40,.50),dot(N,L.sunD),N.y,vis,ao.mul(.9),.05),w1.oneMinus().mul(.72));
  // ---- where the rock shows: steep ground from the surface map, less of it under deep snow; its edge follows the ledges, blocks and gullies
  const nz=texture(T,p.div(210)),nb=texture(T,p.yx.div(1700)),steep=hz.div(max(N.y,.05));
  const rocky=sf.r.mul(sn.mul(-.45).add(1.25)).add(nz.g.sub(.5).mul(.45)).add(nr(vec2(c.div(60),b.div(40))).sub(.5).mul(.4)).add(ta.mul(.12).mul(dLayer)).sub(gully.mul(.3)).sub(tread.mul(.08)).toVar();
  const ew=max(fwidth(rocky).mul(.7),.015).toVar(),kNear=ss(float(.57).sub(ew),float(.57).add(ew),rocky).mul(ss(.06,.1,sf.r)).mul(w1);
  const k=max(kNear,w1.oneMinus().mul(ss(1.05,1.7,steep.add(nb.g.sub(.5).mul(.9)))).mul(.75));
  return {col:out,k};
}

export default class Rock{
  static id='rock';
  constructor(stage){this.stage=stage;}
  frame(){}
  dispose(){}
}
