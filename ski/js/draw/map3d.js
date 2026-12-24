// The 3D map's marks on the mountain (#12): the runs in their colours, the lifts of an era, the soft edge of the map, the spot you
// chose, and the marker that follows the pointer with the way down and the line you'd roughly slide. Every mark is a line of a
// fixed width on the screen, laid on the snow and lifted toward the eye by a hair, so ground in front of it still hides it.
// js/mapview.js says what to show (stage.map); this only draws it, and nothing at all while you ski.
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,vec3,attribute,positionGeometry,cameraPosition,varying,mix,abs,max,normalize,cross,length,select,step,fract} from 'three/tsl';
import {ss} from './shared.js';
import {heightAny,DROP} from '../pick.js';
import {rect} from '../era.js';
import {LEVEL} from '../mapview.js';

// colours in the picture's own light (js/look.js scale), so that the film looks treat them like everything else
const INK={easy:[.03,.50,.10],mid:[.03,.22,1.15],hard:[.010,.013,.022],xhard:[.010,.013,.022]},GOLD=[1.75,1.02,.16],NAVY=[.006,.014,.045],WHITE=[1.55,1.58,1.62],RED=[1.2,.08,.05];
// people seen from the air: a dot each, in the bright colours skiers wore around 1980 (docs/people.md), picked by their look
const PAL=[[1.05,.06,.04],[.05,.16,.95],[1.25,.78,.04],[.03,.05,.20],[1.15,.30,.03],[.05,.42,.14],[.35,.07,.55],[.30,.70,1.30],[.45,.03,.06],[1.3,.35,.55]];
const ORDER=1010;
// one ribbon for many lines. Each line: {pts: [[x,y,z],..], col, w (pixels), cas (pixels of casing), casC, casA, a (alpha), id (a run, or -1), dash (pixels, 0 for none), m (metres a pixel covers there, for dashes)}
function ribbon(lines,o){let n=0,t=0;for(const l of lines)if(l.pts.length>1){n+=l.pts.length*2;t+=(l.pts.length-1)*6;}
  if(o&&o.cap>=n){o.n=n;o.t=t;}else o={cap:Math.max(n,o?o.cap*2:0,64),n,t};const c=o.cap;
  if(!o.pos||o.pos.length<c*3)Object.assign(o,{pos:new Float32Array(c*3),T:new Float32Array(c*4),C:new Float32Array(c*4),E:new Float32Array(c*4),K:new Float32Array(c*4),idx:new Uint32Array(c*3)});
  let v=0,k=0;for(const l of lines){const P=l.pts,m=P.length;if(m<2)continue;let s=0;
    for(let i=0;i<m;i++){const a=P[Math.max(0,i-1)],b=P[Math.min(m-1,i+1)];let tx=b[0]-a[0],ty=b[1]-a[1],tz=b[2]-a[2];const tl=Math.hypot(tx,ty,tz)||1;tx/=tl;ty/=tl;tz/=tl;if(i)s+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1],P[i][2]-P[i-1][2]);
      for(const side of[-1,1]){o.pos.set(P[i],v*3);o.T.set([tx,ty,tz,side],v*4);o.C.set([l.col[0],l.col[1],l.col[2],l.w],v*4);o.E.set([l.id??-1,l.cas??0,l.a??1,l.dash?s/(l.dash*(l.m||1)):-1],v*4);const q=l.casC||WHITE;o.K.set([q[0],q[1],q[2],l.casA??.8],v*4);v++;}
      if(i<m-1){const A=v-2;o.idx.set([A,A+1,A+2,A+1,A+3,A+2],k);k+=6;}}}
  return o;}
