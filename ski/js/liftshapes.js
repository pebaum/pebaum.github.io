// The lifts' shapes, made in code as plain arrays: positions, normals, colours, UVs and indices. Nothing here draws; a drawing part turns
// them into geometry for whichever engine draws. Metres. Each shape has its own frame, as three.js does: y up, z forward (up the line, or where
// a lamp aims) and x to the left, so that placing it is a plain turn about y. Colours are linear light with the gloss in the fourth place,
// on the same scale as js/look.js.
// Their look follows what is known of the lifts of the time, Riblet's above all: round pipe towers with a crossarm and sheave trains,
// chairs hung from one pole between the two seats, a big flat wheel at each end. Where photos are still to come it is marked as made up.
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];},mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
// paints and materials of the time, all made up until photos say otherwise. boards: weathered vertical boards; green: the hut roof on the postcard
// of Barrier's top; hub: the reddish hubs of its sheaves; snow: what lies on crossarms, beams and roofs
export const PAINT={steel:[.085,.095,.09,.30],galv:[.30,.31,.30,.45],rust:[.11,.05,.025,.15],wood:[.15,.10,.065,.08],wood2:[.21,.15,.10,.08],concrete:[.36,.35,.33,.05],tin:[.12,.11,.10,.35],
  rubber:[.02,.02,.02,.20],glass:[.04,.05,.06,.90],window:[.03,.035,.04,.85],lamp:[.40,.40,.38,.60],door:[.20,.07,.05,.15],
  boards:[.20,.175,.15,.05],batten:[.16,.14,.12,.05],green:[.045,.10,.055,.28],trim:[.42,.40,.36,.12],hub:[.16,.035,.02,.35],snow:[.945,.955,.965,.05],pane:[.03,.035,.04,.1],gap:[.03,.026,.022,.02],white:[.66,.66,.62,.18],grease:[.012,.011,.009,.92],chip:[.30,.27,.22,.05],red:[.40,.05,.035,.2],oxide:[.17,.055,.035,.22],bamboo:[.42,.33,.17,.15],ropeLine:[.06,.055,.05,.1]};
