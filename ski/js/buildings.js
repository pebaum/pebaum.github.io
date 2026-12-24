// The buildings of an era and the cars in its lots, made in code as plain arrays: positions, normals, colours, UVs and indices, and for each
// point three more numbers: how it glows at night, what its surface is made of, and how it moves as the snow deepens. Nothing here draws;
// js/draw/buildings.js turns them into geometry. Metres. Each shape has its own frame, as in js/liftshapes.js: y up, z forward (the way the
// front faces) and x to the left of someone standing at the front looking out, so placing it is a plain turn about y.
// Colours are linear light with the gloss in the fourth place, on the same scale as js/look.js.
// What a building looks like is data in places/NAME/era-ID.json ("look"): walls, roof, storeys, decks, windows, doors and chimneys.
// Snow: every point carries a vector, in metres per metre of roof snow. The drawing part moves each point by it times the snow on the roofs,
// so roofs, cornices, icicles and the banks of snow slid off the roofs all grow and shrink with the snow depth, and vanish at none.
import {Mesh} from './liftshapes.js';
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];};
const DEG=Math.PI/180,cl=(x,a,b)=>x<a?a:x>b?b:x;
// what a surface is made of, for the drawing part's patterns
export const PAT={plain:0,board:1,lap:2,stone:3,shake:4,snow:5,glass:6,log:7,metal:8,ice:9,hall:10,paint:11,wood:12,tar:13,rubber:14,fieldstone:15};
// paints and finishes of the time. Linear light, gloss last
export const COL={
  brown:[.052,.031,.019,.10],umber:[.085,.052,.032,.10],tan:[.30,.23,.15,.12],cream:[.52,.46,.34,.14],white:[.66,.66,.63,.18],grey:[.24,.24,.23,.12],
  green:[.040,.085,.050,.16],red:[.30,.055,.025,.18],rust:[.42,.11,.035,.20],ochre:[.50,.30,.08,.16],black:[.02,.02,.02,.20],blue:[.05,.09,.16,.18],
  log:[.15,.095,.055,.08],stone:[.21,.20,.19,.05],concrete:[.36,.35,.33,.05],shake:[.12,.10,.085,.06],tar:[.045,.045,.05,.10],metal:[.25,.27,.27,.45],greenmetal:[.11,.20,.17,.40],
  glass:[.02,.025,.03,.9],frame:[.60,.60,.57,.2],door:[.20,.07,.05,.15],snow:[.94,.95,.965,.08],ice:[.62,.74,.86,.75],deck:[.10,.065,.04,.06],steel:[.085,.095,.09,.30],chrome:[.55,.56,.57,.85],rubber:[.02,.02,.02,.2]};
const colour=(c,d)=>Array.isArray(c)?c:COL[c]||COL[d]||COL.brown;
const patOf=w=>({board:PAT.board,lap:PAT.lap,log:PAT.log,stone:PAT.stone,fieldstone:PAT.fieldstone,plain:PAT.plain,shake:PAT.shake,metal:PAT.metal,tar:PAT.tar}[w]??PAT.board);
// a seeded random number, so the same building is the same every time
export const rng=seed=>{let s=(Math.abs(seed|0)%2147483646)+1;return()=>(s=(s*48271)%2147483647)/2147483647;};
export const hash=t=>{let h=7;for(const ch of String(t))h=(h*31+ch.charCodeAt(0))%2147483647;return h;};

export class Shape extends Mesh{
  constructor(name){super(name);this.g=[];this.s=[];this.pt=[];this.glow=0;this.snow=[0,0,0];this.pat=0;}
  v(p,n,c,uv){this.g.push(this.glow);this.s.push(this.snow[0],this.snow[1],this.snow[2]);this.pt.push(this.pat);return super.v(p,n,c,uv);}
  // a vertex with its own snow vector
  vs(p,n,c,uv,s){const k=this.snow;this.snow=s;const i=this.v(p,n,c,uv);this.snow=k;return i;}
  with(o,f){const keep=[this.pat,this.glow,this.snow];if(o.pat!==undefined)this.pat=o.pat;if(o.glow!==undefined)this.glow=o.glow;if(o.snow)this.snow=o.snow;f();[this.pat,this.glow,this.snow]=keep;return this;}
  // a flat four-sided piece: corners in order round its face, seen from the side it faces; uv in metres
  quad(a,b,c,d,n,col,uv=[[0,0],[1,0],[1,1],[0,1]]){const k=this.count;this.v(a,n,col,uv[0]);this.v(b,n,col,uv[1]);this.v(c,n,col,uv[2]);this.v(d,n,col,uv[3]);this.i.push(k,k+1,k+2,k,k+2,k+3);return this;}
  // the same shape again, added to this one: moved to at, its z turned toward f ([x,z] of length 1). Snow vectors turn with it
  put(M,at=[0,0,0],f=[0,1]){const[fx,fz]=f,k=this.count;
    for(let i=0;i<M.p.length;i+=3){const x=M.p[i],z=M.p[i+2],nx=M.n[i],nz=M.n[i+2],sx=M.s[i],sz=M.s[i+2];
      this.p.push(at[0]+x*fz+z*fx,at[1]+M.p[i+1],at[2]-x*fx+z*fz);this.n.push(nx*fz+nz*fx,M.n[i+1],-nx*fx+nz*fz);this.s.push(sx*fz+sz*fx,M.s[i+1],-sx*fx+sz*fz);}
    for(let i=0;i<M.c.length;i++)this.c.push(M.c[i]);for(let i=0;i<M.t.length;i++)this.t.push(M.t[i]);for(let i=0;i<M.g.length;i++){this.g.push(M.g[i]);this.pt.push(M.pt[i]);this.k.push(M.k[i]);}for(let i=0;i<M.i.length;i++)this.i.push(M.i[i]+k);return this;}
  arrays(){const a=super.arrays();a.glow=new Float32Array(this.g);a.snow=new Float32Array(this.s);a.pat=new Float32Array(this.pt);return a;}
}

