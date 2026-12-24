// The skier's skeleton: where every part of the body is, worked out from the skiing. No drawing here, so any engine can use it and it can be tested on its own.
// There is one skeleton. The first-person view looks out of the eye in this head, and the head turns on a neck that bends.
// It only shows the skiing and never feeds back into it.
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=len(a);return l>1e-9?[a[0]/l,a[1]/l,a[2]/l]:[0,0,0];},mix=(a,b,t)=>add(a,sub(b,a),t);
const cl=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);},ez=(dt,k)=>1-Math.exp(-dt*k);
const rot=(v,a,t)=>{const c=Math.cos(t),s=Math.sin(t),d=dot(a,v)*(1-c),x=cross(a,v);return[v[0]*c+x[0]*s+a[0]*d,v[1]*c+x[1]*s+a[1]*d,v[2]*c+x[2]*s+a[2]*d];};
const perp=(v,n)=>norm(sub(v,mul(n,dot(v,n)))),slerp=(a,b,t)=>norm(mix(a,b,t));
// a part's place: columns x, y, z and its origin, as a column-major 4x4 matrix
export const mat=(x,y,z,p)=>new Float32Array([x[0],x[1],x[2],0,y[0],y[1],y[2],0,z[0],z[1],z[2],0,p[0],p[1],p[2],1]);
const frame=(x,y,p)=>mat(x,y,cross(x,y),p);
export function bone(a,b,hint){const y=norm(sub(b,a));let x=cross(y,hint);if(len(x)<1e-4)x=cross(y,[1,0,.01]);x=norm(x);return mat(x,y,cross(x,y),a);}
// a hand round a pole grip: the grip runs along the hand's x, so the hand lies across it and the wrist bends to make that so. k is -1 for the left hand
function hold(wr,hd,pd,side,k,up){let hy=sub(hd,mul(pd,dot(hd,pd)));hy=len(hy)<.25?perp(add(hd,up,.5),pd):norm(hy);const gz=cross(pd,hy),inn=mul(gz,dot(gz,side)*k<0?1:-1);return{gx:pd,hy,inn,g0:add(add(wr,hy,.078),inn,.060)};}
// a pole from its grip g0 along pd, turned out of the way of leg segments [a, b, radius] it would pass through; with up, never turned downward
function away(g0,pd,segs,up){const hit=d=>{let w=0;for(const t of[.12,.22,.35,.5,.7,.9,1.09]){const q=add(g0,d,t),wide=t>1?.058:.012;for(const[a,b,r0]of segs){const ab=sub(b,a),u=cl(dot(sub(q,a),ab)/Math.max(1e-9,dot(ab,ab)),0,1),l=len(sub(q,add(a,ab,u)));w=Math.max(w,r0+wide-l);}}return w;};
  for(let it=0;it<8;it++){let push=[0,0,0];for(const t of[.12,.22,.35,.6,.85,1.09]){const q=add(g0,pd,t),wide=t>1?.058:.012;for(const[a,b,r0]of segs){const r=r0+wide,ab=sub(b,a),u=cl(dot(sub(q,a),ab)/Math.max(1e-9,dot(ab,ab)),0,1),c=add(a,ab,u),d=sub(q,c),l=len(d);
    if(l<r){let w=perp(l>1e-4?d:(up||[1,0,0]),pd);if(up){const dn=dot(w,up);if(dn<0)w=norm(sub(w,mul(up,dn)));}push=add(push,w,(r-l)/t);}}}if(len(push)<1e-4)break;pd=norm(add(pd,push));}
  // still through a leg (a leg along the pole can't be pushed off sideways): swing the pole round its grip to the clearest way, keeping as close as it can to where it was
  if(hit(pd)>.005){let best=pd,bw=hit(pd),bc=0;const a1=perp(Math.abs(pd[1])<.9?[0,1,0]:[1,0,0],pd),a2=cross(pd,a1);
    for(const ang of[.35,.7,1.05,1.4,1.75])for(let j=0;j<8;j++){const ph=j/8*6.2832,ax=add(mul(a1,Math.cos(ph)),a2,Math.sin(ph)),d=norm(add(mul(pd,Math.cos(ang)),ax,Math.sin(ang)));if(up&&dot(d,up)<dot(pd,up)-.3)continue;const w=hit(d);if(w<bw-1e-4||(w<=.005&&bw<=.005&&ang<bc)){bw=w;best=d;bc=ang;}}
    pd=best;}
  return pd;}export function ik(a,b,l1,l2,pole){const d=sub(b,a),L=cl(len(d),Math.abs(l1-l2)+.02,l1+l2-.002),u=norm(d),x=(L*L+l1*l1-l2*l2)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=perp(pole,u);return add(add(a,u,x),p,h);}
