// Draws the skier in today's WebGL engine. Where every part goes is worked out in js/skeleton.js, and the shapes are in js/shapes.js; both carry over to any engine.
import {M4,V} from './gl.js';import {COMMON,GROUND,SHADOW} from './shade.js';import {Skeleton} from './skeleton.js';import {shapes} from './shapes.js';
const {sub,dot,cross,norm}=V,det=m=>m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]);
// a ski bends along its length: uBend holds how far it lifts at nine stations from tail to tip (uBendY), worked out in js/skeleton.js
export const BODY_VS=`in vec3 aPos;in vec3 aNor;in vec4 aCol;in vec2 aUV;uniform mat4 uVP,uM;uniform float uBend[9];uniform vec2 uBendY;out vec3 vP,vN,vL;out vec4 vC;out vec2 vU;
void main(){vec3 q=aPos,nn=aNor;if(uBendY.y>uBendY.x){float t=clamp((q.y-uBendY.x)/(uBendY.y-uBendY.x),0.,1.)*8.;int i=int(min(floor(t),7.));float f=t-float(i),sl=(uBend[i+1]-uBend[i])*8./(uBendY.y-uBendY.x);q.z-=mix(uBend[i],uBend[i+1],f);nn=normalize(nn+vec3(0.,nn.z*sl,0.));}
  vec4 p=uM*vec4(q,1.);vP=p.xyz;vN=mat3(uM)*nn;vC=aCol;vL=aPos;vU=aUV;gl_Position=uVP*vec4(vP,1.);}`;
// what clothes are made of, drawn on the part itself so nothing swims: ripstop and quilting stitches on the jacket, its zip, a seam down each sleeve,
// twill and folds on the trousers, grain and stitching on the leather, ribs on cuffs and straps, a knit hat and a fleece gaiter.
// Every pattern fades out before it is fine enough to shimmer. The bumps tilt the normal through screen-space slopes, so no tangents are needed
export const CLOTH=`
float fine(float ph){return 1.-ss(.22,.5,fwidth(ph));}
float thread(float x,float w){float d=abs(fract(x+.5)-.5),e=fwidth(x);return 1.-ss(w*.5-e,w*.5+e,d);}
vec3 bumpN(vec3 N,vec3 p,float h){vec3 dx=dFdx(p),dy=dFdy(p),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 gr=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);float l=abs(det);return l>1e-14?normalize(l*N-gr):N;}
void fabric(inout vec3 alb,inout vec3 N,inout float gl,inout float sheen,vec2 U,vec3 L,vec3 P){
  float kd=floor(U.x+.0005),a=fract(U.x+.0005),v=U.y;if(kd<.5)return;
  float r=max(length(L.xz),.008),arc=a*6.2832*r,y=L.y,h=0.,m=1.;vec3 tint=vec3(1.);
  if(kd==1.||kd==7.){float gx=arc/.0055,gy=y/.0055,g=max(thread(gx,.1),thread(gy,.1))*fine(gx)*fine(gy);h+=g*.00003;m*=1.-.022*g;sheen=.30;
    if(v>=0.){float st=thread(v,.03)*fine(v*5.)*step(.45,fract(arc/.0045));h-=st*.0002;m*=1.-.25*st;}
    if(kd==7.){float dz=(a-.75)*6.2832*r,ad=abs(dz),inz=step(-.08,y)*step(y,.50);
      float pl=(1.-ss(.0095,.0115,ad))*inz,tz=(1.-ss(.0028,.0036,ad))*inz,tooth=step(.5,fract(y/.0032));h+=pl*.0004*(1.-ad/.0115)-(1.-ss(.0004,.0009,abs(ad-.0115)))*inz*.0002;m*=1.-.10*pl;
      m=mix(m,mix(.45,1.15,tooth),tz);gl=mix(gl,.72,tz);}
    else{float sd=min(a,1.-a)*6.2832*r,se=(1.-ss(.0006,.0012,sd));float sst=(1.-ss(.0004,.0008,abs(sd-.0035)))*step(.45,fract(y/.0045))*fine(y/.0045);h-=se*.0003;m*=1.-.18*se-.20*sst;}}
  else if(kd==2.){float tw=(arc+y)/.0024,f=fine(tw);h+=sin(6.2832*tw)*.00003*f;m*=1.+.035*sin(6.2832*tw)*f;sheen=.12;
    float fo=texture(uNoise,vec2(arc,y)*2.2+.31).r-.5,kn=max(ss(.33,.43,y)*step(v,-5.5)*step(-6.5,v),(1.-ss(.02,.12,y))*step(v,-6.5)*step(-7.5,v));
    h+=fo*.004+sin(y*240.+fo*9.)*.0009*kn*fine(y*38.);m*=1.+fo*.12;}
  else if(kd==3.){float gr=texture(uNoise,L.xy*5.3+L.z*3.1).g,gr2=texture(uNoise,L.zx*11.+L.y*5.).g;h+=(gr*.7+gr2*.3)*.00035;m*=.86+.26*gr;gl=.20+.14*gr;
    vec3 th=vec3(1.9,1.55,1.1);float st=0.;
    if(v<-1.5&&v>-2.5){for(int i=0;i<3;i++){float c=(a-.68-.07*float(i))*6.2832*r;st=max(st,(1.-ss(.0004,.0008,abs(c)))*step(.01,y)*step(y,.088));}st*=step(.45,fract(y/.004))*fine(y/.004);}
    else if(v<-2.5&&v>-3.5){float sd=min(abs(a-.5),min(a,1.-a))*6.2832*r;st=(1.-ss(.0005,.001,sd))*step(.45,fract(length(L-vec3(L.x,0.,0.))/.004));h-=(1.-ss(.0008,.0016,sd))*.00025;}
    tint=mix(tint,th,st*.6);h+=st*.0001;}
  else if(kd==4.){float rb=arc/.0021,f=fine(rb);h+=sin(6.2832*rb)*.00009*f;m*=1.+.07*sin(6.2832*rb)*f;sheen=.20;}
  else if(kd==5.){float fz=texture(uNoise,L.xy*9.+L.z*4.).g;h+=fz*.0004;m*=.92+.16*fz;gl=.03;sheen=.55;}
  else if(kd==6.){float c=arc/.0058,w=y/.0042;float k1=.5-.5*cos(6.2832*(c+.35*abs(fract(w)-.5))),f=fine(c)*fine(w);
    if(v<-4.5){float fz=texture(uNoise,L.xy*14.+L.z*6.).g;h+=fz*.0012;m*=.85+.3*fz;sheen=.7;}else{h+=k1*.00045*f+(.5-.5*cos(6.2832*w))*.00015*f;m*=.84+.24*mix(.5,k1,f);sheen=.45;}gl=.04;}
  N=bumpN(N,P,h);alb*=m*tint;}`;
