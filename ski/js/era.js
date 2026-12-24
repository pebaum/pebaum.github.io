// The resort as it stood in one era, laid over the untouched mountain: lifts, buildings, roads, lots, lights, clearings and the runs of the time.
// All of it is data in places/NAME/era-ID.json, and nothing here draws. Untouched is no era at all: switching back puts back exactly what loadPlace made.
import {liftsOf,reach,RIDER} from './lifts.js';import {online} from './ground.js';import {POLE,TIMBER,GANTRY} from './liftshapes.js';import {lampMap} from './lamps.js';import {Area} from './area.js';import {Snow} from './snow.js';
export const GRADES=['firm','recalled','worked out','made up'];
// a lift entry of another kind ("unknown") is kept as a record of what a map shows, and nothing is built for it
const built=d=>d.kind==='chair'||d.kind==='tow';
const cl=(x,a,b)=>x<a?a:x>b?b:x,DEG=Math.PI/180;
const rng=seed=>{let s=(seed%2147483646)+1;return()=>(s=(s*48271)%2147483647)/2147483647;},hash=t=>{let h=7;for(const ch of String(t))h=(h*31+ch.charCodeAt(0))%2147483647;return h;};
export async function loadEra(P,id,get){const E=JSON.parse(new TextDecoder().decode(await get(`places/${P.name}/era-${id}.json`)));E.id=String(id);return E;}
// Lay an era over a place, or take it off again with E=null. The snow is laid again too.
export function applyEra(P,E){const g=P.ground;P.base??={runs:P.runs,trees:P.trees,surface:P.maps.surface};P.era=E||null;g.level(null);
  if(!E){g.solid(null);g.lanes(null);P.lifts=[];P.cars=[];P.poles=[];P.lamps=[];P.lampMap=null;P.runs=P.base.runs;P.maps.surface=P.base.surface;plant(P,P.base.trees);g.depth(g.snow);P.area=new Area(P);return P;}
  const pads=padsOf(E,g);g.level(pads);P.pads=pads;
  P.lifts=liftsOf((E.lifts||[]).filter(built),g);g.lanes(P.lifts.map(l=>l.lane()).filter(Boolean));
  const{runs,hidden}=runsOf(P.base.runs,E.runs);P.runs=runs;
  const f=forest(P,E,pads,hidden);plant(P,f.trees);P.maps.surface=f.surface;
  P.cars=carsOf(E,g);P.poles=polesOf(E,P,g);P.lamps=lampsOf(P.poles);g.solid(solidsOf(E,P,g));
  g.depth(g.snow);P.lampMap=P.lamps.length?lampMap(P):null;P.area=new Area(P);return P;}
// The same for a game that is open: the renderer, the forest it draws and the runs it remembers follow. get reads a file, as for loadPlace.
// A renderer that has era(P) refreshes itself from the place: heights, forest, surface map and the resort. Otherwise the snow and forest are refreshed here.
export async function switchEra(G,id,get){const P=G.place,E=id?(P.loaded??={})[id]??=await loadEra(P,id,get):null;
  applyEra(P,E);G.chair=null;G.runs=[];G.run=null;
  if(G.snow)G.snow=G.s.snow=new Snow(P);   // the game's snow grooms the runs it was made with: again, with these
  const R=G.R;if(R.era)R.era(P);else{R.trees?.swap?.(P.trees);R.snow?.();}return P;}
function plant(P,T){P.trees=T;P.ground.trees=T;if(T)P.ground.plant();}
// ---------- the runs of the time: some hidden, some renamed, some added
function runsOf(R,q){if(!q)return{runs:R,hidden:[]};const hide=new Set((q.hide||[]).map(h=>h.name??h)),ren=q.rename||{},out=[],hidden=[];
  for(const r of R){if(hide.has(r.name)){hidden.push(r);continue;}out.push(ren[r.name]?{...r,name:ren[r.name],was:r.name}:r);}for(const a of q.add||[])out.push(a);return{runs:out,hidden};}
