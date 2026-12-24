// The snow at every spot: powder, settled, wind-packed, crust, groomed, corn, slush or ice.
// Worked out here and only here, from the ground, the trees, the runs, the sun, the wind, the snow depth and the hour,
// so what the skis feel and what the eye sees come from the same place. Nothing in here draws.
//
// The answer is one small map over the whole hill, `n` by `n` spots `cell` metres apart, laid out like the ground's maps:
// spot (i,j) is at x=(i+.5-n/2)*cell, z=(j+.5-n/2)*cell, row j after row i, so it lines up with every other map of the place
// (texture coordinate = position/(n*cell)+.5). Four bytes a spot, ready to be one RGBA8 texture as it is:
//   r  loose    fresh snow lying loose on top, 0..1 m
//   g  hard     how firm the top is, 0 soft .. 1 bare ice. Hard on top of loose snow is a crust
//   b  wet      water in the top, 0 dry .. 1 slush
//   a  groomed  combed flat by machines, on the runs that get it
// The numbers change smoothly from spot to spot, so filter them like any picture. KINDS names the regions they make,
// and kinds() says how much of each a spot is. Use kinds() in the picture too, so a spot looks like what it skis like.
// update(hour, E, depth) every frame keeps the map up to date a little at a time; settle(hour, E, depth) makes all of it at once,
// for the moment the skiing starts and for tests. Either way `map` is only ever replaced whole, and `version` goes up each time,
// so anything that copies it knows when to copy again.
import {sunAt} from './look.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const KINDS=[
  {id:'powder',name:'Powder',note:'Loose new snow. Floats and hushes'},
  {id:'settled',name:'Settled snow',note:'Soft old snow off the runs'},
  {id:'wind',name:'Wind-packed',note:'Pressed firm by the wind, rippled and chalky'},
  {id:'crust',name:'Breakable crust',note:'A frozen lid over soft snow. It holds, then it doesn\u2019t'},
  {id:'piste',name:'Groomed',note:'Combed flat overnight. Carves like a rail'},
  {id:'corn',name:'Corn',note:'Spring snow the sun has softened into grains'},
  {id:'slush',name:'Slush',note:'Wet and heavy. Slow, and it sprays'},
  {id:'ice',name:'Ice',note:'Hard and glassy. It rattles, and the edges barely hold'}];
// how much of each kind a spot is, in the order of KINDS. The weights add up to 1
export function kinds(L,H,W,R,o=new Float32Array(8)){
  const slush=ss(.55,.85,W),corn=ss(.12,.35,W)*(1-slush),dry=1-ss(.12,.35,W);
  const lid=ss(.45,.7,H),deep=ss(.03,.15,L),crust=lid*deep*dry,powder=(1-lid)*deep*dry;   // loose snow, with or without a frozen top
  const bare=(1-deep)*dry,ice=ss(.68,.9,H)*bare,firm=bare-ice;                              // no loose snow: ice, or firm snow
  const piste=firm*R,off=firm-piste,wind=off*ss(.3,.5,H);
  o[0]=powder;o[1]=off-wind;o[2]=wind;o[3]=crust;o[4]=piste;o[5]=corn;o[6]=slush;o[7]=ice;return o;}
// which runs get groomed, by their level. A place can say otherwise in place.json: "groomed":{"easy":1,...}
const GROOMED={novice:1,easy:1,intermediate:1,advanced:.5};
const B=33,STEPS=96;                     // the sun: slopes in 33x33 directions, the day in quarter hours
function box(src,n,r,passes){let a=src,b=new Float32Array(n*n),o=new Float32Array(n*n);const k=1/(2*r+1);   // a few box blurs make a smooth one
  for(let p=0;p<passes;p++){
    for(let j=0;j<n;j++){const q=j*n;let s=0;for(let i=-r;i<=r;i++)s+=a[q+cl(i,0,n-1)];for(let i=0;i<n;i++){b[q+i]=s*k;s+=a[q+Math.min(n-1,i+r+1)]-a[q+Math.max(0,i-r)];}}
    const col=new Float64Array(n);for(let j=-r;j<=r;j++){const q=cl(j,0,n-1)*n;for(let i=0;i<n;i++)col[i]+=b[q+i];}
    for(let j=0;j<n;j++){const q=j*n,u=Math.min(n-1,j+r+1)*n,d=Math.max(0,j-r)*n;for(let i=0;i<n;i++){o[q+i]=col[i]*k;col[i]+=b[u+i]-b[d+i];}}
    if(p===0){a=o;o=new Float32Array(n*n);}else{const t=a;a=o;o=t;}}
  return a;}
