// The skier's body, through your own eyes and from outside, in the one depth with the snow and the trees.
// js/skeleton.js poses it and holds the eye, js/shapes.js gives its clothes and gear; this draws them, lit like everything else (js/draw/light.js).
import * as THREE from 'three/webgpu';
import {Fn,uniform,uniformArray,attribute,uv,positionGeometry,positionWorld,positionView,normalWorld,cameraViewMatrix,cameraWorldMatrix,cameraPosition,texture,float,int,vec2,vec3,vec4,mix,dot,cross,normalize,length,pow,max,min,abs,floor,fract,sin,cos,sign,reflect,select,sqrt,step,clamp,dFdx,dFdy,fwidth} from 'three/tsl';
import {Skeleton} from '../skeleton.js';import {shapes,skiOf} from '../shapes.js';import {ss} from './shared.js';

// a part's shape as three.js geometry. mirrored: the same shape for the other hand, so no part is drawn with an inside-out matrix
function geometry(d,name,mirrored){let pos=d.pos,nor=d.nor,idx=d.idx;
  if(mirrored){pos=pos.slice();nor=nor.slice();idx=idx.slice();for(let i=0;i<pos.length;i+=3){pos[i]=-pos[i];nor[i]=-nor[i];}for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}}
  const g=new THREE.BufferGeometry();g.name=name+(mirrored?' mirrored':'');g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  g.setAttribute('aCol',new THREE.BufferAttribute(d.col,4));if(d.uv)g.setAttribute('uv',new THREE.BufferAttribute(d.uv,2));g.setIndex(new THREE.BufferAttribute(idx,1));g.computeBoundingSphere();return g;}
const det=m=>m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]);
const STANDING=['ski','ski','boot','boot','pelvis','thigh','shin','thigh','shin','torso','head','upper','fore','mitt','pole','upper','fore','mitt','pole'];
const CAST=40;   // the most parts in the body's one shadow mesh