// ---------- level ground: under roads, lots, buildings and lift stations. Each level is read from the ground as it was before anything was levelled.
function padsOf(E,g){const P=[],bare=(x,z)=>g.bareAt(x,z);
  for(const r of E.roads||[]){const L=r.line,ys=smooth(L,bare,r.even??45);for(let i=0;i<L.length-1;i+=8){const j=Math.min(L.length,i+9);P.push({pts:L.slice(i,j),ys:ys.slice(i,j),w:r.width/2,soft:r.soft??7,plow:r.plow??.06,bank:r.bank??.35,edge:r.edge??1.4,what:'road'});}}
  for(const l of E.lots||[])P.push({pts:l.poly,w:0,y:l.y??mean(l.poly,bare),soft:l.soft??6,plow:l.plow??.1,bank:l.bank??.3,edge:1.3,what:'lot'});
  for(const d of(E.lifts||[]).filter(built)){const[a,b]=[d.line[0],d.line.at(-1)],L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/L,(b[1]-a[1])/L],w=d.kind==='tow'?5:12;
    for(const[p,k]of[[a,-1],[b,1]]){const c=[p[0]+u[0]*k*1.5,p[1]+u[1]*k*1.5];P.push({pts:rect(c,w,16,Math.atan2(u[1],u[0])-Math.PI/2),w:0,y:bare(...p),soft:d.kind==='tow'?4:8,plow:null,groom:true,what:'station'});}}
  // buildings come after the stations, so a lift that starts at a building stands on its level. A building's plow is the snow left against its walls
  for(const b of E.buildings||[]){const pts=rect(b.at,b.size[0]+2*(b.yard??2.5),b.size[1]+2*(b.yard??2.5),(b.dir||0)*DEG);P.push({pts,w:0,y:b.y??mean(rect(b.at,b.size[0],b.size[1],(b.dir||0)*DEG),bare),soft:b.soft??6,plow:b.plow??null,edge:b.edge,bank:b.bank,what:'building'});}
  for(const p of E.pads||[])P.push({pts:p.line||p.poly,w:p.line?p.width/2:0,y:p.y??mean(p.poly||p.line,bare),soft:p.soft??6,plow:p.plow??null,bank:p.bank,edge:p.edge,what:'pad'});
  return P;}
// a rectangle: centre, width across, depth, turned by a (radians from facing north)
export function rect(c,w,d,a){const ca=Math.cos(a),sa=Math.sin(a),X=[ca,sa],Z=[-sa,ca];return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[c[0]+X[0]*i*w/2+Z[0]*j*d/2,c[1]+X[1]*i*w/2+Z[1]*j*d/2]);}
function mean(poly,f){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const[x,z]of poly){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}let s=0,n=0;
  for(let z=z0;z<=z1;z+=2)for(let x=x0;x<=x1;x+=2)if(inside(poly,x,z)){s+=f(x,z);n++;}if(!n){for(const p of poly){s+=f(...p);n++;}}return s/n;}
export function inside(P,x,z){let o=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const[ax,az]=P[j],[bx,bz]=P[i];if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)o=!o;}return o;}
// a road's level: the ground along it, evened out over some tens of metres, one value for each point of its line
function smooth(L,f,R){const d=[0];for(let i=1;i<L.length;i++)d.push(d[i-1]+Math.hypot(L[i][0]-L[i-1][0],L[i][1]-L[i-1][1]));const tot=d.at(-1),st=4,S=[];
  for(let s=0;s<=tot;s+=st){let i=0;while(i<L.length-2&&d[i+1]<s)i++;const t=(s-d[i])/((d[i+1]-d[i])||1);S.push(f(L[i][0]+(L[i+1][0]-L[i][0])*t,L[i][1]+(L[i+1][1]-L[i][1])*t));}
  return d.map(s=>{let a=0,n=0;for(let k=Math.max(0,Math.floor((s-R)/st));k<=Math.min(S.length-1,Math.ceil((s+R)/st));k++){a+=S[k];n++;}return a/n;});}
