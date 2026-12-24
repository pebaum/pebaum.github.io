// Draws the ground: real shape near you, coarser maps out to the horizon.
import {COMMON,GROUND,SHADOW} from './shade.js';
export const TERRAIN_VS=COMMON+GROUND+`
in vec3 aPos;in vec4 aInst;uniform mat4 uVP;uniform float uK;out vec3 vP;out vec2 vW;
float height(vec2 p,float sp){float w1=rim(p,uMap,260.),h=0.;
  if(w1>0.)h=bsp(uH,p,uMap)+textureLod(uPil,p/PS,log2(max(1.,sp*256./PS))).r*uSnow.x;
  if(w1<1.){float w2=rim(p,uMapM,2500.),m=0.;if(w2>0.)m=bil(uMid,p,uMapM);if(w2<1.)m=mix(bil(uFar,p,uMapF),m,w2);h=mix(m+uSnow.y*2.-10.*0.,h,w1);}return h;}
void main(){float s=aInst.z/32.;vec2 g=aPos.xy;vec2 p=aInst.xy+g*aInst.z,c=uCam.xz;
  float d=length(vec3(p-c,mix(bil(uFar,p,uMapF),bil(uMid,p,uMapM),rim(p,uMapM,2500.))-uCam.y));float m=clamp((d/(aInst.z*uK)-1.25)/.55,0.,1.);
  p-=fract(g*16.)*2.*s*m;float h=height(p,s*(1.+m));vec2 r=p-c;vP=vec3(r.x,h-uCam.y-dot(r,r)*6.8e-8,r.y);vW=p;gl_Position=uVP*vec4(vP,1.);}`;