// how round round things are made: 1 whole, less with fewer sides, for the lower picture levels (draw/lifts.js, draw/buildings.js set it while they build)
export const SHAPES={round:1};
export class Mesh{
  // tag: a number carried by each point from now on, for a drawing part to tell parts apart (on a chair, 1 the paint, 2 the frame)
  constructor(name){this.name=name;this.p=[];this.n=[];this.c=[];this.t=[];this.i=[];this.k=[];this.tag=0;}
  get count(){return this.p.length/3;}
  v(p,n,c,uv){this.p.push(p[0],p[1],p[2]);this.n.push(n[0],n[1],n[2]);this.c.push(c[0],c[1],c[2],c[3]??.1);this.t.push(uv[0],uv[1]);this.k.push(this.tag);return this.count-1;}
  // a box: centre, half sizes along its three axes, colour; the axes default to x, y, z
  box(c,h,col,A=[[1,0,0],[0,1,0],[0,0,1]]){for(let f=0;f<3;f++)for(const s of[1,-1]){const n=mul(A[f],s),u=A[(f+1)%3],w=A[(f+2)%3],hu=h[(f+1)%3],hw=h[(f+2)%3],k=this.count;
      for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]])this.v(add(add(add(c,n,h[f]),u,a*hu),w,b*hw),n,col,[a*hu,b*hw]);s>0?this.i.push(k,k+1,k+2,k,k+2,k+3):this.i.push(k,k+2,k+1,k,k+3,k+2);}return this;}
  // a round tube from a to b, radius r0 at a and r1 at b, with n sides, its ends closed
  tube(a,b,r0,r1,col,n=10,cap=true){if(n>6)n=Math.max(6,Math.round(n*SHAPES.round));const d=norm(sub(b,a)),L=Math.hypot(...sub(b,a)),e1=norm(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0])),e2=cross(d,e1),k=this.count,sl=(r0-r1)/(L||1);
    for(const[q,r,y]of[[a,r0,0],[b,r1,L]])for(let j=0;j<=n;j++){const t=j/n*Math.PI*2,o=add(mul(e1,Math.cos(t)),e2,Math.sin(t));this.v(add(q,o,r),norm(add(o,d,sl)),col,[j/n*Math.PI*2*Math.max(r0,r1),y]);}
    for(let j=0;j<n;j++)this.i.push(k+j,k+j+1,k+n+2+j,k+j,k+n+2+j,k+n+1+j);
    if(cap)for(const[q,r,s]of[[a,r0,-1],[b,r1,1]]){if(r<=0)continue;const c=this.v(q,mul(d,s),col,[0,0]),m=this.count;for(let j=0;j<=n;j++){const t=j/n*Math.PI*2,o=add(mul(e1,Math.cos(t)),e2,Math.sin(t));this.v(add(q,o,r),mul(d,s),col,[Math.cos(t)*r,Math.sin(t)*r]);}
      for(let j=0;j<n;j++)s>0?this.i.push(c,m+j,m+j+1):this.i.push(c,m+j+1,m+j);}return this;}
  // a ring round an axis: the rim of a wheel. R from the axis to the middle of the rim, r the rim's own radius
  ring(c,ax,R,r,col,n=28,m=6){n=Math.max(12,Math.round(n*SHAPES.round));m=Math.max(4,Math.round(m*SHAPES.round));const d=norm(ax),e1=norm(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0])),e2=cross(d,e1),k=this.count;
    for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,o=add(mul(e1,Math.cos(a)),e2,Math.sin(a));for(let j=0;j<=m;j++){const b=j/m*Math.PI*2,q=add(mul(o,Math.cos(b)),d,Math.sin(b));this.v(add(add(c,o,R),q,r),q,col,[a*R,b*r]);}}
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=k+i*(m+1)+j,b=a+m+1;this.i.push(a,b,b+1,a,b+1,a+1);}return this;}
  // a pitched roof over a w by d box whose walls end at height y, ridge along z, with eaves and a thin cover of tin or shakes. c gives x and z only
  roof(c,w,d,y,pitch,col,eave=.45){const hw=w/2+eave,hd=d/2+eave,rise=Math.tan(pitch)*hw,t=.12;c=[c[0],0,c[2]];
    for(const s of[-1,1]){const n=norm([s*Math.sin(pitch),Math.cos(pitch),0]),a=add(c,[s*hw,y-eave*Math.tan(pitch),0]),top=add(c,[0,y+rise-eave*Math.tan(pitch),0]),k=this.count;
      for(const[p,z]of[[a,-hd],[a,hd],[top,hd],[top,-hd]])this.v(add(p,[0,0,z]),n,col,[(p===a?hw:0)*s,z]);s>0?this.i.push(k,k+2,k+1,k,k+3,k+2):this.i.push(k,k+1,k+2,k,k+2,k+3);
      const kk=this.count,dn=[0,-1,0];for(const[p,z]of[[a,-hd],[a,hd],[top,hd],[top,-hd]])this.v(add(add(p,[0,0,z]),[0,-t,0]),dn,col,[0,z]);s>0?this.i.push(kk,kk+1,kk+2,kk,kk+2,kk+3):this.i.push(kk,kk+2,kk+1,kk,kk+3,kk+2);}
    // gable ends, the same colour as the walls below
    return this;}
  gable(c,w,d,y,pitch,col){const hw=w/2,rise=Math.tan(pitch)*hw;c=[c[0],0,c[2]];for(const s of[-1,1]){const n=[0,0,s],k=this.count;this.v(add(c,[-hw,y,s*d/2]),n,col,[-hw,0]);this.v(add(c,[hw,y,s*d/2]),n,col,[hw,0]);this.v(add(c,[0,y+rise,s*d/2]),n,col,[0,rise]);s>0?this.i.push(k,k+1,k+2):this.i.push(k,k+2,k+1);}return this;}
  // the same shape again, added to this one: moved to at, its z turned toward f ([x,z], of length 1), and scaled. For putting many pieces in one mesh
  put(M,at=[0,0,0],f=[0,1],s=1){const[fx,fz]=f,k=this.count;for(let i=0;i<M.p.length;i+=3){const x=M.p[i]*s,z=M.p[i+2]*s,nx=M.n[i],nz=M.n[i+2];
      this.p.push(at[0]+x*fz+z*fx,at[1]+M.p[i+1]*s,at[2]-x*fx+z*fz);this.n.push(nx*fz+nz*fx,M.n[i+1],-nx*fx+nz*fz);}for(const v of M.c)this.c.push(v);for(const v of M.t)this.t.push(v);for(const v of M.k)this.k.push(v);for(const j of M.i)this.i.push(j+k);return this;}
  // plain typed arrays, ready to be geometry. tag only where some point has one
  arrays(){return{name:this.name,pos:new Float32Array(this.p),nor:new Float32Array(this.n),col:new Float32Array(this.c),uv:new Float32Array(this.t),tag:this.k.some(x=>x)?new Float32Array(this.k):null,idx:this.count>65535?new Uint32Array(this.i):new Uint16Array(this.i)};}
}
// several shapes' arrays as one, for drawing them in one go
export function join(list,name){const A=list.filter(a=>a&&a.pos.length);let nv=0,ni=0;for(const a of A){nv+=a.pos.length/3;ni+=a.idx.length;}
  const o={name,pos:new Float32Array(nv*3),nor:new Float32Array(nv*3),col:new Float32Array(nv*4),uv:new Float32Array(nv*2),tag:A.some(a=>a.tag)?new Float32Array(nv):null,idx:nv>65535?new Uint32Array(ni):new Uint16Array(ni)};
  let v=0,i=0;for(const a of A){const n=a.pos.length/3;o.pos.set(a.pos,v*3);o.nor.set(a.nor,v*3);o.col.set(a.col,v*4);o.uv.set(a.uv,v*2);if(o.tag&&a.tag)o.tag.set(a.tag,v);for(let j=0;j<a.idx.length;j++)o.idx[i+j]=a.idx[j]+v;v+=n;i+=a.idx.length;}return o;}
