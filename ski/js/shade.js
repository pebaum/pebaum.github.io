// Light, haze and cloud shared by everything that is drawn.
import {PSIZE} from './ground.js';
export const COMMON=`
#define PI 3.14159265
uniform vec3 uCam,uSunD,uSunC,uShC,uUpC,uZen,uHor,uGlow,uFa,uFs;uniform vec4 uAir;uniform vec4 uSeaV;uniform float uT;uniform vec2 uWind;uniform sampler2D uNoise;
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec3 lit(vec3 alb,float nl,float ny,float vis,float ao,float wrap){float d=clamp((nl+wrap)/(1.+wrap),0.,1.);float s=d*vis;return alb*(uSunC*s*(1.+.30*(1.-d))+mix(uUpC,uShC,.5+.5*ny)*ao*(1.-.48*ss(.0,.55,s)));}
vec3 hazeC(vec3 d){float s=max(dot(d,uSunD),0.);return mix(uFa,uFs,.25*s+.75*pow(s,7.));}
float seaTop(vec2 p,float l){vec2 q=p+uWind*uT*.6;float a=textureLod(uNoise,q/5200.,0.).r,b=textureLod(uNoise,q.yx/1500.+.3,max(0.,l-1.8)).r,c=textureLod(uNoise,q/520.+.1,l).g;return uSeaV.x+(a-.5)*190.+(b-.5)*130.+(c-.5)*52.;}
// haze between the eye and what it sees, then the sea of cloud lying in the valleys
vec3 air(vec3 col,vec3 rel,float dist,bool sky){vec3 d=rel/max(dist,1e-3);float L=min(dist,60000.),k=uAir.y,y=d.y*k,h=exp(-max(uCam.y-uAir.z,0.)*k);float od=uAir.x*h*(abs(y*L)>1e-4?(1.-exp(-clamp(y*L,-8.,40.)))/y:L);
  if(sky)od=min(od,uAir.w);vec3 hc=hazeC(d);col=mix(col,hc,1.-exp(-max(od,0.)));
  if(uSeaV.y>.01){float top=uSeaV.x+150.;float t0=0.,t1=min(dist,45000.);bool in_=uCam.y<seaTop(uCam.xz,0.);float t=in_?0.:1e9;
    if(!in_&&d.y<-.002){t=max((top-uCam.y)/d.y,0.);float st=clamp((-300.)/d.y/9.,6.,1400.);for(int i=0;i<9;i++){vec3 q=uCam+d*t;float g=q.y-seaTop(q.xz,max(0.,log2(t*.006+.01)));if(g<0.)break;t+=max(g/(-d.y)*.55,st*.12);}}
    if(t<t1){vec3 q=uCam+d*t;float lo=max(0.,log2(t*.008+.01)),e=max(46.,t*.012);float a=seaTop(q.xz,lo),gx=a-seaTop(q.xz+vec2(e,0),lo),gz=a-seaTop(q.xz+vec2(0,e),lo);vec3 n=normalize(vec3(gx,e*.62,gz));float path=in_&&d.y>0.?min(t1,(a-uCam.y)/max(d.y,.02)):t1-t;
      float am=(1.-exp(-path*.0055*uSeaV.z))*uSeaV.y;float w=ss(-.15,.95,dot(n,uSunD)*.75+.25);vec3 c=uSunC*w*.62+mix(uUpC,uShC,.72)*mix(.66,.42,w);c+=uSunC*pow(max(dot(d,uSunD),0.),6.)*.12;if(in_)c=mix(uFa,uFs,.3)*.96;
      float far_=1.-exp(-t*uAir.x*h*.6);c=mix(c,hc,far_);col=mix(col,c,clamp(am,0.,1.));}}
  return col;}
`;
export const GROUND=`
uniform sampler2D uH,uN,uPil,uSurf,uMid,uMidN,uWood,uFar,uFarN;uniform vec4 uMap,uMapM,uMapF;uniform vec4 uSnow; // amplitude of the soft shapes, depth, load on the trees, powder
vec2 muv(vec2 p,vec4 m){return p/(m.x*m.y)+.5;}
float rim(vec2 p,vec4 m,float w){vec2 a=abs(p);return ss(0.,w,m.x*m.y*.5-max(a.x,a.y)-m.y*2.);}
float bil(sampler2D s,vec2 p,vec4 m){vec2 u=clamp(p/m.y+m.x*.5-.5,vec2(0),vec2(m.x-1.001)),i=floor(u),f=u-i;ivec2 q=ivec2(i);return mix(mix(texelFetch(s,q,0).r,texelFetch(s,q+ivec2(1,0),0).r,f.x),mix(texelFetch(s,q+ivec2(0,1),0).r,texelFetch(s,q+ivec2(1,1),0).r,f.x),f.y);}
float bsp(sampler2D s,vec2 p,vec4 m){vec2 u=p/m.y+m.x*.5-.5,i=floor(u),f=u-i;ivec2 q=ivec2(i);int n=int(m.x)-1;vec2 g=1.-f;
  vec4 wx=vec4(g.x*g.x*g.x,3.*f.x*f.x*f.x-6.*f.x*f.x+4.,-3.*f.x*f.x*f.x+3.*f.x*f.x+3.*f.x+1.,f.x*f.x*f.x)/6.,wy=vec4(g.y*g.y*g.y,3.*f.y*f.y*f.y-6.*f.y*f.y+4.,-3.*f.y*f.y*f.y+3.*f.y*f.y+3.*f.y+1.,f.y*f.y*f.y)/6.;float h=0.;
  for(int y=0;y<4;y++){float r=0.;for(int x=0;x<4;x++)r+=wx[x]*texelFetch(s,clamp(q+ivec2(x-1,y-1),0,n),0).r;h+=wy[y]*r;}return h;}
const float PS=${PSIZE.toFixed(1)};
`;
export const SHADOW=`
uniform sampler2D uBakeA,uBakeB,uTreeZ,uBodyZ;uniform float uBakeK;uniform mat4 uTreeM,uBodyM;uniform float uBodyOn,uTreeOn;
float tap(sampler2D z,vec2 u,float d,vec2 r){vec2 s=u*r-.5,i=floor(s),f=s-i;ivec2 q=ivec2(i),m=ivec2(r)-1;
  float a=step(d,texelFetch(z,clamp(q,ivec2(0),m),0).r),b=step(d,texelFetch(z,clamp(q+ivec2(1,0),ivec2(0),m),0).r),c=step(d,texelFetch(z,clamp(q+ivec2(0,1),ivec2(0),m),0).r),e=step(d,texelFetch(z,clamp(q+ivec2(1,1),ivec2(0),m),0).r);return mix(mix(a,b,f.x),mix(c,e,f.x),f.y);}
float nearShade(vec3 rel,out float w){w=0.;if(uTreeOn<.5)return 1.;vec3 c=(uTreeM*vec4(rel,1.)).xyz*.5+.5;vec2 e=abs(c.xy-.5);w=1.-ss(.40,.49,max(e.x,e.y));if(w<=0.||c.z>1.)return 1.;vec2 r=vec2(textureSize(uTreeZ,0)),px=1.3/r;float d=c.z-.0011;
  return(tap(uTreeZ,c.xy+vec2(-.6,-1.)*px,d,r)+tap(uTreeZ,c.xy+vec2(1.,-.5)*px,d,r)+tap(uTreeZ,c.xy+vec2(.5,1.)*px,d,r)+tap(uTreeZ,c.xy+vec2(-1.,.6)*px,d,r)+tap(uTreeZ,c.xy,d,r))*.2;}
float bodyShade(vec3 rel){if(uBodyOn<.5)return 1.;vec3 c=(uBodyM*vec4(rel,1.)).xyz*.5+.5;if(c.z<0.||any(lessThan(c.xy,vec2(.004)))||any(greaterThan(c.xy,vec2(.996))))return 1.;vec2 r=vec2(textureSize(uBodyZ,0)),px=1.8/r;float d=min(c.z,.999)-.004;
  return(tap(uBodyZ,c.xy+vec2(-.6,-1.)*px,d,r)+tap(uBodyZ,c.xy+vec2(1.,-.5)*px,d,r)+tap(uBodyZ,c.xy+vec2(.5,1.)*px,d,r)+tap(uBodyZ,c.xy+vec2(-1.,.6)*px,d,r))*.25;}
float shade(vec2 p,vec3 rel){vec2 u=muv(p,uMap);vec2 b=mix(textureLod(uBakeA,u,0.).rg,textureLod(uBakeB,u,0.).rg,uBakeK);float w,n=nearShade(rel,w);float v=mix(b.g,b.r*n,w);return mix(1.,v,rim(p,uMap,250.));}
`;