// ---------- walls, windows, doors
// A wall from a to b ([x,z]), from y0 to y1, facing n. u runs along it from u0, v up from y0, both in metres
function wall(M,a,b,y0,y1,n,col,pat,u0=0){const L=Math.hypot(b[0]-a[0],b[1]-a[1]);M.with({pat},()=>M.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],n,col,[[u0,y0],[u0+L,y0],[u0+L,y1],[u0,y1]]));}
// the triangle of a gable end above the eaves, from a to b, its peak rise above y in the middle
function gableEnd(M,a,b,y,rise,n,col,pat,u0=0){const L=Math.hypot(b[0]-a[0],b[1]-a[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2],k=M.count;
  M.with({pat},()=>{M.v([a[0],y,a[1]],n,col,[u0,y]);M.v([b[0],y,b[1]],n,col,[u0+L,y]);M.v([m[0],y+rise,m[1]],n,col,[u0+L/2,y+rise]);});M.i.push(k,k+1,k+2);}
// a window: glass a little proud of the wall at centre c on a wall facing n (along t), w wide and h high, with a frame, a sill and glazing bars.
// lit: how bright the room behind is at night, 0 for dark. gp: PAT.glass, or PAT.hall for glass with a hall full of daylight behind it
function windowAt(M,c,n,t,w,h,lit,frame=COL.frame,bars=[1,1],gp=PAT.glass){const o=add(c,n,.035),hw=w/2,hh=h/2,g=COL.glass;
  M.with({pat:gp,glow:lit},()=>M.quad(add(add(o,t,-hw),[0,-hh,0]),add(add(o,t,hw),[0,-hh,0]),add(add(o,t,hw),[0,hh,0]),add(add(o,t,-hw),[0,hh,0]),n,g,[[0,0],[w,0],[w,h],[0,h]]));
  const fr=.055,d=.07,A=[t,[0,1,0],n],bx=(p,hx,hy,hz)=>M.box(p,[hx,hy,hz],frame,A);
  M.with({pat:PAT.paint},()=>{bx(add(o,[0,hh,0]),hw+fr,fr,d);bx(add(o,[0,-hh,0]),hw+fr,fr,d);bx(add(o,t,-hw),fr,hh,d);bx(add(o,t,hw),fr,hh,d);
    bx(add(add(o,[0,-hh-fr-.02,0]),n,.04),hw+fr+.05,.025,d+.06);
    for(let i=1;i<bars[0];i++)bx(add(o,t,-hw+w*i/bars[0]),.022,hh,.03);for(let j=1;j<bars[1];j++)bx(add(o,[0,-hh+h*j/bars[1],0]),hw,.022,.03);});}
function doorAt(M,c,n,t,w,h,col=COL.door,lit=0){const o=add(c,n,.04),hw=w/2,A=[t,[0,1,0],n];
  M.with({pat:PAT.paint},()=>{M.box(add(o,[0,h/2,0]),[hw,h/2,.04],col,A);M.box(add(o,[0,h+.07,0]),[hw+.1,.07,.08],COL.frame,A);for(const s of[-1,1])M.box(add(add(o,t,s*(hw+.05)),[0,h/2,0]),[.05,h/2,.07],COL.frame,A);});
  if(lit)windowAt(M,add(add(c,[0,h*.72,0]),t,0),n,t,w*.55,h*.28,lit,COL.frame,[2,1]);}

// ---------- roofs and the snow on them
// One slope of a roof: from its eave line (e0 to e1) up to its ridge line (r0 to r1), each given at the roof's top surface. out: the way the
// eave faces, level. k: how much snow this roof keeps, 0 to 1. Adds the roofing, its underside, the fascia, the snow and the icicles.
// ends: whether the roof ends in the open at e0 and at e1 (no bargeboard or snow edge where a wing joins). hi: the outward way at the top edge of a single-slope roof
function slope(M,e0,e1,r0,r1,out,o,R,ends=[true,true],hi=null){const col=colour(o.roof,'shake'),trim=colour(o.trim,'brown'),th=.24,up=[0,1,0],dn=[0,-1,0];
  const along=norm([e1[0]-e0[0],0,e1[2]-e0[2]]),slopeV=norm([r0[0]-e0[0],r0[1]-e0[1],r0[2]-e0[2]]),N=norm([along[1]*slopeV[2]-along[2]*slopeV[1],along[2]*slopeV[0]-along[0]*slopeV[2],along[0]*slopeV[1]-along[1]*slopeV[0]]);
  const nn=N[1]<0?N.map(v=>-v):N,L=Math.hypot(e1[0]-e0[0],e1[2]-e0[2]),S=Math.hypot(r0[0]-e0[0],r0[1]-e0[1],r0[2]-e0[2]),rp=patOf(o.roofing||'shake');
  // every slope is made with its eave running e0 to e1 the same way round, so one winding faces out on all of them
  M.with({pat:rp},()=>M.quad(e0,r0,r1,e1,nn,col,[[0,0],[0,S],[L,S],[L,0]]));
  const d=[0,-th,0];M.with({pat:PAT.wood},()=>M.quad(add(e0,d),add(e1,d),add(r1,d),add(r0,d),dn,COL.deck,[[0,0],[L,0],[L,S],[0,S]]));
  // fascia along the eave and bargeboards up the gable edges
  M.with({pat:PAT.paint},()=>{M.quad(add(e1,d),add(e0,d),add(e0,[0,.04,0]),add(e1,[0,.04,0]),out,trim,[[0,0],[L,0],[L,.3],[0,.3]]);
    for(const[a,b,s]of[[e0,r0,-1],[e1,r1,1]]){if(!ends[s<0?0:1])continue;const n=along.map(v=>v*s);M.quad(s<0?add(a,d):add(b,d),s<0?add(b,d):add(a,d),s<0?add(b,[0,.05,0]):add(a,[0,.05,0]),s<0?add(a,[0,.05,0]):add(b,[0,.05,0]),n,trim,[[0,0],[S,0],[S,.3],[0,.3]]);}});
  if(o.snow===false)return;
  // the snow: a grid across the slope. Rows from a curled lip below the eave, the cornice, up to the ridge; the gable edges rounded off
  const k=R.k,nu=Math.max(2,Math.round(L/1.1)),rows=[[-.02,[.30,-.28],[.25,-.85]],[0,[.55,.42],[.65,.35]],[0,[.32,.96],[.35,.94]],[.3,[0,1],null],[.65,[0,1],null],[1,[0,.97],null]];
  const base=M.count,mv=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  for(let r=0;r<rows.length;r++){const[t,[so,sy],nm]=rows[r];for(let i=0;i<=nu;i++){const u=i/nu,edge=i===0||i===nu,e=mv(e0,e1,u),q=mv(r0,r1,u);let p=mv(e,q,Math.max(0,t));p=add(p,nn,-.03);if(r===0)p=add(p,[0,-.08,0]);
      // the ridge row is shared with the other slope, so it has no wobble of its own
      const wob=t>=1?1:.92+.16*R.r(),f=(edge?.62:1)*wob*k,inward=edge?along.map(v=>v*(i===0?.22:-.22)*k):[0,0,0],sv=add(add(out.map(v=>v*so*k),[0,sy*f,0]),inward);
      const n=nm?norm(add(out.map(v=>v*nm[0]),[0,nm[1],0])):nn;M.vs(p,n,COL.snow,[u*L,t*S],sv);}}
  for(let i=base;i<M.count;i++)M.pt[i]=PAT.snow;
  const w=nu+1;for(let r=0;r<rows.length-1;r++)for(let i=0;i<nu;i++){const a=base+r*w+i,b=a+1,c=a+w+1,dd=a+w;M.i.push(a,c,b,a,dd,c);}
  // the snow's ends over the gables, from the roof up to its top
  for(const[i,s]of[[0,-1],[nu,1]]){if(!ends[s<0?0:1])continue;const n=along.map(v=>v*s);for(let r=1;r<rows.length-1;r++){const top0=base+r*w+i,top1=base+(r+1)*w+i,k0=M.count;
      const b0=M.p.slice(top0*3,top0*3+3),b1=M.p.slice(top1*3,top1*3+3);M.with({pat:PAT.snow},()=>{M.vs(b0,n,COL.snow,[0,0],[0,0,0]);M.vs(b1,n,COL.snow,[1,0],[0,0,0]);});
      M.i.push(...(s>0?[k0,top1,k0+1,k0,top0,top1]:[k0,k0+1,top1,k0,top1,top0]));}}
  // a single-slope roof's high edge: the snow's face down to the roof there, and a fascia under it
  if(hi){const r=rows.length-1,hb=hi[2]*(r1[0]-r0[0])-hi[0]*(r1[2]-r0[2])>0;for(let i=0;i<nu;i++){const t0_=base+r*w+i,t1_=t0_+1,k0=M.count,b0=M.p.slice(t0_*3,t0_*3+3),b1=M.p.slice(t1_*3,t1_*3+3);
      M.with({pat:PAT.snow},()=>{M.vs(b0,hi,COL.snow,[0,0],[0,0,0]);M.vs(b1,hi,COL.snow,[1,0],[0,0,0]);});M.i.push(...(hb?[k0,k0+1,t1_,k0,t1_,t0_]:[k0,t1_,k0+1,k0,t0_,t1_]));}
    M.with({pat:PAT.paint},()=>M.quad(...(hb?[add(r0,d),add(r1,d),add(r1,[0,.04,0]),add(r0,[0,.04,0])]:[add(r1,d),add(r0,d),add(r0,[0,.04,0]),add(r1,[0,.04,0])]),hi,trim,[[0,0],[L,0],[L,.3],[0,.3]]));}
  // icicles under the eave, longer where the roof keeps more snow
  if(o.icicles!==false){const y=-th-.02;for(let u=.15+R.r()*.3;u<L-.1;u+=.18+R.r()*.55){const p=add(add(e0,along,u),[0,y,0]),len=(.15+1.1*R.r()**1.7)*k,r=.025+.035*R.r(),kk=M.count;
      M.with({pat:PAT.ice},()=>{for(let j=0;j<4;j++){const a=j/4*Math.PI*2,q=[Math.cos(a),0,Math.sin(a)];M.v(add(p,q,r),q,COL.ice,[j,0]);}M.vs(add(p,[0,-.02,0]),[0,-1,0],COL.ice,[0,1],[0,-len,0]);});
      for(let j=0;j<4;j++)M.i.push(kk+j,kk+(j+1)%4,kk+4);}}
  return{e0,e1,out,k};}
// the bank of snow slid off a roof along a wall, from a to b at the foot of the wall, outward n. k: how much
function bank(M,a,b,n,k,R,y=0){const L=Math.hypot(b[0]-a[0],b[2]-a[2]),nu=Math.max(2,Math.round(L/1.4)),prof=[[0,0,1.5],[.45,.9,1.28],[.5,1.85,.6],[.6,2.7,0]],base=M.count,t=norm([b[0]-a[0],0,b[2]-a[2]]);
  for(let i=0;i<=nu;i++){const u=i/nu,end=Math.min(1,Math.min(u,1-u)*L/2.2),h=(.35+.65*Math.sqrt(end))*(.82+.3*R.r())*k,p0=[a[0]+(b[0]-a[0])*u,y-.06,a[2]+(b[2]-a[2])*u];
    for(const[d0,dout,dy]of prof){const p=add(p0,n,d0),nr=norm(add(n.map(v=>v*.55),[0,1,0]));M.vs(p,nr,COL.snow,[u*L,d0],add(n.map(v=>v*dout*h),[0,dy*h,0]));M.pt[M.count-1]=PAT.snow;}}
  const w=prof.length;for(let i=0;i<nu;i++)for(let j=0;j<w-1;j++){const q=base+i*w+j;M.i.push(q,q+w+1,q+w,q,q+1,q+w+1);}return t;}
// a box of snow lying on something: its top rises with the snow, its bottom stays
function snowBox(M,c,h,A,k){const k0=M.count;M.with({pat:PAT.snow},()=>M.box(c,h,COL.snow,A));for(let i=k0;i<M.count;i++)if(M.p[i*3+1]>c[1])M.s[i*3+1]=k;}
// a flat face through points given anticlockwise as seen from outside; its normal follows from them
function face(M,P,col,pat){let nx=0,ny=0,nz=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];nx+=(a[1]-b[1])*(a[2]+b[2]);ny+=(a[2]-b[2])*(a[0]+b[0]);nz+=(a[0]-b[0])*(a[1]+b[1]);}
  const n=norm([nx,ny,nz]),k=M.count;M.with({pat},()=>{for(const p of P)M.v(p,n,col,[p[0]+p[2],p[1]]);});for(let i=1;i<P.length-1;i++)M.i.push(k,k+i,k+i+1);}

