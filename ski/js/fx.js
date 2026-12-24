// Marks in the snow, powder off the skis, snow shaken from trees, and falling flakes.
import {COMMON,GROUND} from './shade.js';import {V} from './gl.js';import {rand} from './rand.js';
const {add,mul}=V;const N=2048;
const TV=`in vec3 aPos;in vec2 aUV;uniform vec3 uWrap;out vec2 vU;void main(){vU=aUV;gl_Position=vec4((aPos.xy+uWrap.xy)*uWrap.z*2.-1.,0.,1.);}`;
const TF=`in vec2 vU;uniform float uD;out vec4 o;void main(){float x=length(vU);float a=(1.-smoothstep(.55,1.,x));o=vec4(uD*a,0.,0.,1.);}`;
export class Tracks{ // two squares of snow that follow the skier and remember where the skis went: a fine one close by, a coarse one that keeps the whole line of turns
  constructor(R){this.gx=R.gx;this.L=[{S:81.92,k:1},{S:819.2,k:0}];this.P=this.gx.prog('trk',TV,TF);}
  load(){const g=this.gx,gl=g.gl;for(const l of this.L){l.t=g.target(N,N,'r16f',{rep:1});g.to(l.t);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);l.c=null;}
    this.v=gl.createVertexArray();gl.bindVertexArray(this.v);this.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.b);gl.bufferData(gl.ARRAY_BUFFER,30*4,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,2,gl.FLOAT,false,20,12);gl.bindVertexArray(null);this.q=[];}
  wipe(){const gl=this.gx.gl;for(const l of this.L){this.gx.to(l.t);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);l.c=null;}this.old=null;this.q=[];}
  add(s,pow){if(s.air>0||s.down){this.old=null;return;}const y=s.yaw+(s.skid||0),f=[Math.sin(y),0,-Math.cos(y)],r=[Math.cos(y),0,Math.sin(y)];const cur=[-1,1].map(k=>{const c=add(s.x,r,k*.13);return{a:add(c,f,.75),b:add(c,f,-.75),c};});
    const D=(.030+.22*pow)*(1-(s.rk||0)),wide=.055+.06*pow;
    if(this.old){const mv=Math.hypot(cur[0].c[0]-this.old[0].c[0],cur[0].c[2]-this.old[0].c[2]);if(mv<.10)return;if(mv<4)cur.forEach((q,i)=>{const o=this.old[i],x=mul(r,wide),ends=[add(o.b,x,-1),add(o.b,x),add(q.a,x),add(q.a,x,-1)];this.q.push([ends,D]);if(Math.abs(s.skid)>.2||Math.abs(s.slip)>.8)this.q.push([[o.b,o.a,q.a,q.b],D*.7]);});}
    this.old=cur;}
  dent(p,r,D){this.q.push([[[p[0]-r,0,p[2]-r],[p[0]+r,0,p[2]-r],[p[0]+r,0,p[2]+r],[p[0]-r,0,p[2]+r]],D,1]);}
  before(C,at){const g=this.gx,gl=g.gl;gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    for(const l of this.L){const S=l.S;gl.bindFramebuffer(gl.FRAMEBUFFER,l.t.b);gl.viewport(0,0,N,N);l.c??=at.slice();
      for(const i of[0,1]){const d=at[i]-l.c[i];if(Math.abs(d)<S/64)continue;if(Math.abs(d)>S*.45){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);l.c=at.slice();break;}
        const px=N/S,c0=Math.round(l.c[i]*px),c1=Math.round(at[i]*px),h=N/2,a=d>0?c0+h:c1-h,b=d>0?c1+h:c0-h;gl.enable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);for(let s=a;s<b;){const m=((s%N)+N)%N,e=Math.min(b-s,N-m);i===0?gl.scissor(m,0,e,N):gl.scissor(0,m,N,e);gl.clear(gl.COLOR_BUFFER_BIT);s+=e;}gl.disable(gl.SCISSOR_TEST);l.c[i]=at[i];}
      if(this.q.length){gl.enable(gl.BLEND);gl.blendEquation(gl.MAX);gl.blendFunc(gl.ONE,gl.ONE);const w=l.k?1:2.6;
        for(const[v,D,rd]of this.q){let P=v;if(!l.k){const cx=(v[0][0]+v[1][0]+v[2][0]+v[3][0])/4,cz=(v[0][2]+v[1][2]+v[2][2]+v[3][2])/4;P=v.map(q=>{const dx=q[0]-cx,dz=q[2]-cz,m=Math.hypot(dx,dz)||1;return[q[0]+dx/m*.25,0,q[2]+dz/m*.25];});}
          const x=P.map(q=>q[0]),z=P.map(q=>q[2]),n=new Float32Array(30),U=[-1,1,1,-1];[0,1,2,0,2,3].forEach((k,i)=>n.set([x[k],z[k],0,U[k],rd?(k<2?-1:1):0],i*5));gl.bindVertexArray(this.v);gl.bindBuffer(gl.ARRAY_BUFFER,this.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,n);
          const ox=Math.floor(Math.min(...x)/S),oz=Math.floor(Math.min(...z)/S);for(const a of Math.max(...x)-ox*S>S?[0,1]:[0])for(const b of Math.max(...z)-oz*S>S?[0,1]:[0]){g.use(this.P,{uWrap:[-(ox+a)*S,-(oz+b)*S,1/S],uD:D});gl.bindVertexArray(this.v);gl.drawArrays(gl.TRIANGLES,0,6);}}
        gl.blendEquation(gl.FUNC_ADD);gl.disable(gl.BLEND);}}
    this.q.length=0;C.uTrk=this.L[0].t;C.uTrk2=this.L[1].t;C.uTrkO=[at[0],at[1],this.L[0].S,this.L[1].S];}
}
const LIT=COMMON+GROUND+`uniform sampler2D uBakeA;vec3 dust(vec3 rel,float dens,out float v){vec2 w=rel.xz+uCam.xz;v=textureLod(uBakeA,muv(w,uMap),0.).r;vec3 d=normalize(rel);float c=max(dot(d,uSunD),0.);return uSunC*v*(.30+.9*pow(c,5.)+.35*pow(c,24.))*mix(1.,.75,dens)+uShC*.72;}`;
export class Spray{
  constructor(R){this.gx=R.gx;this.n=3600;this.d=new Float32Array(this.n*10);this.k=0;this.P=this.gx.prog('spray',LIT+`in vec3 aPos;in vec4 aInst,aInst2;uniform mat4 uVP;uniform vec3 uR,uU;out vec2 vU;out vec4 vC;out vec2 vS;void main(){vec3 c=aInst.xyz-uCam;float s=aInst.w,a=aInst2.y,cs=cos(a),sn=sin(a);vec2 q=vec2(aPos.x*cs-aPos.y*sn,aPos.x*sn+aPos.y*cs);vec3 p=c+(uR*q.x+uU*q.y)*s;vU=aPos.xy;vS=aInst2.zw;gl_Position=uVP*vec4(p,1.);float v;float d=length(c);vC=vec4(dust(c,.4,v),aInst2.x*smoothstep(.35,1.6,d));}`,
    `in vec2 vU,vS;in vec4 vC;out vec4 o;uniform sampler2D uNoise;void main(){float r=dot(vU,vU);if(r>1.)discard;float n=textureLod(uNoise,vU*.11+vS,0.).r*.65+textureLod(uNoise,vU*.30+vS.yx,0.).g*.35;float a=vC.a*(1.-r)*mix(1.,smoothstep(.22,.78,n),step(.02,vS.x));o=vec4(vC.rgb*a*(.86+.28*vU.y*0.+.14),a);}`);}
  load(){const g=this.gx;this.m=g.mesh({pos:new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),idx:new Uint16Array([0,1,2,0,2,3])});this.i=g.inst(this.m,3,4,this.n);this.j=g.inst(this.m,4,4,this.n);}
  // kind 0: a glittering grain, 1: a soft puff
  emit(p,v,size,life,a,kind,grow=.6,drag=1.6,fall=2.5){const o=(this.k++%this.n)*10,d=this.d;d.set([p[0],p[1],p[2],v[0],v[1],v[2],life,size,a,kind],o);const i=(this.k-1)%this.n;(this.e??=new Float32Array(this.n*5)).set([life,grow,drag,fall,rand()*6.28],i*5);}
  ski(s,pow,dt){if(s.air>0||s.down||s.speed<1.2)return;const R=rand,y=s.yaw+s.skid,f=[Math.sin(y),0,-Math.cos(y)],r=[Math.cos(y),0,Math.sin(y)],v=s.speed,turn=s.w*v,side=-Math.sign(turn||s.skid||1);const q=Math.min(3.2,s.spray*.16)*(.35+1.1*pow)*(1-(s.rk||0));
    const go=(rate,fn)=>{let c=rate*dt;c=Math.floor(c)+(R()<c%1?1:0);for(let i=0;i<Math.min(c,50);i++)fn();};const thrown=Math.min(6.5,Math.abs(turn)*.32+Math.abs(s.slip)*.7+s.brake*v*.32);
    go(q*210,()=>{const k=R()<.7?side:-side,p=add(add(add(s.x,r,k*(.10+.12*R())),f,.75-1.6*R()),[0,1,0],.04),o=.35+.65*R();this.emit(p,add(add(add(mul(s.v,.55+.25*R()),r,side*thrown*o),[0,1,0],(.7+1.7*R())*Math.min(2.4,.5+q*.8)),f,(R()-.5)*1.2),.10+.20*R()*(1+pow),.55+1.2*R(),.16+.14*R(),1,.75+1.3*pow,1.7,2.2);});
    go(q*300,()=>{const p=add(add(add(s.x,r,side*.18),f,.8-1.6*R()),[0,1,0],.04),o=.4+R();this.emit(p,add(add(mul(s.v,.7),r,side*thrown*o+(R()-.5)),[0,1,0],(1+2.4*R())*Math.min(2.2,.5+q*.7)),.006+.011*R(),.5+.8*R(),.85,0,0,.5,8.5);});
    // deep days: powder over the tips
    if(pow>.45&&v>5)go(pow*v*7,()=>{const p=add(add(add(s.x,r,(R()-.5)*.6),f,.9+.4*R()),[0,1,0],.10);this.emit(p,add(mul(s.v,.80),[(R()-.5)*1.4,1.2+2.2*R()*pow,(R()-.5)*1.4]),.14+.2*R(),.35+.5*R(),.13,1,1.3,1.4,3);});}
  puff(p,v,k,g){const R=rand,n=Math.min(70,14+k*9|0);for(let i=0;i<n;i++){const a=R()*6.28,b=.3+.7*R(),sp=Math.min(5.5,.8+k*.42);this.emit([p[0]+Math.cos(a)*.25,p[1]+.05,p[2]+Math.sin(a)*.25],add(mul(v,.35),[Math.cos(a)*sp*b,(.5+R())*sp*.62,Math.sin(a)*sp*b]),.18+.34*R(),.8+1.5*R(),.22+.12*R(),1,1.1,1.9,1.7);if(i%2)this.emit(p,add(mul(v,.4),[Math.cos(a)*sp*1.3*b,1.5+2.5*R(),Math.sin(a)*sp*1.3*b]),.008+.012*R(),.8+R(),.9,0,0,.5,8.5);}}
  // a tree lets go of its snow
  shed(x,y,z,s,k){const R=rand;for(let i=0;i<46*k;i++){const h=.15+.72*R(),a=R()*6.28,r=(1-h)*s*.13*R()+.2;this.emit([x+Math.cos(a)*r,y+h*s,z+Math.sin(a)*r],[(R()-.5)*.8,-.6-R(),(R()-.5)*.8],.25+.45*R(),1.6+2*R(),.20+.12*R(),1,.55,1.3,1.5);if(i%2)this.emit([x+Math.cos(a)*r,y+h*s,z+Math.sin(a)*r],[(R()-.5),-1,(R()-.5)],.01+.012*R(),2+R(),.9,0,0,1.1,3.2);}}
  step(dt,w){const d=this.d;let c=0;if(!this.e)return;for(let i=0;i<this.n;i++){const o=i*10,e=i*5;if(d[o+6]<=0)continue;d[o+6]-=dt;const k=1-Math.exp(-dt*this.e[e+2]);d[o+3]+=(w[0]*.7-d[o+3])*k;d[o+4]+=(-.25-d[o+4])*k-this.e[e+3]*dt;d[o+5]+=(w[2]*.7-d[o+5])*k;for(let a=0;a<3;a++)d[o+a]+=d[o+3+a]*dt;d[o+7]+=dt*this.e[e+1];
      const t=d[o+6]/this.e[e];this.i.d.set([d[o],d[o+1],d[o+2],d[o+7]],c*4);const a=d[o+8]*Math.min(1,t*1.8)*Math.min(1,(1-t)*14+.2);this.j.d.set([a,this.e[e+4],d[o+9]?.03+(i*.37)%.9:0,(i*.61)%.9],c*4);c++;}this.c=c;}
  draw(C){if(!this.c)return;const g=this.gx;g.up(this.i,this.c);g.up(this.j,this.c);const u=C.uRot;g.use(this.P,C,{uR:[u[0],u[1],u[2]],uU:[u[3],u[4],u[5]]});g.draw(this.m,this.c);}
}
export class Flakes{ // snow in the air near the eye, in a box that moves with you
  constructor(R){this.gx=R.gx;this.P=this.gx.prog('flakes',LIT+`in vec3 aPos;uniform mat4 uVP;uniform vec3 uOff,uVel;uniform vec4 uF;out vec2 vU;out vec4 vC;float h(float n){return fract(sin(n)*43758.5453);}
   void main(){float i=float(gl_InstanceID);float B=i<uF.w?9.:34.;vec3 s=vec3(h(i*1.13+.1),h(i*2.37+.7),h(i*3.71+.3));vec3 c=mod(s*B-uOff,B)-B*.5;c+=.22*vec3(sin(uT*.9+i),sin(uT*.7+i*2.)*.5,cos(uT*.8+i));vec4 a=uVP*vec4(c,1.),b=uVP*vec4(c+uVel*.012,1.);
    if(a.w<.35){gl_Position=vec4(2,2,2,1);return;}vec2 as=vec2(uF.z,1.);vec2 d=(b.xy/max(b.w,.2)-a.xy/a.w)*as;float l=min(length(d),.09);vec2 t=l>1e-4?normalize(d):vec2(1,0),n=vec2(-t.y,t.x);float w=(.011+.022*s.z*s.z)*uF.y/a.w*1.5;float w2=max(w,.0019);vec2 p=(t*aPos.x*(w2+l*.5)+n*aPos.y*w2)/as;vU=aPos.xy;gl_Position=vec4(a.xy/a.w+p,0.,1.);
    float v,dd=length(c);vC=vec4(dust(c,0.,v)*1.6,uF.x*(1.-smoothstep(B*.34,B*.5,dd))*smoothstep(.35,1.3,a.w)*min(1.,w/w2)*min(1.,w2/(w2+l*.35)*1.5));}`,
   `in vec2 vU;in vec4 vC;out vec4 o;void main(){float r=dot(vU,vU);if(r>1.)discard;float a=vC.a*(1.-r*r)*.92;o=vec4(vC.rgb*a,a);}`);this.fall=[0,0,0];}
  load(){this.m=this.gx.mesh({pos:new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),idx:new Uint16Array([0,1,2,0,2,3])});}
  step(dt,cam,vel,w,amt){const v=[w[0]*.8,-1.0-.02*Math.hypot(w[0],w[2]),w[2]*.8];for(let i=0;i<3;i++)this.fall[i]=(this.fall[i]+v[i]*dt)%306;this.off=cam.map((c,i)=>c-this.fall[i]);this.v=v.map((q,i)=>q-vel[i]);this.amt=amt;}
  draw(C,n,asp,size=1){if(!(this.amt>.02))return;const k=Math.floor(n*Math.min(1,.12+this.amt*.88)),B=306;this.gx.use(this.P,C,{uOff:this.off.map(v=>((v%B)+B)%B),uVel:this.v,uF:[Math.min(.95,.45+this.amt*.5),size,asp,k*.40]});this.gx.draw(this.m,k);}
}
