// Film. Each look has its own way of seeing, its own grain and glow. Names are made up; each is described by how it looks.
// The fields from con to soft are today's picture (js/render.js, FILM_FS). The new picture (js/draw/film.js) reads `way` and `look`,
// and for the two old formats `moves` and `tape`, and makes each look's colours into one 3D colour table at the start (table() below).
// A look without `way` keeps today's grade (con, sat, tint, sh, hi, lift, mono) in its table, and its grain, bloom, hal and vig.
//   way    how the look turns light into colour (see see())
//   look   grain: [amount, size as a share of the picture's height], strongest in the middle tones, finer and fainter in bright snow;
//          grainHi: how much grain stays in bright snow, as on small film;
//          glow: a soft glow around bright things; halo: a red fringe around bright edges, light scattered back inside the film;
//          soft: how soft the detail is, in pixels at 1080 lines; vig: darker corners; gate: [width over height, corner radius], or 0 for the whole screen
//   moves  only the old formats, which say so in their notes: the frames a second their grain, weave and flicker keep to, weave, breathing,
//          dust, hairs and light leaks. The skiing and the view always run at full speed
//   tape   only the home videotape: colour smear, scan lines, wobble and the torn strip at the bottom
export const FILMS=[
 {id:'clean',name:'Clear',note:'Bright and true, no grain',con:1.07,sat:1.10,tint:[1,1,1],sh:[0,0,0],hi:[1,1,1],lift:0,grain:0,bloom:.9,hal:0,vig:.10,mono:0,
  way:{curve:'clear'},look:{glow:.9,halo:0,soft:0,vig:.10,gate:0}},
 {id:'dream',name:'Dream',note:'Soft glow, peach light, blue shadows',con:1.0,sat:1.18,tint:[1.13,1.09,1.07],sh:[-.004,.004,.022],hi:[1.03,.99,.95],lift:.010,grain:.006 ,bloom:1.9,hal:.10,vig:.16,mono:0},
  {id:'postcard',name:'Postcard 1962',note:'Deep blue sky, creamy snow, rich reds',con:1.13,sat:1.32,tint:[1.05,1.0,.93],sh:[.012,.004,.010],hi:[1.03,1.0,.90],lift:.012,grain:.014,bloom:1.1,hal:.12,vig:.26,mono:0},
  {id:'evening',name:'Evening 500',note:'Cool shadows, red glow around the lights',con:1.02,sat:.98,tint:[.96,1.0,1.06],sh:[.000,.010,.030],hi:[1.04,.99,.93],lift:.016,grain:.020,bloom:1.4,hal:.42,vig:.24,mono:0},
  {id:'silver',name:'Silver 400',note:'Black and white, dark sky, open grain',con:1.20,sat:0,tint:[.80,.80,.80],sh:[0,0,0],hi:[1.01,1.0,.975],lift:.006,grain:.030,bloom:1.1,hal:0,vig:.30,mono:1},
 {id:'home',name:'Home movie 1978',note:'Small home movie film: warm, grainy, a little unsteady. The picture weaves, breathes and gathers dust',con:.90,sat:.90,tint:[1.09,1.0,.84],sh:[.030,.016,.014],hi:[1.0,.96,.84],lift:.045,grain:.045,bloom:1.6,hal:.25,vig:.50,mono:0,frame:1.333,weave:1,soft:1,
  way:{curve:'film',ev:.05,lens:[1.04,1.0,.97],sat:.3,red:.5,deep:[1.2,.8,.25,.55],c:[1.7,1.7,1.65],grey:[.178,.172,.165],toe:[0,.003,.012],cream:[0,.02,.06],black:[.006,.008,.018],white:[1,.985,.95]},
  look:{grain:[.085,1/320],grainHi:.55,glow:1.6,halo:.35,soft:2.8,vig:.42,gate:[4/3,.045]},
  moves:{fps:18,weave:.0016,breathe:.035,dust:1,hair:1,leak:1}},
 {id:'tape',name:'Home video 1983',note:'Home videotape: smeared colour, soft lines, white that blows out. The picture wobbles and hisses',con:.95,sat:1.15,tint:[.98,1.0,1.03],sh:[.03,.03,.04],hi:[1,1,1],lift:.05,grain:.03,bloom:1.6,hal:0,vig:.2,mono:0,frame:0,soft:1,
  way:{curve:'tape',ev:-.05,gain:.66,knee:.78,top:1.08,sat:1.25,red:1.3,white:[1,1,1.01],black:.06},
  look:{grain:[.05,1/480],glow:1.9,halo:0,soft:1.2,vig:.14,gate:0},
  moves:{fps:30,weave:.0004,breathe:.012,dust:0,hair:0,leak:0},
  tape:{smear:1,lines:.045,wobble:1,strip:1}}];