// ---------- a line tower: a round pipe on a concrete footing, a crossarm, a sheave train under each rope, and a frame above for lifting the rope off.
// The trains hang from the crossarm on their inboard side, so the chairs' hangers pass outside them. h: from the foot to the rope, gauge: from rope to rope
export function tower(h,gauge,o={}){const M=new Mesh('tower'),P=o.paint||PAINT.steel,g=gauge/2,y=h-.56,tc=snowOn(o);
  M.box([0,.05,0],[.62,.35,.62],PAINT.concrete);M.tube([0,-2.5,0],[0,y,0],.23,.19,P,14);M.box([0,y,0],[g-.14,.13,.15],P);M.box([0,y-.32,0],[.06,.22,.06],P);
  // snow on the crossarm, and rust run down from the bolts that hold it
  if(tc)M.box([0,y+.13+tc/2,0],[g-.16,tc/2,.17],PAINT.snow);for(const s of[-1,1])for(const z of[.152,-.152])M.box([s*.2,y-.2,z],[.035,.09,.004],PAINT.rust);
  for(const s of[-1,1]){const x=s*g;train(M,x,h,x-s*.22,P);M.box([x-s*.22,(y+h-.18)/2,0],[.045,(h-.18-y)/2+.05,.06],P);}
  // the frame for lifting the rope off: a post up from the middle and a beam over both ropes, well above the grips
  M.tube([0,y+.1,0],[0,h+.95,0],.06,.06,P,8,false);M.tube([-(g+.3),h+.95,0],[g+.3,h+.95,0],.05,.05,P,6);for(const s of[-1,1])M.tube([0,h+.35,0],[s*(g*.55),h+.95,0],.035,.035,P,5,false);return M;}
// a sheave train under a rope at x, its top at h: four dark rubber-lined wheels with reddish hubs, as on the postcard, on axles from a side bar at xi
function train(M,x,h,xi,P){M.box([xi,h-.18,0],[.03,.05,.72],P);for(const z of[-.52,-.17,.17,.52]){M.tube([xi,h-.18,z],[x,h-.18,z],.03,.03,PAINT.grease,6,false);M.tube([x-.045,h-.18,z],[x+.045,h-.18,z],.18,.18,PAINT.rubber,10);M.tube([x-.052,h-.18,z],[x+.052,h-.18,z],.045,.045,PAINT.hub,8);}}
// ---------- the big wheel at each end, flat, with the rope round its rim, on a heavy post, or on an A-frame with the motor up over the wheel.
// term: rope height over the station's ground. o.post: how far either side of the line the gantry's posts stand, outside the chairs' path
// (GANTRY gives it for a lift's sizes); o.aframe: the wheel on a steel A-frame along the line instead, its motor up over it; o.snow: snow on the beams
export const GANTRY=K=>K.gauge/2+(K.seat||0)/2+1.25;
export function station(gauge,term,o={}){const M=new Mesh('station'),P=o.paint||PAINT.steel,g=gauge/2,tc=snowOn(o),W=PAINT.wood;
  if(o.aframe)M.box([0,.1,0],[.9,.45,.9],PAINT.concrete);
  // the wheel: an open steel wheel lying flat, painted red oxide and worn, on a heavy hub. Each of its ten spokes is a pair of wide flat bars,
  // from the top and the bottom of the hub out to the rim, so they read from below and from the side; the rim is a band with a flange top and
  // bottom, sitting just inside the rope, so the rope is seen wrapped round it
  M.tube([0,term-.27,0],[0,term+.27,0],.42,.42,P,16);
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2,c=Math.cos(a),s=Math.sin(a),ax=[[c,0,s],[0,1,0],[-s,0,c]];for(const k of[-1,1]){const a0=[c*.4,term+k*.22,s*.4],a1=[c*(g-.09),term+k*.085,s*(g-.09)];
    M.box(mul(add(a0,a1),.5),[Math.hypot(a1[0]-a0[0],a1[2]-a0[2])/2,.028,.055],PAINT.oxide,[norm(sub(a1,a0)),cross([-s,0,c],norm(sub(a1,a0))),[-s,0,c]]);}}
  M.tube([0,term-.1,0],[0,term+.1,0],g-.075,g-.075,PAINT.oxide,44,false);for(const y of[term-.1,term+.1])M.ring([0,y,0],[0,1,0],g-.05,.032,PAINT.oxide,44,5);
  if(o.aframe){for(const z of[-1.75,1.75]){M.box([0,.1,z],[.45,.4,.45],PAINT.concrete);M.tube([0,-2.5,z*1.07],[0,term-.55,z*.12],.15,.12,P,10);}M.box([0,term*.42,0],[.07,.07,1.05],P);
    M.tube([0,term-.42,0],[0,term-.24,0],.3,.3,P,12);M.box([0,term+.58,-.1],[.62,.3,.78],PAINT.tin);M.tube([0,term+.58,.68],[0,term+.58,.95],.22,.22,P,12);M.tube([0,term+.24,0],[0,term+.3,0],.2,.2,P,10);
    if(tc)M.box([0,term+.88+tc/2,-.1],[.6,tc/2,.76],PAINT.snow);return M;}
  // a timber gantry across the line: a log post either side, outside the chairs' path, a double beam over the wheel on knee braces, and the
  // wheel hung from the beam on a heavy shaft in a bearing, braced by four rods from the beam to the hub
  const X=o.post||g+1.75,yb=term+1.05;
  for(const s of[-1,1]){M.box([s*X,.05,0],[.38,.3,.38],PAINT.concrete);M.tube([s*X,-2.5,0],[s*X,yb+.32,0],.21,.18,W,12);M.tube([s*X,yb-1.4,0],[s*(X-1.3),yb-.12,0],.085,.085,W,6,false);}
  for(const z of[-.15,.15])M.box([0,yb,z],[X+.32,.14,.1],W);if(tc)M.box([0,yb+.14+tc/2,0],[X+.28,tc/2,.27],PAINT.snow);
  M.box([0,yb-.26,0],[.26,.12,.26],P);M.tube([0,yb-.14,0],[0,term+.27,0],.14,.14,P,12);
  for(const[s,z]of[[-1,0],[1,0],[0,-1],[0,1]])M.tube([s*.75,yb-.14,z*.25],[s*.36,term+.27,z*.36],.025,.025,P,5,false);
  return M;}
