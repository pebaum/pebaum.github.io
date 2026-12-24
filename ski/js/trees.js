// The forest: mountain firs carrying snow. Each stands where a real tree was seen, at its real height.
// Close by they are whole branches; further off simpler ones; far away, pictures of themselves taken when the game starts.
import {COMMON,GROUND,SHADOW} from './shade.js';import {M4} from './gl.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x;
const VARS=4,AW=128,AH=256;
const INST=`in vec3 aPos,aNor;in vec4 aCol,aInst,aInst2;
vec3 turn(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s);}
vec3 grow(vec3 q,float s,float load,float seed){float wd=s*(.86+.34*fract(seed*7.3))+ .9;q.y+=aCol.x*load*.012*(1.+aCol.y);vec3 p=vec3(q.x*wd,q.y*s,q.z*wd);float b=fract(seed*3.7)-.5;p.x+=q.y*q.y*s*b*.05;return p;}`;
export const TREE_VS=COMMON+GROUND+INST+`uniform mat4 uVP;uniform vec4 uLod;out vec3 vP,vN;out vec4 vC;out float vA;out vec2 vG;out float vY;
void main(){float s=aInst.w;vec3 p=turn(grow(aPos,s,uSnow.z,aInst2.y),aInst2.x)+aInst.xyz;float d=length(aInst.xyz);vA=ss(uLod.x,uLod.y,d)*(1.-ss(uLod.z,uLod.w,d));vP=p;vN=turn(normalize(vec3(aNor.x,aNor.y*.9,aNor.z)),aInst2.x);vC=aCol;vG=vec2(aInst2.y,s);vY=aPos.y;gl_Position=vA<=0.?vec4(2,2,2,1):uVP*vec4(p,1.);}`;
export const TREE_LIT=`
vec3 treeCol(vec3 N,float snowA,float ao,float seed,float y,vec3 rel,float vis,float back){vec3 V=normalize(-rel);float load=uSnow.z;
  float m=ss(.62,.40,snowA<.001?1.:1.-snowA*(.45+load*.75)+(seed-.5)*.10);
  vec3 green=mix(vec3(.034,.082,.078),vec3(.062,.112,.074),seed);vec3 alb=mix(green,vec3(.93,.945,.965),m);
  float nl=dot(N,uSunD);vec3 c=lit(alb,nl,N.y,vis,mix(.42,1.05,ao),mix(.25,.38,m));
  // light coming through snow and needles when the sun is behind the tree
  c+=mix(vec3(.010,.022,.018),vec3(0.),m)*uShC;c+=uSunC*pow(max(dot(-V,uSunD),0.),4.)*vis*mix(vec3(.020,.026,.010),vec3(.17,.16,.14),m)*ao;
  c+=mix(uShC,uHor,.5)*pow(1.-max(dot(N,V),0.),3.)*.10*m;return c;}`;
export const TREE_FS=COMMON+GROUND+SHADOW+TREE_LIT+`in vec3 vP,vN;in vec4 vC;in float vA;in vec2 vG;in float vY;uniform float uClear;uniform vec4 uTo;out vec4 o;
void main(){vec3 N=normalize(vN);float sn=vC.x,al=1.;
  if(vC.w<1.5){float cu=vC.w*(16.+vG.y*1.3),fw=fwidth(cu),id=floor(cu);float far=ss(.35,.9,fw);if(vC.z>.0&&sn<.01){float len=.74+.26*h21(vec2(id,floor(vC.y*40.)+vG.x*90.)),t=abs(fract(cu)-.5)*2.;float edge=len*(1.-t*.30);al=mix(clamp((edge-vC.z)/max(fwidth(vC.z),.02)+.5,0.,1.),1.-ss(.25,1.,vC.z),far);}
    else if(sn>.01&&vC.z>=0.){vec2 q=vec2(vC.w*.55+fract(vC.y*17.)*3.+vG.x*7.,vC.z*.35+vG.x*3.);float n0=texture(uNoise,q).g,n1=texture(uNoise,q*2.7+.4).g,e=vC.z*2.+(n0-.5)*.95+(n1-.5)*.45;N=normalize(N+vec3(n0-.5,(n1-.5)*.4,texture(uNoise,q.yx+.3).g-.5)*.70*(1.-far*.7));
      sn*=1.-ss(.62-.25*(1.-uSnow.z),.98,e);al=mix(clamp((1.02-e*.62-vC.z*.5)/max(fwidth(vC.z)*2.,.05)+.5,0.,1.),1.,far*.8);}}
  al*=ss(uClear*.55,uClear,length(vP));if(uTo.w>0.){float t=clamp(dot(vP,uTo.xyz)/dot(uTo.xyz,uTo.xyz),0.,.93);al*=mix(1.,ss(.6,1.5,length(vP-uTo.xyz*t)),uTo.w);}if(al<.02)discard;if(!gl_FrontFacing){N=-N*vec3(1.,.5,1.);sn=0.;}vec2 w=vP.xz+uCam.xz;float n,vis=nearShade(vP+vec3(0,.05,0),n);vec2 u=muv(w,uMap);vec2 bk=mix(textureLod(uBakeA,u,0.).rg,textureLod(uBakeB,u,0.).rg,uBakeK);vis=mix(mix(bk.g,bk.r,ss(.25,.8,vY)),bk.r*vis,n);
  vec3 c=vC.w>1.5?lit(vec3(.075,.055,.045),dot(N,uSunD),N.y,vis,.6,.2):treeCol(N,sn,vC.y,vG.x,vY,vP,vis,0.);o=vec4(min(air(c,vP,length(vP),false),vec3(6.)),vA*al);}`;
