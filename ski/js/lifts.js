// A lift as numbers: where it runs, where its towers stand, how the rope hangs, and where every chair is at any moment.
// Nothing here draws. The picture and the ride both ask it, so the chair you sit on is one of the chairs everyone sees.
const cl=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// a number from 0 to 1 for a name, always the same, for choices made up but kept steady
const pick=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return((h>>>0)%100000)/100000;};
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Sizes of the lifts of the time, in metres. gauge: from the up rope to the down rope. hang: rope to seat. term: rope above the ground at the stations.
// clear: rope above the bare ground between towers, enough for the deepest snow. seat: width of the bench. places: the middle of each seat along
// the bench, from the left looking up the line. ride: the player's seat, the leftmost
export const KIND={
  chair2:{gauge:4.3,hang:2.45,term:5.9,clear:9.2,seat:1.0,places:[-.26,.26],ride:-.26,pole:1},
  chair3:{gauge:4.9,hang:2.5,term:5.9,clear:9.2,seat:1.5,places:[-.5,0,.5],ride:-.5,pole:0},
  tow:{gauge:1.7,hang:0,term:.95,clear:.95,places:[]}};
// who sits where: a seat holds -1 while it is empty, PLAYER while you ride it, and otherwise the number js/crowd.js gave a person
export const PLAYER=-2;
// a lift's line: people side by side QGAP apart, rows QROW apart, QR rows to each lane of the corral
const QGAP=.85,QROW=2.3,QR=9;
const SAG=.024; // the rope hangs this much of each span below the straight line between towers
// how far either side of its line a lift's chairs and their riders may swing: half its width, half a bench and a metre
export const reach=K=>K.gauge/2+(K.seat||0)/2+1;
// the seat over the snow where you get on and off, and the least it may be once the chair has left: the skis hang .6 under it, and clear the snow by a metre
export const LOAD=.48,SKIS=1.6;
// how far out from the rope the operator's hut stands, beside the loading line at the bottom and across the line at the top
const HUT_OUT=2.6;
const kindOf=d=>d.kind==='tow'?KIND.tow:KIND[d.seats>=3?'chair3':'chair2'];
export class Lift{
  // cross: where other lifts cross this one (from liftsOf below), each {s, keep, w, y}. No tower stands within keep of s,
  // and from s-w to s+w the rope stays at y or above, so this lift's chairs pass over the other one's rope
  constructor(d,g,cross){this.d=d;this.id=d.id;this.name=d.name;this.g=g;this.cross=cross||[];this.tow=d.kind==='tow';const K=this.K=kindOf(d);
    const a=this.a=d.line[0],b=this.b=d.line.at(-1),L=this.L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=this.u=[(b[0]-a[0])/L,(b[1]-a[1])/L];
    this.r=[-u[1],u[0]];this.yaw=Math.atan2(u[0],-u[1]);this.side=d.side??1; // the up rope runs on this side of the line, looking up it
    const n=this.n=Math.max(2,Math.ceil(L/2)),G=this.G=new Float32Array(n+1);for(let i=0;i<=n;i++){const s=i/n*L;G[i]=g.bareAt(a[0]+u[0]*s,a[1]+u[1]*s);}
    this.towers=this.tow?this.posts(d.every||30):this.plan(d.towers);this.sample();
    // the towers' numbers, counted from the bottom as on their plates, and which are timber portals: a share chosen at random but always the same,
    // or a list of numbers, negative ones counted from the top (-1 the highest)
    {let n=0;const tim=d.timber,all=this.towers.filter(t=>!t.end).length;for(const t of this.towers)if(!t.end){t.n=++n;t.timber=!this.tow&&!!tim&&(Array.isArray(tim)?tim.includes(n)||tim.includes(n-all-1):pick(this.id+'/'+n)<tim);}}
    this.v=d.speed||(this.tow?3:2.2);this.count=this.tow?0:Math.max(2,Math.round(this.loop/(d.spacing||16)));this.space=this.tow?0:this.loop/this.count;
    this.seats=K.places.length;this.riders=new Int32Array(this.count*this.seats).fill(-1);
    this.load=3.5;this.unload=this.len-4.5;}
  // the stations at each end: where they stand, which way the line goes, which one drives, and where the operator's hut is.
  // The hut stands by the loading side at the bottom, and across the line at the top, out of the way of those getting off.
  // The driving end has a motor house behind its wheel, unless the era says where else the motor is (motor: 'terminal' for one up on an A-frame, or a building's id)
  stations(){if(this.st)return this.st;const K=this.K,o=K.gauge/2+HUT_OUT,R=this.r,U=this.u,k=this.side,drive=this.d.drive||'bottom',m=this.d.motor;return this.st=[[0,'bottom',1],[this.L,'top',-1]].map(([s,end,h])=>{const[x,z]=this.at(s),dr=!this.tow&&drive===end;
    return{end,s,x,z,y0:this.ground(s),f:[U[0],U[1]],drive:dr,shed:dr&&!m,aframe:dr&&m==='terminal',hut:this.tow?null:{x:x+R[0]*k*o*h-U[0]*2.1,z:z+R[1]*k*o*h-U[1]*2.1}};});}
  ground(s){const f=cl(s/this.L,0,1)*this.n,i=Math.min(this.n-1,f|0),t=f-i;return this.G[i]+(this.G[i+1]-this.G[i])*t;}
  // where the snow under this lift must lie, for Ground.lanes(): on the loading and unloading ramps LOAD under the seat, a little lower where
  // the chairs come round the wheels empty, and past the ramps low enough that the chairs and their riders' skis pass over it, SKIS under the
  // seat and a little more eight metres on. The loading ramp is level all round, for the line beside it. The unloading ramp's top reaches from
  // the operator's hut across the line to a little beyond the riders, and falls away from there, gently where they ski off and then steeper
  lane(){if(this.tow)return null;const K=this.K,step=2,s0=-8,a=this.along(this.load),b=this.along(this.unload),seat=s=>this.rope(cl(s,0,this.L))-K.hang,C=[],R=reach(K),hw=R+6;
    for(let s=s0;s<=this.L+8+1e-6;s+=step)C.push(seat(s)-LOAD-(SKIS-LOAD+.25)*ss(0,8,Math.min(s-a-2,b-2-s))-.3*ss(1.5,4,Math.max(a-s,s-b)));
    const top=[-(K.gauge/2+HUT_OUT+1.6)*this.side,(R+1.5)*this.side].sort((p,q)=>p-q);
    return{a:this.a,u:this.u,w:R,s0,step,C:new Float32Array(C),c0:-R,c1:this.L+R,ramps:[{s0:-6,s1:a+2,l0:-hw,l1:hw,grade:.25,run:3,steep:1},{s0:b-2,s1:b+3.5,l0:top[0],l1:top[1],grade:.3,run:2,steep:1.2}]};}
  at(s){return[this.a[0]+this.u[0]*s,this.a[1]+this.u[1]*s];}
  // towers wherever the rope would come too near the snow, the worst place first. Then the longest spans are split, until the lift has
  // as many towers as it is known to have had, or none is longer than a span of the time. New towers follow the ground, and any span they spoil is mended.
  // Where another lift crosses, no tower stands in its way, and over a lower lift the rope keeps high enough, with tall towers either side
  plan(want){const K=this.K,L=this.L,X=this.cross,max=this.d.span||75,base=s=>this.ground(s)+K.term-.3+(K.clear-K.term+.3)*ss(0,26,Math.min(s,L-s)),
      over=s=>{let y=-1e9;for(const c of X)if(c.y!=null&&Math.abs(s-c.s)<=c.w)y=Math.max(y,c.y);return y;},need=s=>Math.max(base(s),over(s));
    const T=[{s:0,y:this.ground(0)+K.term,end:1},{s:L,y:this.ground(L)+K.term,end:1}],rope=(A,B,s)=>{const t=(s-A.s)/(B.s-A.s);return A.y+(B.y-A.y)*t-4*SAG*(B.s-A.s)*t*(1-t);},
      // tall enough that a whole span's sag still clears the snow, and beside a crossing, that the short span over it clears the lower lift
      high=s=>{let y=Math.max(base(s)+SAG*max+.6,this.ground(s)+9);for(const c of X)if(c.y!=null&&Math.abs(s-c.s)<=c.w+12)y=Math.max(y,c.y+SAG*(2*c.keep+6)+.3);return Math.min(y,this.ground(s)+26);},
      // a tower at s, or where another lift's chairs pass there, the nearest place clear of them between towers a and b. null if there is none
      clear=(s,a,b,k=0)=>{const c=X.find(c=>Math.abs(s-c.s)<c.keep);if(!c)return s;if(k>3)return null;
        for(const t of[c.s-c.keep-3,c.s+c.keep+3].sort((p,q)=>Math.abs(p-s)-Math.abs(q-s)))if(t>a+4&&t<b-4){const r=clear(t,a,b,k+1);if(r!=null)return r;}return null;};
    const fit=(A,B,k)=>{let w=0,ws=-1;for(let s=A.s+4;s<=B.s-4;s+=2){const v=need(s)-rope(A,B,s);if(v>w){w=v;ws=s;}}if(ws<0||k>40)return;const s=clear(ws,A.s,B.s);if(s==null)return;const M={s,y:high(s)};T.push(M);fit(A,M,k+1);fit(M,B,k+1);};
    fit(T[0],T[1],0);T.sort((p,q)=>p.s-q.s);
    for(let guard=0;guard<200;guard++){let k=-1,w=0,at=0;for(let i=0;i<T.length-1;i++){const l=T[i+1].s-T[i].s;if(l>w){const s=clear((T[i].s+T[i+1].s)/2,T[i].s,T[i+1].s);if(s!=null){w=l;k=i;at=s;}}}if(k<0||(want?T.length-2>=want:w<=max))break;
      const A=T[k],B=T[k+1],M={s:at,y:high(at)};T.splice(k+1,0,M);const n=T.length;fit(A,M,0);fit(M,B,0);if(T.length>n)T.sort((p,q)=>p.s-q.s);}
    // where the rope still sags into a crossing, the towers either side go up
    for(let it=0;it<4;it++){let low=0;for(const c of X)if(c.y!=null)for(let s=Math.max(0,c.s-c.w);s<=Math.min(L,c.s+c.w);s++){const j=T.findIndex((t,j)=>j<T.length-1&&T[j+1].s>=s),A=T[j],B=T[j+1],v=c.y-rope(A,B,s);
      if(v>.01){low=Math.max(low,v);for(const t of[A,B])if(!t.end)t.y=Math.min(t.y+v+.05,this.ground(t.s)+26);}}if(!low)break;}
    return T.map(t=>this.tower(t.s,t.y,t.end));}
  // a rope tow: short posts with pulleys, the rope at hip height over the snow
  posts(every){const T=[],n=Math.max(1,Math.round(this.L/every));for(let i=0;i<=n;i++){const s=i/n*this.L;T.push(this.tower(s,this.ground(s)+this.K.term+3.2,i===0||i===n));}return T;}
  tower(s,top,end){const[x,z]=this.at(s),y0=this.ground(s);return{s,x,z,y0,top,h:top-y0,end:!!end};}
  // the rope along the line, every 2 m and at every tower exactly: its height and how far along it you have come
  sample(){const T=this.towers,U=[];for(let s=0;s<this.L;s+=2)U.push(s);for(const t of T)U.push(t.s);U.push(this.L);U.sort((a,b)=>a-b);const Q=U.filter((s,i)=>!i||s-U[i-1]>1e-6),N=Q.length-1;
    const S=this.S=new Float32Array(N+1),Y=this.Y=new Float32Array(N+1),C=this.C=new Float32Array(N+1);let k=0;
    for(let i=0;i<=N;i++){const s=Q[i];while(k<T.length-2&&T[k+1].s<s)k++;const A=T[k],B=T[k+1],t=cl((s-A.s)/(B.s-A.s||1),0,1);S[i]=s;Y[i]=this.tow?0:A.top+(B.top-A.top)*t-4*SAG*(B.s-A.s)*t*(1-t);if(i)C[i]=C[i-1]+Math.hypot(s-S[i-1],this.tow?this.ground(s)-this.ground(S[i-1]):Y[i]-Y[i-1]);}
    this.len=C[N];this.loop=2*this.len+Math.PI*this.K.gauge;}
  rope(s){if(this.tow){const[x,z]=this.at(s);return this.g.height(x,z)+this.K.term;}const S=this.S;s=cl(s,0,this.L);let i=0,j=S.length-1;while(j-i>1){const m=(i+j)>>1;if(S[m]<=s)i=m;else j=m;}return this.Y[i]+(this.Y[j]-this.Y[i])*((s-S[i])/((S[j]-S[i])||1));}
  // horizontal distance along the line for a distance along the rope
  along(c){const C=this.C;c=cl(c,0,this.len);let i=0,j=C.length-1;while(j-i>1){const m=(i+j)>>1;if(C[m]<=c)i=m;else j=m;}return this.S[i]+(this.S[j]-this.S[i])*((c-C[i])/((C[j]-C[i])||1));}
  // A point of the moving rope, a metres round the loop: up the up side, round the top wheel, down the other side, round the bottom wheel.
  // Gives where it is, which way it travels and how far along the line it is.
  spot(a){const g=this.K.gauge/2,len=this.len,arc=Math.PI*g,k=this.side,R=this.r,U=this.u;a=((a%this.loop)+this.loop)%this.loop;
    const on=(s,w)=>{const[x,z]=this.at(s);return{x:x+R[0]*g*k*w,y:this.rope(s),z:z+R[1]*g*k*w,f:[U[0]*w,0,U[1]*w],s,up:w>0};};
    if(a<len)return on(this.along(a),1);a-=len;
    const wheel=(s,t,w)=>{const[x,z]=this.at(s),c=Math.cos(t),q=Math.sin(t);return{x:x+(R[0]*k*c+U[0]*q*w)*g,y:this.rope(s),z:z+(R[1]*k*c+U[1]*q*w)*g,f:[(-R[0]*k*q+U[0]*c*w)*w,0,(-R[1]*k*q+U[1]*c*w)*w],s,up:false};};
    if(a<arc)return wheel(this.L,a/g,1);a-=arc;
    if(a<len)return on(this.along(len-a),-1);a-=len;
    return wheel(0,Math.PI-a/g,-1);}
  // where chair k is round the loop at time t
  pos(k,t){return k*this.space+this.v*t;}
  // the chair that comes to the loading spot next, and how long until it does
  next(t){let best=0,w=1e9;for(let k=0;k<this.count;k++){const d=((this.load-this.pos(k,t))%this.loop+this.loop)%this.loop;if(d<w){w=d;best=k;}}return{k:best,wait:w/this.v};}
  // A chair hangs from its grip and swings a little: across in the wind, and back and forth as it rolls over the sheaves of a tower.
  hanger(p,k,t,wind=0){const f=p.f,up=[0,1,0],r=cross(f,up);let tw=1e9;for(const T of this.towers)tw=Math.min(tw,Math.abs(T.s-p.s));
    const across=(.022+.010*wind)*Math.sin(t*1.13+k*2.17)+.012*wind*Math.sin(t*.37+k),dip=.035*Math.exp(-tw/6)*Math.sin(tw*.9);
    return norm([-r[0]*across-f[0]*dip,-1,-r[2]*across-f[2]*dip]);}
  // A seat of chair k at time t: the point under the rider's hips, the seat's right, up and forward, and where the hands rest. j: which seat,
  // from the left looking up the line; seat 0 is the player's
  seat(k,t,wind=0,j=0){const K=this.K,p=this.spot(this.pos(k,t)),h=this.hanger(p,k,t,wind),grip=[p.x,p.y,p.z],c=[grip[0]+h[0]*K.hang,grip[1]+h[1]*K.hang,grip[2]+h[2]*K.hang];
    const u=[-h[0],-h[1],-h[2]],f=norm([p.f[0]-u[0]*(p.f[0]*u[0]+p.f[2]*u[2]),-u[1]*(p.f[0]*u[0]+p.f[2]*u[2]),p.f[2]-u[2]*(p.f[0]*u[0]+p.f[2]*u[2])]),r=cross(f,u),o=K.places[j]??K.ride;
    const P=[c[0]+r[0]*o,c[1]+r[1]*o,c[2]+r[2]*o],at=(x,y,z)=>[P[0]+r[0]*x+u[0]*y+f[0]*z,P[1]+r[1]*x+u[1]*y+f[1]*z,P[2]+r[2]*x+u[2]*y+f[2]*z];
    // the hands: the left on the left thigh, the right on the right thigh, both where you see them looking down. A centre pole is there to hold, but riders of the time sat back
    return{p:P,r,u,f,c,grip,hands:[at(-.30,.30,.16),at(.12,.24,.30)],s:p.s,up:p.up};}
  // A chair's place for drawing, in the frame its shape is made in (liftshapes.js): the grip on the rope, then x to the left, y up the hanger, z forward
  chairAt(k,t,wind=0){const S=this.seat(k,t,wind);return{p:S.grip,x:cross(S.u,S.f),y:S.u,z:S.f};}
  // ---------- people. js/crowd.js moves them, and asks these where to: nothing here moves anyone. Times are on the lifts' own clock, G.lt
  // who sits in seat j of chair k: -1 if nobody, PLAYER, or a person's number. take() is true if it was free and is theirs now
  who(k,j){return j>=0&&j<this.seats?this.riders[k*this.seats+j]:-1;}
  take(k,j,id){const i=k*this.seats+j;if(j<0||j>=this.seats||this.riders[i]!==-1)return false;this.riders[i]=id;return true;}
  leave(k,j){if(j>=0&&j<this.seats)this.riders[k*this.seats+j]=-1;}
  // the next time from t that chair k is a metres round the loop: a = load, it reaches the loading line; a = unload, the place to get off.
  // Infinity while the lift stands still
  when(k,a,t){if(!(this.v>0))return Infinity;return t+((a-this.pos(k,t))%this.loop+this.loop)%this.loop/this.v;}
  // the next chair to reach the loading line with seat j free, and how long until it does
  nextFree(t,j=0){const k0=this.next(t).k;for(let n=0;n<this.count;n++){const k=((k0-n)%this.count+this.count)%this.count;if(this.who(k,j)===-1)return{k,wait:this.when(k,this.load,t)-t};}return null;}
  // where a person stands under seat j as the chair reaches a metres round the loop, facing the way it goes
  under(a,j){const p=this.spot(a),o=this.K.places[j]??0;return{x:p.x-p.f[2]*o,z:p.z+p.f[0]*o,yaw:Math.atan2(p.f[0],-p.f[2])};}
  // where seat j's rider stands on the loading line, for the chair to scoop them up
  place(j){return this.under(this.load,j);}
  // where seat j's rider stands up at the top, and which way they ski off the ramp: away from the wheel, to the up rope's side, the outer seat more
  off(j){const q=this.under(this.unload,j),n=this.seats,o=n>1?(this.side>0?j:n-1-j)/(n-1):1;q.yaw+=this.side*(.25+.35*o);return q;}
  // a metres up a rope tow, holding the rope
  onTow(a){const g=this.K.gauge/2*this.side;return{x:this.a[0]+this.u[0]*a+this.r[0]*g,z:this.a[1]+this.u[1]*a+this.r[1]*g,yaw:this.yaw};}
  // where the i-th person in line stands, {x, z, yaw}, or null past the line's room. The first in line stand on the loading line, one under
  // each seat of the chair that comes next. Then a row waits just beside the chairs' path, to step in once that chair has gone, and behind it
  // the corral: rows going back beside the station, then forward again further out, and so on, clear of huts, buildings and other lifts.
  // At a rope tow, single file beside the rope.
  // where people stand in line, built again once the snow lies differently (Ground.depth counts in laid)
  line(i){return this.queue()[i]??null;}
  // the rope fences either side of the corral's first lane, for drawing: one list of [x, z] for each side, a stake every 3 m
  fences(){if(this.tow)return[];const K=this.K,W=Math.max(1,this.seats),k=this.side,a=this.along(this.load),lc=K.gauge/2+4.55,s0=a-1.2,s1=a-2.2-(QR-1)*QROW-1.2;
    return[lc-.5,lc+(W-1)*QGAP+.5].map(l=>{const P=[];for(let s=s0;s>=s1-1e-6;s-=3)P.push([this.a[0]+this.u[0]*s+this.r[0]*l*k,this.a[1]+this.u[1]*s+this.r[1]*l*k]);return P;});}
  get room(){return this.queue().length;}
  queue(){if(this._q&&this._qv===this.g.laid)return this._q;const K=this.K,g=this.g,W=Math.max(1,this.seats),k=this.side,gap=QGAP,row=QROW,R=QR,Q=[],H=g.H-60;
    const a=this.tow?2:this.along(this.load),at=(s,l,back,mine)=>{const x=this.a[0]+this.u[0]*s+this.r[0]*l*k,z=this.a[1]+this.u[1]*s+this.r[1]*l*k;
      if(Math.abs(x)>H||Math.abs(z)>H)return;let hit=false;g.hard(x,z,.75,()=>hit=true);if(hit)return;
      const e=1,dx=(g.height(x+e,z)-g.height(x-e,z))/2,dz=(g.height(x,z+e)-g.height(x,z-e))/2;if(Math.hypot(dx,dz)>.32)return;
      for(const o of this.all||[this]){if(o===this&&mine)continue;const qx=x-o.a[0],qz=z-o.a[1],s1=qx*o.u[0]+qz*o.u[1],w=o.tow?o.K.gauge/2+.9:reach(o.K)+.4;
        if(s1>-w&&s1<o.L+w&&Math.abs(qx*o.r[0]+qz*o.r[1])<w)return;}
      Q.push({x,z,yaw:this.yaw+(back?Math.PI:0)});};
    if(this.tow)Q.push(this.onTow(a));else for(let j=0;j<W;j++)Q.push(this.place(j));
    // the row waiting beside the chairs' path; at a rope tow, beside the rope
    const l0=this.tow?K.gauge/2+.9:K.gauge/2+K.seat/2+.8;for(let c=0;c<W;c++)at(a-.4,l0+c*gap,false,true);
    // the corral, beyond the operator's hut. At a rope tow, on both sides of the track, as the snow allows
    const lc=this.tow?K.gauge/2+2.2:K.gauge/2+4.55,band=W*gap+1.1,sides=this.tow?[1,-1]:[1];
    for(let b=0;b<8;b++)for(const sg of sides)for(let n=0;n<R;n++){const r=b%2?R-1-n:n;for(let c=0;c<W;c++)at(a-2.2-r*row,sg*(lc+b*band+c*gap),b%2===1,false);}
    return this._qv=g.laid,this._q=Q;}
  // the rope all the way round, as points every step metres. A rope tow's rope lies over the snow, so ask again when the snow changes
  loopPoints(step=2){const out=[];if(this.tow){for(let s=0;s<=this.L+1e-6;s+=step){const[x,z]=this.at(s),g=this.K.gauge/2*this.side;out.push(x+this.r[0]*g,this.rope(s),z+this.r[1]*g);}
      for(let s=this.L;s>=-1e-6;s-=step){const[x,z]=this.at(s),g=-this.K.gauge/2*this.side,i=Math.min(this.towers.length-1,Math.round(s/this.L*(this.towers.length-1))),T=this.towers[i];out.push(x+this.r[0]*g,T.top-.32,z+this.r[1]*g);}return new Float32Array(out);}
    for(let a=0;a<this.loop;a+=step){const p=this.spot(a);out.push(p.x,p.y,p.z);}return new Float32Array(out);}
}
// The lifts of an era, made together because some lines cross. Where two do, the one built later passes over the other, unless the era
// says otherwise with over: [ids]. There its rope keeps high enough that its chairs, riders and all, clear the lower rope and its grips by GAP,
// with towers either side, and neither lift has a tower where the other's chairs pass. Rope tows run on the snow and are left out.
export const GAP=3,RIDER=1.3; // RIDER: from the seat down to the skis of someone sitting on it
export function liftsOf(D,g){const C=D.map(()=>[]),X=[];
  const dir=d=>{const p=d.line[0],q=d.line.at(-1),l=Math.hypot(q[0]-p[0],q[1]-p[1]);return[(q[0]-p[0])/l,(q[1]-p[1])/l];};
  for(let i=0;i<D.length;i++)for(let j=i+1;j<D.length;j++){const a=D[i],b=D[j];if(a.kind==='tow'||b.kind==='tow')continue;const m=meet(a.line[0],a.line.at(-1),b.line[0],b.line.at(-1));if(!m)continue;
    const up=(a.over||[]).includes(b.id)?i:(b.over||[]).includes(a.id)?j:(a.built||0)>(b.built||0)?i:j,ua=dir(a),ub=dir(b),sn=Math.max(.2,Math.abs(ua[0]*ub[1]-ua[1]*ub[0])),cs=Math.abs(ua[0]*ub[0]+ua[1]*ub[1]),ha=reach(kindOf(a)),hb=reach(kindOf(b));
    // along each line: no tower within keep of the crossing, and the two lifts' chairs pass over the same snow within w of it
    C[i].push({s:Math.hypot(m[0]-a.line[0][0],m[1]-a.line[0][1]),keep:(hb+1)/sn,w:(hb+ha*cs)/sn+2,y:null,other:b.id,over:up===i});
    C[j].push({s:Math.hypot(m[0]-b.line[0][0],m[1]-b.line[0][1]),keep:(ha+1)/sn,w:(ha+hb*cs)/sn+2,y:null,other:a.id,over:up===j});X.push([up,up===i?j:i]);}
  const L=D.map((d,i)=>new Lift(d,g,C[i]));
  for(let n=0;n<2;n++)for(const[up,lo]of X){const cu=C[up].find(c=>c.other===D[lo].id),cl=C[lo].find(c=>c.other===D[up].id);let y=-1e9;for(let s=cl.s-cl.w;s<=cl.s+cl.w;s++)y=Math.max(y,L[lo].rope(s));
    const want=y+.5+GAP+L[up].K.hang+RIDER;if(cu.y===want)continue;cu.y=want;L[up]=new Lift(D[up],g,C[up]);}
  for(const l of L)l.all=L; // each knows the others, to keep its line out of their way
  return L;}
