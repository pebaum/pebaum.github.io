// The colours of the day. Light here is painted, not measured: every hour has a palette chosen by eye, and the weather leans on it.
const cl=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const lin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);const hx=(s,k=1)=>[1,3,5].map(i=>lin(parseInt(s.slice(i,i+2),16)/255)*k);const mx=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
// sun height in degrees; zen top of the sky, hor its edge, glow the edge under the sun, sun the light itself, sh light in the shadows, up light off the snow, fa haze away from the sun, fs haze toward it
const P=[
 [-16,{zen:hx('#050d24'),hor:hx('#1c3767'),glow:hx('#27508a'),sun:hx('#a9c4ff',.46),sh:hx('#2a4c94',.60),up:hx('#1d3364',.5),fa:hx('#213c6c'),fs:hx('#2c4c84')}],
 [-9,{zen:hx('#0b1d4c'),hor:hx('#3a5fa6'),glow:hx('#6f7fc4'),sun:hx('#a9c4ff',.30),sh:hx('#365fb2',.72),up:hx('#2a4682',.6),fa:hx('#34589c'),fs:hx('#5674b6')}],
 [-4,{zen:hx('#1d41a0'),hor:hx('#e79fc4'),glow:hx('#ff9468',1.5),sun:hx('#ff8468',.10),sh:hx('#6187e0',.96),up:hx('#8b80c8',.8),fa:hx('#8898dc'),fs:hx('#ff9f94',1.1)}],
 [0,{zen:hx('#2a63cc'),hor:hx('#ffb9b4',1.1),glow:hx('#ffa455',2.2),sun:hx('#ff8650',2.0),sh:hx('#789ef4',.76),up:hx('#bd96cc',.8),fa:hx('#a9b6f0'),fs:hx('#ffb07c',1.5)}],
 [4,{zen:hx('#2468d2'),hor:hx('#ffd9c0',1.15),glow:hx('#ffc070',2.4),sun:hx('#ffb964',2.45),sh:hx('#7aa6f8',.68),up:hx('#d3a6b4',.75),fa:hx('#b2cbf8'),fs:hx('#ffce94',1.6)}],
 [11,{zen:hx('#1464d4'),hor:hx('#d2ebff',1.15),glow:hx('#ffeec4',2.0),sun:hx('#ffdfa8',2.05),sh:hx('#82b2fa',.66),up:hx('#c0cdec',.70),fa:hx('#b2d8ff',1.05),fs:hx('#fff0cc',1.5)}],
 [26,{zen:hx('#0b58ce'),hor:hx('#b4e0ff',1.15),glow:hx('#f2faff',1.8),sun:hx('#fff0d2',1.74),sh:hx('#82b4fa',.66),up:hx('#b6d2f4',.72),fa:hx('#a4d2ff',1.05),fs:hx('#eef7ff',1.4)}],
 [60,{zen:hx('#0b58ce'),hor:hx('#acdcff',1.15),glow:hx('#f2faff',1.7),sun:hx('#fff6e4',1.72),sh:hx('#82b4fa',.66),up:hx('#b6d2f4',.72),fa:hx('#a4d2ff',1.05),fs:hx('#eef7ff',1.3)}]];
export function palette(e){let i=0;while(i<P.length-2&&e>P[i+1][0])i++;const[a,A]=P[i],[b,B]=P[i+1],t=cl((e-a)/(b-a),0,1),o={};for(const k in A)o[k]=mx(A[k],B[k],t);return o;}
// weather. over: how much cloud hides the sun; thick: haze; sea: height of the cloud sea above the valley floor; snow: flakes; wind m/s; puffs: loose cloud; high: thin high cloud
export const SKIES={
 blue:{name:'Bluebird',note:'Not a cloud, still air',over:0,thick:.85,sea:0,snow:0,wind:1.5,puffs:0,high:.12},
 fair:{name:'Fair',note:'White clouds drifting by',over:0,thick:1.0,sea:0,snow:0,wind:3,puffs:.55,high:.35},
 sea:{name:'Above the clouds',note:'The valleys filled with cloud, sun on top',over:0,thick:.8,sea:1,snow:0,wind:2,puffs:.1,high:.45},
 mist:{name:'Mist and sun',note:'Low mist in the trees, light coming through',over:.12,thick:3.4,sea:.45,snow:.03,wind:1.5,puffs:.35,high:.5},
 flurry:{name:'Sun and flurries',note:'Big slow flakes with light behind them',over:.38,thick:2.2,sea:0,snow:.40,wind:1.5,puffs:.65,high:.6},
 snow:{name:'Heavy snowfall',note:'Quiet, close and white',over:.97,thick:5.2,sea:0,snow:1,wind:2.5,puffs:1,high:1},
 storm:{name:'Storm',note:'Wind, drifting snow, not much to see',over:1,thick:11,sea:0,snow:1,wind:15,puffs:1,high:1}};