export const TREEZ_VS=GROUND.replace('uniform vec4 uSnow;','uniform vec4 uSnow;float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}')+INST+`uniform mat4 uVP;void main(){vec3 p=turn(grow(aPos,aInst.w,uSnow.z,aInst2.y),aInst2.x)+aInst.xyz;gl_Position=uVP*vec4(p,1.);}`;
export const Z_FS=`out vec4 o;void main(){o=vec4(1);}`;
// one picture of each kind of tree: colour data in the first texture, which way it faces in the second
export const SNAP_VS=`in vec3 aPos,aNor;in vec4 aCol;uniform vec4 uSnap;out vec3 vN;out vec4 vC;void main(){vec3 p=aPos;float c=cos(uSnap.z),s=sin(uSnap.z);p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);vec3 n=vec3(aNor.x*c+aNor.z*s,aNor.y,aNor.z*c-aNor.x*s);vN=n;vC=aCol;float e=.26;float y=p.y*cos(e)-p.z*sin(e)*1.;float z=p.z*cos(e)+p.y*sin(e);gl_Position=vec4(((p.x/.42+1.)*.5+uSnap.x)/${VARS}.*2.-1.,((y*.93+.035)*2.-1.),-z*.5,1.);}`;
export const SNAP_FS=`in vec3 vN;in vec4 vC;uniform float uSide;out vec4 o;void main(){if(vC.w<1.5&&vC.x<.01&&vC.z>.72)discard;vec3 n=normalize(vN);float s=vC.x;if(!gl_FrontFacing){n=-n;s=0.;}o=uSide<.5?vec4(vC.w>1.5?0.:s,vC.y,0.,1.):vec4(n*.5+.5,1.);}`;
export const FAR_VS=COMMON+GROUND+`in vec3 aPos;in vec4 aInst;in vec4 aInst2;uniform mat4 uVP;uniform vec4 uLod;uniform vec3 uOrg;uniform float uThin;out vec3 vP;out vec2 vU;out float vA,vS;out mat3 vR;out float vY;
void main(){vec3 b=aInst.xyz+uOrg;float d=length(b),s=aInst.w,seed=fract(aInst.x*.137+aInst.z*.731);vA=ss(uLod.x,uLod.y,d)*(1.-ss(uLod.z,uLod.w,d));if(vA<=0.){gl_Position=vec4(2,2,2,1);return;}
  float wd=(s*(.86+.34*fract(seed*7.3))+.9)*mix(1.,1.32,ss(600.,1500.,d));vec3 f=normalize(vec3(b.x,0.,b.z)),r=vec3(-f.z,0.,f.x);vec3 p=b+r*aPos.x*wd*.42+vec3(0,1,0)*(aPos.y/.93-.035)*s;
  vP=p;float k=floor(fract(seed*13.7)*${VARS}.);float fl=fract(seed*29.)>.5?1.:-1.;vU=vec2((aPos.x*.5*fl*.98+.5+k)/${VARS}.,aPos.y);vR=mat3(r*fl,vec3(0,1,0),-f);vS=seed;vY=aPos.y;gl_Position=uVP*vec4(p,1.);}`;
