// Skiing. No drawing in here, so it can be tested on its own.
// The rule of this file: the skis point where you point them, and nothing else ever turns them.
// Gravity pulls you down the hill, the edges stop you slipping sideways, and speed is yours to keep or to scrub off.
// The snow under the skis comes from snow.js, the same map the picture is drawn from: it changes how the edges hold, how the skis glide,
// sink, shake and break through. It never changes where they point. On ice the skis may slide sideways; the tips never swing.
import {kinds} from './snow.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];},add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const G=9.81,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const STYLE={ // how much the snow forgives. ice: how much of their hold the edges keep on ice; chat, crust, slush: how much shaking, breaking through and wet snow get in the way
  easy:{soft:11,pull:.42,land:5.5,side:1.45,tree:5.5,person:99,reach:.9,ice:.95,chat:.15,crust:.4,slush:.3},
  real:{soft:99,pull:0,land:0,side:1.05,tree:3.4,person:6,reach:.8,ice:.38,chat:1,crust:1,slush:1}};   // person: how hard you may run into someone before you both go down
// Three pairs of skis. The shaped pair is how the skiing has always felt. turn: how quickly they come round; float: how little they sink;
// hold: their edge on hard snow; chat: how much they shake; carve: how much speed a turn keeps; glide: friction
export const SKIS={
  shaped:{name:'Shaped',note:'Today\u2019s all-round ski. Clean arcs on any snow',turn:1,float:1,hold:1,chat:1,carve:1,glide:1},
  long:{name:'Long and straight',note:'The 1980 ski, long and narrow. Steady and fast, wide turns, sinks in powder',turn:.78,float:.62,hold:1.12,chat:.7,carve:.72,glide:.96},
  wide:{name:'Wide',note:'A fat powder ski. Floats and turns easily in soft snow, shakes on ice',turn:1.06,float:1.8,hold:.82,chat:1.5,carve:.92,glide:1.03}};