export const BODY_FS=COMMON+GROUND+SHADOW+CLOTH+`in vec3 vP,vN,vL;in vec4 vC;in vec2 vU;out vec4 o;
void main(){vec3 N=normalize(vN);float dist=length(vP);vec3 V=-vP/dist;float cloth=step(vC.a,.35);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);
  vec2 w=vP.xz+uCam.xz;float n,vis=nearShade(vP,n);vec2 u=muv(w,uMap);float b=mix(textureLod(uBakeA,u,0.).r,textureLod(uBakeB,u,0.).r,uBakeK);vis=b*mix(1.,vis,n)*bodyShade(vP+N*.014);
  vec3 alb=vC.rgb;float gl=vC.a,sheen=cloth*.2;fabric(alb,N,gl,sheen,vU,vL,vP);float nl=dot(N,uSunD),nv=max(dot(N,V),0.);
  vec3 c=lit(alb,nl,N.y,vis,1.,cloth*.18);vec3 H=normalize(uSunD+V);c+=uSunC*vis*max(nl,0.)*pow(max(dot(N,H),0.),mix(14.,130.,gl))*mix(.03,.55,gl);
  vec3 R=reflect(-V,N);float fr=.04+.55*pow(1.-nv,5.);c+=mix(R.y>0.?mix(uHor,uZen,sqrt(R.y)):uUpC*1.1,uUpC,.1)*fr*mix(.25,1.,gl);c+=alb*(uSunC*vis*max(nl+.3,0.)+uUpC*.6)*pow(1.-nv,3.)*sheen;
  o=vec4(min(c,vec3(5.)),1.);}`;