// what clothes are made of, worked out on the surface; shared with the people on the mountain (js/draw/crowd.js)
export function fabric(S,N0,gl0,cl0){{const U=uv(),L=positionGeometry,kd=floor(U.x.add(.0005)),a=fract(U.x.add(.0005)).toVar(),v=U.y.toVar(),is=k=>step(abs(kd.sub(k)),.5),at=k=>step(abs(v.sub(k)),.5);
    const r=max(length(L.xz),.008),arc=a.mul(6.2832).mul(r).toVar(),y=L.y.toVar(),TAU=6.2832;
    const fine=ph=>float(1).sub(ss(.22,.5,fwidth(ph))),thread=(x,w)=>{const d=abs(fract(x.add(.5)).sub(.5)),e=fwidth(x);return float(1).sub(ss(float(w*.5).sub(e),float(w*.5).add(e),d));},near=(d,w0,w1)=>float(1).sub(ss(w0,w1,d));
    // nylon: ripstop and quilt stitches; the jacket's zip; a seam down each sleeve
    const gx=arc.div(.0055),gy=y.div(.0055),grid=max(thread(gx,.1),thread(gy,.1)).mul(fine(gx)).mul(fine(gy)),stq=thread(v,.03).mul(fine(v.mul(5))).mul(step(.45,fract(arc.div(.0045)))).mul(step(0,v));
    const ad=abs(a.sub(.75).mul(TAU).mul(r)),inz=step(-.08,y).mul(step(y,.5)),pl=near(ad,.0095,.0115).mul(inz),tz=near(ad,.0028,.0036).mul(inz).mul(is(7)),tooth=step(.5,fract(y.div(.0032)));
    const sd=min(a,a.oneMinus()).mul(TAU).mul(r),se=near(sd,.0006,.0012),sst=near(abs(sd.sub(.0035)),.0004,.0008).mul(step(.45,fract(y.div(.0045)))).mul(fine(y.div(.0045)));
    const hN=grid.mul(.00003).sub(stq.mul(.0002)).add(is(7).mul(pl.mul(.0004).mul(ad.div(.0115).oneMinus()).sub(near(abs(ad.sub(.0115)),.0004,.0009).mul(inz).mul(.0002)))).sub(is(1).mul(se).mul(.0003));
    const mN=grid.mul(-.022).add(1).mul(stq.mul(-.25).add(1)).mul(mix(float(1),pl.mul(-.10).add(1),is(7))).mul(is(1).mul(se.mul(.18).add(sst.mul(.20))).oneMinus());
    // softshell: twill, broad folds, and creases at the knee
    const tw=arc.add(y).div(.0024),ftw=fine(tw),fo=texture(S.tNoise,vec2(arc,y).mul(2.2).add(.31)).r.sub(.5),kn=max(ss(.33,.43,y).mul(at(-6)),ss(.02,.12,y).oneMinus().mul(at(-7)));
    const hP=sin(tw.mul(TAU)).mul(.00003).mul(ftw).add(fo.mul(.004)).add(sin(y.mul(240).add(fo.mul(9))).mul(.0009).mul(kn).mul(fine(y.mul(38)))),mP=sin(tw.mul(TAU)).mul(.035).mul(ftw).add(1).mul(fo.mul(.12).add(1));
    // leather: grain, stitching down the back of the hand and seams along the fingers
    const gr=texture(S.tNoise,L.xy.mul(5.3).add(L.z.mul(3.1))).g,gr2=texture(S.tNoise,L.zx.mul(11).add(L.y.mul(5))).g;let bs=float(0);for(let i=0;i<3;i++)bs=max(bs,near(abs(a.sub(.68+.07*i).mul(TAU).mul(r)),.0004,.0008));
    bs=bs.mul(step(.01,y)).mul(step(y,.088)).mul(step(.45,fract(y.div(.004)))).mul(fine(y.div(.004))).mul(at(-2));
    const fsd=min(abs(a.sub(.5)),min(a,a.oneMinus())).mul(TAU).mul(r),fst=near(fsd,.0005,.001).mul(step(.45,fract(length(L.yz).div(.004)))).mul(at(-3)),st=max(bs,fst);
    const hL=gr.mul(.7).add(gr2.mul(.3)).mul(.00035).add(st.mul(.0001)).sub(near(fsd,.0008,.0016).mul(at(-3)).mul(.00025)),mL=gr.mul(.26).add(.86),glL=gr.mul(.14).add(.20);
    // ribs, fleece, knit and the pompom
    const rb=arc.div(.0021),frb=fine(rb),hR=sin(rb.mul(TAU)).mul(.00009).mul(frb),mR=sin(rb.mul(TAU)).mul(.07).mul(frb).add(1);
    const fz=texture(S.tNoise,L.xy.mul(9).add(L.z.mul(4))).g,fz2=texture(S.tNoise,L.xy.mul(14).add(L.z.mul(6))).g,pom=at(-5);
    const kc=arc.div(.0058),kw=y.div(.0042),k1=cos(kc.add(abs(fract(kw).sub(.5)).mul(.35)).mul(TAU)).mul(-.5).add(.5),fk=fine(kc).mul(fine(kw));
    const hK=mix(k1.mul(.00045).mul(fk).add(cos(kw.mul(TAU)).mul(-.5).add(.5).mul(.00015).mul(fk)),fz2.mul(.0012),pom),mK=mix(mix(float(.5),k1,fk).mul(.24).add(.84),fz2.mul(.3).add(.85),pom);
    const k1n=is(1).add(is(7)),k2=is(2),k3=is(3),k4=is(4),k5=is(5),k6=is(6);
    const h=hN.mul(k1n).add(hP.mul(k2)).add(hL.mul(k3)).add(hR.mul(k4)).add(fz.mul(.0004).mul(k5)).add(hK.mul(k6));
    const m=float(1).add(mN.sub(1).mul(k1n)).add(mP.sub(1).mul(k2)).add(mL.sub(1).mul(k3)).add(mR.sub(1).mul(k4)).add(fz.mul(.16).sub(.08).mul(k5)).add(mK.sub(1).mul(k6));
    const tint=mix(vec3(1),vec3(1.9,1.55,1.1),st.mul(.6).mul(k3));
    let gl=mix(gl0,glL,k3);gl=mix(gl,float(.72),tz.mul(min(tooth.add(.3),1)));gl=mix(gl,float(.03),k5);gl=mix(gl,float(.04),k6);
    const sheen=cl0.mul(.2).add(k1n.mul(.10)).sub(k2.mul(.08)).add(k4.mul(.0)).add(k5.mul(.35)).add(k6.mul(mix(float(.25),float(.5),pom)));
    const mz=mix(float(1),mix(float(.45),float(1.15),tooth),tz);
    // the bump: the normal tilted by the slopes of h across the screen (in view space), then back to the world
    const p=positionView,dx=dFdx(p),dy=dFdy(p),Nv=normalize(cameraViewMatrix.mul(vec4(N0,0)).xyz),r1=cross(dy,Nv),r2=cross(Nv,dx),dt=dot(dx,r1),gv=sign(dt).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2)));
    const Nb=normalize(abs(dt).mul(Nv).sub(gv)),Nw=normalize(cameraWorldMatrix.mul(vec4(Nb,0)).xyz);
    return {N:select(abs(dt).greaterThan(1e-14),Nw,N0),m:m.mul(mz),tint,gl,sheen};}}