// ---------- walls of weathered vertical boards, of uneven widths and shades, with dark gaps between them: a box of w by d by h, its floor
// at y0. R gives numbers from 0 to 1, always the same for one building
function boarded(M,c,w,d,h,y0=0,R=rnd(1)){M.box([c[0],y0+h/2,c[2]],[w/2-.012,h/2,d/2-.012],PAINT.gap);
  for(const[s,ax]of[[1,0],[-1,0],[1,2],[-1,2]]){const L=ax===0?d:w;let t=-L/2;while(t<L/2-.02){const bw=Math.min(.15+.13*R(),L/2-t),th=.012+.008*R(),m=t+bw/2,k=.80+.32*R(),g=R(),q=v=>v*k;
      const col=[q(.20+.03*g),q(.18-.005*g),q(.15-.03*g),.05],p=ax===0?[c[0]+s*(w/2-.012+th),y0+h/2,c[2]+m]:[c[0]+m,y0+h/2,c[2]+s*(d/2-.012+th)];
      M.box(p,ax===0?[th,h/2-.004*R(),bw/2-.007]:[bw/2-.007,h/2-.004*R(),th],col);t+=bw;}}}
// a run of numbers from 0 to 1 for a seed, always the same
export const rnd=seed=>{let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
// how thick the snow lies on a beam or a roof, for o.snow (the snow's depth, 0 to 1): none without a depth
const snowOn=o=>o.snow==null?0:.04+.16*o.snow;
// snow lying on a roof: a slab tc thick on the plane through P, with slope axis e (up the roof), normal n and across axis x, of half sizes he
// and hx; and a rounded lip along the lower edge, where snow curls over the eave
function snowSlab(M,P,e,n,x,he,hx,tc){if(tc<=.01)return;M.box(add(P,n,tc/2),[hx,tc/2,he],PAINT.snow,[x,n,e]);const lo=add(add(P,e,-he),n,tc*.45);M.tube(add(lo,x,-hx),add(lo,x,hx),tc*.55,tc*.55,PAINT.snow,8);}
// a roof of one pitch over a w by d box, high at its front (+z) and low at its back, with deep eaves, and tc metres of snow on it; c gives x and z, y its low edge
function shedRoof(M,c,w,d,y,rise,col,eave=.55,tc=0){const hw=w/2+eave,hd=d/2+eave,t=.1,lo=y-eave*rise/d,hi=y+rise+eave*rise/d,n=norm([0,1,-rise/d]);
  for(const[k,dy]of[[0,0],[1,-t]]){const q=[[-hw,lo+dy,-hd],[hw,lo+dy,-hd],[hw,hi+dy,hd],[-hw,hi+dy,hd]].map(p=>add(c,p)),m=M.count;for(const p of q)M.v(p,k?mul(n,-1):n,col,[p[0],p[2]]);k?M.i.push(m,m+1,m+2,m,m+2,m+3):M.i.push(m,m+2,m+1,m,m+3,m+2);}
  // the edge of the roof boards, so it isn't paper thin
  for(const[z,yy]of[[-hd,lo],[hd,hi]])M.box(add(c,[0,yy-t/2,z]),[hw,t/2,.025],col);
  // the front wall above the walls' tops, and the boards under the eaves at the sides, closing the gap to the sloping roof
  M.box([c[0],y+rise/2,c[2]+d/2],[w/2,rise/2,.02],PAINT.boards);
  for(const s of[-1,1]){const m=M.count,x=c[0]+s*w/2;for(const[z,yy]of[[-d/2,y],[d/2,y],[d/2,y+rise]])M.v([x,yy,c[2]+z],[s,0,0],PAINT.boards,[z,yy]);s>0?M.i.push(m,m+2,m+1):M.i.push(m,m+1,m+2);}
  snowSlab(M,add(c,[0,(lo+hi)/2,0]),norm([0,hi-lo,2*hd]),n,[1,0,0],Math.hypot(2*hd,hi-lo)/2-.04,hw-.05,tc);}
// a window of panes in a white frame, on the wall facing along axis a (a unit vector in x or z), centred at p: cols by rows panes in w by h.
// The glass goes in G, so it can light up
function windowPanes(M,G,p,a,w,h,cols,rows){const across=cross([0,1,0],a),ax=[across,[0,1,0],a],fw=.05,b=.022;
  M.box(add(p,a,.01),[w/2+fw,h/2+fw,.02],PAINT.white,ax);G.box(add(p,a,.033),[w/2,h/2,.004],PAINT.pane,ax);
  for(let i=1;i<cols;i++)M.box(add(add(p,a,.04),across,-w/2+i*w/cols),[b/2,h/2,.008],PAINT.white,ax);
  for(let j=1;j<rows;j++)M.box(add(add(p,a,.04),[0,1,0],-h/2+j*h/rows),[w/2,b/2,.008],PAINT.white,ax);
  M.box(add(add(p,a,.05),[0,1,0],-h/2-fw),[w/2+fw+.03,.025,.05],PAINT.white,ax);}
// posts under a floor, down to the ground below the snow: at deep snow they're buried, at thin snow they show
// posts down to the ground at the corners and a sill under the floor, closed in with boards down to the ground, so on a slope a building stands on a timber base
function stilts(M,c,w,d,down){if(down<=.05)return;for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]])M.box([c[0]+i*(w/2-.12),-down/2,c[2]+j*(d/2-.12)],[.09,down/2,.09],PAINT.wood);M.box([c[0],-.08,c[2]],[w/2,.08,d/2],PAINT.wood);
  if(down>.3){const y=-(down+.16)/2,hh=(down-.16)/2;for(const s of[-1,1]){M.box([c[0],y,c[2]+s*(d/2-.1)],[w/2-.1,hh,.025],PAINT.wood2);M.box([c[0]+s*(w/2-.1),y,c[2]],[.025,hh,d/2-.1],PAINT.wood2);}}}