// ---------- a gabled building or wing, centred on its own origin, front at +z, walls from the ground (y 0) up.
// look (all optional): eave (wall height), pitch (degrees), ridge 'depth' (the front is a gable end) or 'width', overhang,
//   (the ridge runs along the longer side unless ridge says otherwise), wall 'board'|'lap'|'log'|'stone', colour, lower {h, wall, colour} a storey below with another finish, roof colour, roofing 'shake'|'metal'|'tar',
//   trim (fascia and frames), joined: sides that meet another wing ('left','right','back','front'), no windows or banks there,
//   windows: {side: [{y, h, w, n|every, from, to, lit}]}, doors: [{side, at, w, h}], deck {y, out, from, to, rail, side, struts (slanting braces, not posts), sign},
//   glazed {side, y0, y1, every, tiers}: an upper wall of tall windows between heavy posts; with pane (the width of each pane) it is instead a wall of narrow panes
//   in dark wood from 'from' to 'to' along that side, in tiers between beams (tiers: their heights, or how many from y0 to y1), each bay up to the roof,
//   glazedCorner: the same panes carried round onto the next wall, chimney {at:[x,z], w, d, top, wall ('stone' or 'fieldstone')},
//   racks [{side, from, to, out}], dormers {n, w}, porch {side, w, out}, garage [{side, at, w, h}], keep (roof snow kept, 0 to 1),
//   shed: 'left' or 'right', a single slope instead of a gable, high over that side at eaveHigh (the end walls run up under it)
export function gabled(o,seed){const M=new Shape('building'),R={r:rng(seed),k:1},w=o.size[0],d=o.size[1],hw=w/2,hd=d/2,h=o.eave??Math.max(2.6,o.size[2]-Math.tan((o.pitch??35)*DEG)*(o.ridge==='width'?d:w)/2),p=(o.pitch??35)*DEG;
  const wallC=colour(o.colour,'brown'),wp=patOf(o.wall||'board'),joined=new Set(o.joined||[]),gd=o.ridge?o.ridge==='width':w>d;
  // the four sides: corner a to corner b, going round with the outside on the left of the walker seen from above... each with its outward normal and tangent
  const S={front:{a:[-hw,hd],b:[hw,hd],n:[0,0,1],t:[1,0,0],L:w},back:{a:[hw,-hd],b:[-hw,-hd],n:[0,0,-1],t:[-1,0,0],L:w},left:{a:[hw,hd],b:[hw,-hd],n:[1,0,0],t:[0,0,-1],L:d},right:{a:[-hw,-hd],b:[-hw,hd],n:[-1,0,0],t:[0,0,1],L:d}};
  const sh=o.shed?(o.shed==='left'?1:-1):0,hiSide=sh>0?'left':'right',loSide=sh>0?'right':'left',hH=o.eaveHigh??h+Math.tan(p)*w;
  const gables=sh?[]:gd?['left','right']:['front','back'],eaves=sh?[loSide]:gd?['front','back']:['left','right'],rise=Math.tan(p)*(gd?hd:hw);
  const lowH=o.lower?o.lower.h:0,lowC=o.lower?colour(o.lower.colour,'cream'):wallC,lowP=o.lower?patOf(o.lower.wall||'lap'):wp;let u0=R.r()*3;
  // how high the wall's top (the roof's underside) stands over a point of the plan
  const roofAt=(x,z)=>sh?h+(sh*x+hw)/w*(hH-h):h+rise*Math.max(0,1-(gd?Math.abs(z)/hd:Math.abs(x)/hw));
  const tiersOf=g=>Array.isArray(g.tiers)?g.tiers:Array.from({length:(g.tiers??3)+1},(_,i)=>g.y0+(g.y1-g.y0)*i/(g.tiers??3));
  // bays of glass set back behind heavy posts (glazed or glazedCorner with a recess, on a single slope's walls or under eaves): the wall is cut round them
  const bays=[o.glazed,o.glazedCorner].filter(g=>g&&g.pane&&g.recess>0),bayOf=sd=>bays.find(g=>g.side===sd),ROUND=['front','left','back','right'];
  const nearBay=(sd,k)=>bayOf(ROUND[(ROUND.indexOf(sd)+k+4)%4]),sideP=(s,a,dl=0)=>[(s.a[0]+s.b[0])/2+s.t[0]*a-s.n[0]*dl,(s.a[1]+s.b[1])/2+s.t[2]*a-s.n[2]*dl];
  // a piece of wall along side s from q0 to q1, dl back from its line, from y0 up to the roof
  const piece=(s,q0,q1,y0,dl,col,pat,u)=>{const p0=sideP(s,q0,dl),p1=sideP(s,q1,dl),t0_=roofAt(...p0),t1_=roofAt(...p1),k=M.count;
    M.with({pat},()=>{M.v([p0[0],y0,p0[1]],s.n,col,[u+q0,y0]);M.v([p1[0],y0,p1[1]],s.n,col,[u+q1,y0]);M.v([p1[0],t1_,p1[1]],s.n,col,[u+q1,t1_]);M.v([p0[0],t0_,p0[1]],s.n,col,[u+q0,t0_]);});M.i.push(k,k+1,k+2,k,k+2,k+3);};
  for(const[side,s]of Object.entries(S)){if(joined.has(side)&&o.joinedWalls!==true)continue;const A=s.a,B=s.b;
    if(lowH>0){wall(M,A,B,0,lowH,s.n,lowC,lowP,u0);M.with({pat:PAT.paint},()=>M.box([(A[0]+B[0])/2+s.n[0]*.04,lowH,(A[1]+B[1])/2+s.n[2]*.04],[Math.abs(s.t[0])*s.L/2+.04+Math.abs(s.t[2])*.0+.0,.07,Math.abs(s.t[2])*s.L/2+.04],colour(o.trim,'brown')));}
    const bay=bayOf(side);
    if(bay){const y0=tiersOf(bay)[0];wall(M,A,B,lowH,y0,s.n,wallC,wp,u0);for(const[q0,q1]of[[-s.L/2,bay.from??-s.L/2],[bay.to??s.L/2,s.L/2]])if(q1-q0>.02)piece(s,q0,q1,y0,0,wallC,wp,u0+s.L/2);u0+=s.L;continue;}
    const top=sh&&side===hiSide?hH:h;if(!(o.glazed&&o.glazed.side===side&&!o.glazed.pane))wall(M,A,B,lowH,top,s.n,wallC,wp,u0);else{wall(M,A,B,lowH,o.glazed.y0,s.n,wallC,wp,u0);}
    if(gables.includes(side))gableEnd(M,A,B,h,rise,s.n,wallC,wp,u0);
    // under a single slope the end walls run up to the high side
    if(sh&&(side==='front'||side==='back')){const hiB=(side==='front')===(sh>0),k=M.count;M.with({pat:wp},()=>{M.v([A[0],h,A[1]],s.n,wallC,[u0,h]);M.v([B[0],h,B[1]],s.n,wallC,[u0+s.L,h]);const c=hiB?B:A;M.v([c[0],hH,c[1]],s.n,wallC,[hiB?u0+s.L:u0,hH]);});M.i.push(k,k+1,k+2);}
    u0+=s.L;}
  // corner boards
  M.with({pat:PAT.paint},()=>{for(const[x,z]of[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]]){const ch=sh&&Math.sign(x)===sh?hH:h;M.box([x,ch/2,z],[.07,ch/2,.07],colour(o.trim,'brown'));}});
  // the roof: two slopes, eaves out over the walls, gable ends out a little
  const eo=o.overhang??.7,go=o.gableOverhang??.55,t0=.18,ye=h+t0-eo*Math.tan(p),yr=h+t0+rise,keep=cl((o.keep??1)*(1.25-((o.pitch??35)-10)/55),.3,1.15);R.k=keep;
  // a joined end has no overhang, bargeboard or snow edge, so two wings' roofs meet cleanly
  const J=k=>joined.has(k),gF=hd+(J('front')?0:go),gB=hd+(J('back')?0:go),gL=hw+(J('left')?0:go),gR=hw+(J('right')?0:go);
  if(sh){const ho=J(hiSide)?0:o.highOverhang??.45,sl_=(hH-h)/w,es=-sh,z0=es>0?-gB:gF,z1=es>0?gF:-gB,ye2=h+t0-eo*sl_,yr2=hH+t0+ho*sl_;
    // a lean-to against another wing has no edge of its own at the top
    slope(M,[es*(hw+eo),ye2,z0],[es*(hw+eo),ye2,z1],[sh*(hw+ho),yr2,z0],[sh*(hw+ho),yr2,z1],[es,0,0],o,R,es>0?[!J('back'),!J('front')]:[!J('front'),!J('back')],J(hiSide)?null:[sh,0,0]);}
  else if(!gd){for(const s of[-1,1]){const x=s*(hw+eo),z0=s>0?-gB:gF,z1=s>0?gF:-gB;slope(M,[x,ye,z0],[x,ye,z1],[0,yr,z0],[0,yr,z1],[s,0,0],o,R,s>0?[!J('back'),!J('front')]:[!J('front'),!J('back')]);}}
  else{for(const s of[-1,1]){const z=s*(hd+eo),x0=s>0?gL:-gR,x1=s>0?-gR:gL;slope(M,[x0,ye,z],[x1,ye,z],[x0,yr,0],[x1,yr,0],[0,0,s],o,R,s>0?[!J('left'),!J('right')]:[!J('right'),!J('left')]);}}
  // a sliver of wall above each window head to the soffit would be hidden anyway; the soffit's dark underside closes the box
  // windows
  for(const[side,rows]of Object.entries(o.windows||{})){const s=S[side];if(!s)continue;for(const r of rows){const n=r.n??Math.max(1,Math.floor(((r.to??s.L/2)-(r.from??-s.L/2))/(r.every??2.4))),from=r.from??-s.L/2+(r.every??2.4)/2,to=r.to??s.L/2-(r.every??2.4)/2;
      for(let i=0;i<n;i++){const a=n>1?from+(to-from)*i/(n-1):(from+to)/2,c=[(s.a[0]+s.b[0])/2+s.t[0]*a,r.y+r.h/2,(s.a[1]+s.b[1])/2+s.t[2]*a];const lit=r.lit??(R.r()<.75?.55+.45*R.r():0);
        windowAt(M,c,s.n,s.t,r.w,r.h,lit,colour(r.frame||o.frame,'frame'),r.bars||[2,2]);}}}
  for(const dr of o.doors||[]){const s=S[dr.side];if(!s)continue;const c=[(s.a[0]+s.b[0])/2+s.t[0]*(dr.at||0),dr.y||0,(s.a[1]+s.b[1])/2+s.t[2]*(dr.at||0)];doorAt(M,c,s.n,s.t,dr.w||1.1,dr.h||2.1,colour(dr.colour,'door'),dr.lit??.8);}
  for(const g of o.garage||[]){const s=S[g.side];const c=[(s.a[0]+s.b[0])/2+s.t[0]*(g.at||0),0,(s.a[1]+s.b[1])/2+s.t[2]*(g.at||0)],A=[s.t,[0,1,0],s.n],gw=g.w||3.6,gh=g.h||3.4;
    M.with({pat:PAT.board},()=>M.box(add(c,s.n,.05).map((v,i)=>i===1?gh/2:v),[gw/2,gh/2,.05],colour(g.colour,'green'),A));M.with({pat:PAT.paint},()=>M.box(add(c,s.n,.08).map((v,i)=>i===1?gh+.08:v),[gw/2+.12,.08,.09],colour(o.trim,'white'),A));}
  // a glazed upper front: tall windows from y0 to y1 between heavy posts, the gable above in boards
  if(o.glazed&&!o.glazed.pane){const g=o.glazed,s=S[g.side],n=Math.max(2,Math.round(s.L/(g.every||1.5))),cw=s.L/n;for(let i=0;i<n;i++){const a=-s.L/2+cw*(i+.5),c=[(s.a[0]+s.b[0])/2+s.t[0]*a,(g.y0+g.y1)/2,(s.a[1]+s.b[1])/2+s.t[2]*a];
      windowAt(M,add(c,s.n,-.25),s.n,s.t,cw-.22,g.y1-g.y0-.3,R.r()<.8?.7+.3*R.r():.15,colour(g.colour,'umber'),[1,g.tiers??3]);}
    M.with({pat:PAT.wood},()=>{for(let i=0;i<=n;i++){const a=-s.L/2+cw*i,c=[(s.a[0]+s.b[0])/2+s.t[0]*a,(g.y0+g.y1)/2,(s.a[1]+s.b[1])/2+s.t[2]*a];M.box(c,[.13,(g.y1-g.y0)/2,.13],colour(g.colour,'umber'),[s.t,[0,1,0],s.n]);}
      const c=[(s.a[0]+s.b[0])/2,g.y1,(s.a[1]+s.b[1])/2];M.box(c,[s.L/2,.14,.16],colour(g.colour,'umber'),[s.t,[0,1,0],s.n]);});}
  // a window wall of narrow panes in dark wood, in tiers between beams, each bay up to the roof above it. glazedCorner carries it round onto the next wall
  for(const g of[o.glazed,o.glazedCorner]){if(!g||!g.pane||g.recess>0)continue;const s=S[g.side],fr=colour(g.colour,'umber'),A=[s.t,[0,1,0],s.n],from=g.from??-s.L/2,to=g.to??s.L/2;
    const T=tiersOf(g),n=Math.max(1,Math.round((to-from)/(g.every??.95))),cw=(to-from)/n;
    for(let i=0;i<n;i++){const a=from+cw*(i+.5),x=(s.a[0]+s.b[0])/2+s.t[0]*a,z=(s.a[1]+s.b[1])/2+s.t[2]*a,top=Math.min(roofAt(x,z),roofAt(x+s.t[0]*cw/2,z+s.t[2]*cw/2),roofAt(x-s.t[0]*cw/2,z-s.t[2]*cw/2))-.42;
      if(top-T[0]<.5)continue;
      for(let j=0;j<T.length-1;j++){const ya=T[j]+.1,yb=Math.min(T[j+1],top)-.1;if(yb-ya<.3)break;windowAt(M,[x,(ya+yb)/2,z],s.n,s.t,g.pane,yb-ya,R.r()<.8?.7+.3*R.r():.15,fr,[1,1]);}
      M.with({pat:PAT.wood},()=>{for(const e of i?[.5]:[-.5,.5]){const p=add([x,0,z],s.t,e*cw);M.box(add([p[0],(T[0]+top)/2,p[2]],s.n,.07),[.1,(top-T[0])/2,.07],fr,A);}
        for(const yb of T){if(yb>top)break;M.box(add([x,yb,z],s.n,.07),[cw/2+.1,.09,.07],fr,A);}});}}
  // the bays: the glass wall set back, short walls closing its ends, its floor, and heavy posts on the wall's line up to the roof
  for(const g of bays){const s=S[g.side],r=g.recess,T=tiersOf(g),y0=T[0],fr=colour(g.colour,'umber'),A=[s.t,[0,1,0],s.n],from=g.from??-s.L/2,to=g.to??s.L/2;
    const pb=from<=-s.L/2+.01?nearBay(g.side,-1):null,nb=to>=s.L/2-.01?nearBay(g.side,1):null,p0=from+(pb?pb.recess:0),p1=to-(nb?nb.recess:0);
    piece(s,p0,p1,y0,r,wallC,wp,0);
    const ret=(a,dir)=>{const q0=sideP(s,a,0),q1=sideP(s,a,r),y0a=roofAt(...q0),y1a=roofAt(...q1),n=s.t.map(v=>v*dir),k=M.count,P=dir>0?[[q0,y0],[q1,y0],[q1,y1a],[q0,y0a]]:[[q1,y0],[q0,y0],[q0,y0a],[q1,y1a]];
      M.with({pat:wp},()=>{for(const[[x,z],y]of P)M.v([x,y,z],n,wallC,[x+z,y]);});M.i.push(k,k+1,k+2,k,k+2,k+3);};
    if(!pb)ret(from,1);if(!nb)ret(to,-1);
    M.with({pat:PAT.wood},()=>{const c=sideP(s,(from+to)/2,r/2);M.box([c[0],y0-.1,c[1]],[(to-from)/2,.1,r/2],COL.deck,A);});
    // the glass: tall panes in tiers between transoms, with a hall full of daylight behind them
    const n=Math.max(1,Math.round((p1-p0)/(g.every??.95))),cw=(p1-p0)/n;
    for(let i=0;i<n;i++){const a=p0+cw*(i+.5),[x,z]=sideP(s,a,r-.02),top=Math.min(roofAt(x,z),roofAt(...sideP(s,a+cw/2,r)),roofAt(...sideP(s,a-cw/2,r)))-.3;if(top-y0<.5)continue;
      for(let j=0;j<T.length-1;j++){const ya=T[j]+.08,yb=Math.min(T[j+1],top)-.08;if(yb-ya<.3)break;windowAt(M,[x,(ya+yb)/2,z],s.n,s.t,g.pane,yb-ya,R.r()<.8?.7+.3*R.r():.15,fr,[1,1],PAT.hall);}
      M.with({pat:PAT.wood},()=>{const e=sideP(s,a+cw/2,r-.05);if(i<n-1)M.box([e[0],(y0+top)/2,e[1]],[.05,(top-y0)/2,.06],fr,A);for(const yb of T.slice(1)){if(yb>top)break;M.box([x,yb,z],[cw/2+.05,.07,.06],fr,A);}});}
    // heavy posts on the wall's line from the floor to the roof, and one at a corner where two bays meet
    const np=Math.max(1,Math.round((to-from)/(g.posts??2.4)));
    M.with({pat:PAT.wood},()=>{for(let i=1;i<=np;i++){if(i===np&&!nb)continue;const[x,z]=sideP(s,from+(to-from)*i/np,.02),top=roofAt(x,z);M.box([x,(y0+top)/2,z],[.15,(top-y0)/2,.15],fr,A);}});}
  // a deck on posts with a railing, along one side
  if(o.deck){const D=o.deck,s=S[D.side||'front'],from=D.from??-s.L/2,to=D.to??s.L/2,out=D.out??2.4,y=D.y??3,A=[s.t,[0,1,0],s.n],mid=(from+to)/2,len=to-from,rh=D.rail??1.05;
    const c0=[(s.a[0]+s.b[0])/2+s.t[0]*mid+s.n[0]*out/2,y,(s.a[1]+s.b[1])/2+s.t[2]*mid+s.n[2]*out/2],P=(a,b,yy)=>[(s.a[0]+s.b[0])/2+s.t[0]*a+s.n[0]*b,yy,(s.a[1]+s.b[1])/2+s.t[2]*a+s.n[2]*b];
    M.with({pat:PAT.wood},()=>{M.box(c0,[len/2,.14,out/2],COL.deck,A);M.box(add(P(mid,out,y),s.n,.02),[len/2+.02,.2,.03],colour(o.trim,'rust'),A);
      for(let a=from+.2;a<=to-.1;a+=Math.max(1.6,len/Math.max(1,Math.round(len/2.4)))){if(D.struts)M.tube(P(a,.1,y-2.4),P(a,out-.3,y-.12),.08,.08,COL.deck,6);else{M.box(P(a,out-.15,y/2),[.15,y/2,.15],COL.deck,A);M.tube(P(a,out-.15,y-.9),P(a,.2,y-.05),.06,.06,COL.deck,5);}}
      // the railing: posts, a cap rail and two boards, with snow on the cap
      for(let a=from;a<=to+.01;a+=1.5)M.box(P(a,out-.05,y+rh/2),[.05,rh/2,.05],COL.deck,A);M.box(P(mid,out-.05,y+rh),[len/2,.045,.07],COL.deck,A);
      for(const yy of[.35,.68])M.box(P(mid,out-.05,y+rh*yy),[len/2,.09,.025],COL.deck,A);
      for(const side of[-1,1]){const a=side<0?from:to;M.box(P(a,out/2,y+rh),[.045,.045,out/2],COL.deck,[s.t,[0,1,0],s.n]);M.box(P(a,out/2,y+rh*.5),[.025,.09,out/2],COL.deck,A);}});
    snowBox(M,P(mid,out-.05,y+rh+.03),[len/2,.03,.08],A,.22);snowBox(M,P(mid,out*.6,y+.15),[len/2-.15,.03,out*.38],A,.3);
    if(D.sign){M.with({pat:PAT.paint},()=>M.box(add(P(D.sign,out+.05,y+rh*.55),s.n,.02),[.7,.24,.02],COL.white,A));}}
  // a chimney of stone, from the ground up past the roof
  if(o.chimney){const c=o.chimney,top=c.top??(sh?hH+1.8:yr+1);M.with({pat:patOf(c.wall||'stone')},()=>M.box([c.at[0],top/2,c.at[1]],[(c.w??1.6)/2,top/2,(c.d??1.2)/2],colour(c.colour,'stone')));
    M.with({pat:PAT.plain},()=>M.box([c.at[0],top+.08,c.at[1]],[(c.w??1.6)/2+.08,.08,(c.d??1.2)/2+.08],COL.concrete));snowBox(M,[c.at[0],top+.17,c.at[1]],[(c.w??1.6)/2+.02,.02,(c.d??1.2)/2+.02],[[1,0,0],[0,1,0],[0,0,1]],.35);}
  // dormers on the roof's front slope: small gabled boxes with a window each
  if(o.dormers&&!gd){/* dormers sit on eave sides; this building's eaves face left and right */}
  if(o.dormers&&gd){const n=o.dormers.n||2,dw=o.dormers.w||1.6;for(let i=0;i<n;i++){const x=-hw+w*(i+.5)/n,z=hd-.2,y0=h+.1,dh=1.5;
      M.with({pat:wp},()=>{M.box([x,y0+dh/2,z-.9],[dw/2,dh/2,.9],wallC);});windowAt(M,[x,y0+dh*.55,z],[0,0,1],[1,0,0],dw*.55,dh*.5,R.r()<.6?.8:0,colour(o.frame,'frame'),[2,2]);
      const sub=new Shape('dormer');sub.roof([0,0,0],dw,1.9,dh,.65,colour(o.roof,'shake'),.15);sub.gable([0,0,0],dw,1.9,dh,.65,wallC);M.put(sub,[x,y0,z-.9],[0,1]);}}
  // a porch on posts with its own little roof
  if(o.porch){const q=o.porch,s=S[q.side||'front'],pw=q.w||3,out=q.out||1.8,c=[(s.a[0]+s.b[0])/2+s.n[0]*out/2,0,(s.a[1]+s.b[1])/2+s.n[2]*out/2],A=[s.t,[0,1,0],s.n];
    M.with({pat:PAT.wood},()=>{M.box(add(c,[0,.2,0]),[pw/2,.2,out/2],COL.deck,A);for(const sx of[-1,1])M.box(add(add(c,s.t,sx*(pw/2-.12)),s.n,out/2-.12).map((v,i)=>i===1?1.35:v),[.08,1.15,.08],COL.white,A);
      M.box(add(c,[0,2.55,0]),[pw/2+.25,.1,out/2+.25],colour(o.roof,'shake'),A);});snowBox(M,add(c,[0,2.66,0]),[pw/2+.2,.02,out/2+.2],A,.6);}
  // ski racks: A frames with skis leaning on both sides, in the colours of the time
  for(const r of o.racks||[]){const s=S[r.side||'front'],from=r.from??-s.L/2+1,to=r.to??s.L/2-1,out=r.out??3,A=[s.t,[0,1,0],s.n],len=to-from,mid=(from+to)/2,P=(a,b,yy)=>[(s.a[0]+s.b[0])/2+s.t[0]*a+s.n[0]*b,yy,(s.a[1]+s.b[1])/2+s.t[2]*a+s.n[2]*b];
    const SK=[[.16,.095,.05,.25],[.16,.095,.05,.25],[.03,.03,.03,.4],[.03,.03,.03,.4],[.55,.55,.52,.35],[.24,.045,.03,.35],[.33,.34,.35,.6],[.03,.05,.12,.35],[.42,.33,.05,.3],[.38,.12,.03,.3]];
    M.with({pat:PAT.wood},()=>{M.box(P(mid,out,1.25),[len/2,.05,.05],COL.deck,A);for(const a of[from,to]){M.tube(P(a,out-.55,0),P(a,out,1.3),.045,.045,COL.deck,5);M.tube(P(a,out+.55,0),P(a,out,1.3),.045,.045,COL.deck,5);}});
    M.with({pat:PAT.paint},()=>{for(let a=from+.15;a<to-.05;a+=.17+.16*R.r()){if(R.r()<.3)continue;const c=SK[(R.r()*SK.length)|0];for(const side of[-1,1]){const lean=.28+.08*R.r(),foot=P(a+(R.r()-.5)*.04,out+side*(.62+.1*R.r()),0),top=add(P(a,out+side*.05,1.32),[0,.35+.25*R.r(),0]);
        const dir=norm([top[0]-foot[0],top[1]-foot[1],top[2]-foot[2]]),ax=[s.t,dir,norm([s.t[1]*dir[2]-s.t[2]*dir[1],s.t[2]*dir[0]-s.t[0]*dir[2],s.t[0]*dir[1]-s.t[1]*dir[0]])];for(const k of[-.035,.035]){const off=s.t.map(v=>v*k);M.box(add(add(foot,off),dir,.95+.08*R.r()),[.027,.95,.007],c,ax);}}}});}
  // banks of snow slid off the roof, along each eave side, broken where a door is
  if(o.banks!==false)for(const side of eaves){if(joined.has(side))continue;const s=S[side],k=keep*(o.bankK??1),doors=(o.doors||[]).filter(dr=>dr.side===side).map(dr=>dr.at||0);
    let cuts=[-s.L/2-.3,...doors.flatMap(a=>[a-1.1,a+1.1]),s.L/2+.3].sort((x,y)=>x-y);for(let i=0;i<cuts.length;i+=2){const a=Math.max(-s.L/2-.3,cuts[i]),b=Math.min(s.L/2+.3,cuts[i+1]);if(b-a<1)continue;
      const m=[(s.a[0]+s.b[0])/2,0,(s.a[1]+s.b[1])/2],A0=add(m,s.t,a),B0=add(m,s.t,b);bank(M,add(A0,s.n,.02),add(B0,s.n,.02),s.n,k*1.0,R);}}
  return M;}