export default class Map3D{
  static id='map3d';
  constructor(stage){this.stage=stage;this.k=uniform(0);this.pxk=uniform(.001);this.hov=uniform(-9);this.sel=uniform(-9);this.camR=uniform(new THREE.Vector3(1,0,0));this.camU=uniform(new THREE.Vector3(0,1,0));this.mat=this.material();this.dotMat=this.dotMaterial();
    this.st=this.mesh('map lines',ORDER,true);this.dy=this.mesh('map marker',ORDER+1);this.dots=this.dotMesh(2048);this.ver=-1;this.key='';}
  // the people on the mountain, one small round dot each, all in one draw
  dotMesh(cap){const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex(new THREE.BufferAttribute(new Uint16Array([0,1,2,0,2,3]),1));
    const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4),c=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);c.setUsage(THREE.DynamicDrawUsage);g.setAttribute('aDot',a);g.setAttribute('aDotC',c);
    g.instanceCount=0;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);const m=new THREE.Mesh(g,this.dotMat);m.name='map people';m.frustumCulled=false;m.renderOrder=ORDER+2;m.visible=true;this.stage.add(this,m);return{m,g,a,c,cap};}
  dotMaterial(){const M=this,m=new THREE.MeshBasicNodeMaterial();m.name='map people';m.transparent=true;m.depthWrite=false;m.side=THREE.DoubleSide;
    const D=attribute('aDot','vec4'),C=attribute('aDotC','vec4'),q2=varying(positionGeometry.xy,'vDotUV');
    m.positionNode=Fn(()=>{const P=D.xyz,rel=P.sub(cameraPosition),d=length(rel),V=rel.negate().div(d),s=C.w.mul(.5).mul(d).mul(M.pxk),
        q=P.add(M.camR.mul(positionGeometry.x.mul(s))).add(M.camU.mul(positionGeometry.y.mul(s))).add(V.mul(d.mul(.0035).add(.6))).toVar();const h=q.xz.sub(cameraPosition.xz);q.y.subAssign(h.dot(h).mul(DROP));return q;})();
    const r=length(q2);m.colorNode=mix(vec3(...NAVY),C.xyz,ss(.72,.52,r));m.opacityNode=ss(1,.74,r).mul(D.w).mul(M.k);return m;}
  // fill the dots from the crowd (docs/people.md: 12 numbers a person, feet at 0..2, look at 8). Nothing new is made
  people(V,f){const C=V.G?.crowd,T=this.dots,n=C&&C.data?Math.min(C.n|0,(C.data.length/12)|0):0;if(!n){T.m.visible=false;return;}
    if(n>T.cap){this.stage.remove(this,T.m);T.g.dispose();this.dots=this.dotMesh(Math.max(n,T.cap*2));return this.people(V,f);}
    const A=T.a.array,B=T.c.array,d=C.data;for(let i=0;i<n;i++){const o=i*12,j=i*4,p=PAL[(Math.abs(d[o+8])|0)%PAL.length];A[j]=d[o];A[j+1]=d[o+1]+.9;A[j+2]=d[o+2];A[j+3]=1;B[j]=p[0];B[j+1]=p[1];B[j+2]=p[2];B[j+3]=4.2;}
    for(const at of[T.a,T.c]){at.clearUpdateRanges();at.addUpdateRange(0,n*4);at.needsUpdate=true;}T.g.instanceCount=n;T.m.visible=true;const r=f.cam.r,u=f.cam.u;this.camR.value.set(r[0],r[1],r[2]);this.camU.value.set(u[0],u[1],u[2]);}
  // visible from the start, so the compile while loading includes it; frame() decides from then on. The marker shares the lines' material
  mesh(name,order,vis){const g=new THREE.BufferGeometry(),m=new THREE.Mesh(g,this.mat);m.name=name;m.frustumCulled=false;m.renderOrder=order;m.visible=!!vis;this.stage.add(this,m);return{m,g,o:null};}
  material(){const M=this,m=new THREE.MeshBasicNodeMaterial();m.name='map lines';m.transparent=true;m.depthWrite=false;m.side=THREE.DoubleSide;
    const T=attribute('aT','vec4'),C=attribute('aC','vec4'),E=attribute('aE','vec4'),K=attribute('aK','vec4');
    // a run that is chosen or pointed at is drawn wider, with a darker or whiter edge
    const on=E.x.equal(M.hov).and(E.x.greaterThanEqual(0)),wpx=C.w.mul(select(on,1.75,1)),cas=E.y.add(select(on,1.2,0)),half=wpx.mul(.5).add(cas).add(1);
    const side=varying(T.w.mul(half),'vMapSide'),dist=varying(length(positionGeometry.sub(cameraPosition)),'vMapDist');
    m.positionNode=Fn(()=>{const P=positionGeometry,rel=P.sub(cameraPosition),d=length(rel),V=rel.negate().div(d),s0=cross(T.xyz,V),sl=length(s0),
        sd=select(sl.greaterThan(1e-4),s0.div(max(sl,1e-4)),normalize(cross(vec3(0,1,0),V))),q=P.add(sd.mul(T.w.mul(half).mul(d).mul(M.pxk))).add(V.mul(d.mul(.0035).add(.12))).toVar();
      const h=q.xz.sub(cameraPosition.xz);q.y.subAssign(h.dot(h).mul(DROP));return q;})();
    const core=ss(wpx.mul(.5).add(.65),wpx.mul(.5).sub(.65),abs(side)),all=ss(wpx.mul(.5).add(cas).add(.65),wpx.mul(.5).add(cas).sub(.65),abs(side));
    const dash=select(E.w.lessThan(0),float(1),step(fract(E.w),.56)),far=ss(16000,9000,dist),c=core.mul(dash);
    m.colorNode=mix(K.xyz,C.xyz,c);
    // while a run is chosen, the others step back, so the chosen one stands out where many start together
    const calm=select(E.x.greaterThanEqual(0).and(M.sel.greaterThanEqual(0)).and(E.x.notEqual(M.sel)).and(on.not()),.55,1);
    m.opacityNode=all.mul(mix(K.w,1,c)).mul(E.z).mul(far).mul(M.k).mul(calm);
    return m;}
  load(){this.build();}
  snow(){this.build();}
  era(){this.build();}
  // the lines that don't move: every run, the lifts of an era, and the map's edge
  build(){const P=this.stage.place,g=P.ground,L=[],drape=(pts,lift=0)=>{const out=[];for(let i=0;i<pts.length;i++){const[a,b]=pts[i];out.push([a,g.height(a,b)+lift,b]);const n=pts[i+1];if(n){const d=Math.hypot(n[0]-a,n[1]-b),k=Math.floor(d/6);for(let j=1;j<k;j++){const x=a+(n[0]-a)*j/k,z=b+(n[1]-b)*j/k;out.push([x,g.height(x,z)+lift,z]);}}}return out;};
    P.runs.forEach((r,i)=>{L.push({pts:drape(r.points),col:INK[LEVEL[r.level]||'easy'],w:2.6,cas:1.1,casC:WHITE,casA:.6,a:.9,id:i});});
    // a lift is drawn as a printed map draws one: a chain of dark and light along its rope, a tick at each tower and a bar at each end,
    // so it is never mistaken for a run
    for(const l of P.lifts||[]){const pts=[];for(let s=0;s<=l.L;s+=Math.min(10,l.L/2)){const[x,z]=l.at(s);pts.push([x,l.tow?g.height(x,z)+1:l.rope(s),z]);}L.push({pts,col:NAVY,w:2.4,cas:1.4,casC:WHITE,casA:.95,a:.95,id:-2,dash:26,m:1});
      for(const t of l.towers||[]){const[x,z]=l.at(t.s),y=l.tow?g.height(x,z)+1:l.rope(t.s),h=t.end?12:6.5,r=l.r;L.push({pts:[[x-r[0]*h,y,z-r[1]*h],[x+r[0]*h,y,z+r[1]*h]],col:NAVY,w:t.end?3.4:2.4,cas:1.3,casC:WHITE,casA:.95,a:.95,id:-2});}}
    // what an era built, quietly, as a printed ski map shows it: the road and the lots in grey, the buildings' outlines
    const E=P.era;if(E){const DEG=Math.PI/180,GREY=[.30,.31,.34];for(const r of E.roads||[])L.push({pts:drape(r.line,.3),col:GREY,w:3,cas:1,casC:WHITE,casA:.5,a:.85,id:-6});
      for(const l of E.lots||[])L.push({pts:drape([...l.poly,l.poly[0]],.3),col:GREY,w:1.6,cas:0,a:.8,id:-6});
      for(const b of E.buildings||[]){const c=rect(b.at,b.size[0],b.size[1],(b.dir||0)*DEG);L.push({pts:drape([...c,c[0]],.6),col:NAVY,w:2.2,cas:1,casC:WHITE,casA:.7,a:.95,id:-7});}}
    // the edge of the ski area, soft, as a printed map marks a boundary: the line where area.out() is 0, by marching squares over its grid
    const A=P.area;if(A){const n=A.n,c=A.cell,H=A.H,D=A.data,at=(i,j)=>D[j*n+i],xy=(i,j)=>[(i+.5)*c-H,(j+.5)*c-H],pt=(a,b,va,vb)=>{const t=va/(va-vb);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
      for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const v=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],k=(v[0]>0)|(v[1]>0)<<1|(v[2]>0)<<2|(v[3]>0)<<3;if(!k||k===15)continue;const q=[xy(i,j),xy(i+1,j),xy(i+1,j+1),xy(i,j+1)],e=[];
        for(let s=0;s<4;s++){const a=s,b=(s+1)%4;if((v[a]>0)!==(v[b]>0))e.push(pt(q[a],q[b],v[a],v[b]));}
        for(let s=0;s+1<e.length;s+=2)L.push({pts:drape([e[s],e[s+1]],.4),col:WHITE,w:1.8,cas:5,casC:WHITE,casA:.16,a:.7,id:-3});}}
    this.set(this.st,ribbon(L,this.st.o));}
  set(M,o){M.o=o;const g=M.g;if(g.attributes.position?.array!==o.pos){g.dispose();const G=new THREE.BufferGeometry();
      G.setAttribute('position',new THREE.BufferAttribute(o.pos,3));G.setAttribute('aT',new THREE.BufferAttribute(o.T,4));G.setAttribute('aC',new THREE.BufferAttribute(o.C,4));G.setAttribute('aE',new THREE.BufferAttribute(o.E,4));G.setAttribute('aK',new THREE.BufferAttribute(o.K,4));
      G.setIndex(new THREE.BufferAttribute(o.idx,1));G.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);M.g=G;M.m.geometry=G;}
    else for(const k of['position','aT','aC','aE','aK'])M.g.attributes[k].needsUpdate=true;M.g.index.needsUpdate=true;M.g.setDrawRange(0,o.t);}
  // what moves: the chosen run on top of the rest, the chosen spot, the marker under the pointer, the slide, and where you are
  frame(f){const V=this.stage.map,k=V?V.k:0;this.k.value=k;const show=!!V&&k>.002;this.st.m.visible=show;this.dy.m.visible=show;if(!show){this.dots.m.visible=false;return;}
    this.pxk.value=V.pxk;this.hov.value=V.hov;this.sel.value=V.sel;this.people(V,f);const g=this.stage.place.ground,cam=f.cam.p,mpp=(x,y,z)=>Math.hypot(x-cam[0],y-cam[1],z-cam[2])*V.pxk,L=[];
    const ring=(x,z,R,col,w,cas,casC,a=1)=>{const y=heightAny(g,x,z),m=mpp(x,y,z),r=R*m,pts=[];for(let i=0;i<=40;i++){const t=i/40*2*Math.PI,px=x+Math.cos(t)*r,pz=z+Math.sin(t)*r;pts.push([px,heightAny(g,px,pz),pz]);}L.push({pts,col,w,cas,casC,casA:.85,a,id:-4});return m;};
    const line=(pts,col,w,cas,casC,a=1,dash=0,m=1)=>L.push({pts,col,w,cas,casC,casA:.8,a,id:-4,dash,m});
    const drape=(a,b,n)=>{const out=[];for(let i=0;i<=n;i++){const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n;out.push([x,heightAny(g,x,z),z]);}return out;};
    if(V.sel>=0&&this.stage.place.runs[V.sel]){const r=this.stage.place.runs[V.sel];if(this.selKey!==r){this.selKey=r;this.selPts=[];const P=r.points;for(let i=0;i<P.length;i++){const[a,b]=P[i];this.selPts.push([a,g.height(a,b),b]);const n=P[i+1];if(n){const d=Math.hypot(n[0]-a,n[1]-b),c=Math.floor(d/6);for(let j=1;j<c;j++){const x=a+(n[0]-a)*j/c,z=b+(n[1]-b)*j/c;this.selPts.push([x,g.height(x,z),z]);}}}}
      L.push({pts:this.selPts,col:GOLD,w:5.5,cas:2.2,casC:NAVY,casA:.9,a:1,id:-5});const s=this.selPts[0];ring(s[0],s[2],9,GOLD,4,2,NAVY);}
    if(V.pick){const p=V.pick,m=ring(p.x,p.z,11,GOLD,4.5,2.2,NAVY),y=heightAny(g,p.x,p.z);line([[p.x,y,p.z],[p.x,y+46*m,p.z]],GOLD,3.2,1.6,NAVY);}
    if(V.you){const[x,z]=V.you,m=ring(x,z,8,WHITE,4,2,NAVY);ring(x,z,2.2,WHITE,4.4,1.6,NAVY);}
    const M=V.mark;if(M&&!V.drag){const y=heightAny(g,M.x,M.z),m=mpp(M.x,y,M.z),col=M.bad||M.off?[.5,.52,.58]:WHITE;ring(M.x,M.z,15,col,4,2,NAVY);
      if(!M.bad&&!M.off){const r=15*m,tip=[M.x+M.down[0]*r*3,M.z+M.down[1]*r*3],a=[M.x+M.down[0]*r*1.2,M.z+M.down[1]*r*1.2];line(drape(a,tip,12),WHITE,4,2,NAVY);
        for(const s of[-1,1]){const c=Math.cos(2.5*s),d=Math.sin(2.5*s),hx=M.down[0]*c-M.down[1]*d,hz=M.down[0]*d+M.down[1]*c;line(drape(tip,[tip[0]+hx*r*.9,tip[1]+hz*r*.9],4),WHITE,4,2,NAVY);}}
      if(M.from)line(drape(M.from,[M.x,M.z],16),WHITE,2,1,NAVY,.8,9,m);
      const S=V.slide;if(S&&S.length>1&&!M.bad){line(S.map(p=>[p[0],p[1],p[2]]),[1.7,1.55,1.1],2.4,1.2,NAVY,.9,10,m);const e=V.sl;if(e&&e.done&&(e.end==='tree'||e.end==='fall')){const q=S[S.length-1],r=5*m;for(const s of[-1,1])line(drape([q[0]-r,q[2]-r*s],[q[0]+r,q[2]+r*s],4),RED,3,1.4,NAVY);}}}
    this.set(this.dy,ribbon(L,this.dy.o));}
  dispose(){this.st.g.dispose();this.dy.g.dispose();this.dots.g.dispose();this.mat.dispose();this.dotMat.dispose();}
}