export const DEPTH_VS=`in vec3 aPos;uniform mat4 uVP,uM;void main(){gl_Position=uVP*(uM*vec4(aPos,1.));}`;export const DEPTH_FS=`out vec4 o;void main(){o=vec4(1);}`;
export class Body extends Skeleton{
  // this engine clears depth before the first-person body, so the snow can't cover the skis: they stay on top of it here
  constructor(R){super();const g=this.gx=R.gx;this.P=g.prog('body',BODY_VS,BODY_FS);this.D=g.prog('bodyz',DEPTH_VS,DEPTH_FS);this.z=null;this.show=true;this.sinkOn=false;}
  load(){const g=this.gx,gl=g.gl,S=shapes();this.m={};for(const k in S)this.m[k]=g.mesh(S[k]);
    const Z=1024,t=g.tex({w:Z,h:Z,f:'d32',near:1}),b=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,b);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t.t,0);const c=g.tex({w:Z,h:Z,f:'rgba8',near:1});gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,c.t,0);this.z={...t,b,w:Z,h:Z};}
  mats(cam){return this.parts.map(([k,m,h])=>{const q=m.slice();q[12]-=cam[0];q[13]-=cam[1];q[14]-=cam[2];return[k,q,h];});}
  before(R,C){const g=this.gx,gl=g.gl;C.uBodyOn=0;if(!this.parts.length||!this.m)return;const cam=C.uCam;this.rel=this.mats(cam);const z=C.uSunD,x=norm(cross([0,1,.0001],z)),y=cross(z,x),S=2.7,c=sub(this.ctr,cam);const V_=M4.view(x,y,z);V_[12]=-dot(x,c);V_[13]=-dot(y,c);V_[14]=-dot(z,c);const M=M4.mul(new Float32Array([1/S,0,0,0,0,1/S,0,0,0,0,-1/6,0,0,0,0,1]),V_);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.z.b);gl.viewport(0,0,this.z.w,this.z.h);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.LESS);gl.clearDepth(1);gl.colorMask(false,false,false,false);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.CULL_FACE);for(const[k,m]of this.rel)if(this.m[k]){g.use(this.D,{uVP:M,uM:m});g.draw(this.m[k]);}gl.colorMask(true,true,true,true);gl.disable(gl.DEPTH_TEST);C.uBodyZ=this.z;C.uBodyM=M;C.uBodyOn=1;}
  // the head is left out in first person, and whenever the view is inside it, as it is while gliding back in after a fall
  // every shape is closed with its faces outward, so only the outsides are drawn; a part placed mirrored turns its winding.
  // Seen from outside but close to the eye (the end of the glide back in after a fall), the world's projection would cut the body open at 45 cm: it is drawn as first person is
  draw(C){if(!this.rel)return;const g=this.gx,gl=g.gl;let VP=C.uVP;
    if(this.full&&C.uTan&&this.rel.some(([k,m])=>m[12]*m[12]+m[13]*m[13]+m[14]*m[14]<.56)){const R=C.uRot,[tx,ty]=C.uTan,n=.04,F=60;VP=M4.mul(new Float32Array([1/tx,0,0,0,0,1/ty,0,0,0,0,(F+n)/(n-F),-1,0,0,2*F*n/(n-F),0]),M4.view([R[0],R[1],R[2]],[R[3],R[4],R[5]],[R[6],R[7],R[8]]));gl.clear(gl.DEPTH_BUFFER_BIT);}
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);const CC=VP===C.uVP?C:{...C,uVP:VP};let si=0;const none=[0,0],BY=[-this.skiDim.tail,this.skiDim.tip];for(const[k,m,hide]of this.rel){const ski=k==='ski'?this.bend[Math.min(1,si++)]:null;if(hide&&(!this.full||m[12]*m[12]+m[13]*m[13]+m[14]*m[14]<.045))continue;if(!this.m[k])continue;gl.frontFace(det(m)<0?gl.CW:gl.CCW);g.use(this.P,CC,{uM:m,uBendY:ski?BY:none,uBend:ski||this.bend[0]});g.draw(this.m[k]);}gl.frontFace(gl.CCW);gl.disable(gl.CULL_FACE);}
}