// ---------- the operator's hut by each station, as on the postcard of Barrier's top: weathered vertical boards, a green roof of one pitch
// with deep eaves under the snow, white-framed windows of six panes toward the loading spot (on the side win, +1 or -1 in x) and up the line,
// a door at the back with wooden steps down to the snow (o.rise: how far below the floor it lies there) and a railing on the open side, a stove pipe.
// Its floor sits on the snow, on a timber base down to the ground.
// o.snow: how deep the snow lies, 0 to 1, for the snow on the roof; o.seed: which hut, for its boards. The panes are a mesh of their own, so they can light up
export function hut(o={}){const M=new Mesh('hut'),G=new Mesh('hut window'),win=o.win||1,w=2.2,d=2.4,h=2.3,down=o.down||0,R=rnd(o.seed||1);
  stilts(M,[0,0,0],w,d,down);boarded(M,[0,0,0],w,d,h,0,R);shedRoof(M,[0,0,0],w,d,h,.55,PAINT.green,.55,.06+.24*(o.snow??.65));
  windowPanes(M,G,[win*(w/2+.008),1.45,.1],[win,0,0],.78,.56,3,2);windowPanes(M,G,[.32,1.5,d/2+.008],[0,0,1],.7,.5,3,2);
  // the door at the back, and steps down from it between two stringers, with a railing on the open side
  const n=Math.max(1,Math.min(7,Math.round((o.rise??.56)/.2))),yb=-.2-(n-1)*.2,zb=-(d/2+.3+(n-1)*.26);
  M.box([-.35,1.0,-(d/2+.02)],[.42,1.0,.02],PAINT.door);for(let i=0;i<n;i++)M.box([-.35,-.12-i*.2,-(d/2+.22+i*.26)],[.46,.04,.14],PAINT.wood2);
  for(const s of[-1,1])M.box([-.35+s*.5,-.12-(n-1)*.1,-(d/2+.22+(n-1)*.13)],[.035,.28,.1+.16*(n-1)],PAINT.wood2,[[1,0,0],norm([0,.79,-.62]),norm([0,.62,.79])]);
  M.box([.2,.45,-(d/2+.1)],[.035,.5,.035],PAINT.wood2);M.box([.2,yb+.5,zb],[.035,.5,.035],PAINT.wood2);M.tube([.2,.95,-(d/2+.1)],[.2,yb+1,zb],.03,.03,PAINT.wood2,6);
  M.tube([.6,h+.3,-.6],[.6,h+1.25,-.6],.07,.07,PAINT.rust,8);M.glass=G;return M;}