// the body in metres. eyeUp and eyeFwd place the eye from the top of the neck
export const SK={shin:.44,thigh:.44,ankle:.085,stack:.034,hipW:.085,waist:.10,spine:.46,neck:.10,eyeUp:.05,eyeFwd:.095,shW:.175,upper:.29,fore:.27,pole:1.16,head:.2,tail:.84,tip:.91,skiW:.05};
// how far the skis and boots sit below untouched snow: millimetres on hard snow, deep in powder, less as speed lifts the skis
export const sink=(pow,v=0,rock=0)=>(.004+.2*Math.pow(cl(pow,0,1.2),1.5))*(1-cl(rock,0,1))/(1+.08*Math.max(0,v));
// how wide and deep the jacket is at a height above the waist (matches the torso in js/shapes.js)
const CHEST=y=>{const T=[[.25,.186,.134],[.35,.196,.13],[.41,.195,.118],[.455,.16,.10],[.485,.105,.085],[.505,.082,.078],[.56,.076,.073]];let i=0;while(i<T.length-2&&y>T[i+1][0])i++;const a=T[i],b=T[i+1],t=cl((y-a[0])/(b[0]-a[0]),0,1);return[a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];};
export class Skeleton{
  constructor(){this.parts=[];this.eye=[0,0,1.5];this.head=[0,0,1.4];this.ctr=[0,0,.8];this.full=true;this.hand=[[0,0,0],[0,0,0]];this.warm=0;this.phase=0;this.twist=0;this.sinkOn=true;this.sinkMax=Infinity;this.sinkD=0;
    this.events=[];this.pl=[{t:-1},{t:-1}];this.lastTurn=1;this.hands=null;this.n=0;this.looked=-1;this.skis=[];this.skiDim={tail:SK.tail,tip:SK.tip,w:SK.skiW};this.bend=[new Float32Array(9),new Float32Array(9)];this.cph=0;}
  // how far a ski lifts at nine stations from its tail to its tip: the snow pushes it up wherever it would come through, as a stiff ski bends,
  // and the binding stays put; on hard snow at speed it shakes (s.chat, s.chatHz from js/ski.js), only ever away from the snow
  bendSki(i,base,sf,sr,su,S,s,g,air,dt){const b=this.bend[i];b.fill(0);if(!g||air)return b;const T0=-this.skiDim.tail,T1=this.skiDim.tip,W=this.skiDim.w,req=new Float32Array(9),ys=new Float32Array(9),up=Math.max(su[1],.3);
    for(let j=0;j<9;j++){const y=ys[j]=T0+(T1-T0)*j/8,rise=y>T1-.21?.085*Math.pow((y-(T1-.21))/.21,2.2):y<T0+.10?.028*Math.pow((T0+.10-y)/.10,2):0,p=add(add(base,sf,y),su,rise),low=p[1]-Math.abs(sr[1])*W;req[j]=(g.height(p[0],p[2])-S-low)/up;}
    for(let j=0;j<9;j++){let w=0;for(let q=0;q<9;q++)w=Math.max(w,req[q]-.35*(ys[j]-ys[q])**2);b[j]=Math.min(.08,w)*ss(.12,.30,Math.abs(ys[j]));}
    const ch=s.chat||0;if(ch>.02){this.cph+=6.2832*(s.chatHz||0)*dt;const A=.010*ch*(1-.6*ss(.25,.5,(s.chatHz||0)*dt));for(let j=0;j<9;j++){const e=Math.max(0,(Math.abs(ys[j])-.2)/(Math.max(T1,-T0)-.2));b[j]+=A*(.5+.5*Math.sin(this.cph+(ys[j]>0?0:2.1)+i*1.3))*e*e;}}
    return b;}
  // everything that remembers the last moments, forgotten when the skier is put somewhere new
  reset(){this.warm=0;this.twist=0;this.pl=[{t:-1},{t:-1}];this.lastTurn=1;this.phase=0;this.lastView=null;this.lb=0;this.events.length=0;}
  // standing on the skis. P: where the body is drawn (the skier's place at this moment), hands: optional [left, right] points to hold, as on a rope tow
  pose(s,dt,input={},P=s.x,hands=null){const fr0=s.frame(),f0=fr0.f,roll=s.lean||0,sk=s.skid||0,air=s.air>0,sp=s.speed,g=s.g,out=[];this.n++;this.phase+=dt*(input.push?5.2:0);this.Pw=P;this.hands=hands;
    // in the air the skis come round to meet the slope below as it comes near; on the snow they lie on it
    let n=fr0.n,near=0;if(air&&g){const gy=g.height(P[0],P[2]);near=ss(.9,.1,P[1]-gy);if(near>0)n=slerp(n,s.normal(P[0],P[2]),near);}
    // the skis point where the player points them, edged as far as the body leans
    const y=s.yaw+sk,hd=[Math.sin(y),0,-Math.cos(y)],fd=perp(hd,n),rd=cross(fd,n),e=cl(roll*1.05-sk*.35,-1,1),eu=norm(add(mul(n,Math.cos(e)),rd,Math.sin(e)));
    const S=this.sinkD=air||!this.sinkOn?0:Math.min(this.sinkMax,sink(s.pow??s.g?.powder??0,sp,s.rk||0)),turn=Math.sign(roll)||1,lead=cl(roll*.12,-.1,.1)*(1-cl(s.plough||0,0,1)),nose=air?cl(.06+s.air*.25,0,.22)*(1-near):0,ank=[],skis=[];
    // a snowplough (people learning, js/figures.js): tips together, tails apart, edges in, knees in. The player's skiing never sets it
    const pl=cl(s.plough||0,0,1),sep=.115+.035*Math.abs(roll)+.11*pl,vee=Math.asin(cl((sep-.045)/this.skiDim.tip,0,.5));   // tips about 9 cm apart, whatever the skis' length
    for(const k of[-1,1]){const lift=(k===turn?Math.abs(roll)*.035:Math.abs(Math.sin(e))*.012)+(this.skiDim.w+.004)*Math.abs(Math.sin(e)),base=add(add(add(P,rd,k*sep),fd,k*lead-.12*pl),n,lift-S),wv=k*pl*vee,fk=pl?norm(add(mul(fd,Math.cos(wv)),rd,-Math.sin(wv))):fd,ek=pl?norm(add(mul(eu,Math.cos(pl*.32)),rd,-k*Math.sin(pl*.32))):eu,sf=norm(add(fk,ek,nose)),sr=norm(cross(sf,ek)),su=cross(sr,sf);
      // a ski is never below the snow it stands in: a leg is shorter where the snow under it is higher
      if(g){const lo=g.height(base[0],base[2])-S;if(base[1]<lo)base[1]=lo;}
      const bd=this.bendSki(k<0?0:1,base,sf,sr,su,S,s,g,air,dt);
      out.push(['ski',mat(mul(sr,-1),sf,mul(su,-1),base)]);const sole=add(base,su,SK.stack);out.push(['boot',frame(sr,su,sole)]);ank.push(add(sole,su,SK.ankle));skis.push({c:base,f:sf,r:sr,u:su,tail:this.skiDim.tail,tip:this.skiDim.tip,w:this.skiDim.w,sink:S,on:!air,bend:bd});}
    this.skis=skis;
    // legs lean into the turn; the upper body stays straighter over them
    const up0=norm(add(mul(n,.3),[0,1,0],.7)),rb=[Math.cos(s.yaw),0,Math.sin(s.yaw)],UL=norm(add(up0,rb,Math.tan(cl(roll*.75,-.85,.85)))),Fw=perp(f0,UL),Sd=cross(Fw,UL);
    const T=cl(s.tuck||0,0,1),B=cl(s.brake||0,0,1),cr=s.crouch||0,am=mix(ank[0],ank[1],.5),hh=cl(.80-.70*cr,.34,.86),back=.02+.10*T+.05*B,tilt=.22+.40*T+.08*B,PU=norm(add(mul(UL,Math.cos(tilt)),Fw,Math.sin(tilt)));
    let pc=add(add(am,UL,hh),Fw,-back);
    // resting on one leg (people standing about, js/figures.js; the player's skiing never sets it): the hips slide over that leg, the other hip drops and its knee gives
    const shf=cl(s.shift||0,-1,1);let SdP=Sd,PUp=PU;if(shf){const a=shf*.075;pc=add(pc,Sd,shf*.045);SdP=norm(add(mul(Sd,Math.cos(a)),PU,Math.sin(a)));PUp=norm(add(mul(PU,Math.cos(a)),Sd,-Math.sin(a)));}
    const hip=k=>add(add(pc,SdP,k*SK.hipW),PUp,-.02),reach=SK.thigh+SK.shin-.006;
    for(let i=0;i<4;i++){const d=Math.max(len(sub(hip(-1),ank[0])),len(sub(hip(1),ank[1])));if(d<=reach)break;pc=add(pc,UL,-(d-reach+.002)*1.15);}
    out.push(['pelvis',frame(SdP,PUp,pc)]);for(const[j,k]of[[0,-1],[1,1]]){const h=hip(k),a=ank[j],kn=ik(h,a,SK.thigh,SK.shin,norm(add(Fw,Sd,k*(.12-.45*pl))));out.push(['thigh',bone(h,kn,Fw)],['shin',bone(kn,a,Fw)]);}
    const UT=norm(add(add(up0,rb,Math.tan(cl(roll*.32,-.5,.5))),Sd,-shf*.05)),Ft=perp(Fw,UT),St=cross(Ft,UT),lam=(.40+.82*T+.05*B-.12*ss(0,.4,s.air||0))*(1-.65*cl(s.rest||0,0,1)),td=norm(add(mul(UT,Math.cos(lam)),Ft,Math.sin(lam))),waist=add(pc,PUp,SK.waist);
    this.fr={waist,td,UT,Ft,St,N:add(waist,td,SK.spine),lam,Fw,Sd,T,B,g:s.g,pl};this.parts=out;this.ctr=add(P,n,.8);return out;}
  // seated on a lift. seat: {p the point under the hips, r, u, f its right, up and forward, hands optional [left, right] points to hold}
  sit(seat,dt,inp={}){const{p,r,u,f}=seat,out=[];this.n++;this.Pw=p;this.hands=seat.hands||null;this.sinkD=0;this.skis=[];this.bend[0].fill(0);this.bend[1].fill(0);this.phase+=dt;
    const UL=norm(add(u,f,-.08)),PU=norm(add(u,f,-.18)),Sd=r,pc=add(add(p,UL,.10),f,.02),hip=k=>add(add(pc,Sd,k*SK.hipW),PU,-.02),sw=Math.sin(this.phase*1.3)*.04;
    out.push(['pelvis',frame(Sd,PU,pc)]);
    for(const[j,k]of[[0,-1],[1,1]]){const h=hip(k),kn=add(add(h,f,SK.thigh*.985),u,.035),leg=norm(add(add(mul(u,-1),f,.32+sw*k),r,k*.06)),a=add(kn,leg,SK.shin);out.push(['thigh',bone(h,kn,f)],['shin',bone(kn,a,f)]);
      // the boot hangs from the shin and the ski from the boot, tips a little down
      const su=mul(leg,-1),sf=perp(add(f,u,-.25),su),sr=cross(sf,su),sole=add(a,su,-SK.ankle);out.push(['boot',frame(sr,su,sole)],['ski',mat(mul(sr,-1),sf,mul(su,-1),add(sole,su,-SK.stack))]);}
    const UT=norm(add(u,f,-.10)),Ft=perp(f,UT),St=cross(Ft,UT),td=norm(add(mul(UT,Math.cos(.12)),Ft,Math.sin(.12))),waist=add(pc,PU,SK.waist);
    this.fr={waist,td,UT,Ft,St,N:add(waist,td,SK.spine),lam:.12,Fw:Ft,Sd:St,T:0,B:0,g:null,seat:true};this.parts=out;this.ctr=pc;
    // whole at once, even if the caller doesn't go on to look() and arms(): the head turns as it last looked, the hands go where they hold
    this.look(this.lastView,dt);this.arms(null,dt,{});return this.parts;}
  // the head turns to look along v ({f, u}: the view's forward and up), and past what the neck allows the shoulders turn too. Sets the eye.
  look(v,dt=0){const fr=this.fr;if(!fr)return;this.looked=this.n;if(v)this.lastView=v;const{waist,UT,Ft,St}=fr,f=v?.f||Ft,u=v?.u||UT;
    const yaw=Math.atan2(dot(f,St),dot(f,Ft)),pitch=Math.asin(cl(dot(f,UT),-1,1)),tw=Math.sign(yaw)*cl((Math.abs(yaw)-.6)*.8,0,1.3);this.twist+=(tw-this.twist)*(dt>0?ez(dt,7):1);const tm=this.hands?.2:fr.seat?.9:1.3;this.twist=cl(cl(this.twist,yaw-1.6,yaw+1.6),-tm,tm);const tau=this.twist;
    // to look far back you straighten up out of a crouch
    const lb=this.lb=ss(1.1,2.3,Math.abs(yaw)),td=norm(add(mul(UT,Math.cos(fr.lam*(1-.6*lb))),Ft,Math.sin(fr.lam*(1-.6*lb)))),N=add(waist,td,SK.spine);this.lside=Math.sign(yaw);
    const S2=rot(St,UT,-tau),F2=rot(Ft,UT,-tau),hy=cl(yaw-tau,-1.2,1.2),hp=cl(pitch*.78,-.95+.62*ss(.4,1.2,Math.abs(hy)),.75);  // turned far, the chin meets the shoulder: the eyes look down the rest of the way
    const Fh=norm(add(add(mul(F2,Math.cos(hp)*Math.cos(hy)),S2,Math.cos(hp)*Math.sin(hy)),UT,Math.sin(hp)));let Uh=sub(u,mul(Fh,dot(u,Fh)));Uh=len(Uh)<1e-3?perp(UT,Fh):norm(Uh);const Xh=cross(Fh,Uh);
    // looking down bends the neck forward, so the eye travels forward and down instead of turning in place
    const nd0=norm(add(td,UT,1.3)),phi=cl(-hp*.45,-.25,.5),nd=norm(add(mul(nd0,Math.cos(phi)),perp(Fh,nd0),Math.sin(phi))),Sx=rot(St,td,-tau),Fx=cross(td,Sx),sh=this.sh=[-1,1].map(k=>{const d=k===this.lside?lb:0;return add(add(add(N,Sx,k*SK.shW),td,-.035-.045*d),Fx,-.02+.025*d);});
    let H=add(N,nd,SK.neck),e=add(add(H,Uh,SK.eyeUp),Fh,SK.eyeFwd);
    // the head can't sink into the jacket: the face stops at the chest and the shoulders, so the eye stays clear of them
    for(let it=0;it<2;it++){const w=sub(e,waist),y=dot(w,td),x=dot(w,Sx),z=dot(w,Fx);let push=[0,0,0];
      if(y>.25&&y<.565){const[rx,rz]=CHEST(y),q=(x/(rx+.065))**2+(z/(rz+.065))**2;if(q<1){const k=1/Math.sqrt(Math.max(q,1e-4));push=q<1e-4?mul(Fx,rz+.065):add(mul(Sx,x*k-x),Fx,z*k-z);}}
      for(const q of sh){const d=sub(e,q),l=len(d);if(l<.15)push=add(push,norm(d),.15-l);}
      {const c=add(waist,td,.43),xs=cl(dot(sub(e,c),Sx),-.17,.17),q=add(c,Sx,xs),d=sub(e,q),l=len(d);if(l<.15)push=add(push,l>1e-4?norm(d):td,.15-l);}  // the shoulder line across the top of the jacket
      if(len(push)<1e-5)break;H=add(H,push);e=add(e,push);}
    const moved=sub(H,add(N,nd,SK.neck)),mv=len(moved);if(mv>.06){H=add(H,moved,.06/mv-1);e=add(add(H,Uh,SK.eyeUp),Fh,SK.eyeFwd);}
    this.head=H;this.eye=e;this.hv={f:Fh,u:Uh,r:Xh};const out=this.parts.filter(q=>q[0]!=='torso'&&q[0]!=='head');out.push(['torso',frame(Sx,td,waist)],['head',frame(Xh,Uh,H),1]);this.parts=out;this.tf={S2:rot(St,UT,-tau*.5),F2:rot(Ft,UT,-tau*.5),UT,Sx,Fx,td};}
  // arms from the shoulders: relaxed and forward, a pole touched in as each turn begins, wide in the air, pushing on the flat
  arms(s,dt,input={}){if(this.looked!==this.n)this.look(null,0);const{S2,F2,UT}=this.tf,out=this.parts.filter(q=>!['upper','fore','mitt','pole'].includes(q[0])),fr=this.fr,T=fr.T,B=fr.B,sp=s?.speed||0,g=fr.g,P=this.Pw;this.parts=out;
    const tr=!s||fr.seat?0:s.lean>.14?1:s.lean<-.14?-1:0;if(tr&&tr!==this.lastTurn){this.lastTurn=tr;if(sp>2.5&&sp<19&&!(s.air>0)){const i=tr>0?1:0;this.pl[i]={t:0,tip:null};}}
    const sw=s?cl((s.leanV||0)*.035,-.1,.1):0,bump=s?cl(-(s.crouchV||0)*.05,-.1,.1):0,air=s&&!fr.seat?ss(0,.25,s.air||0):0,slip=s&&!fr.seat?cl(s.slip||0,-3,3):0,lb=this.lb||0;
    for(const[i,k]of[[0,-1],[1,1]]){const sh=this.sh[i],pl=this.pl[i];if(pl.t>=0)pl.t+=dt;
      // looking back over a shoulder, that arm drops out of the way
      const reach=pl.t>=0?Math.sin(Math.PI*cl(pl.t/.45,0,1)):0,pu=input.push&&sp<5?Math.sin(this.phase):0,down=ss(.6,2.2,Math.abs(slip))*(Math.sign(slip)===k?1:0),bq=lb*(this.lside===k?1:.3);
      let w;if(this.hands)w=this.hands[i];else if(fr.seat)w=add(add(add(sh,S2,k*.06),UT,-.40),F2,.34);
      else{const tx=k*(.13-.17*T+.04*B+.08*air-.10*bq),ty=-(.26-.10*T-.03*B-.06*air+.20*bq)+bump+sw*k-.08*reach-.16*down+(input.push?.08*pu:0),tz=.44-.04*T+.03*B+.08*reach-.08*down-.20*bq+(input.push?.14*pu:0);w=add(add(add(sh,S2,tx),UT,ty),F2,tz);}
      const L=this.local(i,sub(w,sh),S2,UT,F2,dt),pv=norm(add(add(mul(S2,k*.8),UT,-.75),F2,-.3)),hw=add(add(add(sh,S2,L[0]),UT,L[1]),F2,L[2]);
      const arm=h=>{const el=ik(sh,h,SK.upper,SK.fore,pv),hd=norm(sub(h,el));return{el,hd,wr:add(el,hd,SK.fore)};};
      const grip=(A,d)=>hold(A.wr,A.hd,d,S2,k,UT);
      const above=(A,d,G,lo)=>{for(let it=0;it<4;it++){const tip=add(G.g0,d,SK.pole),gy=g.height(tip[0],tip[2])+lo;if(tip[1]>=gy)break;d=norm(add(d,UT,(gy-tip[1])/SK.pole*1.3));G=grip(A,d);}return[d,G];};
      // the pole hangs back from the hand, its tip kept off the snow
      let bk=.62+.25*T+Math.min(.25,sp*.012);if(input.push)bk=.45-.45*pu;let A=arm(hw),pd=norm(add(add(mul(UT,-1),F2,-Math.tan(cl(bk,-.4,1.25))),S2,k*(.18-.22*T))),G=grip(A,pd);if(g)[pd,G]=above(A,pd,G,.03);
      // and clear of the legs: shins and boots are kept out of its way, as a skier holds a pole wide of them
      const clear=()=>{if(fr.seat)return;const sh2=out.filter(q=>q[0]==='shin'),bt=out.filter(q=>q[0]==='boot'),segs=[];for(const[,m]of sh2){const a=[m[12],m[13],m[14]];segs.push([a,add(a,[m[4],m[5],m[6]],SK.shin),.088]);}
        for(const[,m]of bt){const o=[m[12],m[13],m[14]],y=[m[4],m[5],m[6]],z=[m[8],m[9],m[10]];segs.push([add(add(o,y,.05),z,.10),add(add(o,y,.05),z,-.20),.078]);}
        for(let it=0;it<6;it++){let push=[0,0,0];for(const t of[.35,.6,.85,1.09]){const q=add(G.g0,pd,t),wide=t>1?.058:.012;for(const[a,b,r0]of segs){const r=r0+wide;const ab=sub(b,a),u2=cl(dot(sub(q,a),ab)/dot(ab,ab),0,1),c=add(a,ab,u2),d=sub(q,c),l=len(d);if(l<r){let w=perp(l>1e-4?d:S2,pd);const dn=dot(w,UT);if(dn<0)w=norm(sub(w,mul(UT,dn)));push=add(push,w,(r-l)/t);}}}
          if(len(push)<1e-4)break;pd=norm(add(pd,push));G=grip(A,pd);}};for(let r2=0;r2<3;r2++){clear();if(g)[pd,G]=above(A,pd,G,.03);}clear();
      // a plant: the tip swings to a spot ahead, touches the snow and swings back, and the hand goes where the pole lets it
      if(pl.t>=0&&g&&P){const trail=add(G.g0,pd,SK.pole);
        if(!pl.tip){const gy=g.height(G.g0[0],G.g0[2]),dh=Math.sqrt(Math.max(.05,(SK.pole*.97)**2-(G.g0[1]-gy)**2)),tp=add(add(G.g0,fr.Fw,dh*.8+sp*.12),fr.Sd,k*.16);tp[1]=g.height(tp[0],tp[2])-.03-.08*(g.powder||0);pl.tip=tp;}
        const t=pl.t,R=.14,C=Math.min(.2,.9/Math.max(sp,1));let TP;
        if(t<R)TP=mix(trail,pl.tip,ss(0,R,t));else if(t<R+C&&!pl.end){TP=pl.tip;if(!pl.hit){pl.hit=1;this.events.push({t:'plant',p:pl.tip.slice()});}}else{pl.end??=t;const q=ss(0,.28,t-pl.end);TP=mix(pl.tip,trail,q);if(q>=1)this.pl[i]={t:-1};}
        const shift=sub(add(TP,norm(sub(G.g0,TP)),SK.pole),G.g0);if(len(shift)>.3&&t>=R&&!pl.end)pl.end=t;
        A=arm(add(hw,shift));pd=norm(sub(TP,grip(A,pd).g0));G=grip(A,pd);clear();[pd,G]=above(A,pd,G,-.12);}
      out.push(['upper',bone(sh,A.el,F2)],['fore',bone(A.el,A.wr,F2)],['mitt',mat(G.gx,G.hy,G.inn,add(A.wr,G.hy,-.01))]);const px=norm(cross(pd,S2)),py=mul(pd,-1);out.push(['pole',mat(px,py,cross(px,py),G.g0)]);}}
  local(i,w,a,b,c,dt){const t=[dot(w,a),dot(w,b),dot(w,c)],h=this.hand[i];if(!this.warm){this.hand[i]=t;if(i)this.warm=1;return t;}const k=ez(dt,9);for(let j=0;j<3;j++)h[j]+=(t[j]-h[j])*k;return h;}
  // falling: every part hangs between the joints of the tumbling body (js/crash.js)
  tumble(d){const p=d.p,out=[];this.n++;this.looked=this.n;this.skis=[];this.bend[0].fill(0);this.bend[1].fill(0);this.pl=[{t:-1},{t:-1}];const ry=norm(sub(p[1],p[0])),Sx=perp(sub(p[4],p[3]),ry),Bk=cross(Sx,ry),Fz=mul(Bk,-1);
    const shm=mix(p[3],p[4],.5),N=add(add(shm,ry,.035),Bk,-.02),waist=add(N,ry,-SK.spine),hx=norm(sub(p[10],p[9])),hy=perp(sub(p[0],mix(p[11],p[12],.5)),hx),pc=add(mix(p[9],p[10],.5),hy,.02);
    // the pelvis turns with the hips, which in a fall can twist far from the shoulders; the thighs hang from its hip joints
    out.push(['pelvis',frame(hx,len(hy)>.5?hy:ry,pc)],['torso',frame(Sx,ry,waist)]);
    const hu=norm(sub(p[2],N)),H=add(N,hu,SK.neck),Fh=perp(Fz,hu),Xh=cross(Fh,hu);out.push(['head',frame(Xh,hu,H),1]);this.head=H;this.eye=add(add(H,hu,SK.eyeUp),Fh,SK.eyeFwd);
    for(const k of[0,1]){const sh=p[3+k],el=p[5+k],ha=p[7+k],hp=p[9+k],kn=p[11+k],ft=p[13+k],fd=norm(sub(ha,el));out.push(['upper',bone(sh,el,Fz)],['fore',bone(el,ha,Fz)]);
      const legs=[0,1].flatMap(j=>[[p[9+j],p[11+j],.10],[p[11+j],p[13+j],.085]]);let pd=perp(add(mul(Fz,-.5),[0,-1,0]),fd),G=hold(ha,fd,pd,Sx,k?1:-1,ry);pd=away(G.g0,pd,legs,[0,1,0]);G=hold(ha,fd,pd,Sx,k?1:-1,ry);out.push(['mitt',mat(G.gx,G.hy,G.inn,add(ha,G.hy,-.01))]);
      const px=norm(cross(pd,Sx)),py=mul(pd,-1);out.push(['pole',mat(px,py,cross(px,py),G.g0)],['thigh',bone(hp,kn,Fz)],['shin',bone(kn,ft,Fz)]);
      const lu=norm(sub(kn,ft)),Fd=perp(Fz,lu),Rd=cross(Fd,lu),sole=add(ft,lu,-SK.ankle);out.push(['boot',frame(Rd,lu,sole)],['ski',mat(mul(Rd,-1),Fd,mul(lu,-1),add(sole,lu,-SK.stack))]);}
    this.parts=out;this.ctr=p[0];return out;}
}
