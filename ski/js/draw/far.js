// The mountains beyond the 6 km map, out to the horizon, from the middle (48 m) and far (512 m) height maps.
// The squares and their heights come from shared.js, the same as ground.js, so the two meet on the same corners.
// What they look like is distantLook(), which ground.js also uses toward the map's edge, so the two meet in colour too:
// winter snow down to the valleys, dark forest below the tree line, rock ribs and snowy gullies running down the steep faces,
// the sun's reach over the middle map so far valleys lie in the shadow of far ridges, and the haze that makes each ridge a step lighter.
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,vec2,vec3,vec4,positionWorld,cameraPosition,mix,clamp,dot,normalize,length,select,pow,max,abs} from 'three/tsl';
import {ss,muv,rim,patchMesh} from './shared.js';

// the look of land seen from far off. i: {p (x,z), alt (the true height), g (its slopes, uphill), dist, rel (from the eye), vis (sun reach)}
// returns the lit colour, before haze
export function distantLook(stage,i){const S=stage.shared,L=stage.light,{p,alt,g,dist,rel,vis}=i;
  const steep=length(g).toVar(),up=g.div(max(steep,1e-4)).toVar(),across=vec2(up.y.negate(),up.x);
  // ribs and gullies: noise stretched down the fall line, so steep faces are scored by couloirs; gone before they would be smaller than a pixel
  const a=dot(p,across),b=dot(p,up),fp=dist.mul(.0012);
  const rn=S.noise.sample(vec2(a.div(90),b.div(520))).level(0).r.mul(.62).add(S.noise.sample(vec2(a.div(31),b.div(170)).add(.43)).level(0).g.mul(.38)).sub(.5).toVar();
  const kd=float(1).sub(ss(18,55,fp)).mul(ss(.22,.8,steep)).toVar(),gp=g.add(across.mul(rn.mul(steep).mul(1.6).mul(kd))).toVar();
  const N=normalize(vec3(gp.x.negate(),1,gp.y.negate())).toVar(),nl=dot(N,L.sunD);
  const n1=S.noise.sample(p.div(9000)).level(0).r,n2=S.noise.sample(p.div(2300).add(.31)).level(0).g,n3=S.noise.sample(p.div(610).add(.71)).level(0).r;
  // winter snow lies down to the valley floors; it slides off the steepest faces and off the ribs, and stays in the gullies
  const line=float(380).add(n1.sub(.5).mul(420)),hold=steep.add(rn.mul(kd).mul(.9)).add(n2.sub(.5).mul(.35));
  const sn=ss(line.sub(140),line.add(160),alt).mul(float(1).sub(ss(.78,1.25,hold))).toVar();
  // forest: the canopy map where there is one, otherwise a guess from height and slope; thinner on steep ground, ragged at its edge
  const w2=rim(p,S.mapM,2500),guess=ss(1720,1380,alt.add(n2.sub(.5).mul(280))).mul(.9),canopy=S.wood.sample(muv(p,S.mapM)).level(0).r.mul(1.5);
  const wood=mix(guess,canopy,w2).mul(float(1).sub(ss(.72,1.05,steep))).toVar(),fw=ss(.28,.62,wood.add(n3.sub(.5).mul(.45))).mul(ss(1820,1560,alt)).toVar();
  // the colours: grey rock with dark streaks down the fall line, snow a touch bluer than near snow, forest dark with snow on its branches
  const streak=S.noise.sample(vec2(a.div(14),b.div(260)).add(.17)).level(0).g,rockC=mix(vec3(.065,.066,.072),vec3(.17,.165,.16),n2.mul(.6).add(streak.mul(.4)));
  // the forest in clumps: stands of trees with darker gaps between them, snow caught on their tops; gone to one tone before it could shimmer
  const kc=float(1).sub(ss(14,48,fp)),c1=S.noise.sample(p.div(150).add(.29)).level(0).g,c2=S.noise.sample(vec2(p.y,p.x).div(47).add(.61)).level(0).r,cl=mix(float(.5),c1.mul(.6).add(c2.mul(.4)),kc).toVar();
  const snowC=vec3(.88,.91,.95),load=S.snow.z,forestC=mix(vec3(.022,.040,.040),vec3(.34,.38,.45),load.mul(.5).mul(ss(.3,.72,cl)).add(n3.sub(.5).mul(.1)).clamp(.02,.55)).mul(cl.sub(.5).mul(.7).add(1));
  const alb=mix(mix(rockC,snowC,sn),forestC,fw.mul(.92));
  const col=L.lit(alb,nl,N.y,vis,float(1).sub(fw.mul(.2)),mix(.22,.38,sn)).toVar();
  // snow seen at a glancing angle mirrors the sky a little, so far slopes turn bluer and never look like sand
  const V=rel.negate().div(dist),fr=pow(float(1).sub(max(dot(N,V),0)),4);col.addAssign(mix(L.hor,L.zen,.35).mul(fr).mul(.28).mul(sn).mul(fw.oneMinus()));
  return col;}

export default class Far{
  static id='far';
  constructor(stage){this.stage=stage;this.K=uniform(stage.q.detail);
    const m=this.mat=new THREE.MeshBasicNodeMaterial();m.name='far mountains';m.positionNode=stage.shared.patchPosition(this.K,'farPatch');m.colorNode=this.paint();
    this.patch=stage.q.farPatch;const mesh=this.mesh=new THREE.Mesh(this.geo=patchMesh(stage.shared.patches.cap,this.patch),m);mesh.frustumCulled=false;mesh.name='far mountains';stage.add(this,mesh);}   // after the ground, which hides much of it
  paint(){const S=this.stage.shared,L=this.stage.light;return Fn(()=>{
    const p=positionWorld.xz.toVar(),rel=positionWorld.sub(cameraPosition).toVar(),dist=length(rel).toVar(),r=p.sub(cameraPosition.xz),alt=positionWorld.y.add(dot(r,r).mul(6.8e-8)).toVar();
    const g=mix(S.farN.sample(muv(p,S.mapF)).rg,S.midN.sample(muv(p,S.mapM)).rg,rim(p,S.mapM,2500)).toVar();
    const col=distantLook(this.stage,{p,alt,g,dist,rel,vis:L.farReach(p)});
    return vec4(L.air(col,rel,dist).min(vec3(6)),1);})();}
  quality(q){this.K.value=q.detail;if(q.farPatch!==this.patch){this.patch=q.farPatch;this.geo.dispose();this.mesh.geometry=this.geo=patchMesh(this.stage.shared.patches.cap,q.farPatch);}}
  frame(){const P=this.stage.shared.patches,a=this.geo.attributes.aInst;a.array.set(P.far.subarray(0,P.nf*4));a.clearUpdateRanges();a.addUpdateRange(0,Math.max(4,P.nf*4));a.needsUpdate=true;this.geo.instanceCount=P.nf;}
  dispose(){this.geo.dispose();this.mat.dispose();}
}