// ---------- the 3D colour table: what the screen shows for every colour of light. Its axes run in stops, from 2^lo to 2^hi on today's scale
// (snow facing the sun is about 1.7). Values go out already in the screen's curve
export const LUT={n:33,lo:-10,hi:4};
const sRGB=v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055,ssJ=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);},mixJ=(a,b,t)=>a+(b-a)*t;
// one look's answer for one colour of light, r, g, b linear
export function see(F,r,g,b,o=[0,0,0]){const w=F.way||{curve:'clear'};
  if(w.curve==='clear'){ // a long shoulder that keeps bright colours their colour, then contrast below the highlights, colour and tints. Black and white takes the colour away first
    // the shoulder puts light of 1 at 215 of 255, snow facing the sun (1.7) at 235, 3 at 248 and 6 at 255, so sunlit snow keeps its shape (docs/look.md)
    let c=[r,g,b].map((v,i)=>v*F.tint[i]);if(F.mono){const y=c[0]*.62+c[1]*.34+c[2]*.04;c=[y,y,y];}const sh=v=>1-Math.exp(-1.14*Math.pow(Math.max(v,0),.9)),m=Math.max(c[0],c[1],c[2])+1e-5,k=sh(m);c=c.map(v=>mixJ(v/m*k,sh(v),.62));
    c=c.map(sRGB).map(v=>mixJ(v,mixJ(.5,v,F.con),1-ssJ(.62,.95,v)));const l=c[0]*.27+c[1]*.60+c[2]*.13;c=c.map(v=>mixJ(l,v,F.sat));
    const l2=c[0]*.27+c[1]*.60+c[2]*.13;for(let i=0;i<3;i++){c[i]=c[i]*mixJ(1,F.hi[i],ssJ(.35,1,l2))+F.sh[i]*(1-ssJ(0,.55,l2));o[i]=F.lift+c[i]*(1-F.lift);}return o;}
  const ev=Math.pow(2,w.ev||0);r*=ev;g*=ev;b*=ev;
  if(w.curve==='tape'){ // a video camera of the time: straight up to a knee, then squeezed, then clipped flat; its own curve; black lifted; colour pushed, reds most
    const knee=w.knee,top=w.top||1.06,cam=v=>{v=Math.max(v,0);return v<knee?v:Math.min(1,knee+(top-knee)*(1-Math.exp(-(v-knee)/(top-knee))));};
    let c=[r,g,b].map(v=>Math.pow(cam(v*(w.gain||.58)),1/2.2));const Y=c[0]*.299+c[1]*.587+c[2]*.114;c=c.map(v=>Y+(v-Y)*w.sat);
    const red=Math.max(0,c[0]-Math.max(c[1],c[2]));c[0]+=red*(w.red-1)*.5;c[1]-=red*(w.red-1)*.12;
    for(let i=0;i<3;i++)o[i]=Math.min(1,w.black+(1-w.black)*Math.max(0,c[i]*w.white[i]));return o;}
  // film: a filter in front of the lens; for black and white the film's own colour sensitivity, a coloured filter included
  const L=w.lens||[1,1,1];let x=[r*L[0],g*L[1],b*L[2]];
  // bright blue goes deeper and richer, as through the polarising filter postcard makers used: a stop of blue lead takes deep[0] stops, up to deep[1],
  // and its colour grows by deep[4]; only in colours brighter than deep[2]..deep[3], so the sky deepens and the shade on the snow stays clean
  if(w.deep){const[k,mx,a,b2,s=0]=w.deep,lum=x[0]*.3+x[1]*.59+x[2]*.11,lead=Math.log2(Math.max(x[2],1e-6)/Math.max(x[0],x[1],1e-6)),gt=ssJ(a,b2,lum)*Math.min(1,Math.max(0,lead)/.5),
    bl=Math.min(mx,Math.max(0,lead*k))*ssJ(a,b2,lum),f=Math.pow(2,-bl),Y=Math.max(lum,1e-6);x=x.map(v=>Y*Math.pow(Math.max(v,1e-6)/Y,1+s*gt)*f);}
  if(w.mono){const y=Math.max(x[0]*w.mono[0]+x[1]*w.mono[1]+x[2]*w.mono[2],1e-6);x=[y,y,y];}
  // the film's three layers record stops of light. Colour grows or fades between them; reds can glow on their own
  let e=x.map(v=>Math.log2(Math.max(v,1e-6)/.18));const em=(e[0]+e[1]+e[2])/3;e=e.map(v=>em+(v-em)*(1+(w.sat||0)));if(w.red)e[0]+=w.red*Math.max(0,Math.min(2.5,e[0]-Math.max(e[1],e[2])))*.5;
  // each layer's curve: a toe, a straight middle with its own contrast, a shoulder; where mid grey lands sets the colour of the middle tones
  const t=e.map((v,i)=>{const c=w.c[i],m=Math.log2(1/w.grey[i]-1)/c;return 1/(1+Math.pow(2,-c*(v-m)));});
  // the dyes darken each other a little: a deep blue sky goes deeper, a red jacket goes dense. Greys stay grey
  const D=t.map(v=>-Math.log10(Math.max(v,1e-4))),k=w.dye||[0,0,0],Dn=[(D[0]+k[1]*D[1]*.5+k[2]*D[2]*.3)/(1+k[1]*.5+k[2]*.3),(D[1]+k[0]*D[0]*.6+k[2]*D[2]*.6)/(1+k[0]*.6+k[2]*.6),(D[2]+k[0]*D[0]*.8+k[1]*D[1])/(1+k[0]*.8+k[1])];
  // highlights take the film's own cream; dark tones its own shade colour. Both follow how bright the colour is, not one layer
  const v=Dn.map(d=>Math.pow(10,-d)),lum=v[0]*.3+v[1]*.6+v[2]*.1,cr=w.cream||[0,0,0],T=w.toe||[0,0,0],hiK=ssJ(.5,1,lum),loK=1-ssJ(0,.22,lum);
  for(let i=0;i<3;i++){const u=v[i]*(1-cr[i]*hiK)+T[i]*loK;o[i]=sRGB(Math.min(1,w.black[i]+(w.white[i]-w.black[i])*u));}return o;}