export const HOURS=[['dawn','First light',7.62],['morning','Morning',9.2],['noon','Midday',12.3],['gold','Golden hour',16.5],['dusk','Dusk',17.3],['night','Moonlight',21.5]];
export function sunAt(place,hour){const D=Math.PI/180,d=place.day,dec=-23.44*Math.cos((d+10)*2*Math.PI/365)*D,la=place.lat*D;const B=2*Math.PI*(d-81)/364,eq=9.87*Math.sin(2*B)-7.53*Math.cos(B)-1.5*Math.sin(B);const H=((hour-place.utc+place.lon/15+eq/60)-12)*15*D;
  const s=Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(H),e=Math.asin(s),az=Math.atan2(-Math.cos(dec)*Math.sin(H),Math.sin(dec)*Math.cos(la)-Math.cos(dec)*Math.sin(la)*Math.cos(H));return{e:e/D,d:[Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e)]};}
export class Look{
  constructor(place,g){this.place=place;this.g=g;this.sky='blue';this.hour=9.2;this.w={...SKIES.blue};this.wt=this.w;this.t=0;this.floor=place.floor??1000;}
  set(sky,now){this.sky=SKIES[sky]?sky:'blue';this.goal=SKIES[this.sky];if(now)this.w={...this.goal};}
  step(dt){this.t+=dt;this.drift=(this.drift||0)+dt*this.w.wind;const k=1-Math.exp(-dt*.7),w=this.w,q=this.goal||w;for(const n in q)if(typeof q[n]==='number')w[n]+=(q[n]-w[n])*k;return this.make();}
  make(){const w=this.w,s=sunAt(this.place,this.hour),p=palette(s.e);let L=s.d,night=ss(-5,-8.5,s.e);
    const mo=sunAt(this.place,((this.hour-12)%24+24)%24),moonD=mo.e>1.5?mo.d:[mo.d[0],Math.sin(1.5*Math.PI/180),mo.d[2]];
    if(s.e<-6.2)L=moonD;
    const low=Math.max(L[1],.035);const D=[L[0],low,L[2]],q=Math.hypot(...D);const fade=s.e<-6.2?ss(-6.2,-8.5,s.e):ss(-2.2,1.2,s.e);let sun=p.sun.map(v=>v*fade);
    // cloud takes the sun away and spreads it over everything
    const o=w.over,gray=c=>{const l=c[0]*.3+c[1]*.55+c[2]*.15;return l;};const day=ss(-9,6,s.e),soft=mx(hx('#1c2740'),hx('#c9d3e2'),day),softS=mx(hx('#24314e'),hx('#dfe5ee'),day);
    const f=(c,g,k)=>mx(c,g,k);const sunk=sun.map(v=>v*(1-.985*o));
    const sh=mx(p.sh,mx(hx('#2a3a5e',.8),hx('#d3dcea',1.02),day),o*.93),up=mx(p.up,mx(hx('#1e2b48',.6),hx('#b4c0d4',.80),day),o*.93);
    const warm=mx(p.glow,[gray(p.glow),gray(p.glow),gray(p.glow)],.35);
    // night as the eye sees it on a mountain: moonlit snow at about 60 to 90 of 255, the sky a deep blue (docs/look.md)
    const nk=1-.67*night,dim=c=>c.map(v=>v*nk);sunk.splice(0,3,...dim(sunk));
    return{sunD:D.map(v=>v/q),trueSun:s.d,moonD,moonE:mo.e,moon:s.e<-6.2,elev:s.e,night,sunC:sunk,sh:dim(sh),up:dim(up),zen:dim(f(p.zen,soft,o*.96)),hor:dim(f(p.hor,softS,o*.94)),glow:dim(f(p.glow,softS,o*.9)),fa:dim(f(p.fa,soft,o*.9)),fs:dim(f(p.fs,mx(softS,warm,.25),o*.85)),
      over:o,thick:w.thick,sea:w.sea,snow:w.snow,wind:w.wind,drift:this.drift||0,puffs:w.puffs,high:w.high,t:this.t,stars:night*(1-o)};}
}