// ---------- the forest of the time: today's, less the era's clearings, with trees planted again where runs were only cut later.
// The forest far away is painted from the surface map, so its cover and canopy height follow.
function forest(P,E,pads,hidden){const S=P.seen,g=P.ground,H=g.H;if(!S)return{trees:P.base.trees,surface:P.base.surface};
  const c=2,n=Math.ceil(2*H/c),cut=new Uint8Array(n*n),grow=new Uint8Array(n*n);
  const seg=(m,a,b,w)=>{const i0=Math.max(0,Math.floor((Math.min(a[0],b[0])-w+H)/c)),i1=Math.min(n-1,Math.floor((Math.max(a[0],b[0])+w+H)/c)),j0=Math.max(0,Math.floor((Math.min(a[1],b[1])-w+H)/c)),j1=Math.min(n-1,Math.floor((Math.max(a[1],b[1])+w+H)/c));
    const ex=b[0]-a[0],ez=b[1]-a[1],L=ex*ex+ez*ez||1;for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5)*c-H,z=(j+.5)*c-H,t=cl(((x-a[0])*ex+(z-a[1])*ez)/L,0,1);if((a[0]+ex*t-x)**2+(a[1]+ez*t-z)**2<=w*w)m[j*n+i]=1;}};
  const line=(m,pts,w)=>{if(pts.length===1)seg(m,pts[0],pts[0],w);for(let i=1;i<pts.length;i++)seg(m,pts[i-1],pts[i],w);};
  const area=(m,poly,w)=>{let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const[x,z]of poly){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
    for(let j=Math.max(0,Math.floor((z0-w+H)/c));j<=Math.min(n-1,Math.floor((z1+w+H)/c));j++)for(let i=Math.max(0,Math.floor((x0-w+H)/c));i<=Math.min(n-1,Math.floor((x1+w+H)/c));i++){const x=(i+.5)*c-H,z=(j+.5)*c-H;if(inside(poly,x,z)||(w>0&&online([...poly,poly[0]],x,z).d<=w))m[j*n+i]=1;}};
  for(const r of P.runs)line(cut,r.points,5);
  for(const l of P.lifts)line(cut,[l.a,l.b],l.K.gauge/2+(l.tow?2.5:5.5));
  // a building keeps the forest 6 m off its yard, so no crown reaches its walls
  for(const p of pads)p.w?line(cut,p.pts,p.w+3):area(cut,p.pts,p.what==='station'?2:p.what==='building'?6:3);
  for(const q of E.clear||[])q.width?line(cut,q.line,q.width/2):area(cut,q.poly,0);
  const gw=E.runs?.grow;if(gw)for(const r of hidden)line(grow,r.points,typeof gw==='number'?gw:20);
  for(const q of E.fill||[])q.width?line(grow,q.line,q.width/2):area(grow,q.poly,0);
  for(let i=0;i<grow.length;i++)if(cut[i])grow[i]=0;
  // keep what was standing
  const R=S.raw,big=[],small=[],at=i=>((R[i*4+1]/10/c)|0)*n+((R[i*4]/10/c)|0),occ=new Uint8Array(n*n);
  for(let i=0;i<S.n;i++){const k=at(i);if(cut[k])continue;(i<S.far?big:small).push(i);occ[k]=1;}
  // how thick and tall the forest stands round about, in squares of 16 m, counting only squares that aren't to be planted
  const C=16,m=Math.ceil(2*H/C),cnt=new Float32Array(m*m),hs=new Float32Array(m*m),gf=new Float32Array(m*m);
  for(let i=0;i<S.n;i++){const q=((R[i*4+1]/10/C)|0)*m+((R[i*4]/10/C)|0);cnt[q]++;hs[q]+=R[i*4+2]/100;}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(grow[j*n+i])gf[((j*c/C)|0)*m+((i*c/C)|0)]+=c*c/(C*C);
  const dens=new Float32Array(m*m),tall=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){if(!gf[j*m+i])continue;const v=[];let h=0,hn=0;
    for(let b=Math.max(0,j-4);b<=Math.min(m-1,j+4);b++)for(let a=Math.max(0,i-4);a<=Math.min(m-1,i+4);a++){const q=b*m+a;if(gf[q]>.3)continue;v.push(cnt[q]);if(cnt[q]){h+=hs[q];hn+=cnt[q];}}
    v.sort((p,q)=>q-p);const top=v.slice(0,Math.max(1,v.length>>1));dens[j*m+i]=top.reduce((p,q)=>p+q,0)/top.length/(C*C);tall[j*m+i]=hn?h/hn:12;}
  // plant
  const rnd=rng(hash(E.id||'era')),add=[];for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;if(!grow[k])continue;const q=((j*c/C)|0)*m+((i*c/C)|0);if(rnd()>dens[q]*c*c*1.05)continue;
    let near=0;for(let b=-1;b<=1&&!near;b++)for(let a=-1;a<=1;a++){const o=(j+b)*n+i+a;if(o>=0&&o<occ.length&&occ[o]){near=1;break;}}if(near)continue;occ[k]=1;
    add.push([(i+.15+.7*rnd())*c,(j+.15+.7*rnd())*c,cl(tall[q]*(.6+.55*rnd()),3,40)]);}
  // the tallest in each square of 11 m is drawn from far away, as in the files made for the place
  const lead=new Map();add.forEach((t,i)=>{const q=((t[1]/11)|0)*2000+((t[0]/11)|0),o=lead.get(q);if(o===undefined||add[o][2]<t[2])lead.set(q,i);});const isLead=new Uint8Array(add.length);for(const i of lead.values())isLead[i]=1;
  const N=big.length+small.length+add.length,raw=new Uint16Array(N*4);let o=0;const cp=i=>{raw.set(R.subarray(i*4,i*4+4),o*4);o++;},put=t=>{raw[o*4]=Math.round(t[0]*10);raw[o*4+1]=Math.round(t[1]*10);raw[o*4+2]=Math.round(t[2]*100);o++;};
  big.forEach(cp);add.forEach((t,i)=>{if(isLead[i])put(t);});const far=o;small.forEach(cp);add.forEach((t,i)=>{if(!isLead[i])put(t);});
  const trees={raw,n:N,far,planted:add.length,cut:S.n-big.length-small.length};
  return{trees,surface:repaint(P.base.surface,trees,cut,grow,n,c,H)};}