// the whole table, n by n by n, red fastest: four half-precision numbers a colour, ready to be a 3D texture
export function table(F,n=LUT.n,half=v=>v){const d=new Uint16Array(n*n*n*4),o=[0,0,0],at=i=>Math.pow(2,LUT.lo+(LUT.hi-LUT.lo)*i/(n-1))-Math.pow(2,LUT.lo);let p=0;
  for(let k=0;k<n;k++){const b=at(k);for(let j=0;j<n;j++){const g=at(j);for(let i=0;i<n;i++){see(F,at(i),g,b,o);d[p++]=half(o[0]);d[p++]=half(o[1]);d[p++]=half(o[2]);d[p++]=half(1);}}}return d;}
export const BRIGHT_FS=`in vec2 vUV;out vec4 o;uniform sampler2D uSrc;void main(){vec2 p=1./vec2(textureSize(uSrc,0));vec3 a=vec3(0);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 c=min(textureLod(uSrc,vUV+(vec2(x,y)*2.-1.)*p,0.).rgb,vec3(10.));a+=c/(1.+max(c.r,max(c.g,c.b))*.25);}a*=.25;float l=max(a.r,max(a.g,a.b));o=vec4(a*smoothstep(.75,1.75,l),1.);}`;
export const DOWN_FS=`in vec2 vUV;out vec4 o;uniform sampler2D uSrc;void main(){vec2 p=1./vec2(textureSize(uSrc,0));vec3 a=textureLod(uSrc,vUV,0.).rgb*4.;for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2)a+=textureLod(uSrc,vUV+vec2(x,y)*p,0.).rgb;o=vec4(a/8.,1.);}`;
export const UP_FS=`in vec2 vUV;out vec4 o;uniform sampler2D uSrc,uBase;uniform float uK;void main(){vec2 p=1./vec2(textureSize(uSrc,0));vec3 a=vec3(0);for(int i=-1;i<=1;i+=2){a+=textureLod(uSrc,vUV+vec2(i,0)*p*2.,0.).rgb+textureLod(uSrc,vUV+vec2(0,i)*p*2.,0.).rgb;a+=2.*(textureLod(uSrc,vUV+vec2(i,i)*p,0.).rgb+textureLod(uSrc,vUV+vec2(i,-i)*p,0.).rgb);}o=vec4(textureLod(uBase,vUV,0.).rgb+a/12.*uK,1.);}`;
// shafts of light: the bright sky smeared away from the sun
export const RAYS_FS=`in vec2 vUV;out vec4 o;uniform sampler2D uSrc;uniform vec3 uSunS;void main(){vec2 d=(uSunS.xy-vUV)/26.;vec2 u=vUV;vec3 a=vec3(0);float w=1.;for(int i=0;i<26;i++){u+=d;vec2 e=smoothstep(vec2(-.02),vec2(.05),u)*smoothstep(vec2(1.02),vec2(.95),u);a+=textureLod(uSrc,u,0.).rgb*w*e.x*e.y;w*=.945;}o=vec4(a/26.*uSunS.z,1.);}`;
export const FILM_FS=`in vec2 vUV;out vec4 o;uniform sampler2D uSrc,uGlowT,uRaysT,uGrain;uniform vec2 uRes;uniform vec4 uA,uB,uC;uniform vec3 uTint,uShT,uHi;uniform float uSeed,uFade,uFlash;uniform vec4 uGog;
void main(){vec2 u=vUV;float asp=uRes.x/uRes.y;vec2 fr=uC.x>0.?vec2(min(1.,uC.x/asp),1.):vec2(1.);vec2 q=(u-.5)/fr;if(uC.y>0.){float s=floor(uSeed);u+=vec2(sin(s*12.9),sin(s*7.7))*.0011;}
  vec3 c=textureLod(uSrc,u,0.).rgb;if(uC.z>0.){vec2 p=1.1/uRes;c=c*.4+.15*(textureLod(uSrc,u+p,0.).rgb+textureLod(uSrc,u-p,0.).rgb+textureLod(uSrc,u+p*vec2(1,-1),0.).rgb+textureLod(uSrc,u-p*vec2(1,-1),0.).rgb);}
  vec3 g=textureLod(uGlowT,u,0.).rgb;c+=g*uB.x*.085;c+=g*vec3(1.,.28,.10)*uB.y*.16;c+=textureLod(uRaysT,u,0.).rgb;
  c*=uTint*uA.w;if(uC.w>.5)c=vec3(dot(c,vec3(.62,.34,.04)));
  {float m=max(c.r,max(c.g,c.b))+1e-5;float k=1.-exp(-m*1.42);vec3 a=c/m*k,b=1.-exp(-c*1.42);c=mix(a,b,.62);} // shoulder: bright colours keep their colour
  c=pow(c,vec3(1./2.2));c=mix(vec3(.5),c,uA.x);float l=dot(c,vec3(.27,.60,.13));c=mix(vec3(l),c,uA.y);
  c=c*mix(vec3(1.),uHi,smoothstep(.35,1.,l))+uShT*(1.-smoothstep(0.,.55,l));c=uA.z+c*(1.-uA.z);
  c*=1.-uB.w*smoothstep(.35,1.05,length(q*vec2(1.,.92))*1.25);
  if(uB.z>0.){float n=textureLod(uGrain,gl_FragCoord.xy/256.+vec2(fract(sin(floor(uSeed)*12.98)*4375.5),fract(sin(floor(uSeed)*78.2)*1375.5)),0.).b-.5;c+=n*uB.z*(1.35-l)*1.6;}
  c=mix(c,vec3(.93,.95,.98),clamp(uFlash,0.,1.));
  if(uC.x>0.){vec2 e=abs(q)-vec2(.5-.03);float r=length(max(e,0.))-.03;c*=1.-smoothstep(-.002,.002,r+max(max(e.x,e.y),0.)*0.);}
  c*=uFade;c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;o=vec4(c,1.);}`;