// ---------- a shed of boards with a pitched tin roof under the snow, a door at its front, a window beside it and a stove pipe: the motor house
// behind a driving wheel, and the rope tow's engine shed. Also on the snow, on posts down to the ground
function boardShed(name,w,d,h,o={}){const M=new Mesh(name),G=new Mesh(name+' window'),down=o.down||0,R=rnd(o.seed||2),p=.5,eave=.45,tc=.06+.24*(o.snow??.65);
  stilts(M,[0,0,0],w,d,down);boarded(M,[0,0,0],w,d,h,0,R);M.roof([0,0,0],w,d,h,p,PAINT.tin,eave).gable([0,0,0],w,d,h,p,PAINT.boards);
  // the snow on both slopes, as the roof lies: from the eave to the ridge
  {const hw=w/2+eave,rise=Math.tan(p)*hw,y=h-eave*Math.tan(p);for(const s of[-1,1]){const a=[s*hw,y,0],top=[0,y+rise,0],e=norm(sub(top,a)),n=norm([s*Math.sin(p),Math.cos(p),0]);snowSlab(M,mul(add(a,top),.5),e,n,[0,0,1],Math.hypot(hw,rise)/2-.03,d/2+eave-.05,tc);}}
  M.box([-w*.21,1.0,d/2+.02],[.45,1.0,.02],PAINT.door);windowPanes(M,G,[w*.2,1.55,d/2+.008],[0,0,1],Math.min(.8,w*.25),.5,3,2);
  M.tube([w*.3,h+.35,-d*.28],[w*.3,h+1.5,-d*.28],.09,.09,PAINT.rust,8);M.glass=G;return M;}
export const motorHouse=(o={})=>boardShed('motor house',3.8,3.2,2.6,o);
// ---------- a timber portal, as at the top of Barrier on a postcard of about 1960: two round log posts outside the ropes, so the chairs pass
// between them; two beams across near the top on knee braces; and under the lower beam a sheave train for each rope, hung on a steel A-frame
// on its inboard side. h: from the foot to the rope, gauge: from rope to rope
export const TIMBER={out:1.5,r:.17};
export function timberTower(h,gauge,o={}){const M=new Mesh('timber tower'),g=gauge/2,X=g+TIMBER.out,W=PAINT.wood,S=PAINT.steel,yb=h+.85,tc=snowOn(o);
  for(const s of[-1,1]){M.box([s*X,.05,0],[.36,.3,.36],PAINT.concrete);M.tube([s*X,-2.5,0],[s*X,yb+.6,0],TIMBER.r,TIMBER.r*.85,W,10);M.tube([s*X,yb-1.45,0],[s*(X-1.25),yb-.1,0],.075,.075,W,6,false);}
  M.box([0,yb,0],[X+.3,.13,.12],W);M.box([0,yb+.46,0],[X+.3,.12,.11],W);if(tc)for(const yy of[yb+.13,yb+.58])M.box([0,yy+tc/2,0],[X+.26,tc/2,.13],PAINT.snow);
  for(const s of[-1,1]){const x=s*g,xi=x-s*.22;for(const z of[-.45,.45])M.tube([xi,yb-.12,z],[xi,h-.14,z*.12],.03,.03,S,5,false);train(M,x,h,xi,S);}
  return M;}
// ---------- a chair, hanging from its grip at the origin. Doubles hang from one pole between the two seats; triples from a hanger behind the back.
// From the grip the hanger bends out past the sheaves, to the side out (+1 or -1 in x, away from the line's middle), and back in under the grip.
// Seat and back are painted slats with gaps between, on a frame galvanised or painted (frame). The paint is tagged 1 and the frame 2,
// so a drawing part can give each lift its own colours on one shape
export function chair(seats,hang,color,o={}){const M=new Mesh('chair'),P=o.frame?[...o.frame.slice(0,3),.3]:PAINT.galv,C=[...color.slice(0,3),.35],w=seats>=3?.75:.5,y=-hang,k=o.out||1,b0=[k*.2,-.36,0],b1=[k*.12,-.95,0];
  M.box([0,-.04,0],[.06,.09,.17],PAINT.galv);M.tag=2;M.tube([0,-.08,0],b0,.04,.04,P,8,false);M.tube(b0,b1,.04,.04,P,8,false);for(const b of[b0,b1])M.box(b,[.045,.045,.045],P);
  if(seats>=3){M.tube(b1,[0,y+.86,-.33],.04,.04,P,8,false);M.tube([0,y+.86,-.33],[0,y+.18,-.33],.04,.04,P,8);M.tube([-w+.08,y+.18,-.31],[w-.08,y+.18,-.31],.03,.03,P,6);}
  else M.tube(b1,[0,y+.02,.02],.035,.035,P,8);
  const back=[[1,0,0],norm([0,1,-.17]),norm([0,.17,1])],bc=[0,y+.33,-.19];M.tag=1;
  for(let i=0;i<4;i++)M.box([0,y,-.1125+i*.1183],[w,.02,.0475],C);
  for(let i=-1;i<=1;i++)M.box(add(bc,back[1],i*.195),[w,.075,.02],C,back);
  // wear: paint chipped off the front edge of the seat and the top of the back, where skis and boots knock
  M.tag=0;for(const[x,e]of[[-.83,0],[-.21,0],[.37,0],[.74,0],[-.5,1],[.55,1]]){const X=x*w;if(e)M.box(add(add(bc,back[1],.27),back[2],.021),[.03,.006,.003],PAINT.chip,back);else M.box([X,y+.021,.29],[.024,.002,.009],PAINT.chip);}M.tag=2;
  for(const s of[-1,1]){const x=s*(w+.03),xi=s*(w-.06);M.tube([x,y-.01,.28],[x,y+.22,.25],.022,.022,P,6);M.tube([x,y+.22,.25],[x,y+.30,-.13],.022,.022,P,6);M.tube([x,y-.01,-.15],[x,y+.30,-.13],.022,.022,P,6,false);
    // the rails the slats are bolted to: under the seat, and up the back behind it
    M.tube([xi,y-.035,-.17],[xi,y-.035,.3],.018,.018,P,6);M.tube(add(add(bc,back[1],-.28),back[2],-.035).map((v,j)=>j?v:xi),add(add(bc,back[1],.28),back[2],-.035).map((v,j)=>j?v:xi),.018,.018,P,6);}
  return M;}