export class Snow{
  // k: how many ground cells make one spot of the map. 2 gives 1024 spots of 6 m over Stevens Pass
  constructor(place,k=2){const g=place.ground;this.place=place;this.g=g;this.n=g.size/k|0;this.cell=g.cell*k;const N=this.n*this.n;
    this.map=new Uint8Array(N*4);this.back=new Uint8Array(N*4);this.version=0;this.row=-1;this.want=null;this.have=null;
    const P=place.place||{};this.treeline=P.treeline??1600;const wf=(P.wind??225)*Math.PI/180;this.wd=[-Math.sin(wf),Math.cos(wf)];   // which way the storms blow: from the south-west unless the place says
    this.air=[P.air?.winter??1.5,P.air?.spring??8.5];   // mean air at sea level, °C, in midwinter and in spring. A place can give its own in place.json: "air":{"winter":..,"spring":..}
    this.GR=this.groom(place.runs||[],P.groomed||GROOMED);this.sky();}
  // ---------- what doesn't change with the hour: height, slope, wind, trees, rock, the whole day's sun. Again whenever the snow depth reshapes the ground
  terrain(){const g=this.g,n=this.n,N=n*n,k=g.size/n,Hs=g.heights,S=g.size,c=this.cell,u8=()=>new Uint8Array(N);
    const el=this.el=new Float32Array(N);for(let j=0;j<n;j++)for(let i=0;i<n;i++){let s=0;for(let b=0;b<k;b++)for(let a=0;a<k;a++)s+=Hs[(j*k+b)*S+i*k+a];el[j*n+i]=s/(k*k);}
    const sm=box(el,n,1,2),wide=box(el,n,12,3),near=box(el,n,2,3);
    const bu=this.bu=new Float32Array(N),bv=this.bv=new Float32Array(N),SC=this.SC=u8(),LE=this.LE=u8(),SH=this.SH=u8(),KP=this.KP=u8(),IC=this.IC=u8(),GS=this.GS=u8(),QA=this.QA=u8(),HB=this.HB=u8(),cv=this.cv=new Float32Array(N);
    const sf=g.surface,sw=sf.w,f=sw/n,[wx,wz]=this.wd,tl=this.treeline,Q=this.Q,S1=STEPS+1;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=j*n+i,gx=(sm[j*n+Math.min(n-1,i+1)]-sm[j*n+Math.max(0,i-1)])/(2*c),gz=(sm[Math.min(n-1,j+1)*n+i]-sm[Math.max(0,j-1)*n+i])/(2*c);
      const t=Math.hypot(gx,gz),l=Math.sqrt(1+t*t),u=(-gx/l+1)*.5*(B-1),v=(-gz/l+1)*.5*(B-1);bu[o]=u;bv[o]=v;
      const iu=Math.min(B-2,u|0),iv=Math.min(B-2,v|0),fu=u-iu,fv=v-iv,b0=(iv*B+iu)*S1+STEPS,qa=(Q[b0]*(1-fu)+Q[b0+S1]*fu)*(1-fv)+(Q[b0+B*S1]*(1-fu)+Q[b0+B*S1+S1]*fu)*fv;
      const ax=t>1e-4?-gx/t:0,az=t>1e-4?-gz/t:0,face=-(ax*wx+az*wz)*ss(.08,.45,t);   // facing into the wind (+) or away from it (-)
      const s=((j*f|0)*sw+(i*f|0))*4,rk=sf.data[s]/255,cw=cv[o]=sf.data[s+1]/255;
      const e=cl(.9*ss(1,10,el[o]-wide[o])+.55*face+.35*ss(.2,1.5,el[o]-near[o])-.5*ss(.2,2,near[o]-el[o])+.35*ss(tl-150,tl+60,el[o])-.25,-1,1)*(1-.8*cw);
      const q=x=>cl(x,0,1)*255+.5;
      SC[o]=q(ss(.05,.7,e));LE[o]=q(ss(.05,.7,-e));SH[o]=q(1-.75*cw);       // scoured by the wind, loaded by it, shade of the trees
      KP[o]=q((1-.85*ss(.75,1.3,t))*(1-.7*rk)*(1-.2*cw));                    // how much loose snow stays: it slides off steeps and lies thin on rock
      IC[o]=q(.32*ss(.6,1.1,t)*(1-ss(1.5,4,qa)));GS[o]=q(.32*ss(.55,1,t));   // steep and shaded turns icy in a thin year, and so do steep runs
      QA[o]=q(qa/16);HB[o]=q(1-.45*cw);}                                     // the whole day's sun; old snow is softer under the trees
    this.depth=g.snow;}
  groom(runs,lv){const n=this.n,c=this.cell,o=new Float32Array(n*n),hw=16;
    for(const r of runs){const w=lv[r.level]||0;if(!w)continue;const P=r.points;
      for(let k=1;k<P.length;k++){const[ax,az]=P[k-1],[bx,bz]=P[k],dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz||1,R=hw+8;
        const i0=Math.max(0,Math.floor((Math.min(ax,bx)-R)/c+n/2-.5)),i1=Math.min(n-1,Math.ceil((Math.max(ax,bx)+R)/c+n/2-.5)),j0=Math.max(0,Math.floor((Math.min(az,bz)-R)/c+n/2-.5)),j1=Math.min(n-1,Math.ceil((Math.max(az,bz)+R)/c+n/2-.5));
        for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5-n/2)*c,z=(j+.5-n/2)*c,t=cl(((x-ax)*dx+(z-az)*dz)/L2,0,1),d=Math.hypot(x-ax-dx*t,z-az-dz*t),v=w*(1-ss(hw-6,hw+6,d));if(v>o[j*n+i])o[j*n+i]=v;}}}
    const u=new Uint8Array(n*n);for(let k=0;k<u.length;k++)u[k]=o[k]*255+.5;return u;}
  // ---------- the sun on every slope through the day, worked out once for the place's day of the year
  sky(){const P=this.place.place||{},I=this.I=new Float32Array(B*B*(STEPS+1)),Q=this.Q=new Float32Array(B*B*(STEPS+1)),last=this.last=new Int16Array(B*B*(STEPS+1));
    const sun=[];for(let t=0;t<=STEPS;t++){const s=P.lat===undefined?{e:-90,d:[0,-1,0]}:sunAt(P,t*24/STEPS);sun.push([s.d,ss(-1,10,s.e)]);}
    for(let v=0;v<B;v++)for(let u=0;u<B;u++){const nx=u/(B-1)*2-1,nz=v/(B-1)*2-1,ny=Math.sqrt(Math.max(.01,1-nx*nx-nz*nz)),b=(v*B+u)*(STEPS+1);let q=0,ls=-1;
      for(let t=0;t<=STEPS;t++){const[d,a]=sun[t],x=Math.max(0,nx*d[0]+ny*d[1]+nz*d[2])*a;I[b+t]=x;Q[b+t]=q;q+=x*24/STEPS;if(x>.12)ls=t;last[b+t]=ls;}}}
  // ---------- the hour, the weather and the depth: E is what Look.make() gives (over, snow, wind). Call it every frame.
  // A new depth reshapes the ground, so the whole map is made at once (the menu is up then). Anything else changes it a thirty-second
  // of the map a call, so skiing never stalls. True when a new map is ready
  update(hour,E,depth){const w=this.ask(hour,E,depth);
    if(this.stale(w))return this.settle(hour,E,depth),true;
    const h=this.have;
    if(this.row<0){if(Math.abs(w[0]-h[0])<.05&&Math.abs(w[1]-h[1])<.03&&Math.abs(w[2]-h[2])<.03&&Math.abs(w[3]-h[3])<.5)return false;this.want=w;this.row=0;}
    const r=this.row,e=Math.min(this.n,r+(this.n>>5));this.run(r,e);this.row=e>=this.n?-1:e;return e>=this.n;}
  // the whole map for these conditions, now: for the moment the skiing starts, and for tests
  settle(hour,E,depth){const w=this.ask(hour,E,depth);if(this.stale(w))this.terrain();this.want=w;this.row=-1;this.run(0,this.n);return this;}
  ask(hour,E,depth){return[((hour%24)+24)%24,E?.over||0,E?.snow||0,E?.wind||0,depth??this.g.snow];}
  stale(w){return this.depth!==this.g.snow||!this.el||(this.have&&w[4]!==this.have[4]);}
  // work out rows a..b of the next map; when the last row is done it becomes the map
  run(a,b){const[hour,over,fall,wind,depth]=this.want,n=this.n,o4=this.back,{el,bu,bv,SC,LE,SH,KP,IC,GS,QA,HB,GR}=this;
    if(a===0)this.prep(hour,over,fall,depth);
    const{qs:QS,now:NOW,rf:RF}=this.SB,TB=this.TB,k=1/255,
      winter=ss(.25,.42,depth),                      // Deep and Bottomless are midwinter: cold, the morning after a storm. Thin and Good have seen sun and thaw
      fresh=.06+.95*Math.pow(depth,1.4),thin=1-ss(.2,.7,depth),base=mix(.5,.15,ss(.05,.9,depth)),sun=1-.8*over,gust=.85+.15*ss(4,14,wind),snowing=ss(.05,.6,fall),past=1-winter;
    for(let j=a;j<b;j++)for(let i=0;i<n;i++){const o=j*n+i;
      // the sun on this slope: hours of full sun so far today, how strong it is now, whether it has gone long enough ago to freeze
      const u=bu[o],v=bv[o],iu=u<B-1?u|0:B-2,iv=v<B-1?v|0:B-2,fu=u-iu,fv=v-iv,k0=iv*B+iu,k2=k0+B,w0=(1-fu)*(1-fv),w1=fu*(1-fv),w2=(1-fu)*fv,w3=fu*fv;
      const qs=QS[k0]*w0+QS[k0+1]*w1+QS[k2]*w2+QS[k2+1]*w3,now=NOW[k0]*w0+NOW[k0+1]*w1+NOW[k2]*w2+NOW[k2+1]*w3,rf=RF[k0]*w0+RF[k0+1]*w1+RF[k2]*w2+RF[k2+1]*w3;
      // the air at this height: now, warmth so far today and all yesterday, how hard last night froze, how cold it is now
      const e=cl((el[o]-TB.lo)/TB.st,0,TB.n-1.001),ei=e|0,ef=e-ei,T=mix(TB.T[ei],TB.T[ei+1],ef),dh=mix(TB.dh[ei],TB.dh[ei+1],ef),dd=mix(TB.dd[ei],TB.dd[ei+1],ef),frz=mix(TB.f[ei],TB.f[ei+1],ef),cold=mix(TB.c[ei],TB.c[ei+1],ef);
      const sc=SC[o]*k*gust,le=LE[o]*k,shade=SH[o]*k,g=GR[o]*k;
      // loose new snow: what the depth promises, blown off ridges into hollows, slid off the steeps, thin on rock and under trees
      const L0=fresh*Math.max(0,1+.7*le-1.25*sc)*KP[o]*k+fall*.3*(1-.6*sc);
      // the sun's work: new snow throws most of it back. Yesterday was clear in a thaw, and the storm in midwinter
      const ab=1-.55*ss(.05,.35,L0),cum=ab*qs*sun*shade*.6+.03*dh,cumY=(ab*QA[o]*k*16*shade*.8+.03*dd)*past,En=ab*now*sun*shade+.1*T-.3;
      // wet while it melts: corn first, slush only after hours of it
      const W=(.35*ss(0,.45,En)*ss(.6,1.6,cum)+.7*ss(.2,.6,En)*ss(15,35,dh))*(1-snowing),wet=ss(.05,.5,W);
      // a frozen lid: today's melt some hours after the sun has gone, and yesterday's, frozen overnight until today's sun softens it
      const day=ss(1,3,cum)*rf*cold,yest=ss(1.2,3,cumY),crust=yest*frz*(1-ss(.8,1.8,cum))*(1-snowing);
      // loose snow left on top, and how firm the top is: the old surface where nothing loose lies on it, then any lid
      // a midwinter day changes too, inside powder: light and dry in the shade, settled, firmer and a little moist where the sun has worked
      const sunned=ss(.4,2.2,ab*qs*sun*shade*.6)*winter*(1-snowing);
      let L=L0*(1-.35*yest*(1-snowing))*(1-.85*ss(.2,.6,W))*(1-.3*sunned);const deep=ss(.03,.15,L),Wd=W+.09*sunned;
      let H=(mix((base*HB[o]*k+.4*sc+IC[o]*k*thin),.15+.15*sunned,deep)+.7*crust+.5*day)*(1-.85*wet);H=mix(H,.1,snowing*(1-.5*sc));
      // the runs that get it are groomed overnight: soft corduroy in midwinter, firm in a thaw, scraped on steep pitches in a thin year, only today's snow loose on top
      L=mix(L,fall*.15+.025*winter,g);H=mix(H,(mix(.42,.28,winter)+GS[o]*k*thin+.25*crust+.35*day)*(1-.7*wet),g*(1-.7*snowing));
      const p=o*4;o4[p]=cl(L,0,1)*255+.5;o4[p+1]=cl(H,0,1)*255+.5;o4[p+2]=cl(Wd,0,1)*255+.5;o4[p+3]=GR[o];}
    if(b>=n){const t=this.map;this.map=this.back;this.back=t;this.have=this.want;this.version++;}}
  // what the hour and weather mean before any spot is looked at: the sun on each slope direction, and the air at each height
  prep(hour,over,fall,depth){const S1=STEPS+1,tS=hour/24*STEPS,t0=Math.min(STEPS-1,tS|0),tf=tS-t0,BB=B*B,I=this.I,Q=this.Q,last=this.last;
    const qs=new Float32Array(BB),now=new Float32Array(BB),rf=new Float32Array(BB);
    for(let k=0;k<BB;k++){const b=k*S1,x=mix(I[b+t0],I[b+t0+1],tf),l=last[b+t0],since=x>.12?0:l<0?24:hour-l*24/STEPS;qs[k]=mix(Q[b+t0],Q[b+t0+1],tf);now[k]=x;rf[k]=ss(.3,2.5,since);}
    this.SB={qs,now,rf};
    const winter=ss(.25,.42,depth),Ts=mix(this.air[1],this.air[0],winter)-2*fall,A=mix(4.5,3,winter)*(1-.6*over),lo=500,st=20,N=101,T=new Float32Array(N),dh=new Float32Array(N),dd=new Float32Array(N),f=new Float32Array(N),c=new Float32Array(N);
    for(let k=0;k<N;k++){const m=Ts-.0065*(lo+k*st),at=h=>m+A*Math.cos(2*Math.PI*(h-15)/24);T[k]=at(hour);c[k]=ss(1.5,-3,T[k]);let s=0,y=0;for(let q=0;q<96;q++){const h=(q+.5)/4,v=Math.max(0,at(h))/4;y+=v;if(h<hour)s+=v;}dh[k]=s;dd[k]=y;f[k]=ss(0,-6,m-A)*(1-.6*over);}
    this.TB={lo,st,n:N,T,dh,dd,f,c};}  // ---------- the four numbers at any spot, smoothly, as the picture sees them
  at(x,z,o=[0,0,0,0]){const n=this.n,m=this.map,u=cl(x/this.cell+n/2-.5,0,n-1.001),v=cl(z/this.cell+n/2-.5,0,n-1.001),i=u|0,j=v|0,f=u-i,g=v-j,p=(j*n+i)*4,q=p+n*4;
    for(let c=0;c<4;c++)o[c]=((m[p+c]*(1-f)+m[p+4+c]*f)*(1-g)+(m[q+c]*(1-f)+m[q+4+c]*f)*g)/255;return o;}
}
