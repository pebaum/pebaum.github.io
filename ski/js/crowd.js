// People on skis and at the lifts: who they are, where they go and how they ski. Nothing here draws: js/figures.js and js/draw/crowd.js
// draw G.crowd.data. The plan is docs/people.md. A person skis as the player does (ski.js): gravity along their path, the snow's friction
// under them (snow.js), the air. Each keeps to a speed of their own with the shape of their turns, by skidding, or in a snowplough.
// At the bottom they queue at a lift (js/lifts.js says where the line stands and which seats are free), ride up, get off and pick a run.
// Everything follows the lifts' clock G.lt and a seed of the crowd's own, so a test repeats exactly. Nothing here touches the player.
//
// G.crowd.data holds REC numbers a person: x, y, z of the feet; yaw (as the player's); pitch of the snow ahead; lean into the turn;
// pose; how far through it; look; speed; height; how solid. Skiers come first, then the walkers at the base (js/walkers.js), if any.
// Riding a chair (pose 4), x, y, z is the seat under the hips, yaw the seat's forward, pitch and lean the chair's swing in radians.
// Getting off (pose 10), x, y, z is the feet on the unloading ramp, under the seat's front edge, and the phase runs 0 to 1 over 1.2 s
// from sitting on the edge of the seat to standing on the skis.
import {kinds} from './snow.js';import {Walkers} from './walkers.js';

export const HOW={none:0,few:150,busy:800,holiday:2000};
export const POSE={stand:0,ski:1,plough:2,straight:3,chair:4,walk:5,fallen:6,up:7,pole:8,tow:9,off:10};
export const REC=12;
export const SEEN=450;                           // nobody comes or goes nearer the eye than this; they fade in and out over FADE seconds
// what a person is doing
export const DO={ski:0,stop:1,fallen:2,up:3,wait:4,toLine:5,line:6,ride:7,off:8,toRun:9};
const WALK=.15;                                  // the walkers' share of the menu's numbers, once js/walkers.js joins
const FADE=3,NEAR=150,EXACT=400;                 // near: they keep clear of trees, each other and the player; exact: feet on the snow every frame
const STEP=d=>d<NEAR?1/30:d<EXACT?1/15:1/4;      // the steps they move in: fine near the eye, coarse far away where a turn is a dot's sway
const G0=9.81,AIR=.0033;                         // gravity; the air's drag on a skier, for each kilogram, at 1 m/s
// friction of each kind of snow, in the order of snow.js KINDS, as ski.js finds it at an easy speed: powder drags, ice slides, slush holds
const MU=[.085,.045,.032,.06,.028,.042,.078,.022];
// how wide a run is at most, each side of its line, by its level. The forest makes it narrower
const HALF={novice:22,easy:20,intermediate:17,advanced:14,expert:11,freeride:12};
// who comes: the share of beginners, intermediates, good skiers and experts, and the range of their skill from 0 to 1
const SKILL=[[.25,0,.25],[.45,.25,.6],[.22,.6,.85],[.08,.85,1]];
// which runs each of them likes, by level
const LIKES={novice:[1,.08,0,0],easy:[1,.5,.15,.05],intermediate:[.05,1,.6,.2],advanced:[0,.15,1,.7],expert:[0,0,.3,1],freeride:[0,0,.2,.8]};
// at the start of the day: the share riding up, and the share already in a line
const RIDING=.25,QUEUED=.06;
// the crowd gathers where the player is, as people do where the lifts and lodges are: how much likelier a run near you is (FOCUS), how full
// the chairs of the lifts near you are (FULL, at most RIDE_MAX of everyone) and how long their lines (LINE), and the share of skiers kept
// within REACH of you (SHARE), drawn back a few at a time from far away where nobody sees
const FOCUS={none:0,few:2,busy:5,holiday:10},FULL={none:0,few:.15,busy:.5,holiday:.85},LINE={none:0,few:3,busy:14,holiday:40},SHARE={none:0,few:.35,busy:.5,holiday:.62};
const REACH=1200,RIDE_MAX=.4,LINE_MAX=.1;
const HN=128;                                    // a group leader's track: this many points, half a metre apart
// the crowd's own dice, so it never changes anyone else's
function prng(s){s=(s>>>0)||1;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const cl=(v,a,b)=>v<a?a:v>b?b:v,TAU=2*Math.PI,wrap=a=>{a=(a+Math.PI)%TAU;return a<0?a+Math.PI:a-Math.PI;};

// a run as a smooth path, a point every 4 m: its line, the way along it, how steep it is, and the snow free of trees each side
export function pathOf(run,g,i){const P=run.points,A=[0];for(let k=1;k<P.length;k++)A.push(A[k-1]+Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]));
  const L0=A.at(-1),n=Math.max(2,Math.ceil(L0/4)+1),x=new Float32Array(n),z=new Float32Array(n);let j=0;
  for(let k=0;k<n;k++){const s=L0*k/(n-1);while(j<P.length-2&&A[j+1]<s)j++;const t=(s-A[j])/((A[j+1]-A[j])||1);x[k]=P[j][0]+(P[j+1][0]-P[j][0])*t;z[k]=P[j][1]+(P[j+1][1]-P[j][1])*t;}
  for(let pass=0;pass<4;pass++)for(let k=1;k<n-1;k++){x[k]=(x[k-1]+2*x[k]+x[k+1])/4;z[k]=(z[k-1]+2*z[k]+z[k+1])/4;}   // the drawn line's corners rounded off
  const s=new Float32Array(n),tx=new Float32Array(n),tz=new Float32Array(n),h=new Float32Array(n),fall=new Float32Array(n),wl=new Float32Array(n),wr=new Float32Array(n);
  for(let k=1;k<n;k++)s[k]=s[k-1]+Math.hypot(x[k]-x[k-1],z[k]-z[k-1]);
  const most=HALF[run.level]??16,hit=(px,pz)=>{let b=false;g.near(px,pz,1.6,()=>{b=true;});if(!b&&g.solids)g.hard(px,pz,1.6,()=>{b=true;});return b;};
  for(let k=0;k<n;k++){const a=Math.max(0,k-1),b=Math.min(n-1,k+1),dx=x[b]-x[a],dz=z[b]-z[a],l=Math.hypot(dx,dz)||1;tx[k]=dx/l;tz[k]=dz/l;h[k]=g.height(x[k],z[k]);
    const rx=-tz[k],rz=tx[k];for(const side of[1,-1]){let w=1;while(w<most&&!hit(x[k]+rx*w*side,z[k]+rz*w*side))w++;if(side>0)wr[k]=w;else wl[k]=w;}}
  for(let k=0;k<n;k++){const a=Math.max(0,k-2),b=Math.min(n-1,k+2);fall[k]=(h[a]-h[b])/((s[b]-s[a])||1);}
  // the narrowest free width a few metres either way, so nobody swings toward a tree they are about to reach
  const nl=Float32Array.from(wl),nr=Float32Array.from(wr);for(let k=0;k<n;k++)for(let q=Math.max(0,k-3);q<=Math.min(n-1,k+3);q++){nl[k]=Math.min(nl[k],wl[q]);nr[k]=Math.min(nr[k],wr[q]);}
  return{i,name:run.name,level:run.level||'intermediate',n,L:s[n-1],x,z,s,tx,tz,h,fall,wl:nl,wr:nr,next:[]};}