// ---------- the same chair seen from far off, where a slat or an armrest is less than a pixel: solid seat and back on a four-sided hanger,
// with the same outline and colours, so it can stand in for the chair past about 150 m
export function chairFar(seats,hang,color,o={}){const M=new Mesh('chair far'),P=o.frame?[...o.frame.slice(0,3),.3]:PAINT.galv,C=[...color.slice(0,3),.35],w=seats>=3?.75:.5,y=-hang,b=[(o.out||1)*.18,-.6,0];
  M.box([0,-.04,0],[.06,.09,.17],PAINT.galv);M.tag=2;M.tube([0,-.08,0],b,.045,.045,P,4,false);
  if(seats>=3){M.tube(b,[0,y+.86,-.33],.045,.045,P,4,false);M.tube([0,y+.86,-.33],[0,y+.18,-.33],.04,.04,P,4,false);}
  else M.tube(b,[0,y+.02,.02],.04,.04,P,4,false);
  M.tag=1;M.box([0,y,.065],[w+.02,.02,.225],C);M.box([0,y+.33,-.19],[w,.27,.022],C,[[1,0,0],norm([0,1,-.17]),norm([0,.17,1])]);
  return M;}
// ---------- a rope tow: wooden posts with two pulleys, the rope low on one side and high on the other; a small wheel at each end; a shed for the engine
export function towPost(h,gauge){const M=new Mesh('tow post'),g=gauge/2;M.tube([0,-2.5,0],[0,h,0],.11,.09,PAINT.wood,8);M.box([0,h-.15,0],[g+.25,.08,.08],PAINT.wood);
  for(const s of[-1,1])M.tube([s*g,h-.32,-.05],[s*g,h-.32,.05],.12,.12,PAINT.galv,10);return M;}
export const towShed=(o={})=>boardShed('tow shed',2.6,3.2,2.2,o);
// ---------- a board laid across the loading line, flush with the snow, painted red on top: w long across the line
export function loadBoard(w){const M=new Mesh('load board');M.box([0,0,0],[w/2,.02,.12],PAINT.wood2);M.box([0,.021,0],[w/2-.02,.002,.1],PAINT.red);return M;}
// a shovel stuck in the snow, blade down, leaning a little
export function shovel(){const M=new Mesh('shovel'),top=[0,1.0,.16];M.tube([0,-.05,0],top,.018,.018,PAINT.wood2,6);M.tube(add(top,[-.07,.02,0]),add(top,[.07,.02,0]),.014,.014,PAINT.wood2,5);
  M.box([0,-.2,-.015],[.13,.17,.008],PAINT.rust,[[1,0,0],norm([0,1,.16]),norm([0,-.16,1])]);return M;}