// cover and canopy height in the surface map, painted again where the forest changed
function repaint(src,T,cut,grow,n,c,H){const w=src.w,k=2*H/w,data=src.data.slice(),cov=new Float32Array(w*w),top=new Float32Array(w*w),hit=new Uint8Array(w*w);
  for(let i=0;i<T.n;i++){const x=T.raw[i*4]/10,z=T.raw[i*4+1]/10,h=T.raw[i*4+2]/100,q=((z/k)|0)*w+((x/k)|0);cov[q]+=Math.PI*(.7+h*.13)**2;if(h>top[q])top[q]=h;}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(cut[j*n+i]||grow[j*n+i])hit[((j*c/k)|0)*w+((i*c/k)|0)]=1;
  const near=(i,j)=>{for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const x=i+a,y=j+b;if(x>=0&&y>=0&&x<w&&y<w&&hit[y*w+x])return Math.max(Math.abs(a),Math.abs(b));}return 9;};
  for(let j=1;j<w-1;j++)for(let i=1;i<w-1;i++){const r=near(i,j);if(r>2)continue;let cv=0,tp=0;for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const q=(j+b)*w+i+a,f=(2-Math.abs(a))*(2-Math.abs(b))/16;cv+=cov[q]*f;tp=Math.max(tp,top[q]*(a||b?.85:1));}
    const o=(j*w+i)*4,b=[1,.5,.25][r];data[o+1]=Math.round(data[o+1]+(cl(cv/(k*k)*1.15,0,1)*255-data[o+1])*b);data[o+3]=Math.round(data[o+3]+(cl(tp/45,0,1)*255-data[o+3])*b);}
  return{...src,data};}
