// A run as a line down the hill: where you are along it, where it goes next, and a skier who can follow it.
import {wrap} from './ski.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x;
export class Route{
  constructor(r){this.name=r.name;this.r=r;this.p=r.points;this.i=0;this.len=[0];for(let i=1;i<this.p.length;i++)this.len.push(this.len[i-1]+Math.hypot(this.p[i][0]-this.p[i-1][0],this.p[i][1]-this.p[i-1][1]));this.total=this.len.at(-1);this.off=0;}
  locate(x,z){let b=1e12,k=this.i;const wide=this.off>60,n=this.p.length,a=wide?0:Math.max(0,this.i-6),e=wide?n:Math.min(n,this.i+12);for(let i=a;i<e;i++){const d=(this.p[i][0]-x)**2+(this.p[i][1]-z)**2;if(d<b){b=d;k=i;}}this.i=k;this.off=Math.sqrt(b);return k;}
  at(s){s=cl(s,0,this.total);let i=0,j=this.len.length-1;while(j-i>1){const m=(i+j)>>1;if(this.len[m]<=s)i=m;else j=m;}const t=(s-this.len[i])/((this.len[i+1]-this.len[i])||1),a=this.p[i],b=this.p[i+1]||a;return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.atan2(b[0]-a[0],-(b[1]-a[1]))];}
  get left(){return this.total-this.len[this.i];}
}
export class Pilot{
  constructor(route,v=12){this.r=route;this.v=v;this.t=0;}
  drive(s,dt){this.t+=dt;const r=this.r,v=s.speed;r.locate(s.x[0],s.x[2]);const q=r.at(r.len[r.i]+9+v*1.35),n=s.n,sl=Math.hypot(n[0],n[2])/n[1];const yaw=Math.atan2(q[0]-s.x[0],-(q[1]-s.x[2]));
    const sw=cl(sl*2.4,0,.85)*cl(1-(r.off-4)/9,0,1)*cl((v-4)/5,0,1),A=yaw+Math.sin(this.t*1.25)*sw;let a=A;
    // look ahead for trees, and anything an era has built, and lean the line around them
    const g=s.g;if(g.trees||g.solids){const R=7+v*1.5,hx=Math.sin(s.yaw),hz=-Math.cos(s.yaw),T=[];if(g.trees)g.near(s.x[0]+hx*R*.5,s.x[2]+hz*R*.5,R*.62,(k,d,dx,dz,h)=>{const x=dx+hx*R*.5,z=dz+hz*R*.5;if(g.height(s.x[0]+x,s.x[2]+z)+h>s.x[1]-1)T.push([x,z,1.5+h*.06]);});
      if(g.solids)g.hard(s.x[0]+hx*R*.5,s.x[2]+hz*R*.5,R*.62,(d,nx,nz,top,o)=>{if(top>s.x[1]-.5)T.push([o.x-s.x[0],o.z-s.x[2],1.3+(o.k==='post'?o.r:Math.hypot(o.hw,o.hd))]);});
      if(T.length){let b=1e9;for(let o=-1.3;o<=1.31;o+=.1){const h=A+o,x=Math.sin(h),z=-Math.cos(h);let c=Math.abs(o)*.55+Math.abs(wrap(h-s.yaw))*.25;for(const t of T){const f=t[0]*x+t[1]*z,l=Math.abs(t[0]*z-t[1]*x);if(f>-1&&f<R)c+=Math.max(0,1-l/(t[2]+f*.05))*(1.4-f/R)*3;}if(c<b){b=c;a=h;}}this.dodge=Math.abs(a-A);}else this.dodge=0;}
    let e=wrap(a-s.yaw);
    // with the line behind you, as after landing backwards, go round one way and keep to it, instead of changing your mind at 180°
    if(Math.abs(e)>2.2)e=(this.round??=e<0?-1:1)*Math.abs(e);else if(Math.abs(e)<1.4)this.round=undefined;
    const want=this.v*(1.12-.45*sl)*(1-.35*Math.min(1,(this.dodge||0)*1.5));
    return{steer:cl(e*2.1-s.w*.35,-1,1),brake:cl((v-want)*.22,0,.8)*(v>4),tuck:0,push:v<3.6?1:0,jump:0};}
}
// Joins a run to the ones below it, so the line goes on to the foot of the mountain.
export function onward(i,runs,g){const r=runs[i],P=r.points.slice(),used=new Set([i]),H=q=>g.height(q[0],q[1]);let own=P.length;const smooth=(a,b)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(l/5);let lo=1e9;for(let i=0;i<=n;i++){const y=H([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);if(y>lo+1.2)return false;lo=Math.min(lo,y);}return true;};
  for(let n=0;n<6;n++){const e=P.at(-1),he=H(e);let best=null;runs.forEach((q,j)=>{if(used.has(j))return;const Q=q.points,end=H(Q.at(-1));if(end>he-14)return;for(let k=0;k<Q.length-2;k++){const d=Math.hypot(Q[k][0]-e[0],Q[k][1]-e[1]),h=H(Q[k]);if(d<130&&h<he+1&&smooth(e,Q[k])){let ln=0;for(let m=k+1;m<Q.length;m++)ln+=Math.hypot(Q[m][0]-Q[m-1][0],Q[m][1]-Q[m-1][1]);const s=(he-end)-d*.5-ln*.09;if(!best||s>best.s)best={s,j,k,d};}}});if(!best||best.s<8)break;used.add(best.j);P.push(...runs[best.j].points.slice(best.k+(best.d<25?1:0)));}
  // then simply downhill until it flattens
  let e=P.at(-1);for(let n=0;n<60;n++){const s=14,gx=(g.spline(e[0]+s,e[1])-g.spline(e[0]-s,e[1]))/(2*s),gz=(g.spline(e[0],e[1]+s)-g.spline(e[0],e[1]-s))/(2*s),l=Math.hypot(gx,gz);if(l<.045)break;const a=P[P.length-2]||e,b=[e[0]-a[0],e[1]-a[1]],bl=Math.hypot(...b)||1;let d=[-gx/l*.6+b[0]/bl*.4,-gz/l*.6+b[1]/bl*.4];const dl=Math.hypot(...d);d=[d[0]/dl,d[1]/dl];const c=[e[0]+d[0]*s,e[1]+d[1]*s];if(H(c)>H(e)-.2||Math.max(Math.abs(c[0]),Math.abs(c[1]))>g.H-160)break;let bad=0;g.near(c[0],c[1],3,()=>bad++);if(bad>1)break;
    // and it ends at the base: never out on a plowed road or lot, nor against a building
    if(g.flat&&g.flatAt(c[0],c[1])>.2)break;if(g.solids){let b=0;g.hard(c[0],c[1],3,()=>b++);if(b)break;}P.push(c);e=c;}
  // no long gaps, so there is always a next point close by
  const D=[P[0]];let o2=own;for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/13);for(let k=1;k<=n;k++)D.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);if(i===own-1)o2=D.length;}
  return{...r,points:D,own:o2};}