export const TERRAIN_FS=COMMON+GROUND+SHADOW+`
in vec3 vP;in vec2 vW;out vec4 o;uniform sampler2D uTrk,uTrk2;uniform vec4 uTrkO;uniform vec4 uRoute[24];uniform vec4 uGuide;uniform float uGlint,uTreeline,uTreeFar;
vec3 trackAt(sampler2D s,vec2 w,vec2 c,float S,float n){vec2 d=abs(w-c);float m=1.-ss(.42,.48,max(d.x,d.y)/S);if(m<=0.)return vec3(0);vec2 u=w/S;float e=1./n;float a=textureLod(s,u,0.).r;return vec3(a,(textureLod(s,u+vec2(e,0),0.).r-textureLod(s,u-vec2(e,0),0.).r),(textureLod(s,u+vec2(0,e),0.).r-textureLod(s,u-vec2(0,e),0.).r))*vec3(1.,n/(2.*S),n/(2.*S))*m;}
void main(){float dist=length(vP);vec3 V=-vP/dist;vec2 p=vW;float alt=vP.y+uCam.y;float w1=rim(p,uMap,260.),w2=rim(p,uMapM,2500.);
  vec2 g=mix(texture(uFarN,muv(p,uMapF)).rg,texture(uMidN,muv(p,uMapM)).rg,w2);vec4 pl=texture(uPil,p/PS);vec4 sf=vec4(0);
  vec2 gm=texture(uN,muv(p,uMap)).rg;g=mix(g,gm,w1);sf=texture(uSurf,muv(p,uMap));float wood=texture(uWood,muv(p,uMapM)).r*step(1.,uMapM.x);
  vec2 g0=g;g+=pl.gb*uSnow.x*w1;
  // breath-soft ripples close by, gone before they could shimmer
  float near=1.-ss(6.,46.,dist);vec4 r0=texture(uPil,p.yx/21.+.37);g+=r0.gb*.085*(1.-ss(50.,260.,dist))*w1;vec4 r1=texture(uPil,p/5.7+.21),r2=texture(uPil,p.yx/1.9+.63);g+=(r1.gb*.085+r2.gb*.026)*near;
  vec4 nz=texture(uNoise,p/210.),nb=texture(uNoise,p.yx/1700.);
  float steep=length(g0);
  // rock where the snow can't hold
  float far1=1.-w1;float rk=0.;if(sf.r>.08&&w1>0.){float l1=texture(uNoise,vec2((p.x+p.y)/19.,alt/5.3)).g,l2=texture(uNoise,vec2((p.x-p.y)/7.,alt/2.1)).r;rk=ss(.46,.62,sf.r*(1.25-.45*uSnow.y)+(nz.g-.5)*.45+(l1-.5)*.60+(l2-.5)*.30)*w1;}rk=max(rk,far1*ss(1.05,1.7,steep+(nb.g-.5)*.9)*.75);
  vec3 tr=vec3(0);if(dist<340.){tr=trackAt(uTrk,p,uTrkO.xy,uTrkO.z,2048.);vec3 t2=trackAt(uTrk2,p,uTrkO.xy,uTrkO.w,2048.);float q=ss(18.,34.,dist);tr=mix(tr,t2,q);}
  g+=-tr.yz*(1.-rk);
  vec3 N=normalize(vec3(-g.x,1.,-g.y));float vis=shade(p,vP);if(dist<40.)vis*=mix(bodyShade(vP),1.,ss(22.,40.,dist));
  float cov=mix(0.,sf.g,w1);float ao=1.-.30*cov;ao*=1.-clamp(tr.x*2.6,0.,.42);
  vec3 snow=vec3(.945,.955,.965)*mix(1.,.965+.06*nb.r,.8);
  // wind has brushed the surface: long soft streaks, a little brighter, a little bluer
  vec2 wd=vec2(p.x*.83+p.y*.56,-p.x*.56+p.y*.83);float br=texture(uNoise,wd*vec2(1./74.,1./13.)).g*.6+texture(uNoise,wd*vec2(1./17.,1./3.1)+.4).r*.4*near+.2*(1.-near);snow*=mix(vec3(1.),mix(vec3(.90,.93,.985),vec3(1.03),ss(.30,.66,br)),(1.-ss(150.,700.,dist))*w1);
  float nl=dot(normalize(vec3(-g.x*1.45,1.,-g.y*1.45)),uSunD);
  vec3 col=lit(snow,nl,N.y,vis,ao,.34);
  // in the shade the sky itself does the modelling: brighter toward the sun's side, deeper blue away from it
  vec2 sd=normalize(uSunD.xz+vec2(1e-4));vec3 Ns=normalize(vec3(-g.x*1.9,1.,-g.y*1.9));float sl0=dot(Ns.xz,sd);col+=snow*ao*(1.-rk)*(1.-.75*vis)*(uShC*sl0*.62+mix(uHor,uGlow,.3)*max(sl0,0.)*.16-uShC*vec3(.20,.10,.0)*max(-sl0,0.)*.8);col=max(col,vec3(0));
  // snow glows a little where light and shade meet, and when the sun is behind it
  float edge=exp(-abs(nl)*7.)*vis;col+=uSunC*vec3(.10,.035,.03)*edge;col+=uSunC*vis*pow(max(dot(-V,uSunD),0.),5.)*.10*(1.-rk);
  float fr=pow(1.-max(dot(N,V),0.),4.);col+=mix(uHor,uZen,.35)*fr*.10*(1.-rk);
  if(rk>.004){vec3 q=vec3(p.x,alt,p.y);float s1=texture(uNoise,vec2(q.x+q.z,q.y*2.6)/46.).g,s2=texture(uNoise,vec2(q.x-q.z,q.y*1.7)/13.).r;vec3 rc=mix(vec3(.075,.088,.115),vec3(.25,.25,.27),s1)*(.65+.7*s2);float dust=ss(.52,.72,s2*.6+N.y*.55+uSnow.y*.12);rc=mix(rc,snow*.92,dust*.75);
    vec3 rn=normalize(N+vec3(s1-.5,0.,s2-.5)*1.1);rc=mix(rc,vec3(.34,.40,.50),.72*far1);col=mix(col,lit(rc,dot(rn,uSunD),rn.y,vis,ao*.9,.05),rk);}
  // forests too far away to draw tree by tree
  float fw=mix(wood*ss(uTreeline+120.,uTreeline-260.,alt+(nb.g-.5)*300.),sf.g*ss(uTreeFar*.22,uTreeFar*.90,dist),w1);if(fw>.01){float mt=texture(uNoise,p/95.).g*.6+nz.r*.4;float st=texture(uNoise,vec2(p.x+p.y*.3,p.y*1.1-alt*.7)/31.).g*.55+texture(uNoise,vec2(p.y,p.x+alt)/11.).r*.45;float f2=ss(.18,.62,fw+(mt-.5)*.35+(st-.5)*.55);vec3 fc=mix(vec3(.022,.060,.074),snow*vec3(.74,.83,.94),clamp(.16+.34*uSnow.z*ss(.35,.72,mt)+(st-.5)*.9,.03,.8));col=mix(col,lit(fc,nl*.7+.18,.4,vis*(.72+.3*mt),.70,.35),f2*.92);}
  // single crystals catching the light. Each stays put on the snow and only its brightness changes as you pass
  if(uGlint>0.&&dist<46.&&rk<.5){float fp=max(dist*.0016,.0045);float lv=floor(log2(fp/.0045));for(float k=0.;k<2.;k++){float cs=.0045*exp2(lv+k+2.);vec2 c=p/cs,i=floor(c);float r=h21(i+k*17.);if(r>.955){vec2 j=vec2(h21(i+3.7),h21(i+9.1));vec2 q=(c-i-.5-(j-.5)*.5)*cs/fp;vec3 gn=normalize(N+vec3(j.x-.5,0.,j.y-.5)*1.5);vec3 H=normalize(uSunD+V);float s=pow(max(dot(gn,H),0.),420.);float f=log2(fp/.0045)-lv;float a=k<.5?1.-f:f;
      col+=uSunC*(vis*.9+.1)*s*exp(-dot(q,q)*1.6)*a*uGlint*1.4*(1.-ss(26.,46.,dist))*mix(vec3(1.),vec3(.8+.4*j.x,.95,.8+.4*j.y),.6);}}}
  if(uGuide.x>0.&&dist<420.){float b=1e6,sl=0.;for(int i=0;i<23;i++){vec2 a=uRoute[i].xy,e=uRoute[i+1].xy-a;float k=clamp(dot(p-a,e)/max(dot(e,e),1e-4),0.,1.);float d=length(p-a-e*k);if(d<b){b=d;sl=mix(uRoute[i].z,uRoute[i+1].z,k);}}
    float w=1.0+dist*.014;float a=exp(-b*b/(w*w))*ss(4.,20.,dist)*(1.-ss(230.,410.,dist))*(.80+.20*sin((sl-uT*11.)*.075));float lm=dot(col,vec3(.3,.6,.1));col=mix(col,mix(vec3(1.62,1.10,.62),vec3(.42,.72,1.12),vis)*(lm*1.12+.03),clamp(a*uGuide.x,0.,1.)*.55);}
  o=vec4(min(air(col,vP,dist,false),vec3(6.)),1.);}`;
