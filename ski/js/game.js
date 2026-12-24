// The run itself: joins the skier, the mountain, the sky and the eye. Knows nothing about the web page around it.
import {Crowd} from './crowd.js';import {Renderer} from './render.js';import {Look,sunAt} from './look.js';import {Skier,STYLE,SKIS,wrap} from './ski.js';import {Snow} from './snow.js';import {Ragdoll} from './crash.js';import {Route,Pilot,onward} from './route.js';import {Body} from './body.js';import {Tracks,Spray,Flakes} from './fx.js';import {FILMS} from './film.js';import {V} from './gl.js';import {getUp} from './pick.js';
// how far past the ski area's edge you may ski before the picture fades and you stand inside again
export const OUT=60;
const {add,sub,mul,dot,cross,norm,mix}=V,cl=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);},ez=(dt,k)=>1-Math.exp(-dt*k);
export class Game{
  // make: builds a different renderer for the place (the new picture, js/draw/stage.js). That renderer also brings its own body, tracks, spray and snowfall
  constructor(gl,place,q,make){this.place=place;this.R=make?make(place,q):new Renderer(gl,place,q);const K=this.R.kit||{};this.look=new Look(place.place,place.ground);this.s=new Skier(place.ground);this.snow=this.s.snow=new Snow(place);this.body=K.body||new Body(this.R);this.tracks=K.tracks||new Tracks(this.R);this.spray=K.spray||new Spray(this.R);this.flakes=K.flakes||new Flakes(this.R);
    this.runs=[];this.run=null;this.gaze=[0,0];this.view='eyes';this.guide=0;this.calm=.6;this.events=[];this.t=0;this.mode='free';this.cam={p:[0,0,0],f:[0,0,-1],r:[1,0,0],u:[0,1,0]};this.lean=0;this.wind=[0,0,0];this.runT=0;this.fovK=0;
    this.chair=null;this.lt=0;this.crowd=make?new Crowd(this):null;} // a lift you are riding (ride.js), and the lifts' own clock, which stops while the game is paused; the people on the mountain (crowd.js), in the new picture only
  load(){this.R.load();if(!this.R.kit)for(const e of[this.body,this.tracks,this.spray,this.flakes])e.load();}
  help(k){this.style=k;this.s.style=STYLE[k]||STYLE.easy;}
  skis(k){this.s.skis=SKIS[k]||SKIS.shaped;}
  film(id){this.R.film=FILMS.find(f=>f.id===id)||FILMS[0];}
  depth(v){const G=this.place.ground;if(Math.abs(G.snow-v)<.004)return;G.depth(v);this.R.snow();this.tracks.wipe();const s=this.s;s.x[1]=G.height(s.x[0],s.x[2]);}
  // the hour when the sun lies most beautifully along a run: low, but reaching the snow
  best(i){const g=this.place.ground,P=this.place.runs[i].points,H=g.heights,n=g.size,c=g.cell,h=(x,z)=>{const u=Math.round(x/c+n/2-.5),v=Math.round(z/c+n/2-.5);return u<0||v<0||u>=n||v>=n?0:H[v*n+u];};let b=null;
    for(let t=7.5;t<=17.51;t+=.25){const q=sunAt(this.place.place,t);if(q.e<4)continue;const L=Math.hypot(q.d[0],q.d[2]),k=q.d[1]/L,dx=q.d[0]/L,dz=q.d[2]/L;let lit=0,m=0;for(let j=0;j<P.length;j+=2){m++;const[x,z]=P[j],y=h(x,z)+3;let ok=1;for(let s=12;s<1500;s*=1.12)if(h(x+dx*s,z+dz*s)>y+s*k){ok=0;break;}lit+=ok;}const v=lit/m*(1-.012*Math.abs(q.e-16));if(!b||v>b.v)b={v,t,lit:lit/m};}return b||{t:12.25,lit:0};}
  // the top of a run: the first spot that really goes downhill, facing the way it goes
  start(i){const r=this.run=this.runs[i]??=new Route(onward(i,this.place.runs,this.place.ground));this.ri=i;let k=0;const g=this.place.ground;for(;k<Math.min(16,r.p.length-3);k++){const a=r.p[k],b=r.p[k+2];if((g.height(a[0],a[1])-g.height(b[0],b[1]))/Math.hypot(a[0]-b[0],a[1]-b[1])>.10)break;}if(k>=Math.min(16,r.p.length-3))k=0;const a=r.p[k],b=r.p[Math.min(k+2,r.p.length-1)];r.i=k;r.off=0;this.pilot=new Pilot(r);this.put(a[0],a[1],Math.atan2(b[0]-a[0],-(b[1]-a[1])));const s=this.s,y=s.yaw;s.v=[Math.sin(y)*3.2,0,-Math.cos(y)*3.2];}
  drop(x,z){this.run=null;this.ri=-1;const s=this.s;s.place(x,z,0);const n=s.normal(x,z);this.put(x,z,Math.atan2(n[0],-n[2]));const y=s.yaw;s.v=[Math.sin(y)*2.5,0,-Math.cos(y)*2.5];}
  put(x,z,yaw){const s=this.s;[x,z]=this.place.ground.free(x,z,1.8,1.6);this.chair?.done?.();this.chair=null;this.ownChair=null;this.ownRope=null;s.place(x,z,yaw);this.home=[x,z,yaw];this.doll=null;this.camYaw=yaw;this.camPitch=null;this.gaze=[0,0];this.tracks.wipe();this.body.reset?.();if(this.spray)this.spray.k=0;this.lean=0;this.back=0;this.from=null;this.slope=undefined;this.fovK=0;this.runT=0;this.top=s.x[1];this.low=s.x[1];this.done=false;this.R.look.fade=0;this.up=0;this.vSm=null;this.spray.d.fill(0);
    this.snow.settle(this.look.hour,this.E||this.look.make(),this.place.ground.snow);}
  again(){if(this.ri>=0)this.start(this.ri);else this.put(...this.home);}
  // The edge of the ski area (js/area.js). Crossing it brings one hint ('area'). Well past it, or at the edge of the mapped ground, the picture
  // fades and you stand inside again, facing down the hill ('back'). A fall plays out first. Nothing here turns the skis while you ski
  edge(dt,g){const A=this.place.area,s=this.s,p=this.doll?this.doll.hip:s.x,lim=g.H-120,d=A?A.out(p[0],p[2]):-1e9,far=d>OUT||Math.abs(p[0])>lim||Math.abs(p[2])>lim;
    if(d>0&&!this.outside){this.outside=true;if(!(this.t-this.hinted<25)){this.hinted=this.t;this.events.push({t:'area'});}}else if(d<-12)this.outside=false;
    if(this.doll){this.gone=0;return;}if(!this.gone&&far)this.gone=1e-3;
    if(this.gone){this.gone+=dt*2.2;this.R.look.fade=Math.min(this.R.look.fade,Math.max(0,1-this.gone));if(this.gone>=1)this.inside();}}
  // stand inside the ski area again: the nearest place in, clear of trees, facing down the hill. The run, its time and its numbers carry on
  inside(){const A=this.place.area,g=this.place.ground,s=this.s,[bx,bz]=A?A.back(s.x[0],s.x[2]):[s.x[0],s.x[2]],[x,z]=g.free(bx,bz,1.8,1.6),n=s.normal(x,z),yaw=Math.atan2(n[0],-n[2]),keep=[s.dist,s.top];
    s.place(x,z,yaw);[s.dist,s.top]=keep;this.gone=0;this.outside=false;this.camYaw=yaw;this.camPitch=null;this.gaze=[0,0];this.lean=0;this.back=0;this.from=null;this.slope=undefined;this.vSm=null;this.body.reset?.();this.tracks.old=null;this.R.look.fade=0;this.events.push({t:'back'});}
  // ---------- one step of the world
  step(dt,inp){if(this.chair)return this.chair.step(this,dt,inp);const s=this.s,g=this.place.ground;this.t+=dt;this.lt+=dt;this.runT+=dt;const E=this.E=this.look.step(dt);this.snow.update(this.look.hour,E,g.snow);const gust=1+.35*Math.sin(this.t*.37)*Math.sin(this.t*.23+1);this.wind=E.windV=[E.wind*gust,0,E.wind*gust*.35];s.wind=mul(this.wind,.35);s.pow=g.powder;const L=this.R.look;L.fade=Math.min(1,L.fade+dt*1.3);L.flash=Math.max(0,L.flash-dt*(L.flash>.6?.5:.9));
    let slow=1;
    if(this.doll){const d=this.doll;slow=d.t<.75?.42:1;d.step(dt*slow);for(const e of d.events){this.spray.puff(e.p,d.vel,e.hit*(.5+g.powder),g);this.tracks.dent(e.p,.34,.05+.10*g.powder);if(e.k!==undefined&&e.t==='thud')this.shake(e.k,.7);this.events.push({t:'thump',hit:e.hit});}d.events.length=0;
      if(d.done&&!this.up)this.up=1e-3;if(this.up){this.up+=dt;if(this.up>.55&&!this.stood){this.stood=1;const p=d.hip,v=d.p;const y=Math.atan2(v[1][0]-v[0][0],-(v[1][2]-v[0][2]));let[x,z]=getUp(g,p[0],p[2]);const n=s.normal(x,z),a=Math.atan2(n[0],-n[2]);const c=[a+1.45,a-1.45].sort((q,w)=>Math.abs(wrap(q-this.camYaw))-Math.abs(wrap(w-this.camYaw)))[0];const keep=[s.dist,s.top];s.place(x,z,c);[s.dist,s.top]=keep;this.doll=null;this.up=0;this.stood=0;this.body.warm=0;this.from={...this.cam};this.back=1;this.tracks.old=null;this.events.push({t:'stand'});}}
    }else{const ride=this.mode==='ride'&&this.run;s.style=ride?{...STYLE.easy,tree:99,land:99}:STYLE[this.style]||STYLE.easy;if(ride)inp=this.pilot.drive(s,dt);Object.assign(s.in,inp);s.step(dt);
      for(const e of s.events){this.events.push(e);if(e.t==='land'&&e.hit>1.6)this.spray.puff(s.x,s.v,e.hit*(.6+1.2*g.powder),g);if(e.t==='brush'){this.shake(e.k,.22);}if(e.t==='bump')this.shake(e.k,.6);if(e.t==='tree')this.shake(e.k,1.3);
        if(e.t==='fall'){this.doll=new Ragdoll(g,s,e.why);this.stood=0;this.up=0;this.spray.puff(s.x,s.v,7+e.speed*.5,g);this.from={...this.cam};this.fell=0;L.flash=Math.min(.35,.1+.25*g.powder);}}s.events.length=0;}
    // the edge of the ski area
    this.edge(dt,g);
    this.low=Math.min(this.low,s.x[1]);const fall=this.doll;
    // the body and the eye are drawn at one place: where the skier is at this moment, between two steps of the skiing
    if(fall){this.body.tumble(fall,s);this.body.full=true;}else{const R=this.Pr=add(s.x,s.v,s.acc),gy=g.height(R[0],R[2]);if(s.air===0||R[1]<gy)R[1]=gy;this.body.pose(s,dt,s.in,R);}
    this.at=fall?[fall.hip[0],fall.hip[2]]:[s.x[0],s.x[2]];if(!fall){this.tracks.add(s,s.loose??g.powder);this.spray.ski(s,s.loose??g.powder,dt);}this.spray.step(dt*slow,this.wind);
    this.eye(dt,fall);if(!fall){this.body.full=this.view!=='eyes'||this.back>0;this.body.arms(s,dt,s.in);for(const e of this.body.events)if(e.t==='plant')this.tracks.dent(e.p,.045,.01+.05*g.powder);}this.body.events.length=0;
    this.flakes.step(dt,this.cam.p,this.camV||[0,0,0],this.wind,E.snow);this.line(E);}
  // the world going by while the skier stands still: behind the menu, and in the picture mode
  idle(dt,frozen){if(this.chair)return this.chair.idle(this,dt,frozen);if(!frozen)this.lt+=dt;const E=this.E=this.look.step(dt),s=this.s;this.snow.update(this.look.hour,E,this.place.ground.snow);this.t+=dt;this.wind=E.windV=[E.wind,0,E.wind*.35];s.pow=this.place.ground.powder;const L=this.R.look;L.fade=Math.min(1,L.fade+dt*1.3+(frozen?1:0));L.flash=0;const v=this.view;
    if(this.doll){this.body.full=true;this.body.tumble(this.doll,s);this.at=[this.doll.hip[0],this.doll.hip[2]];}else{this.at=[s.x[0],s.x[2]];this.body.full=v!=='eyes';if(!frozen){s.v=[0,0,0];s.n=s.normal(s.x[0],s.x[2]);}this.Pr=s.x.slice();this.body.pose(s,dt,s.in,this.Pr);}
    if(!frozen)this.back=0;this.eye(dt,v==='orbit'?null:this.doll);if(!this.doll)this.body.arms(s,dt,s.in);this.body.events.length=0;this.flakes.step(dt,this.cam.p,[0,0,0],this.wind,E.snow);this.line(E);this.events.length=0;}
  shake(k,q){const T=this.place.trees;if(!T)return;const x=T.x[k],z=T.z[k];this.spray.shed(x,T.y?T.y[k]:this.place.ground.height(x,z),z,T.s[k],q*(.3+this.place.ground.snow));this.events.push({t:'shed',q});}
  line(E){const r=this.run,s=this.s;E.guide=[0,0,0,0];E.route=null;if(!r)return;r.locate(s.x[0],s.x[2]);if(r.left<30&&!this.done){this.done=true;this.events.push({t:'done'});}
    if(this.mode==='line'&&!this.done){const a=new Float32Array(96),s0=r.len[r.i]-12;for(let i=0;i<24;i++){const q=r.at(s0+i*17);a.set([q[0],q[1],s0+i*17,0],i*4);}E.route=a;E.guide=[1,.75,1.0,1.42];}}
  // ---------- where the eye is: in the skier's head, which turns to look where the view looks
  eye(dt,fall){const s=this.s,H=this.R.look,old=this.cam.p,g=this.place.ground;const P=this.Pr||s.x;
    const sp=s.speed;this.camYaw+=wrap(s.yaw+cl(s.w*.16,-.22,.22)-this.camYaw)*ez(dt,s.air>0?9:11);
    const hd=[Math.sin(this.camYaw),0,-Math.cos(this.camYaw)],n=s.n,sl=Math.atan2(n[0]*hd[0]+n[2]*hd[2],n[1]);this.slope=(this.slope??sl)+(sl-(this.slope??sl))*ez(dt,3.2);
    const pt=cl(-this.slope*.82-.165+(s.air>.25?-.07:0),-.95,.35);this.camPitch=this.camPitch===null||this.camPitch===undefined?pt:this.camPitch+(pt-this.camPitch)*ez(dt,4);this.lean+=(s.lean*this.calm*.62-this.lean)*ez(dt,9);
    // through your own eyes the resting look sits six degrees lower and a little wider: both gloves in view, and still plenty of mountain and sky
    const fp=this.view==='eyes'&&!fall,cy=this.camYaw+this.gaze[0],p=cl(this.camPitch+this.gaze[1]-(fp?.105:0),-1.45,1.4);let f=[Math.sin(cy)*Math.cos(p),Math.sin(p),-Math.cos(cy)*Math.cos(p)],r=[Math.cos(cy),0,Math.sin(cy)],u=cross(r,f);const c=Math.cos(this.lean),q=Math.sin(this.lean);[r,u]=[sub(mul(r,c),mul(u,q)),add(mul(u,c),r,q)];
    if(!fall&&!this.doll)this.body.look({f,u},dt);
    let cam={p:this.body.eye.slice(),f,r,u};const wideT=ss(7,26,sp)*.16;this.fovK+=(wideT-this.fovK)*ez(dt,2);H.fov=(this.fov||1.36)+(fp?.05:0)+this.fovK;
    if(fall){ // step back out of the body and watch it go
      this.fell+=dt;const hip=fall.hip,vh=Math.hypot(fall.vel[0],fall.vel[2]);if(vh>1.2)this.fy=(this.fy??this.camYaw)+wrap(Math.atan2(fall.vel[0],-fall.vel[2])-(this.fy??this.camYaw))*ez(dt,1.4);const a=this.fy??this.camYaw,D=4.3;
      // stand where no tree is in the way
      if(this.fell-(this.lookT??-1)>.3||this.fell<this.lookT){this.lookT=this.fell;let bs=1e9,bo=.5;for(const o of[.5,-.5,1.1,-1.1,0,1.8,-1.8,2.6]){let c=Math.abs(o-(this.off??.5))*.6+Math.abs(o)*.3;for(let q=1.5;q<=6;q+=1.5)g.near(hip[0]-Math.sin(a+o)*q,hip[2]+Math.cos(a+o)*q,3,(k,d,x,z,s)=>{if(d<.5+s*.11)c+=1.2;});if(c<bs){bs=c;bo=o;}}this.off=bo;}
      this.offS=(this.offS??this.off)+(this.off-(this.offS??this.off))*ez(dt,2.2);const oo=a+this.offS,to=add(hip,[-Math.sin(oo)*D,1.75,Math.cos(oo)*D]);const gy=g.height(to[0],to[2])+1.1;if(to[1]<gy)to[1]=gy;this.fp_??=this.from.p.slice();this.fp_=add(this.fp_,fall.vel,dt*(this.fell<.75?.42:1)*Math.min(1,this.fell*2.5));this.ft=this.ft&&add(this.ft,fall.vel,dt*(this.fell<.75?.42:1));this.fp_=mix(this.fp_,to,ez(dt,this.fell<.45?3.4:7.5));const gg=g.height(this.fp_[0],this.fp_[2])+.6;if(this.fp_[1]<gg)this.fp_[1]=gg;
      this.ft=mix(this.ft||add(this.from.p,this.from.f,4),add(hip,[0,.25,0]),ez(dt,6));f=norm(sub(this.ft,this.fp_));r=norm(cross(f,[0,1,0]));cam={p:this.fp_.slice(),f,r,u:cross(r,f)};
    }else{this.offS=undefined;this.off=undefined;this.lookT=undefined;this.fp_=null;this.ft=null;this.fy=undefined;
      if(this.view==='follow'){const back=add(add(P,[0,1,0],1.75),[Math.sin(cy)*Math.cos(p*.5),0,-Math.cos(cy)*Math.cos(p*.5)],-4.6);back[1]+=1.0-this.camPitch*2.2-this.gaze[1]*4;const gy=g.height(back[0],back[2])+.7;if(back[1]<gy)back[1]=gy;this.vSm=this.vSm&&V.len(sub(this.vSm,back))<14?mix(this.vSm,back,ez(dt,9)):back;const t=add(P,[0,1,0],1.15);f=norm(sub(t,this.vSm));r=norm(cross(f,[0,1,0]));cam={p:this.vSm,f,r,u:cross(r,f)};}
      else if(this.view==='orbit'){const o=this.orbit,d=[Math.sin(o[0])*Math.cos(o[1]),Math.sin(o[1]),Math.cos(o[0])*Math.cos(o[1])],t=add(add(P,[0,1,0],o[3]??1),[Math.cos(o[0]),0,-Math.sin(o[0])],-(o[5]||0)),q_=add(t,d,o[2]),gy=g.height(q_[0],q_[2])+.4;if(q_[1]<gy)q_[1]=gy;f=norm(sub(add(t,[0,1,0],o[4]||0),q_));r=norm(cross(f,[0,1,0]));cam={p:q_,f,r,u:cross(r,f)};}
      if(this.back>0){this.back=Math.max(0,this.back-dt*1.15);const k=ss(0,1,this.back),A=this.from;f=norm(mix(cam.f,A.f,k));r=norm(cross(f,mix(cam.u,A.u,k)));cam={p:mix(cam.p,A.p,k),f,r,u:cross(r,f)};}}
    if(fall||this.view!=='eyes')cam.p=g.clip(fall?add(fall.hip,[0,.25,0]):add(P,[0,1,0],1.2),cam.p); // never inside a building
    this.cam=cam;this.camV=dt>0?mul(sub(cam.p,old),1/dt):[0,0,0];if(V.len(this.camV)>90)this.camV=[0,0,0];}
  draw(dt){this.crowd?.tick(this);this.R.render(this.cam,this.E,{tracks:this.tracks,at:this.at,body:this.hide?null:this.body,spray:this.spray,flakes:this.flakes,clear:this.doll||this.view!=='eyes'?3.6:1.9,to:this.doll&&this.fell>.25?this.doll.hip:this.view==='follow'?V.add(this.s.x,[0,1,0]):null,s:this.s,doll:this.doll,view:this.view,hour:this.look.hour,lt:this.lt,chair:this.ownChair,rope:this.ownRope,crowd:this.crowd},dt);}
}