export const FAR_FS=COMMON+GROUND+SHADOW+TREE_LIT+`in vec3 vP;in vec2 vU;in float vA,vS;in mat3 vR;in float vY;uniform sampler2D uSnapA,uSnapB;out vec4 o;
void main(){vec4 a=texture(uSnapA,vU);float l=textureQueryLodX();float al=a.a*(1.+l*.16);if(al<.04)discard;vec3 q=a.rgb/max(a.a,.01),n=normalize(vR*(texture(uSnapB,vU).rgb/max(a.a,.01)*2.-1.)+vec3(0,.12,0));vec2 w=vP.xz+uCam.xz,u=muv(w,uMap);vec2 bk=mix(textureLod(uBakeA,u,0.).rg,textureLod(uBakeB,u,0.).rg,uBakeK);float vis=mix(bk.g,bk.r,ss(.15,.75,vY));
  // small on the screen, a tree becomes one calm tone, so a far forest lies still as you move
  float kd=ss(260.,1100.,length(vP));n=normalize(mix(n,vR*vec3(0.,.55,.83),kd*.85));q.r=mix(q.r,.40,kd*.80);q.g=mix(q.g,.80,kd*.80);
  vec3 c=treeCol(n,q.r,q.g*mix(.75,1.,vY),mix(vS,.5,kd*.7),vY,vP,vis,0.);o=vec4(min(air(c,vP,length(vP),false),vec3(6.)),mix(clamp((al-.42)/max(fwidth(al),.12)+.5,0.,1.),min(al*1.25,1.),ss(.4,2.,l))*vA);}`.replace('textureQueryLodX()','max(0.,log2(max(length(dFdx(vU*vec2(textureSize(uSnapA,0)))),length(dFdy(vU*vec2(textureSize(uSnapA,0)))))))');