// ---------- cars in the lots, in rows, as the lots were laid out
function carsOf(E,g){const out=[];for(const l of E.lots||[]){if(!l.cars)continue;const P=l.poly;let best=0,a=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d>best){best=d;a=Math.atan2(q[1]-p[1],q[0]-p[0]);}}
    const X=[Math.cos(a),Math.sin(a)],Z=[-X[1],X[0]],cx=P.reduce((s,p)=>s+p[0],0)/P.length,cz=P.reduce((s,p)=>s+p[1],0)/P.length,spots=[],y=mean(P,(x,z)=>g.bareAt(x,z))+(l.plow??.1);
    for(let v=-150;v<=150;v+=19.6)for(const side of[-1,1])for(let u=-150;u<=150;u+=2.9){const z0=v+side*3.1,x=cx+X[0]*u+Z[0]*z0,z=cz+X[1]*u+Z[1]*z0,fz=side*2.6;
      if([[-1.3,-fz],[1.3,-fz],[1.3,fz],[-1.3,fz]].every(([p,q])=>inside(P,x+X[0]*p+Z[0]*q,z+X[1]*p+Z[1]*q)))spots.push({x,z,a:a+Math.PI/2*(side>0?1:-1)});}
    const rnd=rng(hash(l.id||cx));for(let i=spots.length-1;i>0;i--){const j=(rnd()*(i+1))|0;[spots[i],spots[j]]=[spots[j],spots[i]];}
    for(const s of spots.slice(0,l.cars)){const kind=(rnd()*4)|0,len=[4.7,5.3,4.4,5.0][kind],h=[1.4,1.45,1.75,1.9][kind];out.push({...s,y0:y,len,wid:1.85,h,kind,lot:l.id,tone:rnd(),snow:rnd()});}}
  return out;}
// ---------- the poles that carried the night lights, along each lit run, and their lamps
// A pole stands at the side of the run, facing it, with two floodlights on a crossarm, one turned up the run and one down it, both tilted down.
// Each lamp: where it is, where it points, its colour in linear light and its strength. Light on snow facing it, d metres away, is about
// colour times k / (d² + 16), fading out toward the edge of its beam (cosines from cone[0] to cone[1]); js/lamps.js bakes it into one map.
// k is set so the snow where a lamp aims gets about .45, and the lit snow stays under white even under a bright moon, without changing exposure.
// The same numbers place the shapes in liftshapes.js.
export const LAMPS={warm:{c:[1,.72,.45],k:240,cone:[.25,.86]},mercury:{c:[.62,.88,.80],k:270,cone:[.25,.86]},sodium:{c:[1,.56,.20],k:255,cone:[.25,.86]}};
// A pole stands out of the way of the lifts and buildings: where its place falls under a lift line or by a building, it moves along the run
// a little, or to the run's other side, or is left out.
function polesOf(E,P,g){const out=[],B=(E.buildings||[]).map(b=>rect(b.at,b.size[0]+6,b.size[1]+6,(b.dir||0)*DEG)),
    clear=(x,z)=>{for(const L of P.lifts){const dx=x-L.a[0],dz=z-L.a[1],t=dx*L.u[0]+dz*L.u[1];if(t>-14&&t<L.L+14&&Math.abs(dx*L.r[0]+dz*L.r[1])<reach(L.K)+2.5)return false;}return!B.some(b=>inside(b,x,z));};
  for(const q of E.lights||[]){const pts=q.line||P.runs.find(r=>r.name===q.run||r.was===q.run)?.points||P.base.runs.find(r=>r.name===q.run)?.points;if(!pts)continue;
    let d=0,next=q.first??15,side=q.side??1;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);while(next<=d+l){const t=(next-d)/l,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,o=q.offset??14;
        const at=[side,-side].flatMap(k=>[0,6,-6,12,-12].map(m=>[x+ux*m-uz*o*k,z+uz*m+ux*o*k,k])).find(([px,pz])=>clear(px,pz));
        if(at){const[px,pz,k]=at;out.push({x:px,z:pz,y0:g.bareAt(px,pz),h:q.height??10,f:[uz*k,-ux*k],run:[ux,uz],light:q.id,kind:q.kind||'warm'});}if(q.zigzag)side=-side;next+=q.every??45;}d+=l;}}
  return out;}
