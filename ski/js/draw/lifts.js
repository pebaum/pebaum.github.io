// The lifts of an era, and the poles of its night lights. They are drawn in few pieces, because a tiled graphics chip pays for every piece
// in every tile it crosses, however little the piece holds:
//   everything standing (towers, stations, huts, motor houses, light poles) in one mesh, casting the sun's shadow;
//   every rope in one ribbon, turned to the eye;
//   the chairs by kind (doubles, triples): those within NEAR of the eye whole, the rest as a simpler outline, each carrying its lift's colours;
//   the glass of windows and lamp lenses, lit from dusk; and the glow round the lamps. Posts stand 2.5 m down into the snow, so the ground's own snow meets them.
// Shapes come from js/liftshapes.js and places from js/lifts.js, so what you see is what you ride and bump into. The chairs move on the lifts'
// own clock (f.X.lt), which stops while the game is paused. Your own chair is one of the near ones.
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,vec3,vec4,attribute,positionGeometry,positionWorld,normalWorld,cameraPosition,frontFacing,select,mix,dot,cross,normalize,length,max,min,pow,clamp,exp,abs,step} from 'three/tsl';
import {ss} from './shared.js';
import {liftParts,poleParts,join,SHAPES} from '../liftshapes.js';
import {LAMPS} from '../era.js';

const ROPE=.016;          // half the width of a haul rope of the time, about 1¼ inches across
const NEAR=150;           // metres from the eye within which chairs are drawn whole
const GALV=[.30,.31,.30]; // a chair's frame where its lift's isn't painted
const _m=new THREE.Matrix4(),ZERO=new THREE.Matrix4().makeScale(0,0,0),sj=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const geom=(a,name)=>{const g=new THREE.BufferGeometry();g.name=name;g.setAttribute('position',new THREE.BufferAttribute(a.pos,3));g.setAttribute('normal',new THREE.BufferAttribute(a.nor,3));g.setAttribute('aCol',new THREE.BufferAttribute(a.col,4));g.setAttribute('uv',new THREE.BufferAttribute(a.uv,2));
  if(a.tag)g.setAttribute('aTag',new THREE.BufferAttribute(a.tag,1));g.setIndex(new THREE.BufferAttribute(a.idx,1));g.computeBoundingSphere();return g;};