// where two lines cross, away from both ends
function meet(p,q,r,s){const d1=[q[0]-p[0],q[1]-p[1]],d2=[s[0]-r[0],s[1]-r[1]],den=d1[0]*d2[1]-d1[1]*d2[0];if(Math.abs(den)<1e-9)return null;
  const t=((r[0]-p[0])*d2[1]-(r[1]-p[1])*d2[0])/den,u=((r[0]-p[0])*d1[1]-(r[1]-p[1])*d1[0])/den,l1=Math.hypot(d1[0],d1[1]),l2=Math.hypot(d2[0],d2[1]);
  return t*l1>15&&(1-t)*l1>15&&u*l2>15&&(1-u)*l2>15?[p[0]+d1[0]*t,p[1]+d1[1]*t]:null;}
// The lift whose loading spot is close, if any, for the hint and the key that gets you on. Where two lifts share a base, the one you face wins.
export function nearLift(lifts,x,z,R=14,yaw){let best=null;for(const l of lifts||[]){const p=l.tow?{x:l.a[0]+l.u[0]*2,z:l.a[1]+l.u[1]*2}:l.spot(l.load),d=Math.hypot(p.x-x,p.z-z);if(d>=R)continue;const w=d+(yaw===undefined?0:9*(1-Math.cos(yaw-l.yaw)));if(!best||w<best.w)best={lift:l,d,w,x:p.x,z:p.z};}return best;}