function lampsOf(poles){const out=[],{arm,drop,turn,tilt}=POLE;for(const p of poles){const L=LAMPS[p.kind]||LAMPS.warm,[fx,fz]=p.f,left=[fz,-fx],y=p.y0+p.h-drop;
    for(const s of[-1,1]){const h=[left[0]*s*Math.sin(turn)+fx*Math.cos(turn),left[1]*s*Math.sin(turn)+fz*Math.cos(turn)],d=[h[0]*Math.cos(tilt),-Math.sin(tilt),h[1]*Math.cos(tilt)];
      out.push({p:[p.x+left[0]*s*arm+d[0]*.3,y+d[1]*.3,p.z+left[1]*s*arm+d[2]*.3],d,c:L.c,k:L.k,cone:L.cone,kind:p.kind,light:p.light});}}return out;}
// ---------- what you can run into. Huts and motor houses stand on the snow (above: how far their tops are over it), so their tops follow its depth
function solidsOf(E,P,g){const S=[];
  for(const l of P.lifts){const X=l.K.gauge/2+TIMBER.out;for(const t of l.towers)if(!t.end){if(t.timber)for(const s of[-1,1])S.push({k:'post',x:t.x+l.r[0]*s*X,z:t.z+l.r[1]*s*X,r:TIMBER.r+.02,y0:t.y0,top:t.top+1.6,what:'tower',lift:l.id});
      else S.push({k:'post',x:t.x,z:t.z,r:l.tow?.12:.3,y0:t.y0,top:t.top+.7,what:'tower',lift:l.id});}
    // the same places as the shapes in liftshapes.js: the wheel's post, the motor house behind the driving end, and the operator's hut
    for(const st of l.stations()){const{x,z,y0,f}=st,a=Math.atan2(-f[0],f[1]);if(l.tow){S.push(st.end==='bottom'?{k:'box',x:x-f[0]*2.2,z:z-f[1]*2.2,hw:1.3,hd:1.6,a,y0,above:2.5,what:'shed',lift:l.id}:{k:'post',x,z,r:.15,y0,top:y0+l.K.term+3.4,what:'tower',lift:l.id});continue;}
      if(st.aframe)S.push({k:'box',x,z,hw:.5,hd:2.1,a,y0,top:y0+l.K.term+1.3,what:'station',lift:l.id});
      else{const X=GANTRY(l.K);for(const s of[-1,1])S.push({k:'post',x:x+l.r[0]*s*X,z:z+l.r[1]*s*X,r:.23,y0,top:y0+l.K.term+1.4,what:'station',lift:l.id});}
      if(st.shed)S.push({k:'box',x:x-f[0]*4.4,z:z-f[1]*4.4,hw:2.0,hd:1.7,a,y0:g.bareAt(x-f[0]*4.4,z-f[1]*4.4),above:4.4,what:'shed',lift:l.id});
      S.push({k:'box',x:st.hut.x,z:st.hut.z,hw:1.25,hd:1.35,a,y0:g.bareAt(st.hut.x,st.hut.z),above:3.6,what:'hut',lift:l.id});}}
  for(const b of E.buildings||[]){const y0=g.bareAt(...b.at);S.push({k:'box',x:b.at[0],z:b.at[1],hw:b.size[0]/2,hd:b.size[1]/2,a:(b.dir||0)*DEG,y0,top:y0+b.size[2],what:'building',id:b.id});}
  for(const c of P.cars)S.push({k:'box',x:c.x,z:c.z,hw:c.wid/2,hd:c.len/2,a:c.a,y0:c.y0,top:c.y0+c.h,what:'car'});
  for(const p of P.poles)S.push({k:'post',x:p.x,z:p.z,r:.15,y0:p.y0,top:p.y0+p.h,what:'pole'});
  for(const s of S)if(s.above)s.top=g.height(s.x,s.z)+s.above;
  return S;}