export class Crowd{
  constructor(G){this.G=G;this.how='busy';this.n=0;this.N=0;this.data=new Float32Array(0);this.t=0;this.paths=null;this.pathsOf=null;this.era=undefined;this.ticks=0;
    this.seed=1980;this.Walk=null;this.walkers=null;this.eye=[0,0,0];this.so=[0,0,0,0];this.kw=new Float32Array(8);this.lifts=[];this.Walk=Walkers;
    if(G.s)G.s.crowd=this;}   // the player's skis ask the crowd whom they run into (ski.js)
  // how many there are: 'none', 'few', 'busy' (the menu's default) or 'holiday'. The menu calls this only when the choice changes
  set(how){if(!(how in HOW))how='none';if(how===this.how)return;this.how=how;this.era=undefined;}
  // a test may give the crowd a seed of its own; the same seed gives the same day
  reseed(n){this.seed=n|0;this.era=undefined;}
  // the people within r metres of x, z, by their place in data
  near(x,z,r){const out=[],D=this.data;for(let i=0;i<this.n;i++){const dx=D[i*REC]-x,dz=D[i*REC+2]-z;if(dx*dx+dz*dz<=r*r)out.push(i);}return out;}
  // the paths of the runs, where each run goes on (a run that starts near its end, lower down), and the lifts: where their lines end up
  // and which runs start near their tops
  paths4(P){if(this.paths&&this.pathsOf===P.runs)return this.paths;const g=P.ground,Ps=P.runs.map((r,i)=>pathOf(r,g,i));
    for(const a of Ps){const ex=a.x[a.n-1],ez=a.z[a.n-1],eh=a.h[a.n-1];for(const b of Ps){if(b===a)continue;let best=1e9,k=-1;
      for(let q=0;q<b.n-8;q+=2){const d=Math.hypot(b.x[q]-ex,b.z[q]-ez);if(d<best){best=d;k=q;}}if(best<45&&b.h[k]<eh+3&&b.L-b.s[k]>60)a.next.push([b.i,b.s[k]]);}}
    this.pathsOf=P.runs;return this.paths=Ps;}
  liftsOf(P){const Ps=this.paths;return(P.lifts||[]).map((L,li)=>{const top=L.tow?L.onTow(L.L-1):L.off(0),foot=L.tow?L.line(0):L.place(0),runs=[];
      // the runs one can reach from the top: a point of the run near it, not far below
      for(const p of Ps){let best=1e9,k=0;for(let q=0;q<p.n-6;q++){const d=Math.hypot(p.x[q]-top.x,p.z[q]-top.z);if(d<best){best=d;k=q;}}if(best<130&&p.L-p.s[k]>80)runs.push([p.i,p.s[k],best]);}
      if(!runs.length){let best=1e9,b=null;for(const p of Ps)for(let q=0;q<p.n-6;q+=2){const d=Math.hypot(p.x[q]-top.x,p.z[q]-top.z);if(d<best&&p.L-p.s[q]>80){best=d;b=[p.i,p.s[q],d];}}if(b&&best<500)runs.push(b);}
      return{L,li,q:[],nk:-1,top,foot,runs,tow:!!L.tow};});}
  // everyone on the mountain: who they are and where. People come only with an era; the untouched mountain stays empty
  build(){const G=this.G,P=G.place;this.era=P.era||null;this.t=G.lt||0;this.eye=G.cam?.p||G.s?.x||this.eye;this.home=G.home;this.rnd=prng(this.seed*7919+(parseInt(P.era?.id)||0));
    for(const L of P.lifts||[])for(let k=0;k<(L.count||0);k++)for(let j=0;j<L.seats;j++)if(L.who(k,j)>=0)L.leave(k,j);   // anyone the crowd had seated gets off; the player stays
    const want=P.era?HOW[this.how]:0,N=Math.round(want*(this.Walk?1-WALK:1));this.N=0;this.n=0;this.lifts=[];
    this.walkers=this.Walk&&want?new this.Walk(P,this.seed):null;this.walkers?.set?.(want-N);this.cap=Math.ceil(want*1.05)+8;this.data=new Float32Array(this.cap*REC);
    if(!want)return;if(!N){this.write();return;}this.paths4(P);this.lifts=this.liftsOf(P);this.nearby();
    const F=()=>new Float32Array(N),S=()=>new Int16Array(N);
    Object.assign(this,{pi:S(),s:F(),d:F(),lane:F(),v:F(),phi:F(),per:F(),amax:F(),al:F(),vt:F(),ab:F(),kind:new Uint8Array(N),st:new Uint8Array(N),tm:F(),yaw:F(),
      lean:F(),leanV:F(),look:new Uint16Array(N),ht:F(),fade:F(),fd:new Int8Array(N),x:F(),y:F(),z:F(),mu:F(),icy:F(),age:F(),snowAt:F(),side:new Int8Array(N),ph:F(),pitch:F(),last:F(),
      li:S().fill(-1),ck:S(),cj:new Int8Array(N),tx:F(),tz:F(),ts:F(),tp:S(),roll:F(),swing:new Uint8Array(N),pl:new Uint8Array(N),grp:S().fill(-1),rank:new Uint8Array(N),dodge:F()});
    this.N=N;for(let i=0;i<N;i++)this.born(i,true);this.groups=[];this.formGroups();
    // some are riding up already, and some waiting in line: the lifts near you nearly full on a holiday, the far ones less
    if(this.lifts.length){const r=this.rnd,e=this.eye,free=[];for(let i=0;i<N;i++)if(this.grp[i]<0)free.push(i);for(let k=free.length-1;k>0;k--){const j=r()*(k+1)|0,t=free[k];free[k]=free[j];free[j]=t;}
      let q=0;const nextFree=()=>q<free.length?free[q++]:-1,near=l=>Math.hypot(l.foot.x-e[0],l.foot.z-e[2])<REACH,up=L=>L.count*L.seats*Math.max(0,L.unload-L.load-4)/L.loop;
      let seats=0;for(const l of this.lifts)if(!l.tow&&l.L.count)seats+=up(l.L)*(near(l)?1:.25);const fill=Math.min(FULL[this.how],RIDE_MAX*N/Math.max(1,seats)),per=Math.min(LINE[this.how],LINE_MAX*N/Math.max(1,this.lifts.length));
      for(const l of this.lifts){const L=l.L,f=fill*(near(l)?1:.25);
        if(!l.tow&&L.count)for(let k=0;k<L.count;k++){const a=((L.pos(k,this.t)%L.loop)+L.loop)%L.loop;if(a<=L.load+2||a>=L.unload-2)continue;
          for(let j=0;j<L.seats;j++)if(r()<f){const i=nextFree();if(i<0)break;if(L.take(k,j,i))this.seat(i,l,k,j);}}
        const n=Math.round(near(l)?per:per*.2);for(let c=0;c<n;c++){const i=nextFree();if(i<0||!this.queue(i,l,true))break;}}}
    this.write();}
  // someone comes onto the mountain: who they are, and a run they like
  born(i,first){const r=this.rnd;let u=r(),k=0;while(k<3&&u>SKILL[k][0]){u-=SKILL[k][0];k++;}const child=r()<.12;
    this.kind[i]=k;this.ab[i]=(SKILL[k][1]+(SKILL[k][2]-SKILL[k][1])*r())*(child?.85:1);this.look[i]=r()*65536|0;this.ht[i]=child?1.1+r()*.35:r()<.5?1.68+r()*.27:1.55+r()*.22;
    // Their turns, from measurements of real skiers (tools/test/crowd.mjs gives the sources): some good skiers and experts short-swing, about a
    // second a turn inside 4 m; the rest make long turns, about 3 s a turn for experts, 2 to 3 for intermediates, 3 to 4 in a snowplough
    const a=this.ab[i],swing=k>=2&&r()<(k===3?.45:.3);this.swing[i]=swing?1:0;
    this.pl[i]=a<.25?1:0;this.grp[i]=-1;this.rank[i]=0;
    if(swing){this.vt[i]=(8.5+r()*2.5)*(child?.85:1);this.per[i]=1.9+r()*.8;this.amax[i]=.42;}
    else{this.vt[i]=(3.2+a*12.5)*(.85+r()*.3)*(child?.85:1);this.per[i]=k===0?6+r()*2:k===1?4.4+r()*2:4.8+r()*1.8;this.amax[i]=.85-a*.3;}
    this.st[i]=DO.ski;this.tm[i]=0;this.fade[i]=first?1:0;this.fd[i]=first?0:1;this.phi[i]=r()*TAU;this.lean[i]=this.leanV[i]=0;this.age[i]=r()*4;this.snowAt[i]=-1;this.last[i]=0;this.li[i]=-1;
    this.pick(i,first);}
  // a run for them, liked for its level, weighted by its length and, the more people there are, by how much of it is near you. At the
  // start of the day they are anywhere on it, more of them near you; later they come in where nobody could see them come: on the part of
  // a run above you that leads down to you, or else at the top of one
  pick(i,anywhere){const r=this.rnd,k=this.like(i),Ps=this.paths,e=this.eye,F=FOCUS[this.how]||0,w=p=>(LIKES[p.level]?.[k]??0)*p.L*(1+F*(p.nearN||0)/p.n);
    let tot=0;for(const p of Ps)tot+=w(p);let p=Ps[0],s=0;
    for(let tries=0;tries<16;tries++){let u=r()*tot;for(const q of Ps){u-=w(q);if(u<=0){p=q;break;}}
      if(anywhere){s=p.nearN&&r()<F/(F+1)?p.s[p.nearK[r()*p.nearN|0]]:r()*p.L*.95;break;}
      // above you on this run, out of sight but on the way down to you
      const c=p.closest??-1;if(c>0&&p.nearN){let best=-1;for(let q=c-1;q>=0;q--){const d=Math.hypot(p.x[q]-e[0],p.z[q]-e[2]);if(d>SEEN+60){best=q;break;}}if(best>=0&&Math.hypot(p.x[best]-e[0],p.z[best]-e[2])<REACH+400){s=p.s[Math.max(0,best-(r()*20|0))];break;}}
      s=r()*Math.min(30,p.L*.1);const[k1]=this.at(p,s);if(Math.hypot(p.x[k1]-e[0],p.z[k1]-e[2])>SEEN+50)break;}
    this.onto(i,p,s,anywhere?this.vt[i]*(.6+r()*.4):1,true);}
  // which points of each run are near you, and the one nearest; kept up to date as you move, every two seconds
  nearby(){const e=this.eye;for(const p of this.paths){const K=p.nearK||(p.nearK=new Int32Array(p.n));let n=0,bd=1e18,b=-1;
      for(let q=0;q<p.n;q++){const dx=p.x[q]-e[0],dz=p.z[q]-e[2],d2=dx*dx+dz*dz;if(d2<REACH*REACH)K[n++]=q;if(d2<bd){bd=d2;b=q;}}p.nearN=n;p.closest=b;}
    this.nearAt=this.t;}
  // onto path p at s: a lane of their own within its free width
  onto(i,p,s,v,lane){const gi=this.grp?.[i]??-1;if(gi>=0&&this.groups?.[gi]?.lead===i){this.groups[gi].hn=0;this.groups[gi].h0=0;}   // a leader on a new run starts a new track
    const[k0]=this.at(p,s),w=Math.max(0,Math.min(p.wl[k0],p.wr[k0])-2.5);this.pi[i]=p.i;this.s[i]=s;if(lane)this.lane[i]=this.d[i]=(this.rnd()*2-1)*w*.6;else this.lane[i]=this.d[i]=cl(this.d[i],-w,w);
    this.v[i]=v;this.st[i]=DO.ski;this.al[i]=0;this.place(i);this.y[i]=this.G.place.ground.height(this.x[i],this.z[i]);this.yaw[i]=this.dir(i);}
  // the point of the path at s: its segment and how far along it
  at(p,s){const k=Math.max(0,Math.min(p.n-2,Math.floor(s/(p.L/(p.n-1))))),t=cl((s-p.s[k])/((p.s[k+1]-p.s[k])||1),0,1);return[k,t];}
  place(i){const p=this.paths[this.pi[i]],[k,t]=this.at(p,this.s[i]),m=1-t,tx=p.tx[k]*m+p.tx[k+1]*t,tz=p.tz[k]*m+p.tz[k+1]*t,d=this.d[i];
    this.x[i]=p.x[k]*m+p.x[k+1]*t-tz*d;this.z[i]=p.z[k]*m+p.z[k+1]*t+tx*d;}
  // which way they head on a run: down the path, turned across it by al; standing, they face across the hill
  dir(i){const p=this.paths[this.pi[i]],[k,t]=this.at(p,this.s[i]),m=1-t,tx=p.tx[k]*m+p.tx[k+1]*t,tz=p.tz[k]*m+p.tz[k+1]*t,a=this.st[i]?this.side[i]*1.35:this.al[i],c=Math.cos(a),sn=Math.sin(a);
    return Math.atan2(tx*c-tz*sn,-(tz*c+tx*sn));}
  // how much of their turn they use: little when they are slow and want speed
  turn(i){return cl((this.v[i]-.45*this.vt[i])/(.4*this.vt[i]),0,1);}
  // ---------- people who ski together: ski classes behind their instructor, children behind a parent, friends in pairs. Each group's leader
  // leaves a track (where on the run, how far across, the heading and the turn's phase every half metre) and the others ski in it, a few
  // metres apart, as a class follows its teacher's turns. They queue at the same lift and meet again at the top
  formGroups(){const r=this.rnd,N=this.N,free=[];for(let i=0;i<N;i++)if(this.st[i]===DO.ski)free.push(i);
    const take=f=>{for(let k=0;k<free.length;k++){const i=free[k];if(f(i)){free.splice(k,1);return i;}}return -1;},adult=i=>this.ht[i]>1.5;
    const make=(kind,lead,n,want,gap)=>{const g={kind,lead,mem:[],gap,H:new Float32Array(4*HN),hn:0,h0:0,next:null,nextAt:-1e9,lift:-1,liftAt:-1e9,run:null,runAt:-1e9};
      for(let k=0;k<n;k++){const m=take(want);if(m<0)break;g.mem.push(m);}if(!g.mem.length){free.push(lead);return;}const id=this.groups.length;this.groups.push(g);this.grp[lead]=id;
      g.mem.forEach((m,k)=>{this.grp[m]=id;this.rank[m]=k+1;});const p=this.paths[this.pi[lead]],back=(g.mem.length+1)*gap;
      // the whole group on one run the weakest of them can ski, the leader far enough down it for the others to stand behind
      const w=this.like(lead);if((LIKES[p.level]?.[w]??0)<.3)this.pick(lead,true);const q=this.paths[this.pi[lead]];this.s[lead]=Math.max(this.s[lead],Math.min(back,q.L*.5));this.place(lead);
      for(const m of g.mem)this.gather(m,g,true);};
    const nC=Math.round(N/70),nF=Math.round(N/45),nP=Math.round(N/35);
    for(let c=0;c<nC;c++){const lead=take(i=>this.kind[i]>=2&&adult(i));if(lead<0)break;this.vt[lead]=4.2+r()*.8;this.per[lead]=6+r();this.amax[lead]=.7;this.pl[lead]=1;this.swing[lead]=0;
      make('class',lead,5+(r()*4|0),i=>this.kind[i]===0,5.5);}
    for(let c=0;c<nF;c++){const lead=take(i=>this.kind[i]>=1&&adult(i));if(lead<0)break;make('family',lead,1+(r()*2|0),i=>!adult(i),4.5);}
    for(let c=0;c<nP;c++){const lead=take(i=>this.kind[i]>=1&&adult(i));if(lead<0)break;make('friends',lead,1,i=>this.kind[i]>=1&&adult(i),9);}}
  // the skill a run is chosen for: in a group, its weakest
  like(i){const g=this.grp[i]>=0?this.groups[this.grp[i]]:null;if(!g)return this.kind[i];let k=this.kind[g.lead];for(const m of g.mem)k=Math.min(k,this.kind[m]);return k;}
  // a member takes their place behind the leader, on the leader's run, at their rank's distance
  gather(m,g,first){const L=g.lead,p=this.paths[this.pi[L]];this.pi[m]=this.pi[L];this.s[m]=Math.max(0,this.s[L]-this.rank[m]*g.gap);this.d[m]=this.lane[m]=this.d[L];this.al[m]=this.al[L];this.phi[m]=this.phi[L];
    this.v[m]=this.v[L];this.vt[m]=Math.max(this.vt[m],this.vt[L]);this.st[m]=DO.ski;this.li[m]=-1;if(first){this.fade[m]=1;this.fd[m]=0;}this.place(m);this.y[m]=this.G.place.ground.height(this.x[m],this.z[m]);this.yaw[m]=this.dir(m);}
  // the leader's track, a point every half metre
  record(g,i){const H=g.H,n=g.hn;if(n){const last=H[((g.h0+n-1)%HN)*4];if(this.s[i]-last<.5)return;}const at=((g.h0+n)%HN)*4;H[at]=this.s[i];H[at+1]=this.d[i];H[at+2]=this.al[i];H[at+3]=this.phi[i];
    if(n<HN)g.hn++;else g.h0=(g.h0+1)%HN;}
  // the track at s, or null where it doesn't reach
  track(g,s,o){const H=g.H,n=g.hn;if(n<2)return null;const S=k=>H[((g.h0+k)%HN)*4];if(s<S(0)-3||s>S(n-1))return null;let a=0,b=n-1;if(s<=S(0))b=1;else while(b-a>1){const m=(a+b)>>1;if(S(m)<=s)a=m;else b=m;}
    const A=((g.h0+a)%HN)*4,B=((g.h0+b)%HN)*4,t=cl((s-H[A])/((H[B]-H[A])||1),0,1);o[0]=H[A+1]+(H[B+1]-H[A+1])*t;o[1]=H[A+2]+(H[B+2]-H[A+2])*t;o[2]=H[A+3]+wrap(H[B+3]-H[A+3])*t;return o;}
  // a member on the leader's run skis in the leader's track, keeping their distance; false when they can't (they then ski on their own)
  follow(i,g,p,dt,wl,wr){const L=g.lead;if(this.pi[L]!==this.pi[i]||this.fade[L]<1)return false;const o=this.fo||(this.fo=[0,0,0]);
    if(this.st[L]===DO.stop||this.st[L]===DO.fallen||this.st[L]===DO.up){   // the leader waits: they come up behind and wait too
      const want=this.s[L]-this.rank[i]*g.gap,err=want-this.s[i];this.v[i]=cl(err*.8,0,4);this.s[i]+=this.v[i]*dt;if(err<1){this.st[i]=DO.stop;this.tm[i]=this.age[i]+600;this.side[i]=this.side[L]||1;this.lane[i]=this.d[i];}return true;}
    if(this.st[L]!==DO.ski||!this.track(g,this.s[i],o))return false;
    const want=this.s[L]-this.rank[i]*g.gap,v=cl(this.v[L]+(want-this.s[i])*.6,0,this.v[L]*1.6+2);this.v[i]=v;this.s[i]+=v*Math.cos(o[1])*dt;
    // in the track, but stepping aside from the player or someone else when they must, and back into the track after
    this.dodge[i]*=Math.max(0,1-dt*.4);if(this.track(g,this.s[i],o)){this.d[i]=cl(o[0]+this.dodge[i],-wl,wr);this.al[i]=o[1];this.phi[i]=((o[2]%TAU)+TAU)%TAU;}
    if(this.s[i]>=p.L-2)this.end(i);return true;}
  // ---------- the lifts
  // into a lift's line, at its back; at the start of the day they are already standing there
  queue(i,l,there){if(l.q.length>=Math.max(0,l.L.room-l.L.seats-2))return false;l.q.push(i);this.li[i]=l.li;this.st[i]=there?DO.line:DO.toLine;this.v[i]=0;
    if(there){const Q=this.spot(l,l.q.length-1);this.x[i]=Q.x;this.z[i]=Q.z;this.y[i]=this.G.place.ground.height(Q.x,Q.z);this.yaw[i]=Q.yaw;}return true;}
  // where the q-th in line stands. While the player waits at the loading line, its first place is theirs
  spot(l,q){return l.L.line(q+(l.mine?1:0))||l.L.line(l.L.room-1);}
  // seat j of chair k: they ride it up
  seat(i,l,k,j){this.li[i]=l.li;this.ck[i]=k;this.cj[i]=j;this.st[i]=DO.ride;this.tm[i]=l.L.when(k,l.L.unload,this.t);this.v[i]=l.L.v;const S=l.L.seat(k,this.t,0,j);this.x[i]=S.p[0];this.y[i]=S.p[1];this.z[i]=S.p[2];this.yaw[i]=Math.atan2(S.f[0],-S.f[2]);}
  // each lift: the chair that has just passed the loading line takes the people under its seats; the rest move up
  board(G){const t=this.t,s=G.s?.x;for(const l of this.lifts){const L=l.L;
      l.mine=!!s&&Math.hypot(s[0]-l.foot.x,s[2]-l.foot.z)<3;
      if(l.tow){if(l.q.length&&this.st[l.q[0]]===DO.line&&(l.towAt??-1)<t){const i=l.q.shift();this.st[i]=DO.ride;this.ts[i]=2;l.towAt=t+3.2;}continue;}
      const nk=L.next(t).k;if(l.nk>=0&&nk!==l.nk){const k=l.nk;let took=0;
        for(let j=0;j<L.seats;j++){const q=j-(l.mine?1:0);if(q<0||q>=l.q.length)continue;const i=l.q[q];if(this.st[i]!==DO.line)continue;
          const Q=this.spot(l,q);if(Math.hypot(this.x[i]-Q.x,this.z[i]-Q.z)>.6)continue;if(L.take(k,j,i)){this.seat(i,l,k,j);l.q[q]=-1;took++;}}
        if(took)l.q=l.q.filter(i=>i>=0);}
      l.nk=nk;}}
  // ---------- moving everyone on
  // to the lifts' clock. Called once a frame from game.js draw(); with nobody it does nothing
  tick(G=this.G){const P=G.place;if(this.era===undefined||this.era!==(P.era||null)||(this.N&&(this.pathsOf!==P.runs||this.lifts.length!==(P.lifts||[]).length)))this.build();
    if(!this.n&&!this.N&&!this.walkers)return;
    // the player put somewhere new (the picture fades in then): everyone is laid out again around them
    if(this.N&&G.home&&G.home!==this.home)this.build();
    let dt=(G.lt||0)-this.t;this.t=G.lt||0;if(!(dt>0))return;dt=Math.min(dt,.25);this.ticks++;const e=this.eye=G.cam?.p||G.s?.x||this.eye;
    if(this.N&&this.t-(this.nearAt??-1e9)>=2)this.nearby();if(this.N&&this.t-(this.drawAt??-1e9)>=1){this.drawAt=this.t;this.draw(e);}
    if(this.lifts.length)this.board(G);
    const slow=G.R?.q?.slow||1;    // at a level that goes slow (draw/stage.js), people take turns from nearer
    for(let i=0;i<this.N;i++){const dx=this.x[i]-e[0],dz=this.z[i]-e[2],far=Math.sqrt(dx*dx+dz*dz);this.last[i]+=dt;
      if(far>(slow>1?NEAR:EXACT)&&(i+this.ticks)%(far>EXACT?3*slow:slow))continue;   // far away a person moves every third frame, by the time gone since
      this.move(i,this.last[i],far,G);this.last[i]=0;}
    if(this.N)this.keep(G,e,dt);this.walkers?.tick?.(dt,this.t,e,G.s?.x);this.write();}
  // skiers far from you are drawn back toward you, a tenth of the shortfall each second, only from where nobody sees them go: they fade out and
  // come in again above you (pick). Groups stay as they are
  draw(e){const F=FOCUS[this.how];if(!F)return;let near=0;const cand=[];for(let i=0;i<this.N;i++){const d=Math.hypot(this.x[i]-e[0],this.z[i]-e[2]);if(d<REACH)near++;
      else if(d>REACH+300&&this.st[i]===DO.ski&&this.grp[i]<0&&!this.fd[i]&&this.fade[i]>=1)cand.push(i);}
    let k=Math.min(cand.length,Math.ceil((SHARE[this.how]*this.N-near)/10));while(k-->0){const j=this.rnd()*cand.length|0,i=cand[j];cand[j]=cand[cand.length-1];cand.pop();
      this.st[i]=DO.wait;this.v[i]=0;this.tm[i]=this.s[i];this.lane[i]=this.d[i];this.fd[i]=-1;}}
  move(i,dt,far,G){const st=this.st[i];if(st>=DO.toLine)this.free(i,dt,far,G);else{const n=Math.max(1,Math.ceil(dt/STEP(far)-1e-6)),h=dt/n;for(let q=0;q<n;q++)this.stepOne(i,h,far,G);}
    // coming and going happens only beyond SEEN, as a slow fade
    if(this.fd[i]){this.fade[i]=cl(this.fade[i]+this.fd[i]*dt/FADE,0,1);if(this.fd[i]>0&&this.fade[i]>=1)this.fd[i]=0;else if(this.fd[i]<0&&this.fade[i]<=0){const gi=this.grp[i],g=gi>=0?this.groups[gi]:null;
      // back in the day: a leader where nobody sees; the others behind their leader once the leader is back, also where nobody sees
      if(g&&g.lead!==i){const L=g.lead,e=this.eye;if(this.fd[L]>=0&&this.st[L]===DO.ski&&Math.hypot(this.x[L]-e[0],this.z[L]-e[2])>SEEN+60){this.fd[i]=1;this.gather(i,g,false);}}
      else{this.fd[i]=1;this.pick(i,false);}}}}
  // on a run
  stepOne(i,dt,far,G){const r=this.rnd,p=this.paths[this.pi[i]],st=this.st[i];this.age[i]+=dt;
    const[k,t]=this.at(p,this.s[i]),m=1-t,fall=p.fall[k]*m+p.fall[k+1]*t,wl=Math.max(0,p.wl[k]*m+p.wl[k+1]*t-1.5),wr=Math.max(0,p.wr[k]*m+p.wr[k+1]*t-1.5);
    // the snow under them, every half second
    if(this.age[i]>=this.snowAt[i]){this.snowAt[i]=this.age[i]+.5;const sn=G.snow;if(sn?.map){sn.at(this.x[i],this.z[i],this.so);kinds(this.so[0],this.so[1],this.so[2],this.so[3],this.kw);
      let mu=0;for(let q=0;q<8;q++)mu+=this.kw[q]*MU[q];this.mu[i]=mu;this.icy[i]=this.kw[7];}else this.mu[i]=.035;}
    const gi=this.grp[i],g=gi>=0?this.groups[gi]:null;
    if(st===DO.ski&&g&&g.lead!==i&&this.follow(i,g,p,dt,wl,wr)){}   // in a group, in the leader's track
    else if(st===DO.ski){
      // the player below them is like the edge of the run: their turns stay on their own side of the player, 2 m clear
      let wl2=wl,wr2=wr;const S=G.s?.x;if(S&&!G.chair&&far<NEAR){const tx=p.tx[k],tz=p.tz[k],qx=S[0]-this.x[i],qz=S[2]-this.z[i],ahead=qx*tx+qz*tz;
        if(ahead>-2&&ahead<25){const dp=this.d[i]+qx*-tz+qz*tx;if(Math.abs(dp-this.d[i])<7){if(this.lane[i]<=dp)wr2=Math.min(wr2,dp-2.2);else wl2=Math.min(wl2,-(dp+2.2));}}}
      // gravity along their path, the snow's friction and the air; a skid or a snowplough when they would go faster than they like
      const v=this.v[i],plough=this.pl[i],grade=fall*Math.cos(this.al[i]),over=v-this.vt[i];
      let acc=G0*(grade-this.mu[i])-AIR*v*v;if(over>0)acc-=Math.min(over*1.6,(plough?2.6:3+4.5*this.ab[i])+7*cl(fall-.3,0,.6));   // steep snow: a harder sideslip
      if(v<1.6&&grade<this.mu[i]+.02)acc=Math.max(acc,.7);   // on the flat they pole along
      this.v[i]=cl(v+acc*dt,.6,this.vt[i]*1.5+2);
      // their turns: across the run by up to amax, more on steep snow, less when slow or where the run is narrow; quicker when an edge
      // comes near, so the turn comes round before the trees. The heading never jumps
      const tf=this.turn(i),w0=TAU/this.per[i]*(tf>.05?1:.3),V=this.v[i],am=Math.min((this.amax[i]+.45*cl((fall-.35)*2,0,1))*tf,Math.max(.04,Math.max(0,wl2+wr2)*.3*w0/Math.max(V,1)));
      const ph=this.phi[i],sp=Math.sin(ph),cp=Math.cos(ph),room=cp>=0?wr2-this.d[i]:this.d[i]+wl2,togo=V*am*(cp>=0?1-sp:1+sp)/w0;
      this.phi[i]=(ph+(room<=.3?w0*4:togo>room*.8?Math.min(w0*4,w0*togo/(room*.8)):w0)*dt)%TAU;
      const a=am*Math.cos(this.phi[i])+cl((this.lane[i]-this.d[i])*.05,-.35,.35);this.al[i]=a;
      this.d[i]=cl(this.d[i]+V*Math.sin(a)*dt,Math.min(-wl2,this.d[i]),Math.max(wr2,this.d[i]));this.s[i]+=V*Math.cos(a)*dt;
      // now and then someone falls, beginners most and on ice most of all, or stops at the side for a while
      const fallP=(this.kind[i]===0?.0045:this.kind[i]===1?.0013:.0005)*(1+2*this.icy[i])*dt;
      if(r()<fallP){this.st[i]=DO.fallen;this.tm[i]=this.age[i]+3+r()*6;this.ph[i]=(r()*4|0)/4+.125;}
      else if(r()<.0012*dt*(this.kind[i]<2?2:1)){this.st[i]=DO.stop;this.tm[i]=this.age[i]+8+r()*30;this.side[i]=this.d[i]>=0?1:-1;this.lane[i]=this.side[i]*Math.max(0,(this.side[i]>0?wr:wl)-1);}
      if(g&&g.lead===i)this.record(g,i);
      if(this.s[i]>=p.L-2)this.end(i);}
    else if(st===DO.stop){ // stopped at the side, across the hill; then on again. A group's others go on when their leader does; a leader waiting
      // for the group at the top of a run goes once they are all there
      if(g&&g.lead!==i&&this.st[g.lead]===DO.ski)this.tm[i]=0;
      if(g&&g.lead===i&&this.age[i]<this.tm[i]&&g.mem.every(m=>this.pi[m]===this.pi[i]&&Math.abs(this.s[m]-this.s[i])<g.gap*(this.rank[m]+2)))this.tm[i]=this.age[i];
      this.v[i]=Math.max(0,this.v[i]-3*dt);this.d[i]=cl(this.d[i]+(this.lane[i]-this.d[i])*Math.min(1,dt*.8),-wl,wr);this.s[i]+=this.v[i]*.5*dt;
      if(this.age[i]>this.tm[i]){this.st[i]=DO.ski;this.v[i]=1.2;this.lane[i]*=.4;}}
    else if(st===DO.fallen){ // a slide to a stop, then a moment lying there
      this.v[i]=Math.max(0,this.v[i]-6*dt);this.s[i]+=this.v[i]*dt;if(this.age[i]>this.tm[i]){this.st[i]=DO.up;this.tm[i]=this.age[i]+2.5;}}
    else if(st===DO.up){ // getting up, then a moment standing
      if(this.age[i]>this.tm[i]){this.st[i]=DO.stop;this.tm[i]=this.age[i]+1.5+r()*3;this.side[i]=this.d[i]>=0?1:-1;this.lane[i]=this.d[i];}}
    else if(st===DO.wait){ // at the bottom with nowhere to go on: to a place of their own, slowly, then they wait; they leave only where nobody sees
      const ds=this.tm[i]-this.s[i],dl=this.lane[i]-this.d[i],l=Math.hypot(ds,dl);if(l>.05){const v=Math.min(1.2,l);this.s[i]+=ds/l*v*dt;this.d[i]=cl(this.d[i]+dl/l*v*dt,-wl-1,wr+1);this.v[i]=v;}else this.v[i]=0;
      if(far>SEEN&&!this.fd[i])this.fd[i]=-1;}
    this.s[i]=Math.min(this.s[i],p.L);this.place(i);this.clear(i,far,G,p);
    // which way they face, and how they lean into the turn, as the player's skier does
    const y0=this.yaw[i],want=this.dir(i),y1=st===DO.ski?want:st===DO.fallen?y0:y0+wrap(want-y0)*Math.min(1,dt*2);this.yaw[i]=y1;this.bank(i,y0,y1,dt,st===DO.ski);}
  bank(i,y0,y1,dt,skiing){const w=wrap(y1-y0)/dt,lw=skiing?cl(Math.atan2(w*this.v[i],G0),-.95,.95):0;this.leanV[i]+=((lw-this.lean[i])*70-this.leanV[i]*15)*dt;this.lean[i]+=this.leanV[i]*dt;}
  // near the eye, where it shows, they keep clear of trees and of anything built
  clear(i,far,G,p){if(far>=NEAR)return;const g=G.place.ground,[fx,fz]=g.free(this.x[i],this.z[i],1.1,1.0),ox=fx-this.x[i],oz=fz-this.z[i];if(!ox&&!oz)return;
    if(p){const q=this.at(p,this.s[i])[0],off=ox*-p.tz[q]+oz*p.tx[q];this.d[i]+=off;this.lane[i]+=off*.5;this.place(i);}else{this.x[i]=fx;this.z[i]=fz;}}
  // the end of a run: on to a run that starts near its end, into the line of a lift near it, or they wait at the bottom
  end(i){const p=this.paths[this.pi[i]],r=this.rnd,gi=this.grp[i],g=gi>=0?this.groups[gi]:null,lead=!!g&&g.lead===i;
    // in a group the others go where the leader went: on to the same run, into the same line, or away where nobody sees
    if(g&&!lead){if(g.next&&this.t-g.nextAt<120){const[q,s]=g.next;this.onto(i,this.paths[q],s,this.v[i],false);return;}
      if(g.lift>=0&&this.t-g.liftAt<180&&this.queue(i,this.lifts[g.lift],false))return;}
    if(p.next.length&&r()<.85){const[q,s]=p.next[r()*p.next.length|0];if(lead){g.next=[q,s];g.nextAt=this.t;}this.onto(i,this.paths[q],s,this.v[i],false);return;}
    const ex=p.x[p.n-1],ez=p.z[p.n-1],e=this.eye;
    // far from the eye most skip the ride: they leave at the bottom and come back at the top of a run, where nobody sees either. The lifts
    // take long, and this keeps the runs as full as the chairs
    const away=Math.hypot(ex-e[0],ez-e[2])>SEEN+60;if(away&&(g&&!lead?this.t-(g.fadeAt??-1e9)<180:r()<.5)){this.st[i]=DO.wait;this.v[i]=0;this.tm[i]=this.s[i];this.lane[i]=this.d[i];this.fd[i]=-1;if(lead){g.fadeAt=this.t;g.next=null;g.lift=-1;}return;}
    let best=null,bd=260;for(const l of this.lifts){const d=Math.hypot(l.foot.x-ex,l.foot.z-ez)+l.q.length*1.5;if(d<bd){bd=d;best=l;}}
    if(best&&this.queue(i,best,false)){if(lead){g.lift=best.li;g.liftAt=this.t;g.next=null;}return;}
    // nowhere to go on: they move to a place of their own near the end, off to the side, and wait there
    const k=this.at(p,p.L)[0],sd=r()<.5?1:-1,w=Math.max(1,(sd>0?p.wr[k]:p.wl[k])-2);this.st[i]=DO.wait;this.side[i]=sd;this.tm[i]=p.L-3-r()*25;this.lane[i]=sd*(1.5+r()*w);}
  // off the runs: to the line, in line, on the chair or the rope, off at the top, and on to a run
  free(i,dt,far,G){const st=this.st[i],l=this.lifts[this.li[i]],L=l?.L,g=G.place.ground,r=this.rnd,y0=this.yaw[i];this.age[i]+=dt;let moving=false;
    const go=(tx,tz,v,yawTo)=>{const dx=tx-this.x[i],dz=tz-this.z[i],d=Math.hypot(dx,dz);if(d<.05){if(yawTo!==undefined)this.yaw[i]+=wrap(yawTo-this.yaw[i])*Math.min(1,dt*3);this.v[i]=0;return true;}
      // nobody walks into the player: they wait
      const s=G.s?.x;if(s&&!G.chair){const nx=this.x[i]+dx/d*Math.min(d,v*dt),nz=this.z[i]+dz/d*Math.min(d,v*dt);if(Math.hypot(nx-s[0],nz-s[2])<1.4&&Math.hypot(this.x[i]-s[0],this.z[i]-s[2])>=Math.hypot(nx-s[0],nz-s[2])){this.v[i]=0;return false;}}
      const m=Math.min(d,v*dt);this.x[i]+=dx/d*m;this.z[i]+=dz/d*m;this.v[i]=m/dt;this.yaw[i]+=wrap(Math.atan2(dx,-dz)-this.yaw[i])*Math.min(1,dt*4);moving=true;return d<.3;};
    if(st===DO.toLine||st===DO.line){const q=l.q.indexOf(i),Q=this.spot(l,q);const there=go(Q.x,Q.z,st===DO.toLine?1.8:.9,Q.yaw);if(there&&st===DO.toLine)this.st[i]=DO.line;this.clear(i,far,G,null);}
    else if(st===DO.ride){
      if(l.tow){this.ts[i]+=L.v*dt;const T=L.onTow(Math.min(this.ts[i],L.L-1));this.x[i]=T.x;this.z[i]=T.z;this.y[i]=g.height(T.x,T.z);this.yaw[i]=T.yaw;this.v[i]=L.v;this.roll[i]=0;
        if(this.ts[i]>=L.L-1){this.st[i]=DO.off;this.ts[i]=0;this.tm[i]=this.age[i]+3;this.tx[i]=T.x+Math.sin(T.yaw)*6;this.tz[i]=T.z-Math.cos(T.yaw)*6;}}
      else{const S=L.seat(this.ck[i],this.t,G.E?.wind||0,this.cj[i]),f=S.f,u=S.u;this.x[i]=S.p[0];this.y[i]=S.p[1];this.z[i]=S.p[2];this.yaw[i]=Math.atan2(f[0],-f[2]);
        this.pitch[i]=Math.atan2(f[1],Math.hypot(f[0],f[2]));this.roll[i]=-Math.atan2(S.r[1],Math.hypot(S.r[0],S.r[2]));this.v[i]=L.v;
        // off at the top: where the seat's rider stands up, which way they ski off the ramp
        if(this.t>=this.tm[i]){L.leave(this.ck[i],this.cj[i]);const U=L.under(L.unload,this.cj[i]),O=L.off(this.cj[i]);this.x[i]=U.x;this.z[i]=U.z;this.yaw[i]=U.yaw;this.st[i]=DO.off;
          this.ts[i]=1;this.tm[i]=this.age[i];this.ph[i]=0;this.tx[i]=O.x+Math.sin(O.yaw)*7;this.tz[i]=O.z-Math.cos(O.yaw)*7;this.v[i]=L.v;}}
      this.lean[i]=this.leanV[i]=0;return;}
    else if(st===DO.off&&this.ts[i]>0){ // standing up off the seat as the ramp takes the skis, sliding on with the chair (pose 10)
      const k=(this.age[i]-this.tm[i])/1.2,v=L.tow?2:L.v;this.ph[i]=Math.min(1,k);this.x[i]+=Math.sin(this.yaw[i])*v*dt;this.z[i]-=Math.cos(this.yaw[i])*v*dt;this.v[i]=v;moving=true;
      if(k>=1){this.ts[i]=0;this.tm[i]=this.age[i]+3;}}
    else if(st===DO.off){if(go(this.tx[i],this.tz[i],3,undefined)||this.age[i]>this.tm[i]+4){
        // a run from the top that they like, and the way to its line
        const gi=this.grp[i],g=gi>=0?this.groups[gi]:null,w=this.like(i);let pick=l.runs[0];
        if(g&&g.lead!==i&&g.run&&this.t-g.runAt<240&&l.runs.includes(g.run))pick=g.run;   // the group's run
        else{let tot=0;for(const[q]of l.runs)tot+=(LIKES[this.paths[q].level]?.[w]??0)+.02;let u=r()*tot;for(const R of l.runs){u-=(LIKES[this.paths[R[0]].level]?.[w]??0)+.02;if(u<=0){pick=R;break;}}if(g&&g.lead===i){g.run=pick;g.runAt=this.t;}}
        if(!pick){this.st[i]=DO.wait;this.fd[i]=far>SEEN?-1:0;return;}
        const p=this.paths[pick[0]],[k]=this.at(p,pick[1]);this.tp[i]=pick[0];this.ts[i]=pick[1];this.tx[i]=p.x[k];this.tz[i]=p.z[k];this.st[i]=DO.toRun;this.li[i]=-1;}}
    else if(st===DO.toRun){if(go(this.tx[i],this.tz[i],4,undefined)){this.onto(i,this.paths[this.tp[i]],this.ts[i],2.5,true);
        // a leader waits at the top for the others, half a minute at most
        const gi=this.grp[i];if(gi>=0&&this.groups[gi].lead===i){this.st[i]=DO.stop;this.tm[i]=this.age[i]+30;this.side[i]=this.d[i]>=0?1:-1;this.lane[i]=this.d[i];this.v[i]=0;}return;}this.clear(i,far,G,null);}
    this.y[i]=st===DO.ride&&!l?.tow?this.y[i]:g.height(this.x[i],this.z[i]);this.pitch[i]=0;this.roll[i]=0;if(!(st===DO.off&&this.ts[i]>0))this.ph[i]=moving?(this.age[i]/1.1)%1:(this.age[i]/4)%1;this.side[i]=moving?1:0;this.bank(i,y0,this.yaw[i],dt,false);}
  // ---------- keeping apart
  // people near the eye keep apart, and keep clear of the player: whoever is uphill gives way. A grid of 4 m cells, made again each frame
  keep(G,e,dt){const D=4,H=this.head||(this.head=new Int32Array(4096)),nx=this.nx?.length>=this.N?this.nx:(this.nx=new Int32Array(this.N)),cx=this.cx?.length>=this.N?this.cx:(this.cx=new Int32Array(this.N)),cz=this.cz?.length>=this.N?this.cz:(this.cz=new Int32Array(this.N)),
    L=this.nearL?.length>=this.N?this.nearL:(this.nearL=new Int32Array(this.N)),hash=(a,b)=>(Math.imul(a,73856093)^Math.imul(b,19349663))&4095;H.fill(-1);let m=0;
    for(let i=0;i<this.N;i++){if(this.st[i]===DO.ride)continue;const dx=this.x[i]-e[0],dz=this.z[i]-e[2];if(dx*dx+dz*dz>NEAR*NEAR||this.fade[i]<1)continue;const a=Math.floor(this.x[i]/D),b=Math.floor(this.z[i]/D),h=hash(a,b);cx[i]=a;cz[i]=b;nx[i]=H[h];H[h]=i;L[m++]=i;}
    const onRun=i=>this.st[i]<=DO.wait;
    for(let q=0;q<m;q++){const i=L[q];for(let ax=-2;ax<=2;ax++)for(let az=-2;az<=2;az++){const a=cx[i]+ax,b=cz[i]+az;
      for(let j=H[hash(a,b)];j>=0;j=nx[j]){if(j<=i||cx[j]!==a||cz[j]!==b)continue;const dx=this.x[j]-this.x[i],dz=this.z[j]-this.z[i],d2=dx*dx+dz*dz;if(d2>9*9)continue;
        if(d2<1.1*1.1&&Math.abs(this.y[i]-this.y[j])<1.5)this.apart(i,j,dx,dz,d2);
        // the one behind and above gives way: someone on a run who would come close to another moves to a lane clear of them, and slows
        // if still in line close up. Those in a line or walking to it stand their ground; whoever skis near them goes round
        let up=this.y[i]>=this.y[j]?i:j,dn=up===i?j:i;if(!onRun(up)&&onRun(dn)){const t=up;up=dn;dn=t;}if(!onRun(up))continue;
        const p=this.paths[this.pi[up]],k=this.at(p,this.s[up])[0],tx=p.tx[k],tz=p.tz[k],rx=-tz,rz=tx,qx=this.x[dn]-this.x[up],qz=this.z[dn]-this.z[up],ahead=qx*tx+qz*tz,lat=qx*rx+qz*rz;
        if(ahead>-1.2&&ahead<9&&Math.abs(lat)<2.4&&(this.v[up]>this.v[dn]-.3||ahead<2.5)){const wl=p.wl[k]-1.5,wr=p.wr[k]-1.5,dp=this.d[up]+lat;let to=lat>0?dp-2.6:dp+2.6;if(to<-wl||to>wr)to=lat>0?dp+2.6:dp-2.6;
          this.lane[up]+=(cl(to,-wl,wr)-this.lane[up])*Math.min(1,dt*4);if(ahead<3.5){if(this.st[up]===DO.ski)this.v[up]=Math.max(this.v[dn]*.9,this.v[up]-3*dt);this.d[up]+=(to>this.d[up]?1:-1)*1.6*dt;this.place(up);}}}}}
    // the player: whoever comes down toward them moves over early, to a lane well clear, slows if still in line close up,
    // and steps aside rather than come within a metre and a half. The player is never moved
    const s=G.s;if(!s?.x||G.chair)return;const px=s.x[0],pz=s.x[2];
    for(let q=0;q<m;q++){const i=L[q];if(!onRun(i))continue;const qx=px-this.x[i],qz=pz-this.z[i],d2=qx*qx+qz*qz;if(d2>34*34)continue;const p=this.paths[this.pi[i]],k=this.at(p,this.s[i])[0],tx=p.tx[k],tz=p.tz[k],rx=-tz,rz=tx;
      const ahead=qx*tx+qz*tz,lat=qx*rx+qz*rz,dp=this.d[i]+lat,wl=p.wl[k]-1.5,wr=p.wr[k]-1.5;
      if(ahead>-1.5&&ahead<32&&Math.abs(lat)<4.5){let to=lat>0?dp-4.5:dp+4.5;if(to<-wl||to>wr)to=lat>0?dp+4.5:dp-4.5;this.lane[i]+=(cl(to,-wl,wr)-this.lane[i])*Math.min(1,dt*3);
        if(this.follower(i)&&ahead<20)this.dodge[i]+=cl(to-this.d[i],-1,1)*Math.min(1,dt*2.5);   // one in a group steps out of the track to pass
        if(ahead<10&&Math.abs(lat)<2.2){if(this.st[i]===DO.ski)this.v[i]=Math.max(1,this.v[i]-4*dt);const m=(to>this.d[i]?1:-1)*2.5*dt;this.d[i]+=m;if(this.follower(i))this.dodge[i]+=m;this.place(i);}}
      const near2=(this.x[i]-px)**2+(this.z[i]-pz)**2;if(near2<1.6*1.6){const dd=Math.sqrt(near2)||1e-3,ux=(this.x[i]-px)/dd,uz=(this.z[i]-pz)/dd,side=ux*rx+uz*rz;
        const m=(Math.abs(side)>.2?Math.sign(side):(wr-this.d[i]>wl+this.d[i]?1:-1))*Math.min(1.6-dd,3*dt);this.d[i]+=m;if(this.follower(i))this.dodge[i]+=m;this.place(i);}}}   // a quick step aside, never a jump
  follower(i){const gi=this.grp[i];return gi>=0&&this.groups[gi].lead!==i&&this.st[i]===DO.ski;}
  // two who touch step apart: on a run sideways across it, off it straight away; those standing in line keep their places
  apart(i,j,dx,dz,d2){const dd=Math.sqrt(d2)||1e-3,push=1.1-dd,ux=dx/dd,uz=dz/dd;
    for(const[a,sg]of[[i,-1],[j,1]]){const st=this.st[a];if(st===DO.line||st===DO.ride)continue;const ax=ux*sg,az=uz*sg;
      if(st<=DO.wait){const p=this.paths[this.pi[a]],k=this.at(p,this.s[a])[0],rx=-p.tz[k],rz=p.tx[k],lat=ax*rx+az*rz,m=(Math.abs(lat)>.15?Math.sign(lat):this.d[a]>=0?-1:1)*push;this.d[a]+=m;if(this.follower(a))this.dodge[a]+=m;this.place(a);}
      else{this.x[a]+=ax*push;this.z[a]+=az*push;}}}
  // ---------- the player running into someone (ski.js asks; nothing here moves the player)
  // the person the player's skis reach: the nearest within r of x, z, standing up on the snow, or null
  touch(x,y,z,r){const D=this.data;let best=-1,bd=r*r;for(let i=0;i<this.n;i++){const o=i*REC,p=D[o+6];if(p===POSE.chair||p===POSE.fallen||D[o+11]<.5||Math.abs(D[o+1]-y)>1.2)continue;
      const dx=D[o]-x,dz=D[o+2]-z,d2=dx*dx+dz*dz;if(d2<bd){bd=d2;best=i;}}
    if(best<0)return null;const o=best*REC,dx=D[o]-x,dz=D[o+2]-z;return{i:best,dx,dz,d:Math.sqrt(bd)};}
  // they go down, slide a little the way they were going, lie there a moment and get up. Walkers are their module's to knock down
  knock(i,v,vn){if(i>=this.N){this.walkers?.bump?.(i-this.N,[v[0],v[2]]);return;}const st=this.st[i];if(st>DO.wait||st===DO.fallen||st===DO.up)return;
    const r=this.rnd;this.st[i]=DO.fallen;this.v[i]=Math.min(5,Math.max(this.v[i],vn*.5));this.tm[i]=this.age[i]+3+r()*4;this.ph[i]=(r()*4|0)/4+.125;}
  // ---------- the records the picture reads
  write(){const D=this.data,g=this.G.place.ground,e=this.eye,slow=this.G.R?.q?.slow>1,P=this.pc?.length===this.N?this.pc:(this.pc=new Float32Array(this.N));let o=0;
    for(let i=0;i<this.N;i++,o+=REC){const x=this.x[i],z=this.z[i],dx=x-e[0],dz=z-e[2],d2=dx*dx+dz*dz,st=this.st[i],y=this.yaw[i],riding=st===DO.ride&&!this.lifts[this.li[i]]?.tow;
      let pose,ph,lean=this.lean[i],pitch;
      if(riding){pose=POSE.chair;ph=(this.age[i]/3)%1;pitch=this.pitch[i];lean=this.roll[i];}
      else{const turn=(i+this.ticks)%(slow&&d2>NEAR*NEAR?6:3)===0,fresh=turn||!slow||d2<1600;    // at a level that goes slow, over 40 m off, footing and slope in turns
        if(fresh&&(d2<EXACT*EXACT||turn))this.y[i]=g.height(x,z);
        if(d2<NEAR*NEAR){if(fresh){const hx=Math.sin(y),hz=-Math.cos(y);P[i]=Math.atan((g.height(x+hx,z+hz)-g.height(x-hx,z-hz))/2);}pitch=P[i];}
        else if(st<=DO.wait){const p=this.paths[this.pi[i]],k=this.at(p,this.s[i])[0];pitch=-Math.atan(p.fall[k]*Math.cos(st?1.35:this.al[i]));}else pitch=0;
        if(st===DO.ski){const p=this.paths[this.pi[i]],k=this.at(p,this.s[i])[0];pose=this.turn(i)<.08?(this.v[i]<1.7&&p.fall[k]<this.mu[i]+.02?POSE.pole:POSE.straight):this.pl[i]?POSE.plough:POSE.ski;
          ph=pose===POSE.pole?(this.age[i]/1.1)%1:this.phi[i]/TAU;}
        else if(st===DO.fallen){pose=POSE.fallen;ph=this.ph[i];}else if(st===DO.up){pose=POSE.up;ph=cl(1-(this.tm[i]-this.age[i])/2.5,0,1);}
        else if(st===DO.ride){pose=POSE.tow;ph=(this.age[i]/2.5)%1;}
        else if(st===DO.off&&this.ts[i]>0){pose=POSE.off;ph=this.ph[i];}
        else if(st===DO.toLine||st===DO.line||st===DO.toRun||st===DO.off){pose=this.side[i]?(st===DO.toRun||st===DO.off?POSE.straight:POSE.pole):POSE.stand;ph=this.ph[i];}
        else{pose=POSE.stand;ph=(this.age[i]/4)%1;}}
      this.pitch[i]=pitch;D[o]=x;D[o+1]=this.y[i];D[o+2]=z;D[o+3]=y;D[o+4]=pitch;D[o+5]=lean;D[o+6]=pose;D[o+7]=ph;D[o+8]=this.look[i];
      D[o+9]=st===DO.stop||st===DO.up||st===DO.wait||st===DO.line&&!this.side[i]?0:this.v[i];D[o+10]=this.ht[i];D[o+11]=this.fade[i];}
    let n=this.N;if(this.walkers?.write)n+=this.walkers.write(D,n,this.cap-n)|0;this.n=n;}
}