export class Skier{
  constructor(ground){this.g=ground;this.dt=1/240;this.acc=0;this.style=STYLE.easy;this.skis=SKIS.shaped;this.snow=null;this.events=[];this.in={steer:0,brake:0,tuck:0,push:0,jump:0};this.rhoK=1;this.wind=[0,0,0];
    this.sn=[0,0,0,0];this.kk=new Float32Array(8);this.buzz=[0,0];this.breaks=0;this.place(0,0,0);}
  place(x,z,yaw){this.x=[x,this.g.height(x,z),z];this.v=[0,0,0];this.yaw=yaw;this.w=0;this.steer=0;this.brake=0;this.tuck=0;this.air=0;this.lean=0;this.leanV=0;this.crouch=0;this.crouchV=0;this.load=1;this.n=this.normal(x,z);this.down=null;this.slip=0;this.spray=0;this.charge=0;this.held=0;this.dist=0;this.top=0;this.skid=0;this.brush=0;this.hold=0;this.edge=1;
    this.chat=0;this.osc=0;this.thru=0;this.cs=0;this.bz=0;this.buzz[0]=this.buzz[1]=0;}
  // the snow under the skis: loose, hard, wet, groomed. Without a map, plain snow as deep as the snow depth's powder
  under(){const s=this.sn;if(this.snow)return this.snow.at(this.x[0],this.x[2],s);s[0]=this.g.powder;s[1]=.3;s[2]=0;s[3]=0;return s;}
  get speed(){return Math.hypot(...this.v);}
  normal(x,z){const g=this.g,e=.55;return norm([g.height(x-e,z)-g.height(x+e,z),2*e,g.height(x,z-e)-g.height(x,z+e)]);}
  frame(){const n=this.n,h=[Math.sin(this.yaw),0,-Math.cos(this.yaw)],f=norm(add(h,n,-dot(h,n)));return{n,f,r:cross(f,n)};}
  step(t){this.acc=Math.min(this.acc+t,.12);while(this.acc>=this.dt){this.acc-=this.dt;this.tick(this.dt);}}
  tick(dt){if(this.down)return;const I=this.in,g=this.g,S=this.style,K=this.skis,ease=(a,b,k)=>a+(b-a)*(1-Math.exp(-dt*k));
    this.brake=ease(this.brake,I.brake,9);this.tuck=ease(this.tuck,I.tuck,5);
    const rel=add(this.v,this.wind,-1),rs=Math.hypot(...rel),kd=mix(.0033,.0015,this.tuck)*(1+.35*this.brake)*this.rhoK;
    let a=[-rel[0]*rs*kd,-G-rel[1]*rs*kd,-rel[2]*rs*kd];
    if(this.air===0){
      const n=this.n=this.normal(this.x[0],this.x[2]),{f,r}=this.frame(),sp=this.speed,rock=this.rk=g.rock(this.x[0],this.x[2]),x=this.x;
      // the snow: loose powder floats and drags; hard snow and ice hold the edges less; groomed snow holds best; corn grips, slush drags;
      // a frozen lid over loose snow is a crust, and powder the sun has worked is heavier
      const[L,H,W,R]=this.under(),pow=L,deep=ss(.03,.12,L),ice=ss(.6,.92,H)*(1-deep),firm=ss(.35,.8,H)*(1-deep),slush=ss(.55,.85,W),corn=ss(.12,.35,W)*(1-slush),
        lid=ss(.45,.7,H)*deep*(1-ss(.12,.35,W)),heavy=ss(.02,.12,W)*deep*(1-lid);
      this.loose=L;this.hard=H;this.wet=W;this.groomed=R;kinds(L,H,W,R,this.kk);this.pow=L/K.float;
      // chatter: hard snow shakes the skis at speed, ripples that lie still in the snow. It pushes the edges on and off; it never turns the tips
      const rough=(1-R)*ss(.3,.55,H)*(1-ice)*(1-deep)*.45,cr=(ss(.5,.85,H)*(1-deep)*(1-.4*R)+rough)*ss(4,18,sp)*K.chat,ch=this.chat=cr/(1+.6*cr),
        os=this.osc=Math.sin((x[0]*.83+x[2]*.56)*10.5)*.6+Math.sin((x[2]*.83-x[0]*.56)*7.3)*.4;this.chatHz=sp*1.6;
      // breakable crust holds the skis up until it gives, at spots that lie still in the snow, and then they plough the soft snow under it
      if(lid>.05&&sp>1){this.cs+=sp*dt;if(this.cs>.45){this.cs-=.45;const h=Math.sin(Math.floor(x[0]/.45)*127.1+Math.floor(x[2]/.45)*311.7)*43758.5453,hv=h-Math.floor(h);
        if(hv<lid*mix(.04,.35,1-ss(.5,.8,H))*ss(.5,1.4,this.load)){this.thru=1;this.breaks++;this.crouchV-=.5*lid;this.bz=Math.max(this.bz,.45*lid);this.events.push({t:'crust',k:lid});}}}
      this.thru=Math.max(0,this.thru-dt*sp/.6);
      // turning: your hands say how fast the skis come round; the faster you go the wider the arc, as on real edges
      this.steer=ease(this.steer,I.steer,Math.abs(I.steer)<Math.abs(this.steer)||I.steer*this.steer<0?13:8);
      const wm=Math.min(2.5,G*S.side*mix(.62,1,ss(.5,.92,n[1]))/Math.max(sp,3.6))*K.turn;this.w=ease(this.w,this.steer*wm,14);
      // what holds the ski
      const hk=mix(mix(1,K.hold,firm),S.ice*K.hold,ice)*(1+.12*R*(1-ice))*(1+.05*corn-.12*slush*S.slush);
      const N=this.load*G*n[1]*(1+.35*ch*os*S.chat),bite=mix(mix(1.45,1.25,pow),.6,rock)*S.side/1.05*hk,kg=mix(11,6.5,pow)*(1+.25*R*(1-ice))*(1-.3*slush*S.slush);
      let vf=dot(this.v,f),vr=dot(this.v,r);const gf=-G*f[1],gr=-G*r[1];
      const sw=Math.sign(vf)||1;
      // forward: gravity along the ski, a little glide friction, more in deep snow, wet snow and broken crust, less on ice
      const sink=pow*(1/(1+sp/7))/K.float*(1+.6*heavy),mu=(.028+.035*pow/Math.pow(K.float,.6)+.07*sink*(sp>.6?1:.3)+rock*.30+this.brush*.5)*K.glide+.014*corn+.05*slush*S.slush-.006*ice+.22*this.thru*lid*S.crust;
      let af=gf-sw*Math.min(mu*N,Math.abs(vf)/dt+Math.abs(gf));
      if(Math.abs(vf)<.25&&Math.abs(gf)<mu*N){af=-vf*8;}
      if(sp>S.soft)af-=sw*(sp-S.soft)*S.pull;                                   // Easy: the snow gets thicker the faster you go
      if(I.push&&vf<3.8&&this.brake<.2)af+=1.9*(1-ss(2.6,3.8,vf))+Math.max(0,-gf)*(1-ss(.8,2.2,vf))*(gf>-5?1:.6);
      // sideways: the edges take out slip, up to what the snow can hold. Skis that meet the snow crooked skid: they still hold against the hill,
      // but scrub the sideways speed off more slowly, and bite again once they run nearly along their path, or nearly stop
      const sa=Math.atan2(Math.abs(vr),Math.abs(vf));if(this.edge<1)this.edge=sp<1.2||sa<.26?ease(this.edge,1,7):this.edge;if(this.edge>.999)this.edge=1;
      const hold=bite*N,sk=hold*(.55+.45*this.edge),ar=cl((this.edge<1?cl(-vr*kg,-sk,sk):-vr*kg)-gr,-hold,hold);
      // braking works against the way you are moving and never changes it
      if(this.brake>.02&&sp>.02){const b=this.brake*Math.min(mix(7.2,5.6,pow)+Math.max(0,-this.v[1]/Math.max(sp,.1))*G*.85,bite*N*.95),q=Math.min(b,sp/dt);a=add(a,this.v,-q/sp);}
      const lost=Math.abs(ar*vr)>0?Math.min(Math.abs(vr)*kg,6)*Math.abs(vr)/Math.max(Math.abs(vf),4)*.62*this.edge*K.carve:0;     // a clean carve keeps most of its speed through the turn; a skid doesn't
      a=add(add(a,n,G*n[1]),[0,0,0]);a=add(a,f,af-gf+sw*lost*(1-this.brake));a=add(a,r,ar);
      // pop
      if(I.jump){this.charge=Math.min(1,this.charge+dt*2.6);this.held=1;}else if(this.held){const j=1.6+3.0*this.charge;this.v=add(this.v,add([0,.75,0],n,.25),j);this.held=0;this.charge=0;this.air=1e-4;this.events.push({t:'jump'});}
      this.slip=vr;this.vf=vf;this.spray=(Math.abs(vr)*.8+Math.abs(this.w)*sp*.16+this.brake*sp*.7+sp*.10*pow+sp*.06*slush+3*this.thru*lid)*(1-rock);
      // what a controller's two motors feel: thumps, broken crust and rough snow in the big one, chatter and the hiss of hard snow in the small one
      this.bz=Math.max(0,this.bz-dt*6);this.buzz[0]=cl(this.bz+.35*ch*(.4+rough*2)+.4*this.thru*lid,0,1);this.buzz[1]=cl(.6*ch+.08*ss(3,22,sp)*(.4+H)*(1-.7*deep),0,1);
      if(rock>.5&&sp>4)this.scrape=1;else this.scrape=0;
      if(sp<.35&&!I.push&&Math.abs(gf)<mu*N+.12&&Math.abs(this.steer)<.05){this.v=this.v.map(q=>q*(1-10*dt));}
      this.lat=ar+gr;
    }else{this.air+=dt;const c=this.steer=ease(this.steer,I.steer,6);this.w=ease(this.w,c*3.4,3.2);this.spray=0;this.slip=0;this.scrape=0;this.lat=0;this.load=ease(this.load,0,20);if(!I.jump)this.held=0;
      this.chat=0;this.thru=0;this.bz=Math.max(0,this.bz-dt*6);this.buzz[0]=this.bz;this.buzz[1]=0;}
    this.yaw+=this.w*dt;for(let i=0;i<3;i++){this.v[i]+=a[i]*dt;this.x[i]+=this.v[i]*dt;}
    this.dist+=this.speed*dt;this.top=Math.max(this.top,this.speed);
    const gy=g.height(this.x[0],this.x[2]),gap=this.x[1]-gy;
    if(this.air===0){const n=this.normal(this.x[0],this.x[2]),vn=dot(this.v,n);
      // the ground can push you up but never pull you down. Where it falls away faster than you do, your legs reach after it a little, and then you are flying
      if(vn>0&&gap>1e-4){const q=Math.min(vn,G*S.reach*dt);this.v=add(this.v,n,-q);this.x[1]=mix(this.x[1],gy,Math.min(1,dt*5));this.load=ease(this.load,.15,14);if(gap>.20&&vn-q>.35){this.air=1e-4;this.events.push({t:'lift'});}}
      else{const sp0=this.speed;this.v=add(this.v,n,-vn);const s1=this.speed;if(vn<0&&s1>.01)this.v=this.v.map(q=>q*mix(1,sp0/s1,.8));       // rolling through a dip costs little
        this.x[1]=mix(this.x[1],gy,gap<0?1:Math.min(1,dt*28));const L=cl(1-vn/dt/(G*6),0,3.2);this.load=ease(this.load,L,10);if(vn<-1.2)this.crouchV-=vn*.35;}
    }else if(gap<=0){const n=this.n=this.normal(this.x[0],this.x[2]),vn=-dot(this.v,n),{f}=this.frame(),t=this.air,sp=this.speed;this.x[1]=gy;
      const vt=add(this.v,n,vn),st=Math.hypot(...vt),al=st>2?Math.acos(cl(dot(vt,f)/st,-1,1)):0;
      const[Ld,Hd,Wd]=this.under(),limit=6.4+8.5*Ld+S.land,twist=al>1.15&&al<2.0&&st>7&&S.land===0;
      if(vn>limit||twist){this.v=add(this.v,n,vn*.35);this.bz=1;this.buzz[0]=1;this.fall(twist?'twist':'land',vn);return;}
      // the skis stay where the player pointed them. Land crooked and they skid until the path comes round to them; land backwards and you slide backwards
      this.air=0;this.v=vt;this.edge=1-ss(.14,.44,Math.min(al,Math.PI-al));if(ss(.45,.7,Hd)*ss(.03,.12,Ld)*(1-ss(.12,.35,Wd))>.3){this.thru=1;this.breaks++;}
      this.bz=Math.max(this.bz,Math.min(1,vn/7));
      this.load=1+vn*.25;this.crouchV+=vn*.55;this.events.push({t:'land',hit:vn,air:t});}
    // the body rides on springy legs: this is what the eye feels
    const want=.10+.30*this.tuck+.22*this.charge+.06*this.brake;this.crouchV+=((want-this.crouch)*95-this.crouchV*15)*dt;this.crouch=cl(this.crouch+this.crouchV*dt,-.10,.62);
    const lw=this.air===0?cl(Math.atan2((this.v[0]*Math.cos(this.yaw)+this.v[2]*Math.sin(this.yaw))*0+this.w*this.speed,G),-.95,.95):this.lean*.4;this.leanV+=((lw-this.lean)*70-this.leanV*15)*dt;this.lean+=this.leanV*dt;
    this.skid=ease(this.skid,this.air===0?this.brake*(this.steer<-.1?-1:this.steer>.1?1:this.skid<0?-1:1)*1.15*ss(.5,3,this.speed):0,9);
    this.wood(dt);
  }
  wood(dt){this.brush=Math.max(0,this.brush-dt*2);
    // solid things an era has built: a glance slides off, a square hit at speed is a fall, as with trees. It moves you and slows you, and never turns the skis
    const g=this.g;if(g.solids){const x=this.x,R=.45;let b=null;g.hard(x[0],x[2],R,(d,nx,nz,top,o)=>{if(x[1]>top||x[1]+1.8<o.y0)return;if(!b||d<b.d)b={d,nx,nz,o};});
      if(b){const n=[b.nx,0,b.nz],vn=-dot(this.v,n);if(vn>this.style.tree){this.v=add(this.v,n,vn*1.25);this.fall(b.o.k==='post'?'post':'wall',vn);return;}
        if(vn>0)this.v=add(this.v,n,vn*1.1);this.x[0]+=b.nx*(R-b.d);this.x[2]+=b.nz*(R-b.d);if(vn>1.2&&b.o!==this.lastHard)this.events.push({t:'thump',hit:vn});this.lastHard=b.o;}}
    // people (crowd.js): running into someone slows you, and on Real at speed knocks you both down. They go down and get up again;
    // the skis are never turned: the speed is only made smaller, its way kept
    const C=this.crowd;if(C?.n){const P=C.touch(this.x[0],this.x[1],this.x[2],.8);if(P){const u=[P.dx/(P.d||1),0,P.dz/(P.d||1)],vn=dot(this.v,u);
      if(vn>.5){C.knock(P.i,this.v,vn);this.events.push({t:'person',i:P.i,hit:vn});if(vn>(this.style.person??99)){this.v=this.v.map(q=>q*.55);this.fall('person',vn);return;}this.v=this.v.map(q=>q*(1-.4*Math.min(1,vn/5)));}}}
    if(!this.g.trees)return;const x=this.x,sp=this.speed;let hit=null;
    this.g.near(x[0],x[2],2.6,(k,d,dx,dz,s)=>{const top=this.g.height(x[0]+dx,x[2]+dz)+s*.9;if(x[1]>top)return;const R=.16+.013*s+.24;if(d<R&&(!hit||d<hit.d))hit={k,d,dx,dz,s,R};else if(d<.5+.055*s&&x[1]<top-s*.35){this.brush=Math.min(1,this.brush+dt*3);if((this.last_!==k)&&sp>2){this.last_=k;this.events.push({t:'brush',k,s});}}});
    if(hit){const u=[hit.dx/(hit.d||1),0,hit.dz/(hit.d||1)],vn=dot(this.v,u);if(vn>this.style.tree&&hit.s>4.5){this.events.push({t:'tree',k:hit.k,s:hit.s});this.v=add(this.v,u,-vn*1.25);this.fall('tree',vn);return;}
      if(vn>0)this.v=add(this.v,u,-vn*1.1);this.x[0]-=u[0]*(hit.R-hit.d);this.x[2]-=u[2]*(hit.R-hit.d);if(vn>1.2)this.events.push({t:'bump',k:hit.k,s:hit.s});}}
  fall(why,hit){this.down={why,hit,speed:this.speed};this.events.push({t:'fall',why,hit,speed:this.speed});}
}