export default class Body extends Skeleton{
  static id='body';
  constructor(stage){super();this.stage=stage;this.show=true;this.sinkOn=true;
    // body.m: every part's shape as plain arrays. Other modules may add their own (a chair's seat and bar) and put them in body.parts
    this.style=stage.place.era?.id||null;this.m=shapes(this.style);this.geo={};this.dust=uniform(0);this.bendY=uniform(new THREE.Vector2());this.dims();
    this.mat=this.material(null);this.bendU=[0,1].map(()=>uniformArray(new Array(9).fill(0),'float'));this.skiMat=this.bendU.map((b,i)=>this.material(b,'ski '+(i?'right':'left')));this.pool={};
    for(const k of STANDING)this.mesh(k,(this.pool[k]?.length)||0);
    this.shadowOne=this.shadowMesh(stage);}
  // the parts' shadows as one mesh, drawn only into the sun's maps: each corner says which part's place it takes. The skis, which bend in their
  // own shader, cast on their own. The head is in it even when you look out of it, so it keeps throwing its shadow
  shadowMesh(stage){const M=this.places=uniformArray(Array.from({length:CAST},()=>new THREE.Matrix4()),'mat4'),m=new THREE.MeshBasicNodeMaterial();m.name='body shadow';
    m.positionNode=Fn(()=>M.element(int(attribute('part','float'))).mul(vec4(positionGeometry,1)).xyz)();
    const o=new THREE.Mesh(new THREE.BufferGeometry(),m);o.name='body shadow';o.matrixAutoUpdate=false;o.visible=false;o.userData.proxy=true;stage.add(this,o,{shadow:'only'});this.castKey='';return o;}
  cast(list){const key=list.map(([g])=>g.id).join();
    if(key!==this.castKey&&list.length){this.castKey=key;let nv=0,ni=0;for(const[g]of list){nv+=g.attributes.position.count;ni+=g.index.count;}
      const P=new Float32Array(nv*3),A=new Float32Array(nv),I=new Uint32Array(ni);let v=0,i=0;
      list.forEach(([g],j)=>{const p=g.attributes.position,x=g.index.array;P.set(p.array,v*3);A.fill(j,v,v+p.count);for(let k=0;k<x.length;k++)I[i+k]=v+x[k];v+=p.count;i+=x.length;});
      const h=new THREE.BufferGeometry();h.name='body shadow';h.setAttribute('position',new THREE.BufferAttribute(P,3));h.setAttribute('part',new THREE.BufferAttribute(A,1));h.setIndex(new THREE.BufferAttribute(I,1));this.shadowOne.geometry.dispose();this.shadowOne.geometry=h;}
    list.forEach(([,a],j)=>this.places.array[j].copy(a));this.shadowOne.visible=list.length>0;
    // where it is, so that it is drawn only into a map it can reach: round the parts' places, and as far again as the longest part reaches
    if(list.length){const s=this.shadowOne.geometry.boundingSphere??=new THREE.Sphere(),c=s.center.set(0,0,0);for(const[,a]of list){const e=a.elements;c.x+=e[12]/list.length;c.y+=e[13]/list.length;c.z+=e[14]/list.length;}
      let r=0;for(const[,a]of list){const e=a.elements;r=Math.max(r,Math.hypot(e[12]-c.x,e[13]-c.y,e[14]-c.z));}s.radius=r+1.5;}}
  reset(){super.reset();if(this.dust)this.dust.value=0;}
  dims(){const k=skiOf(this.style);this.skiDim={tail:k.tail,tip:k.tip,w:k.w+k.side};this.bendY.value.set(-k.tail,k.tip);}
  // an era brings the clothes and gear of its time (js/shapes.js STYLES)
  era(place){const st=place.era?.id||null;if(st===this.style)return;this.style=st;this.m=shapes(st);this.dims();const old=this.geo;this.geo={};
    for(const k in this.pool)for(const o of this.pool[k])o.geometry=this.shape(k,o.userData.mirrored);for(const k in old)old[k].dispose();}
  shape(k,mirrored){const key=k+(mirrored?'~':'');return this.geo[key]??=geometry(this.m[k],k,mirrored);}
  // the i-th mesh for parts called k, made when first needed
  mesh(k,i){const l=this.pool[k]??=[];if(!l[i]){const o=new THREE.Mesh(this.shape(k,false),k==='ski'&&i<2?this.skiMat[i]:this.mat);o.name=k;o.matrixAutoUpdate=false;o.visible=false;o.userData.mirrored=false;o.renderOrder=-2;this.stage.add(this,o,{shadow:true});l[i]=o;}return l[i];}   // drawn before the ground behind it
  // what clothes are made of, as js/body.js CLOTH draws it in today's picture: ripstop, quilting stitches, a zip and sleeve seams on the jacket,
  // twill and folds on the trousers, grain and stitching on the leather, ribs, fleece and knit. Every kind is worked out and then the right one picked,
  // since WebGPU allows slopes and texture reads only where every pixel takes the same path. Bumps are made in view space, where numbers stay small
  fabric(N0,gl0,cl0){return fabric(this.stage.shared,N0,gl0,cl0);}
  // lit as the old picture lit the body: the day's light through light.js, cloth, leather and knit as fabric() makes them, gloss on plastic and leather.
  // bend: for a ski, how far it lifts at nine stations along its length (js/skeleton.js bendSki)
  material(bend,name='body'){const L=this.stage.light,S=this.stage.shared,m=new THREE.MeshBasicNodeMaterial();m.name=name;
    if(bend){const Y=this.bendY;m.positionNode=Fn(()=>{const q=positionGeometry.toVar(),t=clamp(q.y.sub(Y.x).div(Y.y.sub(Y.x)),0,1).mul(8),i=min(floor(t),7),f=t.sub(i),k=int(i);q.z.subAssign(mix(bend.element(k),bend.element(k.add(1)),f));return q;})();}
    m.colorNode=Fn(()=>{const c=attribute('aCol','vec4'),cloth=step(c.w,.35),vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP).toVar(),V=vP.negate().div(dist).toVar();
      const N=normalize(normalWorld).toVar();const F=this.fabric(N,c.w,cloth);N.assign(F.N);N.assign(select(dot(N,V).lessThan(0),normalize(N.sub(V.mul(dot(N,V).mul(1.02)))),N));
      const vis=L.sunReach(positionWorld.xz,float(.2)).toVar(),alb=c.rgb.mul(F.m).mul(F.tint).toVar(),nl=dot(N,L.sunD).toVar(),nv=max(dot(N,V),0).toVar(),gl2=F.gl.toVar();
      // snow gathers on what faces up, in patches fixed to each part, and melts away again
      const patch=texture(S.tNoise,positionGeometry.xz.mul(5.3).add(positionGeometry.y.mul(2.9))).r,sn=clamp(this.dust.mul(ss(.35,.85,N.y)).mul(ss(.62,.35,patch.sub(this.dust.mul(.45)))).mul(1.6),0,1);
      alb.assign(mix(alb,vec3(.93,.945,.965),sn));gl2.assign(mix(gl2,.22,sn));
      const col=L.lit(alb,nl,N.y,vis,float(1),cloth.mul(.18)).toVar(),H=normalize(L.sunD.add(V));col.addAssign(L.sunC.mul(vis).mul(max(nl,0)).mul(pow(max(dot(N,H),0),mix(14,130,gl2))).mul(mix(.03,.55,gl2)));
      const R=reflect(V.negate(),N).toVar(),fr=pow(nv.oneMinus(),5).mul(.55).add(.04),sky=select(R.y.greaterThan(0),mix(L.hor,L.zen,sqrt(max(R.y,0))),L.upC.mul(1.1));
      col.addAssign(mix(sky,L.upC,.1).mul(fr).mul(mix(.25,1,gl2)));col.addAssign(alb.mul(L.sunC.mul(vis).mul(max(nl.add(.3),0)).add(L.upC.mul(.6))).mul(pow(nv.oneMinus(),3)).mul(F.sheen));
      return vec4(min(L.air(col,vP,dist),vec3(5)),1);})();return m;}
  // every frame: each posed part to its mesh. The head is left out in first person and whenever the eye is inside it
  frame(f){const cam=f.cam.p,n={};let head=null;this.show=!f.X||f.X.body!==null;
    // snow on the clothes: gathers while it snows and after a tumble in powder, melts slowly in between
    {const E=f.E,s=f.s,pw=this.stage.place.ground.powder||0,dt=f.dt||0;let d=this.dust.value;const want=Math.max((E?.snow||0)*.75,s&&s.speed>9&&pw>.5?.25*pw:0);
      if(f.doll&&!this.wasDoll)d=Math.max(d,.35+.45*pw);this.wasDoll=!!f.doll;d+=(want-d)*(1-Math.exp(-dt*(want>d?.05:.012)));this.dust.value=d;}
    // skis sink into soft snow only where the snow is cut away round them: until the tracks cut grooves (tracks.grooves), they sit at most 1.2 cm in
    const tr=this.stage.part.tracks;this.sinkMax=tr&&tr.grooves?Infinity:.012;
    for(const[k,a,hide]of this.parts){if(!this.m[k])continue;const i=n[k]=(n[k]||0)+1,o=this.mesh(k,i-1),mir=det(a)<0;
      if(o.userData.mirrored!==mir){o.geometry=this.shape(k,mir);o.userData.mirrored=mir;}o.matrix.fromArray(a);if(mir){const e=o.matrix.elements;e[0]=-e[0];e[1]=-e[1];e[2]=-e[2];}o.matrixWorld.copy(o.matrix);
      const dx=a[12]-cam[0],dy=a[13]-cam[1],dz=a[14]-cam[2],inside=dx*dx+dy*dy+dz*dz<.045;o.visible=this.show&&!(hide&&(!this.full||inside));if(hide&&!o.visible)head=o;}
    for(const k in this.pool)this.pool[k].forEach((o,i)=>{if(i>=(n[k]||0))o.visible=false;});
    // what throws the body's shadow: every part seen (the skis on their own, the rest as one, up to CAST), and the head when you look out of it
    const cast=[];for(const k in this.pool)for(const o of this.pool[k]){const whole=o.material===this.mat&&o.visible&&cast.length<CAST;o.castShadow=!whole;if(whole)cast.push([o.geometry,o.matrix]);}
    if(head&&this.show&&cast.length<CAST)cast.push([this.shape('head',false),head.matrix]);
    this.cast(cast);
    // how each ski bends this frame
    for(let i=0;i<2;i++){const A=this.bendU[i].array,B=this.bend[i];for(let j=0;j<9;j++)A[j]=B[j];}}
  dispose(){for(const k in this.geo)this.geo[k].dispose();this.shadowOne.geometry.dispose();this.shadowOne.material.dispose();this.mat.dispose();for(const m of this.skiMat)m.dispose();}
}