// ---------- shaping one tree. Height 1, foot at the origin.
export function fir(seed,lod){let s=seed*7919+13;const R=()=>(s=(s*48271)%2147483647)/2147483647;const pos=[],nor=[],col=[],idx=[];
  const V=(p,c)=>{pos.push(...p);nor.push(0,0,0);col.push(...c);return pos.length/3-1;},T=(a,b,c)=>idx.push(a,b,c);
  const W=lod?16:33,wide=.128+.030*R(),bow=.85+.25*R(),gap=.04+R()*.10;
  const tn=lod?4:7,b0=pos.length/3;for(let i=0;i<=tn;i++){const a=i/tn*6.2832;V([Math.cos(a)*.0115,-.06,Math.sin(a)*.0115],[0,.5,0,2]);V([Math.cos(a)*.004,.86,Math.sin(a)*.004],[0,.4,0,2]);}for(let i=0;i<tn;i++){const a=b0+i*2;T(a,a+1,a+2);T(a+2,a+1,a+3);}
  let spin=R()*6;const bulge=.5+R();
  for(let w=0;w<W;w++){const t=w/(W-1),y=.070+.885*Math.pow(t,.93)+(R()-.5)*.012,r=wide*Math.pow(1-t,.74)*(1+.13*(R()-.5)+.07*Math.sin(t*9+bulge*6))+.013,n=Math.max(4,Math.round((lod?5.6:9.5)*(1-t*.52)));spin+=2.4;const y0=y;
    for(let k=0;k<n;k++){if(!lod&&R()<gap*(1-t))continue;const y=y0+(R()-.5)*(lod?.085:.024)*(1-t*.7);const a=spin+k/n*6.2832+(R()-.5)*.45,L=r*(lod?.74+.52*R():.62+.66*R()),ca=Math.cos(a),sa=Math.sin(a),droop=(lod?.50+.34*R():.42+.62*R())*bow*(1-.30*t),hw=(lod?.66:.33)*L*(.75+.5*R())+.006,seg=lod?2:4,th=(lod?.34:.78)*hw+.003;
      const P=(u,v,dy)=>{const x=L*u,yy=y+.018*(1-t)-droop*L*(Math.pow(u,1.45)-.10*Math.max(0,u-.75)/.25)+dy;return[ca*x-sa*v,yy,sa*x+ca*v];};
      const sh=u=>Math.pow(Math.sin(Math.PI*Math.min(1,.10+u*.87)),.62);let p0=null;
      // a rounded pillow of snow lying along the branch
      const X=lod?[-1,0,1]:[-1,-.62,0,.62,1],Y=lod?[-.55,.95,-.55]:[-.75,.45,.92,.45,-.75];
      for(let i=0;i<=seg;i++){const u=i/seg,h=hw*sh(u)*(i===seg?.45:1),ao=.42+.58*Math.pow(u,.7)*(.76+.24*t),c=X.map((x,q)=>{const e=q===0||q===X.length-1;return V(P(u+(i===seg&&!e?.06:0),x*h*(e&&!lod?.9+.2*R():1),Y[q]*th*sh(u)),[e?.92:1,ao*(e?.86:1),Math.abs(x)*.5,u*.98]);});
        if(p0)for(let q=0;q<X.length-1;q++){T(p0[q],p0[q+1],c[q]);T(c[q],p0[q+1],c[q+1]);}p0=c;}
      if(!lod){ // needles hanging out from under it; the fine comb of their edge is cut out when they are painted
        const m=3;let q0=null;for(let i=0;i<=m;i++){const u=.16+1.0*i/m,h=hw*sh(Math.min(1,u*.93))*1.85+.005,dz=-h*.75-.002,ao=.42+.45*Math.min(1,u);const c=[V(P(u,-h,dz),[0,ao*.9,1,Math.min(.99,u*.85)]),V(P(u,0,-th*.2-.002),[0,ao*.55,0,Math.min(.99,u*.85)]),V(P(u,h,dz),[0,ao*.9,1,Math.min(.99,u*.85)])];if(q0){T(q0[0],q0[1],c[0]);T(c[0],q0[1],c[1]);T(q0[1],q0[2],c[1]);T(c[1],q0[2],c[2]);}q0=c;}}}}
  const tb=pos.length/3,m=lod?4:6;for(let i=0;i<=m;i++){const a=i/m*6.2832;V([Math.cos(a)*.015,.925,Math.sin(a)*.015],[.60,.9,-1,0]);V([Math.cos(a)*.0085,.970,Math.sin(a)*.0085],[1,1,-1,0]);}const tip=V([.002,1.01,0],[.95,1,-1,0]);for(let i=0;i<m;i++){const a=tb+i*2;T(a,a+1,a+2);T(a+2,a+1,a+3);T(a+1,tip,a+3);}
  for(let k=0;k<idx.length;k+=3){const[a,b,c]=[idx[k]*3,idx[k+1]*3,idx[k+2]*3],u=[pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]],v=[pos[c]-pos[a],pos[c+1]-pos[a+1],pos[c+2]-pos[a+2]];let q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(col[idx[k]*4+3]<1.5&&q[1]<0){const t=idx[k+1];idx[k+1]=idx[k+2];idx[k+2]=t;q=q.map(x=>-x);}for(const t of[a,b,c]){nor[t]+=q[0];nor[t+1]+=q[1];nor[t+2]+=q[2];}}
  // faces blend with the overall shape of the tree, so the crown reads as one soft form
  for(let i=0;i<nor.length;i+=3){const l=Math.hypot(nor[i],nor[i+1],nor[i+2])||1,o=Math.hypot(pos[i],pos[i+2])||1;const e=[pos[i]/o*.9,.40,pos[i+2]/o*.9],k=lod?.45:.36;for(let q=0;q<3;q++)nor[i+q]=nor[i+q]/l*(1-k)+e[q]*k;const z=Math.hypot(nor[i],nor[i+1],nor[i+2])||1;for(let q=0;q<3;q++)nor[i+q]/=z;}
  return{pos:new Float32Array(pos),nor:new Float32Array(nor),col:new Float32Array(col),idx:new (pos.length/3>65000?Uint32Array:Uint16Array)(idx)};}