export default class Lifts{
  static id='lifts';
  constructor(stage){this.stage=stage;this.kinds=[];this.objs=[];this.night=uniform(0);this.storm=uniform(0);this.px=uniform(.001);this.lampC=uniform(new THREE.Vector3(1,.72,.45));
    this.mat=this.material('lift steel, wood and paint');this.chairMat=this.material('chairs',true);this.ropeMat=this.ropeMaterial();this.glassMat=this.glassMaterial();this.glowMat=this.glowMaterial();
    this.build(stage.place);}
  // ---------- how everything solid is lit: the painted light of light.js, a little shine on paint and steel, and snow lying on what faces up.
  // A chair takes its lift's paint and frame colours from what it carries, and is swept, so its seat carries snow only while it falls
  material(name,chairs){const L=this.stage.light,S=this.stage.shared,T=this,m=new THREE.MeshBasicNodeMaterial();m.name=name;m.side=THREE.DoubleSide;
    m.colorNode=Fn(()=>{const c=attribute('aCol','vec4'),n0=normalize(normalWorld),N=select(frontFacing,n0,n0.negate()).toVar(),vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP).toVar(),V=vP.negate().div(dist);
      const tag=chairs?attribute('aTag','float'):null,base=chairs?select(tag.greaterThan(1.5),attribute('aFrame','vec3'),select(tag.greaterThan(.5),attribute('aPaint','vec3'),c.rgb)):c.rgb;
      const lay=ss(.45,.85,N.y).mul(chairs?clamp(T.storm.mul(.85),0,1):clamp(S.snow.z.mul(.85).add(T.storm.mul(.5)),0,1)).toVar(),alb=mix(base,vec3(.93,.945,.965),lay).toVar(),gl=mix(c.a,.05,lay);
      const vis=L.sunReach(positionWorld.xz,.6).toVar(),nl=dot(N,L.sunD),col=L.lit(alb,nl,N.y,vis,1,mix(.12,.34,lay)).toVar(),H=normalize(L.sunD.add(V));
      col.addAssign(L.sunC.mul(vis).mul(max(nl,0)).mul(pow(max(dot(N,H),0),mix(14,130,gl))).mul(mix(.03,.45,gl)));
      return vec4(min(L.air(col,vP,dist),vec3(6)),1);})();return m;}
  // a rope: a ribbon turned to face the eye, never thinner than about a pixel and a half. Where it has to be widened it fades instead
  ropeMaterial(){const L=this.stage.light,T=this,m=new THREE.MeshBasicNodeMaterial();m.name='lift ropes';m.transparent=true;m.depthWrite=false;m.side=THREE.DoubleSide;
    const side=attribute('aSide','float'),next=attribute('aNext','vec3');
    m.positionNode=Fn(()=>{const p=positionGeometry,d=normalize(next.sub(p)),e=normalize(cameraPosition.sub(p)),o=normalize(cross(d,e)),w=max(float(ROPE),length(cameraPosition.sub(p)).mul(T.px).mul(.6));return p.add(o.mul(w).mul(side));})();
    m.colorNode=Fn(()=>{const vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP).toVar(),w=max(float(ROPE),dist.mul(T.px).mul(.6)),a=clamp(float(ROPE).div(w),0,1);
      const vis=L.sunReach(positionWorld.xz,.9),col=L.lit(vec3(.045,.045,.05),.2,.6,vis,1,.4);return vec4(min(L.air(col,vP,dist),vec3(6)),a.mul(.92));})();return m;}
  // glass that lights up from dusk: the windows of huts and motor houses, warm and dim, a little lit even by day; and the lamps' lenses,
  // dark by day and the lamps' own light at night. A lens is told from a window by its gloss, over a half
  glassMaterial(){const L=this.stage.light,T=this,m=new THREE.MeshBasicNodeMaterial();m.name='windows and lamp lenses';
    m.colorNode=Fn(()=>{const c=attribute('aCol','vec4'),vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP),lens=step(.5,c.a),day=L.lit(vec3(.05,.055,.06),.3,.5,1,1,.3);
      const glow=mix(vec3(1,.6,.28).mul(mix(.06,2.4,T.night)),T.lampC.mul(24).mul(T.night),lens);return vec4(min(L.air(day.add(glow),vP,dist),vec3(40)),1);})();return m;}
  // the glow round each lamp at night, thicker in falling snow: a soft disc turned to the eye, added to the light behind it
  glowMaterial(){const T=this,m=new THREE.MeshBasicNodeMaterial();m.name='lamp glow';m.transparent=true;m.depthWrite=false;m.blending=THREE.AdditiveBlending;
    const corner=attribute('aCorner','vec2');
    m.positionNode=Fn(()=>{const p=positionGeometry,e=normalize(cameraPosition.sub(p)),r=normalize(cross(vec3(0,1,0),e)),u=cross(e,r),s=float(5.5).add(T.storm.mul(4));return p.add(r.mul(corner.x).add(u.mul(corner.y)).mul(s)).add(e.mul(.6));})();
    m.colorNode=Fn(()=>{const q=dot(corner,corner),g=max(exp(q.mul(-4.5)).sub(exp(-4.5)),0),dist=length(positionWorld.sub(cameraPosition)),k=T.night.mul(float(.16).add(T.storm.mul(.5))).mul(ss(4,14,dist));
      return vec4(T.lampC.mul(g).mul(k),0);})();return m;}
  // ---------- the pieces for the place as it is now, made again when an era is laid on or taken off, and when the snow changes
  build(place){this.clear();const parts=[],glass=[],ropes=[],kinds=new Map();this.round=SHAPES.round=this.stage.q.round;
    for(const L of place.lifts||[]){const P=liftParts(L);parts.push(P.fixed.arrays());glass.push(P.windows.arrays());ropes.push(P.rope);
      if(P.chair){const key=(L.d.seats>=3?3:2)+'/'+L.K.hang+'/'+L.side;let k=kinds.get(key);if(!k)kinds.set(key,k={chair:P.chair.arrays(),far:P.far.arrays(),items:[]});
        k.items.push({L,paint:(L.d.color||[.5,.5,.5]).slice(0,3),frame:(L.d.hanger||GALV).slice(0,3),next:0,fresh:true,box:new THREE.Box3().setFromArray(P.rope)});}}
    const poles=place.poles||[];if(poles.length){const P=poleParts(poles);parts.push(P.poles.arrays());glass.push(P.lenses.arrays());
      const c=(LAMPS[poles[0].kind]||LAMPS.warm).c;this.lampC.value.set(c[0],c[1],c[2]);}
    if(parts.length){const m=this.mesh(join(parts,'lifts standing'),this.mat);this.copies=this.stage.shadowSquares(this,m);this.objs.push(...this.copies);}
    if(glass.some(a=>a.pos.length))this.mesh(join(glass,'windows and lenses'),this.glassMat);
    if(ropes.length)this.rope(ropes);
    if(place.lamps?.length)this.glows(place.lamps);
    for(const k of kinds.values())this.kinds.push(this.chairs(k));SHAPES.round=1;this.quality(this.stage.q);}
  // what casts the sun's shadow: at the lower levels none of these, or all but the far chairs, whose shadows fall beyond the sun's box. Round things
  // are made with fewer sides at the lower levels, so a change of that builds them again
  quality(q){if(q.round!==this.round){this.build(this.stage.place);return;}
    for(const c of this.copies)c.castShadow=c.visible=q.casts;for(const k of this.kinds){k.N.castShadow=q.casts;k.F.castShadow=q.casts&&q.farChairs;}}
  mesh(a,mat,o){const m=new THREE.Mesh(geom(a,a.name),mat);m.name=a.name;m.renderOrder=-1;this.stage.add(this,m,o);this.objs.push(m);return m;}   // solids, before the ground
  // one kind of chair for every lift that has it: the near ones whole, at most as many as can be within NEAR of the eye; and every chair in
  // its far shape, the near ones folded away to nothing. Each chair carries its lift's paint and frame colours
  chairs(k){let total=0,cap=0;for(const it of k.items){it.o=total;total+=it.L.count;cap+=Math.min(it.L.count,Math.ceil(4*NEAR/it.L.space)+4);}
    const inst=(a,name,n)=>{const g=geom(a,name);for(const nm of['aPaint','aFrame']){const b=new THREE.InstancedBufferAttribute(new Float32Array(n*3),3);b.setUsage(THREE.StreamDrawUsage);g.setAttribute(nm,b);}
      const m=new THREE.InstancedMesh(g,this.chairMat,n);m.name=name;m.instanceMatrix.setUsage(THREE.StreamDrawUsage);return m;};
    const seats=k.items[0].L.d.seats>=3?'triple':'double',N=inst(k.chair,`near ${seats} chairs`,cap),F=inst(k.far,`far ${seats} chairs`,total);N.frustumCulled=false;N.count=0;N.visible=false;
    const box=new THREE.Box3();for(const it of k.items)box.union(it.box);F.boundingSphere=box.expandByScalar(4).getBoundingSphere(new THREE.Sphere());
    const fp=F.geometry.attributes.aPaint.array,ff=F.geometry.attributes.aFrame.array;for(const it of k.items)for(let i=0;i<it.L.count;i++){fp.set(it.paint,(it.o+i)*3);ff.set(it.frame,(it.o+i)*3);}
    for(const m of[N,F]){m.instanceMatrix.array.fill(0);m.renderOrder=-1;this.stage.add(this,m,{shadow:true});this.objs.push(m);}return{...k,N,F,cap};}
  // the ropes' ribbon: two corners at every point of each loop, each knowing the next point so it can turn to face the eye
  rope(list){let tot=0;for(const pts of list)tot+=pts.length/3+1;const P=new Float32Array(tot*6),Nx=new Float32Array(tot*6),S=new Float32Array(tot*2),idx=[];let v=0;
    for(const pts of list){const n=pts.length/3;for(let i=0;i<=n;i++){const a=i%n,b=(i+1)%n;for(let s=0;s<2;s++){const o=(v+i)*2+s;P.set(pts.subarray(a*3,a*3+3),o*3);Nx.set(pts.subarray(b*3,b*3+3),o*3);S[o]=s?1:-1;}if(i<n){const q=(v+i)*2;idx.push(q,q+1,q+3,q,q+3,q+2);}}v+=n+1;}
    const g=new THREE.BufferGeometry();g.name='ropes';g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('aNext',new THREE.BufferAttribute(Nx,3));g.setAttribute('aSide',new THREE.BufferAttribute(S,1));g.setIndex(idx);g.computeBoundingSphere();
    const m=new THREE.Mesh(g,this.ropeMat);m.name='ropes';m.renderOrder=this.stage.ORDER.ropes;m.frustumCulled=false;this.stage.add(this,m);this.objs.push(m);return m;}
  glows(lamps){const n=lamps.length,P=new Float32Array(n*12),C=new Float32Array(n*8),idx=[];lamps.forEach((l,i)=>{for(let k=0;k<4;k++){P.set(l.p,(i*4+k)*3);C.set([[-1,-1],[1,-1],[1,1],[-1,1]][k],(i*4+k)*2);}const a=i*4;idx.push(a,a+1,a+2,a,a+2,a+3);});
    const g=new THREE.BufferGeometry();g.name='lamp glow';g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('aCorner',new THREE.BufferAttribute(C,2));g.setIndex(idx);
    const m=new THREE.Mesh(g,this.glowMat);m.name='lamp glow';m.renderOrder=this.stage.ORDER.glow;m.frustumCulled=false;this.stage.add(this,m);this.objs.push(m);return m;}
  clear(){for(const o of this.objs){this.stage.remove(this,o);o.geometry.dispose();}this.objs=[];this.kinds=[];this.copies=[];}
  // ---------- every frame: chairs where the lift's clock says, those of near lifts every frame and of far ones in turn; lamps on from dusk
  frame(f){const E=f.E,X=f.X||{},t=X.lt??f.t,c=f.cam.p,wind=E.wind||0,R=this.stage.q.chairs,slow=this.stage.q.slow,turn=this.turn=(this.turn|0)+1&3;this.night.value=sj(3,-3,E.elev??10);this.storm.value=Math.min(1,E.snow||0);this.px.value=2*Math.tan((f.fov||1)/2)/Math.max(16,f.h||540)*1.2;
    for(const K of this.kinds){const N=K.N,F=K.F,np=N.geometry.attributes.aPaint.array,nf=N.geometry.attributes.aFrame.array;let n=0;
      for(const it of K.items){const L=it.L,ex=c[0]-L.a[0],ez=c[2]-L.a[1],s=Math.min(L.L,Math.max(0,ex*L.u[0]+ez*L.u[1])),d=Math.hypot(ex-L.u[0]*s,ez-L.u[1]*s);
        const fresh=it.fresh,step=fresh?1:(d<350?1:d<1200?3:6)*(d<350?1:slow),near=d<R+L.K.gauge;it.next=(it.next+1)%step;it.fresh=false;
        for(let k=0;k<L.count;k++){if(step>1&&k%step!==it.next)continue;
          // at a level that goes slow, the chairs far along a near lift move in turns too
          if(slow>1&&step===1&&!fresh&&(k&3)!==turn){const a=L.pos(k,t)%L.loop,u=Math.min(a,L.loop-a)*L.L/L.len;if(Math.hypot(ex-L.u[0]*u,ez-L.u[1]*u)>R+40)continue;}
          const q=L.chairAt(k,t,wind);_m.set(q.x[0],q.y[0],q.z[0],q.p[0],q.x[1],q.y[1],q.z[1],q.p[1],q.x[2],q.y[2],q.z[2],q.p[2],0,0,0,1);
          if(near&&n<K.cap&&(q.p[0]-c[0])**2+(q.p[1]-c[1])**2+(q.p[2]-c[2])**2<R*R){N.setMatrixAt(n,_m);np.set(it.paint,n*3);nf.set(it.frame,n*3);n++;F.setMatrixAt(it.o+k,ZERO);}else F.setMatrixAt(it.o+k,_m);}}
      if(n||N.count){N.count=n;N.instanceMatrix.needsUpdate=true;N.geometry.attributes.aPaint.needsUpdate=true;N.geometry.attributes.aFrame.needsUpdate=true;}N.visible=n>0;F.instanceMatrix.needsUpdate=true;}}
  // huts and motor houses stand on the snow, and a rope tow's rope lies on it, so a change of snow makes the pieces again
  snow(){this.build(this.stage.place);}
  era(place){this.build(place);}
  dispose(){this.clear();for(const m of[this.mat,this.chairMat,this.ropeMat,this.glassMat,this.glowMat])m.dispose();}
}
