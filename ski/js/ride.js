// Riding a lift back up, kept very simple. Near a loading spot one key gets you on and the next chair picks you up. You sit and look around
// while it climbs. At the top you slide off and are skiing again. The same key skips ahead to the top.
// The one rule: nothing but you turns the skis. On a lift the lift carries you, because you chose it, and that ends the moment you're off.
// Nothing here draws. G.ownChair says which chair is yours and where; the body sits with body.sit(seat), from js/skeleton.js.
import {nearLift,PLAYER} from './lifts.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l];},mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
// the lift you could get on from here, if any: close to a loading spot, standing and slow
export function liftNear(G){if(G.chair||G.doll||!G.place.lifts?.length)return null;const s=G.s;if(s.speed>7||s.air>0)return null;return nearLift(G.place.lifts,s.x[0],s.x[2],14,s.yaw);}
// what the hint says, and what the key does
export function liftHint(G){if(G.chair)return G.chair.phase==='ride'&&!G.chair.L.tow?'Skip to the top':null;const n=liftNear(G);return n?`Ride ${n.lift.name} up`:null;}
export function liftKey(G){if(G.chair){G.chair.skip(G);return true;}const n=liftNear(G);if(!n)return false;G.chair=new Ride(G,n.lift);return true;}
export class Ride{
  constructor(G,L){this.L=L;const t=G.lt??=0;this.phase='wait';this.blend=0;G.events.push({t:'board',lift:L.id});
    // stand on the loading line under seat 0 of the next chair that has it free, facing up the line, and keep it. A short dimming covers the few steps there
    const s=G.s;if(L.tow){this.at=2;const p=L.onTow(2);this.put(G,p.x,p.z,L.yaw);this.phase='ride';}
    else{const n=L.nextFree(t,0)||L.next(t),p=L.place(0);this.k=n.k;this.due=t+n.wait;L.take(this.k,0,PLAYER);this.put(G,p.x,p.z,L.yaw);}
    if(G.R.look)G.R.look.fade=Math.min(G.R.look.fade,.4);s.in={steer:0,brake:0,tuck:0,push:0,jump:0};}
  // the seat is yours until you're off, or put somewhere else (Game.put calls this)
  done(){if(this.k!=null&&!this.L.tow&&this.L.who(this.k,0)===PLAYER)this.L.leave(this.k,0);}
  put(G,x,z,yaw){const f=G.R.look?.fade;G.put(x,z,yaw);if(G.R.look&&f!==undefined)G.R.look.fade=f;G.chair=this;G.ri=-1;G.run=null;}
  towAt(a){const p=this.L.onTow(a);return[p.x,p.z];}
  // one step of the world while on the lift: everything Game.step does, except that the lift moves you
  step(G,dt,inp){const s=G.s,g=G.place.ground,L=this.L;G.t+=dt;G.lt=(G.lt||0)+dt;G.runT+=dt;const E=G.E=G.look.step(dt),gust=1+.35*Math.sin(G.t*.37)*Math.sin(G.t*.23+1);G.wind=E.windV=[E.wind*gust,0,E.wind*gust*.35];s.wind=mul(G.wind,.35);s.pow=g.powder;
    const Lk=G.R.look;if(Lk){Lk.fade=Math.min(1,Lk.fade+dt*1.3);Lk.flash=Math.max(0,Lk.flash-dt*.9);}
    this.blend=Math.max(0,this.blend-dt*1.4);const t=G.lt;
    if(L.tow)this.towStep(G,dt);
    else if(this.phase==='wait'){s.v=[0,0,0];s.x[1]=g.height(s.x[0],s.x[2]);s.n=s.normal(s.x[0],s.x[2]);G.body.full=G.view!=='eyes';G.body.pose(s,dt,s.in);G.at=[s.x[0],s.x[2]];G.eye(dt,null);G.body.arms?.(s,dt,s.in,G.view==='eyes'?G.fp:null);
      if(t>=this.due){this.phase='ride';this.from={...G.cam};this.blend=1;G.events.push({t:'seat',lift:L.id});this.seated(G,0,inp,t);}}
    else this.seated(G,dt,inp,t);
    G.spray.step(dt,G.wind);G.flakes.step(dt,G.cam.p,G.camV||[0,0,0],G.wind,E.snow);E.guide=[0,0,0,0];E.route=null;
    if(this.phase==='ride'&&!L.tow&&((L.pos(this.k,t)%L.loop+L.loop)%L.loop)>=L.unload)this.off(G);}
  // sitting: the seat's frame from the lift, your body on it, your eyes where your body says
  seated(G,dt,inp,t){const L=this.L,s=G.s,S=this.seat=L.seat(this.k,t,G.E?.wind||0),B=G.body;
    if(B.sit)B.sit(S,dt,inp);else B.eye=add(add(S.p,S.u,.78),S.f,.08); // a body that can't sit yet still gets an eye in the right place
    B.full=G.view!=='eyes'||this.blend>0; // first person only once the view is inside the head
    s.x=S.p.slice();s.v=mul(S.f,L.v);s.air=1;s.yaw=Math.atan2(S.f[0],-S.f[2]);s.n=[0,1,0];G.at=[s.x[0],s.x[2]];G.ownChair={lift:L,k:this.k,frame:S};
    // the chair sways; how much of that reaches the eye follows the setting for head tilt in turns
    const k=G.calm??.6,u0=norm(mix([0,1,0],S.u,k)),f0=norm(sub(S.f,mul(u0,dot(S.f,u0)))),r0=cross(f0,u0),a=G.gaze[0],b=cl(G.gaze[1]-.12,-1.3,1.2);
    let f=norm(add(add(mul(f0,Math.cos(a)*Math.cos(b)),r0,Math.sin(a)*Math.cos(b)),u0,Math.sin(b))),r=norm(cross(f,u0)),u=cross(r,f);
    // the head turns to look where you look, which puts the eye, as when skiing; then the hands go to the bar
    if(B.sit){B.look?.(G.view==='eyes'?{f,u}:null,dt);B.arms?.(null,dt,{});}
    let p=B.eye?B.eye.slice():add(S.p,S.u,.78);
    if(G.view!=='eyes'){const back=add(add(p,mul(f,-4.2)),u0,1.2);p=G.place.ground.clip(S.p,back);f=norm(sub(add(S.p,S.u,.6),p));r=norm(cross(f,[0,1,0]));u=cross(r,f);}
    let cam={p,f,r,u};if(this.blend>0&&this.from){const q=ss(0,1,this.blend),A=this.from;f=norm(mix(cam.f,A.f,q));r=norm(cross(f,mix(cam.u,A.u,q)));cam={p:mix(cam.p,A.p,q),f,r,u:cross(r,f)};}
    const old=G.cam.p;G.cam=cam;G.camV=dt>0?mul(sub(cam.p,old),1/dt):[0,0,0];if(len(G.camV)>90)G.camV=[0,0,0];G.fp={p:cam.p,f:cam.f,r:cam.r,u:cam.u};}
  // a rope tow pulls you along the snow on your own skis
  towStep(G,dt){const L=this.L,s=G.s,g=G.place.ground;this.at=Math.min(L.L-2.5,this.at+L.v*dt);const[x,z]=this.towAt(this.at),y=g.height(x,z);
    s.v=[L.u[0]*L.v,0,L.u[1]*L.v];s.x=[x,y,z];s.yaw=L.yaw;s.n=s.normal(x,z);s.air=0;s.in.tuck=0;G.body.full=G.view!=='eyes';G.body.pose(s,dt,s.in);G.at=[x,z];G.eye(dt,null);G.body.arms?.(s,dt,s.in,G.view==='eyes'?G.fp:null);
    const h=add([x,y,z],[L.u[0],0,L.u[1]],.55);G.ownRope={a:add(h,[L.u[0],.95,L.u[1]],-3),b:add(h,[L.u[0],.95,L.u[1]],3),lift:L};if(this.at>=L.L-2.5)this.off(G);}
  // the key on the lift: skip ahead to the top, on a chair that is already nearly there and has seat 0 free
  skip(G){const L=this.L;if(L.tow||this.phase!=='ride')return;const t=G.lt,want=L.unload-24;let best=this.k,w=1e9;for(let k=0;k<L.count;k++){if(k!==this.k&&L.who(k,0)!==-1)continue;const a=((L.pos(k,t)%L.loop)+L.loop)%L.loop,d=want-a;if(d>0&&d<w){w=d;best=k;}}
    if(best===this.k)return;this.done();this.k=best;L.take(best,0,PLAYER);this.blend=0;if(G.R.look)G.R.look.fade=0;G.events.push({t:'skip',lift:L.id});}
  // off at the top: slide down the ramp, skiing again
  off(G){const L=this.L,p=L.tow?L.onTow(L.L-2.5):L.off(0),yaw=p.yaw,from={...G.cam};
    this.done();G.chair=null;G.ownChair=null;G.ownRope=null;const f=G.R.look?.fade;G.put(p.x,p.z,yaw);if(G.R.look&&f!==undefined)G.R.look.fade=f;G.ri=-1;G.run=null;
    const s=G.s,v=L.tow?2.6:2.2;s.v=[Math.sin(yaw)*v,0,-Math.cos(yaw)*v];G.from=from;G.back=1;G.events.push({t:'off',lift:L.id});}
  // behind the menu, or paused: the chair holds still while the lifts do
  idle(G,dt,frozen){const E=G.E=G.look.step(dt);G.t+=dt;if(!frozen)G.lt=(G.lt||0)+dt;G.wind=E.windV=[E.wind,0,E.wind*.35];const Lk=G.R.look;if(Lk){Lk.fade=Math.min(1,Lk.fade+dt*1.3+(frozen?1:0));Lk.flash=0;}
    if(this.phase==='ride'&&!this.L.tow){if(G.view==='orbit'){G.body.full=true;G.at=[G.s.x[0],G.s.x[2]];G.eye(dt,null);}else this.seated(G,0,G.s.in,G.lt);}
    else{G.at=[G.s.x[0],G.s.x[2]];G.body.full=G.view!=='eyes';G.body.pose(G.s,dt,G.s.in);G.eye(dt,null);}
    G.flakes.step(dt,G.cam.p,[0,0,0],G.wind,E.snow);E.guide=[0,0,0,0];E.route=null;G.events.length=0;}
}