// ---------- a whole lift, ready to draw: what stands still in one mesh, in the map's own metres, and the windows of its huts in another;
// one chair in its own frame, near and far, to be copied to every
// Lift.chairAt(); and the rope all the way round as points. Huts and motor houses stand on the snow as it lies now, so a change of snow
// depth makes these again. L is a Lift from lifts.js
export function liftParts(L){const S=new Mesh('lift '+L.id),W=new Mesh('windows '+L.id),f=L.u,g=L.g,K=L.K;
  const onSnow=(M,G,x,z,up,dir)=>{const y=g.height(x,z)+up;S.put(M,[x,y,z],dir);if(G)W.put(G,[x,y,z],dir);};
  // a building stands on the snow: its floor just over the highest snow under its walls, on its timber base down to the lower snow, so nothing
  // is piled against its walls. Gives how far its floor is above the snow at its middle
  const sit=(x,z,w,d,f,up)=>{let hi=-1e9;for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1],[0,0]])hi=Math.max(hi,g.height(x+i*w/2*f[1]+j*d/2*f[0],z-i*w/2*f[0]+j*d/2*f[1]));return hi+up-g.height(x,z);};
  if(L.tow){for(const t of L.towers){S.put(towPost(t.top-t.y0,K.gauge),[t.x,t.y0,t.z],f);}const b=L.stations()[0],x=b.x-f[0]*2.2,z=b.z-f[1]*2.2,up=sit(x,z,2.6,3.2,f,-.05),M=towShed({down:g.height(x,z)+up-g.bareAt(x,z),snow:g.snow,seed:Math.abs(Math.round(x*3.7+z*9.1))});onSnow(M,M.glass,x,z,up,f);return{fixed:S,windows:W,chair:null,rope:L.loopPoints(2)};}
  for(const t of L.towers)if(!t.end)S.put((t.timber?timberTower:tower)(t.top-t.y0,K.gauge,{snow:g.snow}),[t.x,t.y0,t.z],f);
  for(const st of L.stations()){S.put(station(K.gauge,K.term,{aframe:st.aframe,post:GANTRY(K),snow:g.snow}),[st.x,st.y0,st.z],st.f);
    // the hut turns its door, at its back, to the lower snow, and its steps reach down to it
    const hx=st.hut.x,hz=st.hut.z,turn=g.height(hx-st.f[0]*1.8,hz-st.f[1]*1.8)>g.height(hx+st.f[0]*1.8,hz+st.f[1]*1.8)+.15,hf=turn?[-st.f[0],-st.f[1]]:st.f,hup=sit(hx,hz,2.2,2.4,hf,.05),fl=g.height(hx,hz)+hup,
      seed=Math.abs(Math.round(hx*7.1+hz*13.3)),H=hut({win:(st.end==='bottom'?L.side:-L.side)*(turn?-1:1),down:fl-g.bareAt(hx,hz),rise:fl-g.height(hx-hf[0]*2,hz-hf[1]*2),snow:g.snow,seed});onSnow(H,H.glass,hx,hz,hup,hf);
    if(st.shed){const x=st.x-st.f[0]*4.4,z=st.z-st.f[1]*4.4,mup=sit(x,z,3.8,3.2,st.f,-.05),M=motorHouse({down:g.height(x,z)+mup-g.bareAt(x,z),snow:g.snow,seed:Math.abs(Math.round(x*5.3+z*11.7))});onSnow(M,M.glass,x,z,mup,st.f);}
    // at the foot, where to stand: a board across the loading line, painted red, and a shovel stuck in the snow by the hut
    if(st.end==='bottom'){const[x0,z0]=L.at(L.along(L.load)),c=[x0+L.r[0]*L.side*K.gauge/2,z0+L.r[1]*L.side*K.gauge/2];S.put(loadBoard(K.seat+.8),[c[0],g.height(c[0],c[1])-.012,c[1]],f);
      const sx=hx-st.f[0]*1.6+L.r[0]*L.side*.9,sz=hz-st.f[1]*1.6+L.r[1]*L.side*.9;S.put(shovel(),[sx,g.height(sx,sz),sz],f);}}
  // a rope on stakes either side of the line's first lane, so people see where to queue
  for(const P of L.fences()){let prev=null;for(const[x,z]of P){let hit=false;g.hard(x,z,.35,()=>hit=true);if(hit){prev=null;continue;}const y=g.height(x,z),top=[x,y+.85,z];
    S.tube([x,y-.3,z],[x,y+1.05,z],.018,.014,PAINT.bamboo,5);if(prev)S.tube(prev,top,.007,.007,PAINT.ropeLine,4,false);prev=top;}}
  const o={out:-L.side,frame:L.d.hanger};
  return{fixed:S,windows:W,chair:chair(L.d.seats||2,K.hang,L.d.color||[.5,.5,.5],o),far:chairFar(L.d.seats||2,K.hang,L.d.color||[.5,.5,.5],o),rope:L.loopPoints(2)};}
// the poles of the night lights, all in one mesh, with their lenses in another
export function poleParts(poles){const P=new Mesh('light poles'),G=new Mesh('lamp lenses');for(const p of poles){const s=lightPole(p.h);P.put(s.pole,[p.x,p.y0,p.z],p.f);G.put(s.lens,[p.x,p.y0,p.z],p.f);}return{poles:P,lenses:G};}
// ---------- a night light: a wooden pole facing the run, a crossarm and two floodlights, one turned up the run and one down it, tilted down.
// The lenses are a mesh of their own, so a drawing part can make them glow. js/era.js places the lamps' light with the same numbers
export const POLE={arm:.62,drop:.7,turn:.45,tilt:.36};
export function lightPole(h){const M=new Mesh('light pole'),L=new Mesh('lamp lens'),{arm,drop,turn,tilt}=POLE;
  M.tube([0,-2.5,0],[0,h,0],.15,.11,PAINT.wood,10);M.box([0,h-drop+.25,0],[arm+.28,.07,.07],PAINT.wood);
  for(const s of[-1,1]){const d=[s*Math.sin(turn)*Math.cos(tilt),-Math.sin(tilt),Math.cos(turn)*Math.cos(tilt)],a0=norm(cross([0,1,0],d)),a1=cross(d,a0),A=[a0,a1,d],c=[s*arm,h-drop,0];
    M.box(c,[.21,.15,.13],PAINT.lamp,A);M.tube([s*arm,h-drop+.25,0],add(c,a1,.13),.03,.03,PAINT.steel,6,false);L.box(add(c,d,.135),[.17,.11,.004],[1,1,1,.9],A);}
  return{pole:M,lens:L};}