// ---------- checks, for the tests: every entry graded and sourced, inside the map, standing on the ground
export function checkEra(P,E=P.era){const out=[],g=P.ground,H=g.H-150,src=E.sources||{};
  const grade=(e,what)=>{const G=e.grade;if(!G){out.push(what+': no grade');return;}const v=typeof G==='string'?[G]:Object.values(G);for(const x of v)if(!GRADES.includes(x))out.push(`${what}: unknown grade "${x}"`);
    const made=v.every(x=>x==='made up');if(!(e.src||[]).length&&!(made&&e.note))out.push(what+': no source');for(const s of e.src||[])if(!(s in src))out.push(`${what}: source "${s}" is not listed`);};
  const pts=(L,what)=>{for(const p of L||[])if(Math.abs(p[0])>H||Math.abs(p[1])>H){out.push(what+' reaches outside the map');return;}};
  for(const k of['lifts','buildings','roads','lots','lights','pads','clear','fill','things'])for(const e of E[k]||[]){const what=`${k} ${e.id||e.name||e.run||''}`;grade(e,what);pts(e.line||e.poly||(e.at?[e.at]:[]),what);}
  if(E.runs){grade(E.runs,'runs');const names=new Set(P.base.runs.map(r=>r.name));for(const h of E.runs.hide||[])if(!names.has(h.name??h))out.push(`runs: no run called "${h.name??h}" to hide`);for(const r of Object.keys(E.runs.rename||{}))if(!names.has(r))out.push(`runs: no run called "${r}" to rename`);for(const r of E.runs.add||[]){grade(r,'runs add '+r.name);pts(r.points,'run '+r.name);}}
  for(const l of P.lifts){for(const t of l.towers)if(Math.abs(t.y0-g.bareAt(t.x,t.z))>.3)out.push(`lift ${l.id}: tower at ${t.s.toFixed(0)} m floats or sinks`);
    if(!l.tow){let low=1e9,at=0;for(let s=25;s<l.L-25;s+=2){const[x,z]=l.at(s),v=l.rope(s)-l.K.hang-.6-g.height(x,z);if(v<low){low=v;at=s;}}if(low<.8)out.push(`lift ${l.id}: chairs drag in the snow ${low.toFixed(1)} m at ${at} m`);}
    if(l.ground(l.L)<=l.ground(0))out.push(`lift ${l.id}: the top is not above the bottom`);
    for(const o of l.d.over||[]){const c=l.cross.find(c=>c.other===o);if(!c)out.push(`lift ${l.id}: says it passes over ${o}, but their lines don't cross`);else if(!c.over)out.push(`lift ${l.id}: ${o} also says it passes over ${l.id}`);}}
  // nothing else stands where a lift's chairs pass, with the skis hanging from them: anything not its own, between the rope and the riders' skis
  for(const l of P.lifts)if(!l.tow){const K=l.K,lo=K.gauge/2-K.seat/2-.4,hi=K.gauge/2+K.seat/2+.4,hit=new Map();
    for(let s=0;s<=l.L;s+=1.5){const[x,z]=l.at(s),y=l.rope(s),low=y-K.hang-RIDER-.2;
      for(const k of[-1,1])for(let o=lo;o<=hi+1e-6;o+=.5)g.hard(x+l.r[0]*k*o,z+l.r[1]*k*o,.3,(d,nx,nz,top,q)=>{if(q.lift!==l.id&&top>low&&q.y0<y){const w=`${q.what} ${q.lift??q.id??''}`.trim();if(!hit.has(w))hit.set(w,s);}});}
    for(const[w,s]of hit)out.push(`lift ${l.id}: the ${w} stands where its chairs pass, ${s.toFixed(0)} m up`);}
  for(const b of E.buildings||[]){const R=rect(b.at,b.size[0],b.size[1],(b.dir||0)*DEG),y=g.bareAt(...b.at);let m=0;for(const p of R)m=Math.max(m,Math.abs(g.bareAt(...p)-y));if(m>.35)out.push(`building ${b.id}: its ground isn't level (${m.toFixed(1)} m)`);}
  for(const c of P.cars){const y=g.bareAt(c.x,c.z)+.1;if(Math.abs(y-c.y0)>.3){out.push(`car in ${c.lot} floats or sinks ${(c.y0-y).toFixed(1)} m`);break;}}
  return out;}