// ---------- which trees to draw, and how
export class Trees{
  constructor(R,ground){this.R=R;const g=this.gx=R.gx;this.g=ground;this.T=ground.trees;if(!this.T)return;
    this.P=g.prog('tree',TREE_VS,TREE_FS);this.Z=g.prog('treez',TREEZ_VS,Z_FS);this.F=g.prog('far',FAR_VS,FAR_FS);this.S=g.prog('snap',SNAP_VS,SNAP_FS);}
  load(){if(!this.T)return;const g=this.gx,gl=g.gl;this.near=[];this.mid=[];this.shd=[];const cap=[420,5200];for(let v=0;v<VARS;v++){const a=g.mesh(fir(v+1,0)),b=g.mesh(fir(v+1,1));this.near.push({m:a,a:g.inst(a,3,4,cap[0]),b:g.inst(a,4,4,cap[0]),n:0,cap:cap[0]});this.mid.push({m:b,a:g.inst(b,3,4,cap[1]),b:g.inst(b,4,4,cap[1]),n:0,cap:cap[1]});const d=g.mesh(fir(v+1,1));this.shd.push({m:d,a:g.inst(d,3,4,900),b:g.inst(d,4,4,900),n:0,cap:900});}
    this.photo();const q=new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]);this.fq=g.mesh({pos:q,idx:new Uint16Array([0,1,2,0,2,3])});this.fcap=130000;this.fi=g.inst(this.fq,3,4,this.fcap);this.fn=0;this.cells();this.settle();}
  photo(){const g=this.gx,gl=g.gl,W=AW*VARS,H=AH;const mk=()=>{const t=g.target(W,H,'rgba8',{depth:1});return t;};this.sa=mk();this.sb=mk();for(const[i,t]of[this.sa,this.sb].entries()){g.to(t);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.CULL_FACE);for(let v=0;v<VARS;v++){g.use(this.S,{uSnap:[v,0,v*1.3,0],uSide:i});g.draw(this.near[v].m,1);}
      gl.bindTexture(gl.TEXTURE_2D,t.t);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,5);}gl.disable(gl.DEPTH_TEST);}
  // sort the forest into squares of 64 m
  cells(){const T=this.T,H=this.g.H,c=this.c=64,W=this.W=Math.ceil(2*H/c),n=T.n;const build=(a,b)=>{const cnt=new Int32Array(W*W+1);const k=i=>(((T.z[i]+H)/c)|0)*W+(((T.x[i]+H)/c)|0);for(let i=a;i<b;i++)cnt[k(i)+1]++;for(let i=0;i<W*W;i++)cnt[i+1]+=cnt[i];const at=cnt.slice(),id=new Int32Array(b-a);for(let i=a;i<b;i++)id[at[k(i)]++]=i;return{s:cnt,id};};this.big=build(0,T.far);this.small=build(T.far,n);}
  // stand every tree on the snow as it lies now
  settle(){if(!this.T)return;const T=this.T,g=this.g,n=T.n;T.y??=new Float32Array(n);const m=g.heights,N=g.size,c=g.cell;for(let i=0;i<n;i++){const u=T.x[i]/c+N/2-.5,v=T.z[i]/c+N/2-.5,a=Math.max(0,Math.min(N-2,u|0)),b=Math.max(0,Math.min(N-2,v|0)),f=u-a,q=v-b,o=b*N+a;T.y[i]=(m[o]*(1-f)+m[o+1]*f)*(1-q)+(m[o+N]*(1-f)+m[o+N+1]*f)*q-g.base*.45;}
    const pack=s=>{s.d=new Float32Array(s.id.length*4);for(let i=0;i<s.id.length;i++){const t=s.id[i];s.d[i*4]=T.x[t];s.d[i*4+1]=T.y[t];s.d[i*4+2]=T.z[t];s.d[i*4+3]=T.s[t];}};pack(this.big);pack(this.small);this.last=null;}
  frame(cam,f,q){if(!this.T)return;const H=this.g.H,c=this.c,W=this.W,T=this.T,x=cam[0],z=cam[2],D0=q.near,D1=q.mid;for(const a of this.near)a.n=0;for(const a of this.mid)a.n=0;for(const a of this.shd)a.n=0;
    const fl=Math.hypot(f[0],f[2])||1,fx=f[0]/fl,fz=f[2]/fl,cone=Math.abs(f[1])>.8?-2:q.cone??.42;const seen=(cx,cz,r)=>{const dx=cx-x,dz=cz-z,d=Math.hypot(dx,dz);if(d<r+75)return true;return(dx*fx+dz*fz)/d>cone-r/d;};
    const R=D1*1.08,i0=Math.max(0,((x-R+H)/c)|0),i1=Math.min(W-1,((x+R+H)/c)|0),j0=Math.max(0,((z-R+H)/c)|0),j1=Math.min(W-1,((z+R+H)/c)|0);
    const put=(A,X,Y,Z,s,seed,rot)=>{if(A.n>=A.cap)return;const i=A.n++*4,a=A.a.d,b=A.b.d;a[i]=X;a[i+1]=Y;a[i+2]=Z;a[i+3]=s;b[i]=rot;b[i+1]=seed;b[i+2]=0;b[i+3]=0;};
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const cx=i*c+32-H,cz=j*c+32-H;if(!seen(cx,cz,46))continue;const k=j*W+i;for(const S of[this.big,this.small])for(let t=S.s[k];t<S.s[k+1];t++){const X=S.d[t*4]-x,Y=S.d[t*4+1]-cam[1],Z=S.d[t*4+2]-z,d=Math.sqrt(X*X+Y*Y+Z*Z);if(d>R)continue;const s=S.d[t*4+3],h=Math.abs(Math.sin(S.d[t*4]*12.9898+S.d[t*4+2]*78.233)*43758.5453)%1,v=(h*37.7%1)*VARS|0,rot=h*6.2832;
        if(d<98)put(this.shd[v],X,Y,Z,s,h,rot);if(d<D0*1.12)put(this.near[v],X,Y,Z,s,h,rot);if(d>D0*.86)put(this.mid[v],X,Y,Z,s,h,rot);}}
    for(const a of this.near.concat(this.mid,this.shd))if(a.n){this.gx.up(a.a,a.n);this.gx.up(a.b,a.n);}
    // the far forest changes slowly, so it is only gathered again after a real move or turn
    const l=this.last;if(!l||Math.hypot(l.x-x,l.z-z)>22||l.fx*fx+l.fz*fz<.985||l.q!==q||Math.abs(l.y-cam[1])>60){const Fd=q.far,Sd=q.fill,cn=cone-.20;this.last={x,z,y:cam[1],fx,fz,q};this.org=[x,cam[1],z];let n=0;const d=this.fi.d,I0=Math.max(0,((x-Fd+H)/c)|0),I1=Math.min(W-1,((x+Fd+H)/c)|0),K0=Math.max(0,((z-Fd+H)/c)|0),K1=Math.min(W-1,((z+Fd+H)/c)|0);
      for(let j=K0;j<=K1;j++)for(let i=I0;i<=I1;i++){const cx=i*c+32-H-x,cz=j*c+32-H-z,dd=Math.hypot(cx,cz);if(dd>Fd+46||dd<D1*.8-70)continue;if((cx*fx+cz*fz)/Math.max(dd,1)<cn-46/Math.max(dd,1))continue;const k=j*W+i;
        for(const S of dd<Sd?[this.big,this.small]:[this.big]){const a=S.s[k],b=Math.min(S.s[k+1],a+this.fcap-n);if(b<=a)continue;d.set(S.d.subarray(a*4,b*4),n*4);n+=b-a;}}
      this.fn=n;this.gx.up(this.fi,n);}}
  shadow(U){if(this.T)for(const a of this.shd)if(a.n){this.gx.use(this.Z,U);this.gx.draw(a.m,a.n);}}
  // an era brings its own forest: sort it into squares again. The renderer's snow() stands it on the snow
  swap(T){this.T=T;if(T&&this.big)this.cells();}
  draw(C,q){if(!this.T)return;const g=this.gx,gl=g.gl;gl.disable(gl.CULL_FACE);const D0=q.near,D1=q.mid;
    for(const a of this.near)if(a.n){g.use(this.P,C,{uLod:[-2,-1,D0*.9,D0*1.1]});g.draw(a.m,a.n);}
    for(const a of this.mid)if(a.n){g.use(this.P,C,{uLod:[D0*.9,D0*1.1,D1*.88,D1*1.04]});g.draw(a.m,a.n);}
    if(this.fn){const o=this.org,c=C.uCam;g.use(this.F,C,{uLod:[D1*.88,D1*1.04,q.far*.62,q.far],uOrg:[-c[0],-c[1],-c[2]],uSnapA:this.sa,uSnapB:this.sb});g.draw(this.fq,this.fn);}}
}
