// Sky: a painted gradient, a soft sun, clouds with lit edges, and at night a moon, stars and a faint aurora.
import {COMMON} from './shade.js';
export const SKY_FS=COMMON+`in vec2 vUV;out vec4 o;uniform mat3 uRot;uniform vec2 uTan;uniform vec4 uCl;uniform float uStars,uMoonOn;uniform vec3 uTrue;
float fb(vec2 p,float l){return textureLod(uNoise,p,l).r*.62+textureLod(uNoise,p*3.1+.37,l).g*.38;}
void main(){vec3 d=normalize(uRot*vec3((vUV*2.-1.)*uTan,-1.));float y=max(d.y,0.);vec2 h=normalize(d.xz+1e-5),sh=normalize(uSunD.xz+1e-5);float s=max(dot(d,uSunD),0.),az=max(dot(h,sh),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*3.1));c=mix(c,uGlow,exp(-y*5.5)*(.18+.82*pow(az,3.))*.72);c+=uGlow*pow(s,8.)*.10*(1.-uMoonOn);
  float disc=0.;if(uMoonOn<.5){disc=ss(.99955,.99985,s);c+=uSunC*(pow(s,420.)*.55+pow(s,60.)*.13);c+=uSunC*disc*9.;}
  else{float m=ss(.99985,.99990,s);c+=vec3(.75,.83,1.)*(pow(s,1400.)*.35+pow(s,90.)*.05);c=mix(c,vec3(1.35,1.4,1.5)*(.82+.25*texture(uNoise,d.xz*7.).r),m);}
  if(uStars>.01&&d.y>-.02){vec2 a=d.xz/(d.y+.35);float mw=exp(-pow(dot(d,normalize(vec3(.62,.30,-.72)))*3.4,2.));c+=vec3(.040,.046,.075)*mw*(.35+1.1*textureLod(uNoise,a*.35,0.).r)*uStars;
    // aurora: slow curtains low in the north
    float nrt=ss(-.05,.75,-d.z);if(nrt>0.){vec3 au=vec3(0);for(int i=0;i<14;i++){float f=float(i)/13.;vec2 q=d.xz/max(d.y+.06,.05)*(1.+f*.42);float w=textureLod(uNoise,vec2(q.x*.055+uT*.0011,q.y*.018-uT*.0007),0.).r;float b=exp(-pow((w-.5)*20.,2.));au+=b*mix(vec3(.05,.55,.30),vec3(.30,.16,.62),f)*exp(-f*2.6);}c+=au*.085*nrt*ss(.01,.16,d.y)*exp(-y*1.2)*uStars;}}
  // thin high cloud
  if(d.y>.005){vec2 p=d.xz/(d.y+.09);vec2 q=p*.055+uWind*uT*.00004;float a=fb(q*vec2(1.,2.3)+textureLod(uNoise,q*.5,1.).rg*.35,1.);float k=ss(.52,.92,a+uCl.y*.22)*uCl.y*ss(.0,.13,d.y);vec3 cc=mix(uHor*1.02,uSunC*.34+uShC*.55,.55)+uGlow*pow(s,5.)*.35;c=mix(c,cc,k*.72);
    // rounded lower cloud, brighter on the side that faces the light
    if(uCl.x>.01){vec2 r=p*.20+uWind*uT*.00022+4.7;vec2 ld=(sh-0.*d.xz)*.020;float n=fb(r,0.),n2=fb(r+ld,0.),th=mix(.74,.30,uCl.x);float k2=ss(th,th+.17,n)*ss(.015,.11,d.y);float li=clamp(.55+(n-n2)*4.2,0.,1.);float dn=ss(th,th+.45,n);vec3 lc=mix(uShC*.80+uHor*.12,uSunC*.40+uShC*.45,li*(1.-dn*.45))+uGlow*pow(s,6.)*.5*(1.-dn);c=mix(c,lc,k2*.92);c+=0.*disc;}}
  c=mix(c,mix(uHor,uShC*.86,.5),uCl.z*.86);
  if(d.y<.0)c=mix(c,hazeC(d),ss(0.,-.05,d.y));
  o=vec4(min(air(c,d*9e4,9e4,true),vec3(uMoonOn>.5?3.:12.)),1.);}`;
export const STAR_VS=`in vec3 aPos;in vec4 aCol;uniform mat4 uVP;uniform float uPx,uStars;out vec4 vC;void main(){vec4 p=uVP*vec4(aPos*5e4,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);gl_PointSize=max(aCol.w*uPx,1.6);vC=vec4(aCol.rgb*uStars*smoothstep(.0,.16,aPos.y),1.);}`;
export const STAR_FS=`in vec4 vC;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;o=vec4(vC.rgb*exp(-dot(q,q)*2.6),0.);}`;
export function stars(){let s=77;const R=()=>(s=(s*48271)%2147483647)/2147483647,n=2600,pos=new Float32Array(n*3),col=new Float32Array(n*4),idx=new Uint16Array(n);for(let i=0;i<n;i++){let x,y,z,l;do{x=R()*2-1;y=R();z=R()*2-1;l=Math.hypot(x,y,z);}while(l>1||l<.1);pos.set([x/l,y/l,z/l],i*3);const m=Math.pow(R(),5),w=R();const b=.16+1.5*m;col.set([b*(.85+.3*w),b*.95,b*(1.15-.3*w),1.5+2.4*m],i*4);idx[i]=i;}return{pos,col,idx};}
// soft tiling noise: r large shapes, g finer
export function noiseTex(){const n=256,o=new Uint8Array(n*n*4);let s=5;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const lay=(cs)=>{const h=new Float32Array(n*n);let w=0;for(const[c,a]of cs){const g=[];for(let i=0;i<c*c;i++)g.push(rnd());w+=a;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const u=i/n*c,v=j/n*c,x=u|0,y=v|0;let p=u-x,q=v-y;p=p*p*p*(p*(p*6-15)+10);q=q*q*q*(q*(q*6-15)+10);const G=(X,Y)=>g[(Y%c)*c+X%c];h[j*n+i]+=a*((G(x,y)*(1-p)+G(x+1,y)*p)*(1-q)+(G(x,y+1)*(1-p)+G(x+1,y+1)*p)*q);}}
    let a=1e9,b=-1e9;for(const v of h){a=Math.min(a,v);b=Math.max(b,v);}return h.map(v=>(v-a)/(b-a));};const A=lay([[4,1],[8,.5],[16,.25],[32,.12],[64,.06]]),B=lay([[16,1],[32,.55],[64,.3],[128,.16]]);for(let i=0;i<n*n;i++){o[i*4]=A[i]*255;o[i*4+1]=B[i]*255;o[i*4+2]=rnd()*255;o[i*4+3]=255;}return{n,o};}
