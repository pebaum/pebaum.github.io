// People on foot at the base (docs/people.md): on the lodges' decks, at the ski racks in front of them, by the doors, walking in from the
// lots with skis on a shoulder, and between the lodges and the lifts. js/crowd.js makes this with the place and a seed, gives it its share
// of the menu's numbers, moves it on with the lifts' clock and asks it to write its people after the skiers, into the same array.
// Nothing here draws. People keep out of each other's way and the player's, and never walk into a wall, a car, a tree, a rack, a deck's
// posts or the snow slid off a roof. Nobody appears or vanishes in sight: a walker goes in and comes out only through a door, and away to
// a car only when the eye is far. Where things are comes from the era's own data (doors, decks, racks, lots, lifts), so another mountain
// needs nothing new here. Everything follows the clock it is given and a seed of its own, never the wall clock, so a test repeats exactly.
const REC=12,POSE={stand:0,walk:5,fallen:6,up:7};   // as in docs/people.md and js/crowd.js (which imports this file, so not taken from there)
const SEEN=450,EXACT=400;                          // nobody comes or goes nearer the eye than SEEN; nearer than EXACT the feet follow the snow every frame
// The walking grid has cells of C metres. A cell is open when every point in it keeps WALL metres from anything built, TRUNK from a tree and
// KEEP from a rack, a deck's post or a bank of snow, on snow no steeper than a path: a way through open cells touches nothing
const C=2.5,HALF=C*Math.SQRT1_2,WALL=.5,TRUNK=.6,KEEP=.3,SLOPE=Math.tan(28*Math.PI/180);
const WORK=1000;                                   // steps of working out new ways in a frame, at most, so no frame waits for one
const GAP=.55,SQUEEZE=.42,YOU=1.1;                 // nobody steps nearer anyone than GAP (SQUEEZE when stuck a while), or nearer the player than YOU
const IN=0,STAND=1,WALK=2,AWAY=3,DOWN=4,UP=5;      // what a walker is doing
const TAU=2*Math.PI,cl=(v,a,b)=>v<a?a:v>b?b:v,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),yawOf=(dx,dz)=>Math.atan2(dx,-dz);
function prng(s){s=(s>>>0)||1;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// how far a point lies outside a post {x,z,r} or a turned box {x,z,hw,hd,a}, negative inside, the way js/ground.js measures its solids
function dist(o,x,z){const dx=x-o.x,dz=z-o.z;if(o.k==='post')return Math.hypot(dx,dz)-o.r;const c=Math.cos(o.a),s=Math.sin(o.a),qx=Math.abs(dx*c+dz*s)-o.hw,qz=Math.abs(dz*c-dx*s)-o.hd;
  return qx>0||qz>0?Math.hypot(Math.max(qx,0),Math.max(qz,0)):Math.max(qx,qz);}

export class Walkers{
  constructor(place,seed=1980){this.P=place;this.g=place.ground;this.seed=(seed>>>0)||1;this.r=prng(this.seed^0x5bd1e995);this.t=0;this.f=0;this.N=0;this.slot=[];this.nb=[];this.hash=new Map();
    this.routes=new Map();this.queue=[];this.asked=new Set();this.job=null;this.extra=[];this.mid=[0,0];this.me=[0,0];
    const raw=this.find();this.grid(raw);this.settle(raw);this.alloc(0);}
  // ---------- the places people go, from the era's data. Each has a point where people stand (fx, fz) and a point on the walking grid (x, z)
  find(){const P=this.P,E=P.era,g=this.g,S=[],X=this.extra,DEG=Math.PI/180;if(!E)return S;
    for(const b of E.buildings||[]){const L=b.look||{},hw=b.size[0]/2,hd=b.size[1]/2,a=(b.dir||0)*DEG,ca=Math.cos(a),sa=Math.sin(a),pub=b.kind==='lodge'||b.kind==='shop',joined=new Set(L.joined||[]);
      // the sides as js/buildings.js draws them: front toward +z and left toward +x in the building's own frame, which dir turns
      const SD={front:{c:[0,hd],n:[0,1],t:[1,0],L:2*hw},back:{c:[0,-hd],n:[0,-1],t:[-1,0],L:2*hw},left:{c:[hw,0],n:[1,0],t:[0,-1],L:2*hd},right:{c:[-hw,0],n:[-1,0],t:[0,1],L:2*hd}};
      const at=(s,along,out)=>{const lx=s.c[0]+s.t[0]*along+s.n[0]*out,lz=s.c[1]+s.t[1]*along+s.n[1]*out;return[b.at[0]+lx*ca-lz*sa,b.at[1]+lx*sa+lz*ca];},
        normal=s=>[s.n[0]*ca-s.n[1]*sa,s.n[0]*sa+s.n[1]*ca],
        box=(s,along,out,ha,ho)=>{const[x,z]=at(s,along,out),v=s.t[0]===0;X.push({k:'box',x,z,hw:v?ho:ha,hd:v?ha:ho,a,R:Math.hypot(ha,ho)});};
      // a door: its threshold, where people come out and go in, and the way straight out from it
      for(const d of L.doors||[]){const s=SD[d.side];if(!s)continue;const[tx,tz]=at(s,d.at||0,.6),[nx,nz]=normal(s);S.push({kind:'door',b:b.id,fx:tx+nx*2,fz:tz+nz*2,tx,tz,nx,nz,yaw:yawOf(nx,nz),w:pub?3:b.kind==='hut'?1:.35,r:2});}
      // a deck on posts: people stand on its boards, and nobody walks into its posts
      if(L.deck){const D=L.deck,s=SD[D.side||'front'],from=D.from??-s.L/2,to=D.to??s.L/2,out=D.out??2.4,len=to-from,y=g.bareAt(b.at[0],b.at[1])+(D.y??3)+.14,[nx,nz]=normal(s);
        for(let q=from+.2;q<=to-.1;q+=Math.max(1.6,len/Math.max(1,Math.round(len/2.4)))){const[x,z]=at(s,q,out-.15);X.push({k:'post',x,z,r:.22,R:.22});}
        for(let q=from+.7;q<=to-.7;q+=1.3){const[x,z]=at(s,q,out*.55);S.push({kind:'deck',b:b.id,x,z,fx:x,fz:z,y,yaw:yawOf(nx,nz)});}}
      // the ski racks: people stand on either side of them, facing them
      for(const k of L.racks||[]){const s=SD[k.side||'front'],from=k.from??-s.L/2+1,to=k.to??s.L/2-1,out=k.out??3,[nx,nz]=normal(s);box(s,(from+to)/2,out,(to-from)/2+.2,.85);
        for(const side of[-1,1])for(let q=from+.6;q<=to-.4;q+=2.2){const[x,z]=at(s,q,out+side*1.5);S.push({kind:'rack',b:b.id,fx:x,fz:z,yaw:yawOf(-side*nx,-side*nz),w:1,r:.8});}}
      if(L.porch){const q=L.porch,s=SD[q.side||'front'],out=q.out||1.8;box(s,0,out/2,(q.w||3)/2+.1,out/2+.1);}
      // the snow slid off the roof along each eave, open where a door is, as js/buildings.js heaps it
      if(L.banks!==false){const gd=L.ridge?L.ridge==='width':b.size[0]>b.size[1];for(const side of gd?['front','back']:['left','right']){if(joined.has(side))continue;const s=SD[side],ds=(L.doors||[]).filter(d=>d.side===side).map(d=>d.at||0);
          const cut=[-s.L/2-.3,...ds.flatMap(q=>[q-1.1,q+1.1]),s.L/2+.3].sort((p,q)=>p-q);for(let k=0;k<cut.length;k+=2){const p=Math.max(-s.L/2-.3,cut[k]),q=Math.min(s.L/2+.3,cut[k+1]);if(q-p>=1)box(s,(p+q)/2,1.2,(q-p)/2,1.2);}}}}
    const doors=S.filter(s=>s.kind==='door'&&s.w>=1),mid=this.mid=doors.length?[doors.reduce((q,s)=>q+s.fx,0)/doors.length,doors.reduce((q,s)=>q+s.fz,0)/doors.length]:[0,0];
    // beside each lift's line, back from where people get on
    for(const l of P.lifts||[]){const p=l.tow?{x:l.a[0]+l.u[0]*2,z:l.a[1]+l.u[1]*2}:l.spot(l.load),k=-(l.side||1);S.push({kind:'lift',lift:l.id,fx:p.x-l.u[0]*9+l.r[0]*9*k,fz:p.z-l.u[1]*9+l.r[1]*9*k,yaw:yawOf(l.u[0],l.u[1]),w:2,r:3});}
    // the edges of each lot nearest the lodges
    for(const lot of E.lots||[]){const Q=lot.poly,c=[];for(let k=0;k<Q.length;k++){const a=Q[k],b=Q[(k+1)%Q.length];for(let t=.1;t<.95;t+=.2){const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;c.push([Math.hypot(x-mid[0],z-mid[1]),x,z]);}}
      c.sort((p,q)=>p[0]-q[0]);for(const[,x,z]of c.slice(0,8))S.push({kind:'lot',lot:lot.id,fx:x,fz:z,yaw:yawOf(mid[0]-x,mid[1]-z),w:1,r:3});}
    return S.filter(s=>Math.hypot(s.fx-mid[0],s.fz-mid[1])<900);}
  // ---------- where one can walk: a grid over the base, each cell worked out the first time it is asked about
  grid(S){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const s of S){x0=Math.min(x0,s.fx);x1=Math.max(x1,s.fx);z0=Math.min(z0,s.fz);z1=Math.max(z1,s.fz);}if(!S.length)x0=z0=x1=z1=0;
    const m=60;this.x0=x0-m;this.z0=z0-m;this.nx=Math.max(1,Math.ceil((x1-x0+2*m)/C));this.nz=Math.max(1,Math.ceil((z1-z0+2*m)/C));const N=this.nx*this.nz;
    this.ok=new Uint8Array(N);this.gc=new Float32Array(N);this.par=new Int32Array(N);this.stamp=new Uint32Array(N);this.shut=new Uint32Array(N);this.run=0;}
  cell(x,z){const i=Math.floor((x-this.x0)/C),j=Math.floor((z-this.z0)/C);return i<0||j<0||i>=this.nx||j>=this.nz?-1:j*this.nx+i;}
  centre(k){return[this.x0+((k%this.nx)+.5)*C,this.z0+(((k/this.nx)|0)+.5)*C];}
  open(k){if(k<0)return false;let v=this.ok[k];if(!v){const[x,z]=this.centre(k);v=this.ok[k]=this.test(x,z,HALF)?1:2;}return v===1;}
  at(x,z){return this.open(this.cell(x,z));}
  // is a point, and everything within e of it, clear to walk on
  test(x,z,e){const g=this.g;if(Math.abs(x)>g.H-130||Math.abs(z)>g.H-130)return false;let ok=true;g.near(x,z,TRUNK+e,(k,d,dx,dz,h)=>{if(h>1.2)ok=false;});if(!ok)return false;
    const y=g.height(x,z);g.hard(x,z,WALL+e,(d,nx,nz,top)=>{if(top>y+.35)ok=false;});if(!ok)return false;
    for(const o of this.extra){const m=o.R+KEEP+e;if(Math.abs(o.x-x)>m||Math.abs(o.z-z)>m)continue;if(dist(o,x,z)<KEEP+e)return false;}
    const s=Math.max(e,.6),sx=g.height(x+s,z)-g.height(x-s,z),sz=g.height(x,z+s)-g.height(x,z-s);return Math.hypot(sx,sz)/(2*s)<SLOPE;}
  // room to stand: anywhere in an open cell, or a point clear by itself
  room(x,z){return this.at(x,z)||this.test(x,z,0);}
  // a straight walk on open cells only: every cell the line passes through
  clear(a,b){const nx=this.nx,nz=this.nz,fx=(a[0]-this.x0)/C,fz=(a[1]-this.z0)/C,gx=(b[0]-this.x0)/C,gz=(b[1]-this.z0)/C;let i=Math.floor(fx),j=Math.floor(fz);const I=Math.floor(gx),J=Math.floor(gz),
      dx=gx-fx,dz=gz-fz,si=dx>0?1:-1,sj=dz>0?1:-1,ddx=dx?Math.abs(1/dx):Infinity,ddz=dz?Math.abs(1/dz):Infinity;let tx=dx?(si>0?i+1-fx:fx-i)*ddx:Infinity,tz=dz?(sj>0?j+1-fz:fz-j)*ddz:Infinity;
    for(let n=Math.abs(I-i)+Math.abs(J-j);;n--){if(i<0||j<0||i>=nx||j>=nz||!this.open(j*nx+i))return false;if(n<=0)return true;
      if(i===I){j+=sj;tz+=ddz;}else if(j===J){i+=si;tx+=ddx;}else if(tx<tz){i+=si;tx+=ddx;}else{j+=sj;tz+=ddz;}}}
  // a straight walk anywhere, point by point: for the last steps to a door, a rack or a place to stand
  line(a,b){const d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(d/.25));for(let k=0;k<=n;k++){const t=k/n;if(!this.room(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))return false;}return true;}
  // every place gets its point on the grid; the places that cannot be walked to from the main door are left out. Decks stay as they are
  settle(raw){const out=[],lots={};
    for(const s of raw){if(s.kind==='deck'||s.kind==='door'){out.push(s);continue;}
      if(s.kind==='lot'&&(lots[s.lot]||0)>=2)continue;const f=this.nudge(s.fx,s.fz,s.kind==='rack'?1.2:5);if(!f)continue;s.fx=f[0];s.fz=f[1];let q=this.at(s.fx,s.fz)?[s.fx,s.fz]:null;
      if(!q){const k0=this.cell(s.fx,s.fz),c=[];if(k0<0)continue;for(let dj=-4;dj<=4;dj++)for(let di=-4;di<=4;di++){const i=(k0%this.nx)+di,j=((k0/this.nx)|0)+dj;if(i<0||j<0||i>=this.nx||j>=this.nz)continue;c.push([di*di+dj*dj,j*this.nx+i]);}
        c.sort((p,q)=>p[0]-q[0]);for(const[,k]of c){if(!this.open(k))continue;const m=this.centre(k);if(this.line(m,[s.fx,s.fz])){q=m;break;}}}
      if(!q)continue;s.x=q[0];s.z=q[1];if(s.kind==='lot')lots[s.lot]=(lots[s.lot]||0)+1;out.push(s);}
    // the parts of the grid one can walk about in: the part with the most places in it is the base, and places elsewhere are left out.
    // Working it all out now means nothing needs working out while skiing
    const lab=this.lab=new Int32Array(this.nx*this.nz),score=[0];let L=0;this.Q=new Int32Array(this.nx*this.nz);
    for(const s of out){if(s.kind==='deck'||s.kind==='door')continue;const k=this.cell(s.x,s.z);if(!lab[k]){score[++L]=0;this.flood(k,L);}score[lab[k]]+=s.w||1;}
    let main=0;for(let l=1;l<=L;l++)if(!main||score[l]>score[main])main=l;this.main=main;this.Q=null;
    // each door's way out to the base, around a rack or a deck's posts if they stand in front of it
    for(const s of out)if(s.kind==='door'){const a=main?this.approach(s):null;if(!a)continue;s.app=a;s.alen=this.len(a);[s.x,s.z]=a[a.length-1];s.fx=s.x;s.fz=s.z;}
    this.spots=out.filter(s=>s.kind==='deck'||(s.kind==='door'?!!s.app:lab[this.cell(s.x,s.z)]===main));this.spots.forEach((s,i)=>s.i=i);
    this.ground=this.spots.filter(s=>s.kind!=='deck');this.decks=this.spots.filter(s=>s.kind==='deck');this.kinds={};for(const s of this.ground)(this.kinds[s.kind]??=[]).push(s);}
  flood(k0,L){const nx=this.nx,nz=this.nz,lab=this.lab,Q=this.Q;let h=0,t=0;lab[k0]=L;Q[t++]=k0;
    while(h<t){const k=Q[h++],i=k%nx,j=(k/nx)|0;for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){if(!di&&!dj)continue;const a=i+di,b=j+dj;if(a<0||b<0||a>=nx||b>=nz)continue;const q=b*nx+a;if(lab[q]||!this.open(q))continue;
        if(di&&dj&&(!this.open(j*nx+a)||!this.open(b*nx+i)))continue;lab[q]=L;Q[t++]=q;}}}
  // the nearest point to x, z within R metres with room to stand, or null
  nudge(x,z,R){if(this.room(x,z))return[x,z];for(let d=.4;d<=R;d+=.4){const n=Math.max(8,Math.round(d*8));for(let k=0;k<n;k++){const a=k/n*TAU,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;if(this.room(px,pz))return[px,pz];}}return null;}
  // from a door's threshold to the base's part of the grid: a search half a metre at a time around the door, then pulled straight
  approach(s){if(!this.test(s.tx,s.tz,0))return null;const h=.5,n=41,o=20,from=new Int16Array(n*n).fill(-1),Q=new Int16Array(n*n),P=k=>[s.tx+((k%n)-o)*h,s.tz+(((k/n)|0)-o)*h],k0=o*n+o;
    let a=0,t=0,end=-1;from[k0]=k0;Q[t++]=k0;
    while(a<t){const k=Q[a++],[x,z]=P(k),c=this.cell(x,z);if(k!==k0&&c>=0&&this.open(c)&&this.lab[c]===this.main){end=k;break;}const i=k%n,j=(k/n)|0;
      for(const[di,dj]of[[1,0],[-1,0],[0,1],[0,-1]]){const u=i+di,v=j+dj;if(u<0||v<0||u>=n||v>=n)continue;const q=v*n+u;if(from[q]!==-1)continue;const[px,pz]=P(q);if(!this.room(px,pz)){from[q]=-2;continue;}from[q]=k;Q[t++]=q;}}
    if(end<0)return null;const c=[];for(let k=end;k!==k0;k=from[k])c.push(P(k));c.push([s.tx,s.tz]);c.reverse();
    const A=[c[0]];let i=0;while(i<c.length-1){let j=i+1;while(j+1<c.length&&this.line(c[i],c[j+1]))j++;A.push(c[j]);i=j;}return A;}
  len(p){let L=0;for(let k=1;k<p.length;k++)L+=Math.hypot(p[k][0]-p[k-1][0],p[k][1]-p[k-1][1]);return L;}
  // ---------- ways from place to place: A* over the open cells, pulled straight where the cells allow, a share of the work each frame.
  // route(a, b) gives the way once it is known, null when there is none, and undefined while it is still being worked out
  route(a,b){const key=a.i*4096+b.i,p=this.routes.get(key);if(p!==undefined)return p;if(!this.asked.has(key)){this.asked.add(key);this.queue.push([key,a,b]);}return undefined;}
  plan(){let left=WORK;while(left>0){let J=this.job;if(!J){const q=this.queue.shift();if(!q)return;J=this.job=this.begin([q[1].x,q[1].z],[q[2].x,q[2].z]);J.q=q;}
      left-=this.go(J,left)+1;if(J.done){this.routes.set(J.q[0],J.p);this.asked.delete(J.q[0]);this.job=null;}}}
  // the whole way at once, for a test or a skier who comes in on foot
  astar(A,B){if(this.job){this.queue.unshift(this.job.q);this.job=null;}const J=this.begin(A,B);this.go(J,Infinity);return J.p;}
  begin(A,B){const s=this.cell(A[0],A[1]),e=this.cell(B[0],B[1]);if(s<0||e<0||!this.open(s)||!this.open(e))return{done:true,p:null};if(s===e)return{done:true,p:[A,B]};
    const J={A,B,s,e,run:++this.run,F:[],K:[],n:0,done:false,p:null};this.stamp[s]=J.run;this.gc[s]=0;this.par[s]=-1;this.push(J,s,this.h(s,e));return J;}
  h(k,e){const nx=this.nx,di=Math.abs(k%nx-e%nx),dj=Math.abs(((k/nx)|0)-((e/nx)|0));return(Math.max(di,dj)+.4142*Math.min(di,dj))*C;}
  push(J,k,f){const F=J.F,K=J.K;let i=F.length;F.push(f);K.push(k);while(i){const p=(i-1)>>1;if(F[p]<=f)break;F[i]=F[p];K[i]=K[p];i=p;}F[i]=f;K[i]=k;}
  pop(J){const F=J.F,K=J.K,top=K[0],f=F.pop(),k=K.pop(),n=F.length;if(n){let i=0;for(;;){const l=2*i+1;if(l>=n)break;const c=l+1<n&&F[l+1]<F[l]?l+1:l;if(F[c]>=f)break;F[i]=F[c];K[i]=K[c];i=c;}F[i]=f;K[i]=k;}return top;}
  go(J,n){if(J.done)return 0;const nx=this.nx,nz=this.nz,gc=this.gc,par=this.par,st=this.stamp,sh=this.shut,run=J.run,e=J.e;let used=0;
    while(used<n){if(!J.F.length||J.n>60000){J.done=true;J.p=null;return used;}const k=this.pop(J);if(sh[k]===run)continue;sh[k]=run;used++;J.n++;
      if(k===e){J.done=true;J.p=this.pull(J);return used;}const i=k%nx,j=(k/nx)|0;
      for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){if(!di&&!dj)continue;const a=i+di,b=j+dj;if(a<0||b<0||a>=nx||b>=nz)continue;const q=b*nx+a;if(sh[q]===run||!this.open(q))continue;
        if(di&&dj&&(!this.open(j*nx+a)||!this.open(b*nx+i)))continue;const c=gc[k]+(di&&dj?1.4142:1)*C;if(st[q]!==run||c<gc[q]){st[q]=run;gc[q]=c;par[q]=k;this.push(J,q,c+this.h(q,e));}}}
    return used;}
  pull(J){const c=[];for(let k=J.e;k>=0;k=this.par[k])c.push(k===J.e?J.B:k===J.s?J.A:this.centre(k));c.reverse();
    const P=[c[0]];let a=0;while(a<c.length-1){let b=a+1;while(b+1<c.length&&this.clear(c[a],c[b+1]))b++;P.push(c[b]);a=b;}return P;}
  // ---------- the walkers
  alloc(n){this.cap=n;const F=()=>new Float32Array(n),I=()=>new Int32Array(n),U=()=>new Uint8Array(n);
    Object.assign(this,{x:F(),y:F(),z:F(),yaw:F(),ty:F(),v:F(),sp:F(),tm:F(),ph:F(),wait:F(),ht:F(),st:U(),prev:U(),deck:U(),inner:U(),last:U(),ask:U(),where:I(),to:I(),home:I(),k:I(),look:new Uint32Array(n)});
    this.path=new Array(n).fill(null);this.N=0;}
  // how many are at the base: crowd.set(how) passes the walkers' share of the menu's number. At first some stand on the decks, some by the
  // racks, doors, lots and lifts, and the rest are indoors and come out over the first minutes
  set(n){n=Math.max(0,n|0);this.r=prng(this.seed^0x5bd1e995);this.alloc(n);if(!n||!this.ground.length)return;
    const r=this.r,G=this.ground,doors=this.kinds.door||G,decks=this.decks.slice(),pick=L=>{let w=0;for(const s of L)w+=s.w||1;let q=r()*w;for(const s of L){q-=s.w||1;if(q<=0)return s;}return L[L.length-1];};
    for(let i=0;i<n;i++){this.N=i;this.look[i]=r()*65536|0;const child=r()<.12;this.ht[i]=child?1.1+r()*.35:r()<.5?1.68+r()*.27:1.55+r()*.22;this.sp[i]=(child?.95:1.1)+r()*.35;this.ph[i]=r();
      const home=pick(doors),u=r();this.home[i]=home.i;
      if(u<.15&&decks.length){const d=decks.splice((r()*decks.length)|0,1)[0];this.deck[i]=1;this.stand(i,d,1e9,d.x,d.z);this.y[i]=d.y;this.ty[i]=wrap(d.yaw+(r()-.5)*.8);}
      else if(u<.75){const s=pick(G),q=this.free(i,s);if(q)this.stand(i,s,r()*60,q[0],q[1]);else{this.st[i]=IN;this.where[i]=home.i;this.tm[i]=r()*90;}}
      else{this.st[i]=IN;this.where[i]=home.i;this.tm[i]=r()*120;}
      this.yaw[i]=this.ty[i];}
    this.N=n;}
  // where someone goes next from a place, nearer places more often: from a door to the lifts or the racks, from the lifts back in, from a lot to the lodge
  next(a){const r=this.r,K=this.kinds,u=r(),kind=a.kind==='lot'?(u<.7?'rack':'door'):a.kind==='lift'?(u<.55?'door':u<.8?'rack':'lift'):a.kind==='rack'?(u<.55?'lift':u<.85?'door':'lot'):(u<.6?'lift':u<.85?'rack':'lot');
    const L=K[kind]&&K[kind].length?K[kind]:K.door||[],wt=s=>s===a?0:(s.w||1)/(1+((s.x-a.x)**2+(s.z-a.z)**2)/22500);let w=0;for(const s of L)w+=wt(s);if(!w)return null;let q=r()*w;
    for(const s of L){q-=wt(s);if(q<=0&&s!==a)return s;}return L.find(s=>s!==a)||null;}
  walk(i,from,to,p,inner=0){this.st[i]=WALK;this.where[i]=from;this.to[i]=to;this.path[i]=p;this.k[i]=1;this.last[i]=0;this.inner[i]=inner;this.wait[i]=0;this.ask[i]=0;}
  stand(i,s,t,x,z){this.st[i]=STAND;if(s)this.where[i]=s.i;this.x[i]=x;this.z[i]=z;this.y[i]=this.g.height(x,z);this.ty[i]=s?wrap(s.yaw+(this.r()-.5)*1.2):this.yaw[i];this.tm[i]=t;this.path[i]=null;this.v[i]=0;this.wait[i]=0;}
  // a place to stand near s, with room, clear of everyone, and in a straight line from where one comes; null when there is none
  free(i,s,from=[s.x,s.z]){const r=this.r,R=s.r||1.5;for(let k=0;k<16;k++){const a=k*2.4+r()*.6,d=k?R*Math.sqrt(k/16):0,px=s.fx+Math.cos(a)*d,pz=s.fz+Math.sin(a)*d;
      if(this.room(px,pz)&&!this.crowded(i,px,pz,.95)&&this.line(from,[px,pz]))return[px,pz];}return null;}
  crowded(i,px,pz,R){for(let j=0;j<this.N;j++){if(j===i)continue;const st=this.st[j];if(st===IN||st===AWAY||this.deck[j])continue;const dx=this.x[j]-px,dz=this.z[j]-pz;if(dx*dx+dz*dz<R*R)return true;}return false;}
  // who is where, in squares of 2 m, made again each frame
  add(i){const key=Math.floor(this.x[i]/2)*65536+Math.floor(this.z[i]/2);let B=this.hash.get(key);if(!B)this.hash.set(key,B={f:-1,L:[]});if(B.f!==this.f){B.f=this.f;B.L.length=0;}B.L.push(i);}
  around(x,z){const nb=this.nb,a0=Math.floor(x/2),b0=Math.floor(z/2);nb.length=0;for(let a=a0-1;a<=a0+1;a++)for(let b=b0-1;b<=b0+1;b++){const B=this.hash.get(a*65536+b);if(B&&B.f===this.f)for(const j of B.L)nb.push(j);}return nb;}
  anyNear(i,x,z,R){for(const j of this.around(x,z))if(j!==i&&Math.hypot(this.x[j]-x,this.z[j]-z)<R)return true;return false;}
  // someone on the way in through door d
  coming(i,d){for(let j=0;j<this.N;j++)if(j!==i&&this.st[j]===WALK&&this.inner[j]===1&&this.to[j]===d.i&&Math.hypot(this.x[j]-d.tx,this.z[j]-d.tz)<d.alen+3)return true;return false;}
  // ---------- every frame: dt seconds of the lifts' clock; eye, where the picture is seen from; you, the player's feet
  tick(dt,t,eye=[0,0,0],you=null){this.t=t;if(!this.N||!(dt>0))return;dt=Math.min(dt,.1);this.f++;this.plan();const r=this.r,G=this.spots,ex=eye[0],ez=eye[2];
    for(let i=0;i<this.N;i++){const st=this.st[i];if(st!==IN&&st!==AWAY&&!this.deck[i])this.add(i);}
    for(let i=0;i<this.N;i++){const st=this.st[i];
      // indoors: out through the threshold of the door, when nobody stands in it or is on the way in
      if(st===IN){if((this.tm[i]-=dt)>0)continue;const d=G[this.where[i]];if(!d||d.kind!=='door'){this.where[i]=this.home[i];this.tm[i]=1;continue;}
        if(this.anyNear(i,d.tx,d.tz,1.4)||d.app.some(q=>this.anyNear(i,q[0],q[1],1.2)||(you&&Math.hypot(you[0]-q[0],you[2]-q[1])<YOU+1.5))||this.coming(i,d)){this.tm[i]=1+r();continue;}
        let b;if(this.ask[i]){b=G[this.to[i]];this.ask[i]=0;}else b=this.next(d);const p=b?this.route(d,b):null;if(p===undefined){this.to[i]=b.i;this.ask[i]=1;this.tm[i]=.25;continue;}
        this.x[i]=d.tx;this.z[i]=d.tz;this.y[i]=this.g.height(d.tx,d.tz);this.yaw[i]=this.ty[i]=d.yaw;this.v[i]=0;
        if(p&&p.length>1)this.walk(i,d.i,b.i,[...d.app,...p.slice(1)],2);else this.walk(i,d.i,d.i,d.app.slice(),2);this.add(i);continue;}
      // gone to a car: back at a lot, while nobody looks
      if(st===AWAY){if((this.tm[i]-=dt)>0)continue;const L=this.kinds.lot||[],d=L.length?L[(r()*L.length)|0]:null;if(!d||Math.hypot(d.fx-ex,d.fz-ez)<SEEN+20){this.tm[i]=20;continue;}
        const q=this.free(i,d);if(!q){this.tm[i]=10;continue;}this.stand(i,d,1+r()*3,q[0],q[1]);this.yaw[i]=this.ty[i];this.add(i);continue;}
      if(st===DOWN){if((this.tm[i]-=dt)<=0){this.st[i]=UP;this.tm[i]=2.5;}continue;}
      if(st===UP){if((this.tm[i]-=dt)<=0){this.st[i]=this.prev[i];this.v[i]=0;this.wait[i]=0;if(this.st[i]===STAND)this.tm[i]=3+r()*5;}continue;}
      const far=Math.hypot(this.x[i]-ex,this.z[i]-ez);
      if(st===STAND){this.yaw[i]+=wrap(this.ty[i]+.35*Math.sin(t*.11+this.ph[i]*TAU)-this.yaw[i])*Math.min(1,dt*.8);if(this.deck[i]||(this.tm[i]-=dt)>0)continue;
        const a=G[this.where[i]];if(!a){this.tm[i]=30;continue;}const me=[this.x[i],this.z[i]];let b;
        if(this.ask[i]){b=G[this.to[i]];this.ask[i]=0;}else{
          // at a door, some go in; at a lot, some drive away when nobody can see; the rest walk on
          if(a.kind==='door'&&r()<.45){const T=[a.tx,a.tz];this.walk(i,a.i,a.i,this.line(me,T)?[me,T]:[me,...a.app.slice().reverse()],1);continue;}
          if(a.kind==='lot'&&far>SEEN&&r()<.6){this.st[i]=AWAY;this.tm[i]=60+r()*240;continue;}
          b=this.next(a);}
        const p0=b?this.route(a,b):null;if(p0===undefined){this.to[i]=b.i;this.ask[i]=1;this.tm[i]=.25;continue;}if(!p0||p0.length<2){this.tm[i]=20+r()*40;continue;}
        this.walk(i,a.i,b.i,this.clear(me,p0[1])?[me,...p0.slice(1)]:[me,...p0],0);continue;}
      this.step(i,dt,you,far);}}
  // walking: toward the next corner of the way, around anyone in it, never nearer anyone than the gap; behind someone going the same way, follow
  step(i,dt,you,far){const p=this.path[i],x=this.x[i],z=this.z[i],me=this.me;me[0]=x;me[1]=z;let k=this.k[i],cx=p[k][0],cz=p[k][1],D=Math.hypot(cx-x,cz-z);
    // on to the next corner once this one is reached, or near and the next is in sight, or when someone stands on it
    while(k<p.length-1){if(D<.1||(D<.7&&this.clear(me,p[k+1]))){k++;}else if(D<2.5&&this.taken(i,cx,cz,you)&&(this.clear(me,p[k+1])||this.line(me,p[k+1]))){k++;}else break;cx=p[k][0];cz=p[k][1];D=Math.hypot(cx-x,cz-z);}
    this.k[i]=k;const end=k===p.length-1;if(end&&(D<.08||(D<1.2&&this.inner[i]!==1&&this.taken(i,cx,cz,you)))){this.arrive(i);return;}
    const ux=(cx-x)/D,uz=(cz-z)/D,squeeze=this.wait[i]>6,gap=squeeze?SQUEEZE:GAP,nb=this.around(x,z);let vmax=end?Math.min(this.sp[i],.3+D*1.5):this.sp[i],ax=ux,az=uz,best=9,bj=-1,bl=0;
    for(const j of nb){if(j===i)continue;const rx=this.x[j]-x,rz=this.z[j]-z,a=rx*ux+rz*uz;if(a<=0||a>=best||a>2.4)continue;const l=rz*ux-rx*uz;if(Math.abs(l)>(squeeze?.55:.95))continue;best=a;bj=j;bl=l;}
    let pass=0,ox=0,oz=0;
    if(bj>=0){const same=this.st[bj]===WALK&&this.v[bj]>.2&&Math.sin(this.yaw[bj])*ux-Math.cos(this.yaw[bj])*uz>.6;if(same)vmax=Math.min(vmax,this.v[bj]*cl(best-.5,0,1.2));else{pass=squeeze?.6:1;ox=this.x[bj];oz=this.z[bj];}}
    if(you){const rx=you[0]-x,rz=you[2]-z,a=rx*ux+rz*uz,l=rz*ux-rx*uz;if(a>-.3&&a<3.2&&Math.abs(l)<1.5&&(!pass||a<best)){pass=1.5;ox=you[0];oz=you[2];bl=l;}}
    // round it, on the side away from it; keeping right when it is straight ahead; never more than about 70 degrees off the way
    if(pass){const s=bl>.05?-1:1,px=ox-uz*s*pass,pz=oz+ux*s*pass,dx=px-x,dz=pz-z,d=Math.hypot(dx,dz)||1;ax=dx/d;az=dz/d;if(ax*ux+az*uz<.34){ax=ux*.34-uz*s*.94;az=uz*.34+ux*s*.94;}}
    let v=this.v[i];v=v<vmax?Math.min(vmax,v+dt*1.5):Math.max(vmax,v-dt*3);
    let nx=x+ax*v*dt,nz=z+az*v*dt,go=v>.01&&this.can(i,x,z,nx,nz,nb,gap,you);if(!go&&v>.01&&(ax!==ux||az!==uz)){nx=x+ux*v*dt;nz=z+uz*v*dt;go=this.can(i,x,z,nx,nz,nb,gap,you);}
    if(!go){this.v[i]=0;this.wait[i]+=dt;if(this.wait[i]>14)this.back(i);return;}
    this.wait[i]=Math.max(0,this.wait[i]-dt*.5);this.x[i]=nx;this.z[i]=nz;this.v[i]=v;this.ty[i]=yawOf(nx-x,nz-z);this.yaw[i]+=wrap(this.ty[i]-this.yaw[i])*Math.min(1,dt*6);this.ph[i]=(this.ph[i]+v*dt/1.5)%1;
    if(far<EXACT||(i+this.f)%2===0)this.y[i]=this.g.height(nx,nz);}
  // can walker i step from x, z to nx, nz: room there, and no nearer than the gap to anyone, or than YOU to the player, unless moving away
  can(i,x,z,nx,nz,nb,gap,you){if(!this.room(nx,nz))return false;for(const j of nb){if(j===i)continue;const dx=this.x[j]-nx,dz=this.z[j]-nz,d=dx*dx+dz*dz;if(d<gap*gap&&d<(this.x[j]-x)**2+(this.z[j]-z)**2)return false;}
    if(you){const dx=you[0]-nx,dz=you[2]-nz,d=dx*dx+dz*dz;if(d<YOU*YOU&&d<(you[0]-x)**2+(you[2]-z)**2)return false;}return true;}
  // does someone else stand on this corner of the way
  taken(i,x,z,you){if(you&&Math.hypot(you[0]-x,you[2]-z)<YOU+.3)return true;for(const j of this.around(x,z))if(j!==i&&this.st[j]!==WALK&&Math.hypot(this.x[j]-x,this.z[j]-z)<.7)return true;return false;}
  // at the end of the way: in through the door; or the last steps to a free place by it; then stand there
  arrive(i){const b=this.spots[this.to[i]],r=this.r,x=this.x[i],z=this.z[i];this.path[i]=null;
    if(this.inner[i]===1){this.st[i]=IN;this.where[i]=b.i;this.tm[i]=30+r()*150;return;}
    if(!this.last[i]){const q=this.free(i,b,[x,z]);if(q&&Math.hypot(q[0]-x,q[1]-z)>.25){this.walk(i,this.where[i],b.i,[[x,z],q],0);this.last[i]=1;return;}}
    this.stand(i,b,b.kind==='lift'?40+r()*120:b.kind==='rack'?30+r()*150:b.kind==='lot'?20+r()*60:5+r()*25,x,z);}
  // stuck a long while: back the way they came, in again if they had just come out
  back(i){const r=this.r,x=this.x[i],z=this.z[i];if(this.last[i]){this.stand(i,this.spots[this.to[i]],3+r()*6,x,z);return;}
    const p=this.path[i],q=[[x,z]];for(let m=this.k[i]-1;m>=0;m--)q.push(p[m]);if(q.length<2){this.stand(i,this.spots[this.where[i]],3+r()*6,x,z);return;}
    this.walk(i,this.to[i],this.where[i],q,this.inner[i]===2?1:0);}
  // ---------- into the crowd's array: from record i0 on, at most max. Says how many it wrote
  write(D,i0,max){let n=0;this.slot.length=0;const g=this.g;for(let i=0;i<this.N&&n<max;i++){const st=this.st[i];if(st===IN||st===AWAY)continue;const o=(i0+n)*REC,y=this.yaw[i];let pitch=0;
      if(st===WALK){const hx=Math.sin(y),hz=-Math.cos(y);pitch=Math.atan((g.height(this.x[i]+hx,this.z[i]+hz)-g.height(this.x[i]-hx,this.z[i]-hz))/2);}
      D[o]=this.x[i];D[o+1]=this.y[i];D[o+2]=this.z[i];D[o+3]=y;D[o+4]=pitch;D[o+5]=0;D[o+6]=st===WALK?POSE.walk:st===DOWN?POSE.fallen:st===UP?POSE.up:POSE.stand;
      D[o+7]=st===WALK?this.ph[i]:st===UP?cl(1-this.tm[i]/2.5,0,1):(this.t/4+this.ph[i])%1;D[o+8]=this.look[i];D[o+9]=st===WALK?this.v[i]:0;D[o+10]=this.ht[i];D[o+11]=1;this.slot.push(i);n++;}
    return n;}
  // the walkers within r metres, by their place in the crowd's array (i0 is where the walkers start)
  near(x,z,r,out=[],i0=0){for(let k=0;k<this.slot.length;k++){const i=this.slot[k];if(Math.hypot(this.x[i]-x,this.z[i]-z)<=r)out.push(i0+k);}return out;}
  // the player ran into walker k (as near() numbers them, less i0): down they go, and up again, and on with what they were doing
  bump(k,v){const i=this.slot[k];if(i===undefined||this.deck[i])return;const st=this.st[i];if(st!==WALK&&st!==STAND)return;const s=Math.hypot(v?.[0]||0,v?.[1]||0);if(s<1.5)return;
    this.prev[i]=st;this.st[i]=DOWN;this.tm[i]=1.6+Math.min(2,s*.15);this.v[i]=0;this.yaw[i]=yawOf(v[0],v[1]);}
  // a skier who has come down to the base and leaves for the lodge becomes a walker: {x, z, yaw, look, height}
  take(o){let i=-1;for(let k=0;k<this.N;k++)if(this.st[k]===IN&&this.tm[k]>10){i=k;break;}if(i<0||!this.at(o.x,o.z))return false;
    let d=null,dd=1e18;for(const s of this.kinds.door||[]){const q=(s.x-o.x)**2+(s.z-o.z)**2;if(q<dd){dd=q;d=s;}}if(!d)return false;const p=this.astar([o.x,o.z],[d.x,d.z]);if(!p||p.length<2)return false;
    this.x[i]=o.x;this.z[i]=o.z;this.y[i]=this.g.height(o.x,o.z);this.yaw[i]=this.ty[i]=o.yaw??0;if(o.look!==undefined)this.look[i]=o.look;if(o.height)this.ht[i]=o.height;this.walk(i,d.i,d.i,[...p,...d.app.slice(0,-1).reverse()],1);return true;}
}