// a small building with few points, for those seen mostly from afar: walls, a roof with its snow, a window or two
export function cabin(o,seed){return gabled({eave:2.7,pitch:40,overhang:.5,gableOverhang:.4,icicles:true,windows:{front:[{y:1.1,h:1.1,w:1.1,n:Math.max(1,Math.round(o.size[0]/4))}],left:[{y:1.1,h:1,w:1,n:Math.max(1,Math.round(o.size[1]/5))}]},doors:[{side:'right',at:0}],...o},seed);}

// ---------- every building of an era, in one shape, in the map's own metres. y0(x,z): the level ground there
export function buildingParts(list,y0){const M=new Shape('buildings');
  for(const b of list){const look=b.look||{},o={...look,size:b.size,name:b.name},seed=hash(b.id),a=(b.dir||0)*DEG,f=[-Math.sin(a),Math.cos(a)];
    const S=(b.kind==='cabin'||b.kind==='hut')&&!look.full?cabin(o,seed):gabled(o,seed);M.put(S,[b.at[0],y0(b.at[0],b.at[1]),b.at[1]],f);}
  return M;}

// ---------- cars of the time, in four kinds matching js/era.js: a sedan, a long wagon, a short four-by-four and a van. Length along z, front at +z.
// The body takes its paint from each car (PAT.paint, colour 1, 1, 1); snow lies on the roof and hood, as much as that car carries
export function car(kind){const M=new Shape('car '+kind),len=[4.7,5.3,4.4,5.0][kind],h=[1.4,1.45,1.75,1.9][kind],hw=.92,hl=len/2,P=[1,1,1,.55];
  const clear=[.18,.18,.30,.22][kind],belt=[.78,.80,1.10,1.12][kind],rw=hw-.07,rt=hw-.16;
  // where the glass starts and ends along the car, at the belt and at the roof
  const z0=[-hl+.55,-hl+.12,-hl+.15,-hl+.10][kind],z1=[hl-1.55,hl-1.45,hl-1.15,hl-.55][kind],t0=[z0+.55,z0+.05,z0+.05,z0+.05][kind],t1=[z1-.6,z1-.45,z1-.3,z1-.25][kind];
  // the body below the belt, with a lower, flatter hood and trunk where there is one
  M.with({pat:PAT.paint},()=>{M.box([0,(clear+belt)/2,0],[hw,(belt-clear)/2,hl],P);});
  // glass round the cabin, each pane given anticlockwise from outside
  face(M,[[-rw,belt,z1],[rw,belt,z1],[rt,h,t1],[-rt,h,t1]],COL.glass,PAT.glass);
  face(M,[[rw,belt,z0],[-rw,belt,z0],[-rt,h,t0],[rt,h,t0]],COL.glass,PAT.glass);
  face(M,[[rw,belt,z1],[rw,belt,z0],[rt,h,t0],[rt,h,t1]],COL.glass,PAT.glass);
  face(M,[[-rw,belt,z0],[-rw,belt,z1],[-rt,h,t1],[-rt,h,t0]],COL.glass,PAT.glass);
  face(M,[[-rt,h,t1],[rt,h,t1],[rt,h,t0],[-rt,h,t0]],P,PAT.paint);
  // pillars at the corners of the glass, and a middle one each side
  M.with({pat:PAT.paint},()=>{for(const s of[-1,1]){for(const[za,zb]of[[z1,t1],[z0,t0]])M.tube([s*(rw-.02),belt,za],[s*(rt+.02),h-.01,zb],.045,.045,P,5);
      const zm=(z0+z1)/2,tm=(t0+t1)/2;M.tube([s*(rw-.01),belt,zm],[s*(rt+.03),h-.01,tm],.04,.04,P,5);}});
  // bumpers, lamps, grille, wheels
  M.with({pat:PAT.plain},()=>{for(const s of[-1,1]){M.box([0,clear+.16,s*(hl+.03)],[hw+.03,.07,.05],kind===2?COL.black:COL.chrome);M.box([0,clear+.38,s*(hl+.005)],[hw-.25,.1,.01],COL.black);}
    for(const x of[-1,1]){M.box([x*(hw-.24),clear+.42,hl+.012],[.12,.07,.012],[.7,.7,.62,.9]);M.box([x*(hw-.2),clear+.42,-hl-.012],[.1,.05,.012],[.35,.02,.01,.6]);}});
  M.with({pat:PAT.rubber},()=>{for(const sx of[-1,1])for(const sz of[-1,1])M.tube([sx*(hw-.2),clear+.12,sz*(hl-.9)],[sx*(hw+.01),clear+.12,sz*(hl-.9)],.33,.33,COL.rubber,10);});
  // snow on the roof and the hood
  snowBox(M,[0,h+.02,(t0+t1)/2],[rt-.06,.02,(t1-t0)/2-.04],[[1,0,0],[0,1,0],[0,0,1]],.34);
  if(kind!==3)snowBox(M,[0,belt+.02,(z1+hl)/2],[hw-.1,.02,(hl-z1)/2-.12],[[1,0,0],[0,1,0],[0,0,1]],.2);
  return M;}
// how high everything built stands, for the bake of where the sun reaches: n by n squares over the map, h/64 m in each byte
export function builtHeights(list,n,H,y0){const out=new Uint8Array(n*n),c=2*H/n;
  for(const b of list){const a=(b.dir||0)*DEG,ca=Math.cos(a),sa=Math.sin(a),hw=b.size[0]/2,hd=b.size[1]/2,top=b.size[2],r=Math.hypot(hw,hd);
    const i0=Math.max(0,Math.floor((b.at[0]-r+H)/c)),i1=Math.min(n-1,Math.floor((b.at[0]+r+H)/c)),j0=Math.max(0,Math.floor((b.at[1]-r+H)/c)),j1=Math.min(n-1,Math.floor((b.at[1]+r+H)/c));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5)*c-H-b.at[0],z=(j+.5)*c-H-b.at[1],lx=x*ca+z*sa,lz=z*ca-x*sa;if(Math.abs(lx)<=hw+c*.5&&Math.abs(lz)<=hd+c*.5){const k=j*n+i;out[k]=Math.max(out[k],Math.min(255,Math.round(top/64*255)));}}}
  return out;}