// how much sun reaches each spot: red with the ground alone, green with the forest as well
export const BAKE_FS=COMMON+GROUND+`in vec2 vUV;out vec4 o;
float top(vec2 p,bool f){vec2 u=muv(p,uMap);vec4 s=textureLod(uSurf,u,0.);float h=bil(uH,p,uMap);return f?h+s.a*45.*ss(.12,.5,s.g)*.72:h;}
void main(){vec2 p=(vUV-.5)*uMap.x*uMap.y;float h0=bil(uH,p,uMap);vec2 d=uSunD.xz;float l=length(d);if(l<1e-3){o=vec4(1);return;}d/=l;float tn=uSunD.y/l;float a=1.,b=1.;float t=5.;
  for(int i=0;i<110;i++){vec2 q=p+d*t;if(max(abs(q.x),abs(q.y))>uMap.x*uMap.y*.5)break;float ray=h0+1.+t*tn;float s=1.5+t*.030;a=min(a,(ray-top(q,false))/s*.5+.5);b=min(b,(ray-top(q,true))/s*.5+.5);t*=1.045;t+=2.2;if(ray>uMap.w)break;}
  o=vec4(ss(0.,1.,a),ss(0.,1.,min(a,b)),0,1);}`;
export {Tiles} from './tiles.js';
