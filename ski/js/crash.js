// A real fall: the body becomes fifteen joints tied together, thrown with the speed it had, and the snow does the rest.
import {G} from './ski.js';import {rand} from './rand.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x;
// joints: 0 hips 1 chest 2 head 3,4 shoulders 5,6 elbows 7,8 hands 9,10 hip joints 11,12 knees 13,14 feet
const J=[[0,0,0],[0,.46,.04],[0,.78,.06],[-.19,.44,.02],[.19,.44,.02],[-.34,.20,.16],[.34,.20,.16],[-.33,.10,.42],[.33,.10,.42],[-.10,-.04,0],[.10,-.04,0],[-.14,-.42,.20],[.14,-.42,.20],[-.14,-.82,.02],[.14,-.82,.02]];
const RAD=[.17,.18,.13,.10,.10,.06,.06,.07,.07,.13,.13,.08,.08,.10,.10],W=[1,.9,2.2,1.6,1.6,4,4,6,6,1.4,1.4,2.2,2.2,3,3];
const L=[[0,1],[1,2],[1,3],[1,4],[3,4],[0,3],[0,4],[3,5],[4,6],[5,7],[6,8],[0,9],[0,10],[9,10],[9,11],[10,12],[11,13],[12,14],[2,3],[2,4],[1,9],[1,10]];
const SOFT=[[7,8,.30,1.5],[13,14,.16,1.0],[2,0,.60,.86],[11,12,.12,.8],[13,9,.38,.86],[14,10,.38,.86],[7,3,.20,.60],[8,4,.20,.60],[13,1,.60,1.32],[14,1,.60,1.32]]; // nearest and furthest two joints may get
export class Ragdoll{
  constructor(ground,sk,why){this.g=ground;this.t=0;this.still=0;this.events=[];this.acc=0;const{f,r}=sk.frame(),v=sk.v,sp=Math.hypot(...v);const y=sk.yaw,F=[Math.sin(y),0,-Math.cos(y)],R=[Math.cos(y),0,Math.sin(y)];
    const o=[sk.x[0],sk.x[1]+.88-sk.crouch*.5,sk.x[2]];this.p=J.map(j=>[o[0]+R[0]*j[0]+F[0]*j[2],o[1]+j[1],o[2]+R[2]*j[0]+F[2]*j[2]]);this.rest=L.map(([a,b])=>Math.hypot(J[a][0]-J[b][0],J[a][1]-J[b][1],J[a][2]-J[b][2]));
    // thrown forward over the tips, with a twist that depends on how you were leaning; back off whatever you ran into
    const pitch=(why==='tree'||why==='post'||why==='wall'?-2.0:4.2)+Math.min(4.5,sp*.20),yaw=(rand()-.5)*3+sk.w,roll=sk.lean*-3+(rand()-.5)*3;const dt=1/240;
    this.q=this.p.map((p,i)=>{const d=[p[0]-o[0],p[1]-o[1],p[2]-o[2]];const w=[R[0]*-pitch+F[0]*roll,yaw,R[2]*-pitch+F[2]*roll];const u=[w[1]*d[2]-w[2]*d[1],w[2]*d[0]-w[0]*d[2],w[0]*d[1]-w[1]*d[0]];return p.map((x,k)=>x-(v[k]+u[k])*dt);});
    this.skis=[0,1].map(k=>({on:true}));this.loose=sp>9||why==='twist';this.vel=v.slice();}
  get hip(){return this.p[0];}
  get speed(){return Math.hypot(...this.vel);}
  step(t){this.acc=Math.min(this.acc+t,.06);while(this.acc>=1/240){this.acc-=1/240;this.tick(1/240);}}
  tick(dt){this.t+=dt;const p=this.p,q=this.q,g=this.g,n=p.length,pw=g.powder,old=p[0].slice();
    for(let i=0;i<n;i++){const a=p[i],b=q[i];for(let k=0;k<3;k++){const v=(a[k]-b[k])*(1-.02*dt);b[k]=a[k];a[k]+=v+(k===1?-G*dt*dt:0);}}
    for(let it=0;it<5;it++){
      for(let k=0;k<L.length;k++)this.tie(L[k][0],L[k][1],this.rest[k],this.rest[k],1);
      for(const[a,b,lo,hi]of SOFT)this.tie(a,b,lo,hi,.55);
      if(it===1||it===4)for(let i=0;i<n;i++)this.ground(i,dt,it===4);}
    if(g.trees)for(const i of[0,1,2,11,12]){const a=p[i];g.near(a[0],a[2],1.4,(k,d,dx,dz,s)=>{const R=RAD[i]+.12+.012*s;if(d<R&&a[1]<g.height(a[0]+dx,a[2]+dz)+s*.9){const u=d||1e-3;a[0]-=dx/u*(R-d);a[2]-=dz/u*(R-d);const vx=a[0]-q[i][0],vz=a[2]-q[i][2],vn=(vx*dx+vz*dz)/u;if(vn>0){q[i][0]+=dx/u*vn*1.3;q[i][2]+=dz/u*vn*1.3;if(vn/dt>3&&this.t-(this.lt||0)>.3){this.lt=this.t;this.events.push({t:'thud',p:a.slice(),hit:vn/dt,k,s});}}}});}
    // every joint stays outside anything solid, so the body never ends up inside a wall
    if(g.solids)for(let i=0;i<n;i++){const a=p[i],R=RAD[i]+.02;g.hard(a[0],a[2],R,(d,nx,nz,top,o)=>{if(a[1]>top+RAD[i]||a[1]<o.y0-RAD[i])return;a[0]+=nx*(R-d);a[2]+=nz*(R-d);const vn=(a[0]-q[i][0])*nx+(a[2]-q[i][2])*nz;
      if(vn<0){q[i][0]+=nx*vn*1.3;q[i][2]+=nz*vn*1.3;if(-vn/dt>3&&this.t-(this.lt||0)>.3){this.lt=this.t;this.events.push({t:'thud',p:a.slice(),hit:-vn/dt});}}});}
    this.vel=[0,1,2].map(k=>this.vel[k]*.9+(p[0][k]-old[k])/dt*.1);if(this.speed<.55+Math.max(0,this.t-3)*.35&&this.t>1)this.still+=dt;else this.still=0;this.done=this.still>.55||this.t>9;}
  tie(a,b,lo,hi,k){const p=this.p[a],q=this.p[b],dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],d=Math.hypot(dx,dy,dz)||1e-5,t=cl(d,lo,hi);if(t===d)return;const m=(d-t)/d*k,s=1/(W[a]+W[b]),u=m*W[a]*s,v=m*W[b]*s;p[0]+=dx*u;p[1]+=dy*u;p[2]+=dz*u;q[0]-=dx*v;q[1]-=dy*v;q[2]-=dz*v;}
  ground(i,dt,last){const a=this.p[i],b=this.q[i],g=this.g,sink=(.02+.09*g.powder),h=g.height(a[0],a[2])+RAD[i]-sink,d=h-a[1];if(d<=0){if(-d<sink&&last){const c=1-dt*(1.2+5*g.powder);for(const k of[0,1,2])b[k]=a[k]-(a[k]-b[k])*c;}return;}
    const e=.3,hx=g.height(a[0]-e,a[2])-g.height(a[0]+e,a[2]),hz=g.height(a[0],a[2]-e)-g.height(a[0],a[2]+e),l=Math.hypot(hx,2*e,hz),N=[hx/l,2*e/l,hz/l],push=d*N[1];
    let v=[a[0]-b[0],a[1]-b[1],a[2]-b[2]];const vn=v[0]*N[0]+v[1]*N[1]+v[2]*N[2];for(let k=0;k<3;k++)a[k]+=N[k]*push;
    if(last){const hit=-vn/dt;if(hit>2.2&&this.t-(this.lp||-1)>.11){this.lp=this.t;this.events.push({t:'puff',p:a.slice(),hit});}
      const rk=g.rock(a[0],a[2]),mu=(.30+.35*g.powder)*(1-rk*.3),t=[v[0]-N[0]*vn,v[1]-N[1]*vn,v[2]-N[2]*vn],tl=Math.hypot(...t)||1e-9,drop=Math.min(tl,mu*(Math.max(0,-vn)*1.0+G*dt*dt)+tl*dt*(.35+1.6*g.powder));const bn=vn<0?-vn*.12:vn;for(let k=0;k<3;k++)b[k]=a[k]-(t[k]*(1-drop/tl)+N[k]*bn);}}
}
