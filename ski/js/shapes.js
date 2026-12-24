// The skier's clothes and gear as plain arrays: positions, normals, colours (rgb and gloss), uv and indices. Any engine can draw them.
// Each part is built along its own y axis from the joint it hangs on (y = 0); x is across and z the third way.
// Limbs: y runs from the upper joint to the lower one and z points forward. Pelvis, torso and head: y up, z back. Skis: y forward, z down toward the base, x to the left.
// Every end is closed and rounded, or hidden inside the next part, so no cut edge or open tube can show.
const nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];},cl=(x,a,b)=>x<a?a:x>b?b:x,add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const COL={jacket:[.62,.085,.03],trim:[.05,.055,.065],pants:[.045,.05,.062],leather:[.13,.062,.024],palm:[.19,.105,.045],cuff:[.035,.037,.042],boot:[.10,.11,.12],bootAcc:[.55,.085,.03],buckle:[.62,.64,.66],
  ski:[.86,.82,.70],ski2:[.03,.16,.15],steel:[.55,.57,.6],base:[.03,.03,.035],bind:[.06,.065,.07],helm:[.88,.88,.86],strap:[.05,.055,.06],lens:[.9,.45,.12],gaiter:[.06,.065,.075],grip:[.03,.03,.032],shaft:[.30,.32,.34]};
// the gear of each era, laid over COL. Untouched mountain: today's gear. 1980: long narrow skis, a wool hat, a brighter jacket, leather gloves, silver poles with big baskets
export const STYLES={
  now:{col:{},ski:{tail:.84,tip:.91,w:.044,side:.016,rise:.085},hat:false,basket:.050},
  1980:{col:{jacket:[.02,.10,.50],stripe:[.80,.80,.76],ski:[.62,.045,.03],ski2:[.85,.84,.80],shaft:[.55,.57,.60],boot:[.30,.035,.02],bootAcc:[.06,.065,.07],hat:[.80,.80,.76],hat2:[.55,.04,.03]},ski:{tail:.97,tip:1.04,w:.034,side:.006,rise:.10},hat:true,basket:.066}};
// the colour slots a figure's palette can fill (js/figures.js); a vertex keeps its slot's number, 0 for none
export const SLOTS=['jacket','stripe','trim','pants','leather','palm','cuff','boot','bootAcc','buckle','ski','ski2','steel','base','bind','helm','strap','lens','gaiter','grip','shaft','hat','hat2','skin','hair','band','shade','lip','sleeve','eye'];
let C=COL,Y=STYLES.now,D=1;
// detail: 1 for the full shapes; less makes fewer rings round and along, for people further away
const RN=n=>D>=1?n:Math.max(D<.2?5:6,Math.round(n*D)),LN=n=>D>=1?n:Math.max(2,Math.round(n*D)),DOM=()=>D>=.9?5:D>=.5?3:2;
// gloss above .35 is shiny (plastic, leather, metal); at or below it is cloth
// what each colour is made of, for the shaders: 0 hard (plastic, metal, the skis), 1 nylon, 2 softshell, 3 leather, 4 rib and webbing, 5 fleece, 6 knit, 7 the jacket's body (nylon with a zip)
const kindOf=c=>c===C.jacket||c===C.stripe?1:c===C.pants?2:c===C.leather||c===C.palm?3:c===C.cuff||c===C.strap||c===C.trim?4:c===C.gaiter?5:c===C.hat||c===C.hat2||c===C.band?6:c===C.skin||c===C.lip?8:c===C.hair?9:c===C.sleeve?1:0;
// uv: x is the kind plus how far round the ring (0 to 1); y is the quilt's phase on quilted cloth (a seam at each whole number), or a mark: -1 nothing, -2 back of the hand, -3 a finger, -4 the thumb, -5 the pompom
class Shape{
  constructor(){this.p=[];this.n=[];this.c=[];this.u=[];this.i=[];this.fx=[];this.lofts=[];this.sl=[];this.ao=[];}
  // rings along a path. Ring: {o:[x,y,z] centre, rx, rz half sizes, k squareness, t tilt about x, c rgb or (ca,sa)=>rgb, g gloss, dk depth of a rounded end,
  // f (ca,sa)=>how much wider the ring is that way round: folds on one side}
  // each end: 0 open, 1 flat, 2 rounded
  loft(R0,n=16,e0=2,e1=e0){const R=R0.slice();n=RN(n);
    const along=g=>g.ax?nrm(cross3(g.ax,g.az)):[0,Math.cos(g.t||0),Math.sin(g.t||0)],dome=(i,j)=>{const a=R[i],b=R[j],ax=along(a),d=dot(ax,sub(a.o,b.o))<0?mul(ax,-1):ax,D0=Math.min(a.rx,a.rz)*(a.dk??.85),o=[];
      const nd=DOM();for(let q=1;q<=nd;q++){const f=q/nd*1.42,c=Math.cos(f);o.push({...a,o:add(a.o,d,D0*Math.sin(f)),rx:a.rx*c,rz:a.rz*c});}return o;};
    const d0=e0===2?dome(0,1).reverse():[],d1=e1===2?dome(R.length-1,R.length-2):[];R.unshift(...d0);R.push(...d1);
    const b=this.p.length/3,m=R.length,N=n+1;
    for(let r=0;r<m;r++){const g=R[r],k=g.k||2,t=g.t||0;for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a),q=Math.pow(Math.pow(Math.abs(ca),k)+Math.pow(Math.abs(sa),k),-1/k)*(g.f?g.f(ca,sa):1),w=sa*q*g.rz;
      if(g.ax){const u=ca*q*g.rx,X=g.ax,Z=g.az;this.p.push(g.o[0]+X[0]*u+Z[0]*w,g.o[1]+X[1]*u+Z[1]*w,g.o[2]+X[2]*u+Z[2]*w);}else this.p.push(g.o[0]+ca*q*g.rx,g.o[1]-Math.sin(t)*w,g.o[2]+Math.cos(t)*w);const c=typeof g.c==='function'?g.c(ca,sa,g):g.c;let kd=kindOf(c);if(kd===1&&g.jk)kd=g.jk;const ao=g.ao??1;this.c.push(c[0]*ao,c[1]*ao,c[2]*ao,g.g??.12);this.u.push(kd+j/n*.999,g.v??-1);this.n.push(0,0,0);this.fx.push(0);this.sl.push(c.slot||0);this.ao.push(ao);}}
    const i0=this.i.length;for(let r=0;r<m-1;r++)for(let j=0;j<n;j++){const a=b+r*N+j,c=a+N;this.i.push(a,c,a+1,a+1,c,c+1);}
    this.lofts.push({b,m,N,R,i0,i1:this.i.length});
    // a flat end gets its own vertices, so its edge stays sharp
    const cap=(r,end)=>{const g=R[r],o=R[end?r-1:r+1],ax=along(g),d=dot(ax,sub(g.o,o.o))<0?mul(ax,-1):ax,ci=this.p.length/3;
      this.p.push(...g.o);this.n.push(...d);const c=typeof g.c==='function'?g.c(0,0,g):g.c;this.c.push(c[0],c[1],c[2],g.g??.12);this.u.push(kindOf(c)+.5,g.v??-1);this.fx.push(1);this.sl.push(c.slot||0);this.ao.push(1);
      for(let j=0;j<n;j++){const s=(b+r*N+j)*3;this.p.push(this.p[s],this.p[s+1],this.p[s+2]);this.n.push(...d);const cs=(b+r*N+j)*4;this.c.push(this.c[cs],this.c[cs+1],this.c[cs+2],this.c[cs+3]);this.u.push(this.u[(b+r*N+j)*2],this.u[(b+r*N+j)*2+1]);this.fx.push(1);this.sl.push(this.sl[b+r*N+j]);this.ao.push(this.ao[b+r*N+j]);}
      const f=[];for(let j=0;j<n;j++)f.push(ci,ci+1+j,ci+1+(j+1)%n);
      // face the way the end points
      const A=this.p.slice(ci*3,ci*3+3),B=this.p.slice((ci+1)*3,(ci+1)*3+3),C=this.p.slice((ci+2)*3,(ci+2)*3+3),fn=cross3(sub(B,A),sub(C,A));if(dot(fn,d)<0)for(let q=0;q<f.length;q+=3)[f[q+1],f[q+2]]=[f[q+2],f[q+1]];this.i.push(...f);};
    // a rounded end stops short of its tip; near, a small cap closes it, so no hole shows at a fingertip
    if(e0===1||e0===2&&D>=.5)cap(0,0);if(e1===1||e1===2&&D>=.5)cap(m-1,1);return this;}
  // a small box along y: [x,y,z] centre, half sizes, colour, gloss
  box(o,hx,hy,hz,c,g=.5){if(D<.3)return this;return this.loft([-1,-.9,.9,1].map((s,i)=>({o:[o[0],o[1]+s*hy,o[2]],rx:hx*(i%3?1:.82),rz:hz*(i%3?1:.82),k:6,c,g})),12,1,1);}
  data(){const P=new Float32Array(this.p),Nn=new Float32Array(this.n),I=this.i;
    for(let k=0;k<I.length;k+=3){const a=I[k]*3,b=I[k+1]*3,c=I[k+2]*3,u=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],v=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]],q=cross3(u,v);
      for(const t of[I[k],I[k+1],I[k+2]])if(!this.fx[t]){Nn[t*3]+=q[0];Nn[t*3+1]+=q[1];Nn[t*3+2]+=q[2];}}
    for(const L of this.lofts){ // the seam of each ring shares one normal, and every normal points out of the shape
      for(let r=0;r<L.m;r++){const a=(L.b+r*L.N)*3,z=(L.b+r*L.N+L.N-1)*3;for(let q=0;q<3;q++){const s=Nn[a+q]+Nn[z+q];Nn[a+q]=Nn[z+q]=s;}}
      let out=0;for(let r=0;r<L.m;r++){const o=L.R[r].o;for(let j=0;j<L.N;j++){const v=(L.b+r*L.N+j)*3;out+=Nn[v]*(P[v]-o[0])+Nn[v+1]*(P[v+1]-o[1])+Nn[v+2]*(P[v+2]-o[2]);}}
      if(out<0){for(let v=L.b*3;v<(L.b+L.m*L.N)*3;v++)Nn[v]=-Nn[v];for(let k=L.i0;k<L.i1;k+=3)[I[k+1],I[k+2]]=[I[k+2],I[k+1]];}}
    for(let k=0;k<Nn.length;k+=3){const l=Math.hypot(Nn[k],Nn[k+1],Nn[k+2])||1;Nn[k]/=l;Nn[k+1]/=l;Nn[k+2]/=l;}
    const nv=P.length/3;return{pos:P,nor:Nn,col:new Float32Array(this.c),uv:new Float32Array(this.u),slot:new Uint8Array(this.sl),ao:new Float32Array(this.ao),idx:nv>65535?new Uint32Array(I):new Uint16Array(I)};}
}
function cross3(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
// smooth profiles: a table of rows [y, ...values], read anywhere along y
function curve(tab,y){const n=tab.length;let i=0;while(i<n-2&&y>tab[i+1][0])i++;const p0=tab[Math.max(0,i-1)],p1=tab[i],p2=tab[i+1],p3=tab[Math.min(n-1,i+2)],t=cl((y-p1[0])/(p2[0]-p1[0]),0,1);
  return p1.slice(1).map((_,k)=>{const a=p0[k+1],b=p1[k+1],c=p2[k+1],d=p3[k+1];return .5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);});}
// down jackets are sewn into puffs; [from, to, spacing, depth]
const quilt=(y,q)=>!q||y<q[0]||y>q[1]?1:1+q[3]*(Math.pow(Math.abs(Math.sin((y-q[0])/q[2]*Math.PI)),.6)-.55);
// cloth gathered into folds that change the outline: [from, to, spacing, depth, deepest at (-1 the start, 1 the end, 0 the middle), side (1 the +z side, -1 the -z side, 0 all round)]
// z is forward on the limbs and backward on the body
const folds=(y,ca,sa,F)=>{let m=1;for(const[a,b,s,d,e,side,np]of F){if(y<a||y>b)continue;const t=(y-a)/(b-a),r=e>0?t*t*(3-2*t):e<0?(1-t)*(1-t)*(1+2*t):Math.sin(Math.PI*t),w=side?Math.pow(Math.max(0,side*sa),.8):1;
  m*=1+d*r*w*(Math.pow(Math.abs(Math.sin(np?Math.atan2(sa,ca)*np/2:(y-a)/s*Math.PI)),.7)-.5);}return m;};
// rings along a curve through points P: each ring square to the curve, its z turned toward up(point, i), sized by S(i) = [across, the other way]
function sweep(P,S,up,base={}){const n=P.length;return P.map((o,i)=>{const T=nrm(sub(P[Math.min(i+1,n-1)],P[Math.max(i-1,0)])),u=up(o,i),az=nrm(sub(u,mul(T,dot(u,T)))),[rx,rz]=S(i);return{...base,o,ax:cross3(az,T),az,rx,rz};});}
// a smooth curve through the points K, n steps between each two
function spline(K,n){const out=[];for(let i=0;i<K.length-1;i++){const p0=K[Math.max(0,i-1)],p1=K[i],p2=K[i+1],p3=K[Math.min(K.length-1,i+2)];for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;
  out.push([0,1,2].map(k=>.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)));}}out.push(K[K.length-1].slice());return out;}
// a tube along y from rows [y, rx, rz, z offset]. Near (detail .3 and up) the quilt and the folds shape it, with a ring on every seam, puff and fold
function tube(y0,y1,N,tab,col,o={}){const R=[],Q=o.quilt,near=D>=.3,F=near?o.folds:null;N=LN(N);let ys=[];for(let i=0;i<=N;i++)ys.push(y0+(y1-y0)*i/N);
  if(near&&(Q||F)){const key=[];if(Q)for(let y=Q[0];y<=Q[1]+1e-6;y+=Q[2]/2)key.push(y);if(F)for(const[a,b,s]of F)for(let y=a;y<=b+1e-6;y+=s/2)key.push(y);
    const inner=key.filter(y=>y>y0+.003&&y<y1-.003);ys=ys.filter((y,i)=>i===0||i===ys.length-1||!inner.some(k=>Math.abs(k-y)<.006)).concat(inner).sort((a,b)=>a-b).filter((y,i,A)=>i===0||y-A[i-1]>.002);}
  for(const y of ys){const[rx,rz,oz=0]=curve(tab,y),q=near?quilt(y,Q):1,inQ=Q&&y>=Q[0]&&y<=Q[1],ph=inQ?(y-Q[0])/Q[2]:-1,ao=inQ?.84+.16*Math.pow(Math.abs(Math.sin(ph*Math.PI)),.6):1;
    R.push({o:[0,y,oz],rx:rx*q,rz:rz*q,k:o.k||2,c:typeof col==='function'?(ca,sa)=>col(y,ca,sa):col,g:typeof o.g==='function'?o.g(y):o.g??.12,dk:o.dk,v:inQ?ph:o.v??-1,ao,jk:o.jk,f:F?(ca,sa)=>folds(y,ca,sa,F):undefined});}return R;}

function pelvis(){return new Shape().loft(tube(-.13,.13,18,[[-.13,.085,.075,-.004],[-.10,.135,.10,0],[-.06,.163,.115,.006],[0,.176,.122,.01],[.06,.172,.118,.006],[.13,.158,.108,0]],C.pants,{k:2.3,dk:.55,folds:[[-.125,-.055,.028,.16,-1,1]]}),32,2,2);}
function torso(){const s=new Shape(),R=tube(-.11,.53,60,[[-.11,.176,.132,.004],[-.085,.172,.128,.004],[0,.166,.124,.002],[.12,.172,.128,-.004],[.25,.186,.134,-.012],[.35,.196,.130,-.008],[.41,.195,.118,0],[.455,.160,.100,.008],[.485,.105,.085,.004],[.505,.082,.078,-.004],[.53,.076,.073,-.010]],
    (y,ca,sa)=>y<-.083||y>.51?C.trim:C.stripe&&y>.30&&y<.34?C.stripe:C.jacket,{k:2.2,quilt:[-.07,.44,.072,.085],jk:7});R[0].dk=.3;R[R.length-1].dk=.45;return s.loft(R,44,2,2);}
function thigh(){return new Shape().loft(tube(0,.44,22,[[0,.086,.083,0],[.06,.09,.087,.004],[.18,.086,.083,.008],[.30,.076,.073,.006],[.39,.064,.062,.004],[.44,.058,.057,.006]],C.pants,{dk:.9,v:-6,folds:[[0,.10,.03,.10,-1,1],[.29,.44,.026,.26,1,-1]]}),28,2,2);}
function shin(){const s=new Shape();s.loft(tube(0,.48,34,[[0,.056,.058,.004],[.05,.058,.060,0],[.14,.061,.066,-.004],[.22,.064,.068,-.002],[.262,.071,.075,0],[.282,.074,.078,0],[.290,.068,.072,0],[.296,.061,.072,.006],[.33,.060,.074,.008],[.40,.063,.077,.006],[.45,.064,.078,.004],[.48,.060,.072,.004]],
    y=>y<.286?C.pants:y<.297?C.cuff:y<.325?C.strap:y>.40&&y<.412?C.bootAcc:C.boot,{g:y=>y<.297?.12:y<.325?.2:.55,dk:.8,v:-7,folds:[[0,.08,.024,.22,-1,-1],[.17,.283,.022,.20,1,0]]}),20,2,2);
  for(const y of[.36,.425])s.box([0,y,.083],.022,.009,.008,C.buckle,.8);return s;}
// the lower shell, fixed to the ski. Its cuff, which turns with the shin, is the bottom of the shin
function boot(){const s=new Shape().loft(tube(0,.112,10,[[0,.050,.155,-.045],[.012,.054,.160,-.045],[.04,.056,.156,-.042],[.07,.054,.138,-.030],[.10,.050,.098,-.008],[.112,.045,.062,.002]],
    y=>y<.014?C.base:y>.058&&y<.072?C.bootAcc:C.boot,{k:3,g:.55,dk:.4}),20,1,2);
  // two buckles across the instep
  for(const[y,z]of[[.085,-.149],[.112,-.112]])s.box([0,y,z],.024,.007,.009,C.buckle,.8);return s;}
function ski(){const s=new Shape(),R=[],K=Y.ski,L0=-K.tail,L1=K.tip,band=y=>(y>.38&&y<.40)||(y>.42&&y<.52)||(y>.535&&y<.55)||y<L0+.13,NS=LN(64);
  for(let i=0;i<=NS;i++){const y=L0+(L1-L0)*i/NS,w=K.w+K.side*Math.pow(Math.abs(y-.02)/((L1-L0)/2),2.2),tip=y>L1-.07?Math.sqrt(Math.max(.03,1-((y-(L1-.07))/.07)**2)):y<L0+.02?.78+.22*(y-L0)/.02:1;
    const rise=y>L1-.21?K.rise*Math.pow((y-(L1-.21))/.21,2.2):y<L0+.10?.028*Math.pow((L0+.10-y)/.10,2):0,th=.0045+.0055*Math.exp(-((y/.45)**2));
    R.push({o:[0,y,rise+th],rx:w*tip,rz:th,k:7,g:.62,c:(ca,sa)=>Math.abs(ca)>.93?C.steel:sa<-.3?C.base:band(y)?C.ski2:C.ski});}s.loft(R,20,1,1);
  // bindings: the boot sole sits on them, 3.4 cm above the base
  s.box([0,.145,.027],.034,.05,.007,C.bind,.5);s.box([0,.205,.042],.03,.014,.016,C.bind,.6);s.box([0,-.115,.027],.034,.055,.007,C.bind,.5);s.box([0,-.15,.045],.032,.03,.02,C.bind,.6);s.box([0,-.15,.068],.024,.022,.006,C.bootAcc,.6);return s;}
function upper(){return new Shape().loft(tube(0,.29,26,[[0,.068,.065],[.04,.069,.066],[.12,.065,.062],[.21,.059,.056],[.27,.055,.052],[.29,.054,.051]],C.jacket,{quilt:[.02,.20,.06,.13],folds:[[.19,.29,.022,.22,1,1]],dk:.9}),30,2,2);}
// the sleeve, ending in the glove's cuff: the cuff is rigid with the forearm and the hand turns inside its end at the wrist
function fore(){return new Shape().loft(tube(0,.278,30,[[0,.054,.051],[.03,.054,.051],[.12,.052,.049],[.15,.055,.052],[.163,.054,.051],[.172,.047,.045],[.182,.047,.045],[.186,.054,.052],[.20,.056,.053],[.235,.055,.051],[.258,.050,.045],[.270,.045,.038],[.278,.041,.031]],
    y=>y<.165?C.jacket:y<.183?C.trim:y<.196?C.cuff:y>.224&&y<.24?C.strap:C.leather,{quilt:[.06,.11,.05,.10],folds:[[0,.07,.02,.18,-1,1],[.105,.163,.016,.24,1,0]],g:y=>y<.183?.12:y<.196?.2:y>.224&&y<.24?.3:.42,dk:.5}),28,2,2);}
// a leather glove gripping a pole: x runs along the grip, y from the wrist to the knuckles, z toward the palm. The grip's axis passes through (y .090, z .060)
function mitt(){const s=new Shape(),L=C.leather,Pm=C.palm,g=.42,Cy=.088,Cz=.060,T=[[-.040,.028,.020,.0135],[-.049,.056,.036,.0128],[-.045,.083,.054,.0120],[-.034,.102,.068,.0112],[-.020,.110,.076,.0100]],tilt=(A,i,a,b)=>{const q=A[Math.min(i+1,A.length-1)],o=A[Math.max(i-1,0)];return Math.atan2(q[b]-o[b],q[a]-o[a]);};
  // far away: the back of the hand, one rounded fist and the thumb
  if(D<.5){s.loft(tube(-.014,.104,12,[[-.014,.034,.024,.014],[0,.040,.022,.014],[.03,.045,.022,.015],[.07,.047,.021,.014],[.095,.046,.019,.012],[.104,.043,.017,.012]],(y,ca,sa)=>sa>.3?Pm:L,{g,k:2.6,dk:.6,v:-2}),20,2,2);
    s.loft([[.09,.046,.030,.03],[.105,.047,.034,.05],[.12,.044,.032,.07]].map(([y,rx,rz,z])=>({o:[0,y,z],rx,rz,c:L,g:.3})),12,1,2);s.loft(T.map(([x,y,z,r],i)=>({o:[x,y,z],t:tilt(T,i,1,2),rx:r,rz:r,c:L,g,v:-4})),8,2,2);return s;}
  // the back of the hand and the palm, from inside the cuff to the knuckles: flatter than round, padded where the palm closes on the grip
  s.loft(tube(-.012,.101,14,[[-.012,.031,.020,.012],[.005,.036,.021,.013],[.03,.042,.0225,.016],[.06,.0455,.0235,.019],[.085,.0465,.022,.019],[.101,.044,.0165,.015]],(y,ca,sa)=>sa>.35?Pm:L,{g,k:2.5,dk:.55,v:-2}),24,2,2);
  // the grip's axis runs along x through (Cy, Cz); a point a angle a round it (from +y toward +z) at radius r
  const at=(x,a,r)=>[x,Cy+r*Math.cos(a),Cz+r*Math.sin(a)],out=o=>{const d=[0,o[1]-Cy,o[2]-Cz];return Math.hypot(d[1],d[2])>.045?[0,.15,-1]:d;},deg=Math.PI/180;
  // four fingers side by side, closed round the grip: three bones each, bending at the joints, the knuckles proud of the back of the hand.
  // [across, thickness, length, where the knuckle sits along the hand]; the palm side of each finger is the palm's leather
  for(const[x,r,k,ym]of[[-.031,.0113,.97,.098],[-.0105,.0117,1,.100],[.0105,.0111,.97,.0975],[.030,.0098,.84,.093]]){
    const K=[[x,ym-.016,.017],[x,ym,.0085],at(x,-20*deg,.0292),at(x,(10+25*k)*deg,.0276),at(x,(20+60*k)*deg,.0268)],P=spline(K,3),W=[1.02,1.12,1.08,1.02,.94];
    s.loft(sweep(P,i=>{const u=i/3,j=Math.min(Math.floor(u),3),f=u-j,w=W[j]+(W[j+1]-W[j])*f-.05*Math.sin(Math.PI*f);return[r*1.07*w,r*.93*w];},out,{c:(ca,sa)=>sa<-.25?Pm:L,g:.32,v:-3,k:2.2,dk:.7}),12,2,2);}
  // the thumb, the other way round the grip, its tip closing over the end of the index finger
  {const K=[[-.026,.026,.024],[-.036,.040,.036],at(-.042,175*deg,.031),at(-.045,125*deg,.030),at(-.046,90*deg,.029)],P=spline(K,3),W=[1.25,1.2,1.04,.96,.86];
    s.loft(sweep(P,i=>{const u=i/3,j=Math.min(Math.floor(u),3),f=u-j,w=W[j]+(W[j+1]-W[j])*f;return[.0125*1.05*w,.0125*.95*w];},out,{c:(ca,sa)=>sa<-.3?Pm:L,g:.32,v:-4,k:2.2,dk:.7}),12,2,2);}
  // the pole's strap: out of the top of the grip, over the back of the hand and round the wrist, back under the palm into the grip
  {const K=[[-.050,Cy,Cz],[-.064,Cy-.003,Cz-.006],[-.066,.074,.030],[-.056,.060,.002],[-.036,.040,-.016],[-.010,.020,-.024],[.018,.006,-.022],[.036,-.002,-.008],[.038,-.004,.014],[.024,-.002,.032],[-.004,.006,.038],[-.030,.024,.040]],P=spline(K,2);
    s.loft(sweep(P,()=>[.0095,.0016],o=>{const d=[o[0]*.7,0,o[2]-.014];return Math.hypot(d[0],d[2])<.01?[-1,0,0]:d;},{c:C.strap,g:.3,k:5,dk:.4}),8,1,1);}
  return s;}
// y up the pole from its grip; the tip is 1.16 m below. The grip is slim, a little wider at the top where the strap comes out, and barely longer than the fist round it
function pole(){const s=new Shape(),G=C.grip;s.loft([[.058,.0135],[.055,.0163],[.049,.0168],[.040,.0159],[.015,.0154],[-.030,.0152],[-.047,.0148],[-.056,.0126],[-.062,.0092]].map(([y,r])=>({o:[0,y,0],rx:r,rz:r,c:G,g:.3})),14,2,0);
  s.loft([[-.058,.0085,C.ski2],[-.45,.0085,C.ski2],[-.452,.008,C.shaft],[-1.10,.0062,C.shaft],[-1.12,.005,C.steel],[-1.16,.0025,C.steel]].map(([y,r,c])=>({o:[0,y,0],rx:r,rz:r,c,g:.7})),10,0,1);
  s.loft([[-1.072,.012],[-1.085,Y.basket],[-1.094,Y.basket],[-1.100,.013]].map(([y,r])=>({o:[0,y,0],rx:r,rz:r,c:[.04,.04,.04],g:.35})),16,1,1);return s;}// head, from the top of the neck: helmet, goggles and a neck gaiter. The eye is at (0, .05, -.095)
function head(){const s=new Shape();s.loft(tube(-.13,.03,8,[[-.13,.052,.056,-.012],[-.06,.056,.060,-.014],[.03,.058,.062,-.016]],C.gaiter,{dk:.9}),14,2,2);
  s.loft([[-.05,.045,.05],[-.02,.062,.072],[.02,.07,.082],[.05,.072,.085],[.065,.068,.08]].map(([y,rx,rz])=>({o:[0,y,-.035],rx,rz,c:C.gaiter,g:.12})),16,2,2);
  if(Y.hat){s.loft([[.03,.104,.122],[.06,.108,.126],[.075,.104,.122],[.12,.102,.118],[.16,.090,.104],[.19,.066,.078],[.205,.035,.042]].map(([y,rx,rz])=>({o:[0,y,.012],rx,rz,c:y<.075?C.hat2:Math.floor(y/.022)%2?C.hat:C.hat2,g:.08,dk:.5})),24,2,2);
    s.loft([[.19,.012],[.205,.030],[.225,.036],[.245,.030],[.258,.012]].map(([y,r])=>({o:[0,y,.012],rx:r,rz:r,c:C.hat,g:.06,v:-5})),14,2,2);}
  else s.loft([[.03,.110,.128],[.05,.120,.140],[.09,.126,.146],[.13,.124,.143],[.17,.112,.130],[.20,.090,.105],[.225,.055,.065],[.235,.02,.025]].map(([y,rx,rz])=>({o:[0,y,.012],rx,rz,c:y>.06&&y<.10?C.strap:C.helm,g:y>.06&&y<.10?.2:.7,dk:.4})),24,2,2);
  s.loft([[.022,.07],[.03,.084],[.05,.09],[.072,.084],[.08,.07]].map(([y,rx])=>({o:[0,y,-.097],rx,rz:.046,k:2.6,c:C.lens,g:.95})),18,2,2);return s;}
// style: an era's id, or nothing for today's gear. o: {detail, slots: give each vertex its colour slot, extra: more colours such as skin and hair}
function setup(style,o={}){Y=STYLES[style]||STYLES.now;C={...COL,...Y.col,...(o.extra||{})};if(o.slots)for(const k in C){const i=SLOTS.indexOf(k);if(i>=0)C[k]=Object.assign(C[k].slice(),{slot:i+1});}D=o.detail??1;}
function restore(){C=COL;Y=STYLES.now;D=1;}
// build more shapes in the same way (js/figures.js): fn gets the builders and the colours of this style
export function build(style,o,fn){setup(style,o);try{return fn({Shape,tube,curve,C,Y,D});}finally{restore();}}
export function shapes(style,opt={}){setup(style,opt);const B={pelvis,torso,thigh,shin,boot,ski,upper,fore,mitt,pole,head},o={};for(const k in B)o[k]=B[k]().data();restore();
  // the ski is built with z up; turned half round its length so that z points down to the base, as the skeleton places it
  for(const a of[o.ski.pos,o.ski.nor])for(let i=0;i<a.length;i+=3){a[i]=-a[i];a[i+2]=-a[i+2];}return o;}
export const skiOf=style=>(STYLES[style]||STYLES.now).ski;
// what each part hides: the ends that must never be seen, as [part, end of y, which way]. 'in' ends sit inside the named part
export const ENDS={pelvis:[['bottom','closed'],['top','in torso']],torso:[['hem','closed over pelvis'],['collar','in head; behind the eye in first person']],thigh:[['hip','in pelvis'],['knee','in shin']],shin:[['knee','in thigh'],['ankle','in boot']],
  boot:[['sole','on the ski binding'],['top','in shin']],upper:[['shoulder','the deltoid, shows'],['elbow','shows, with fore']],fore:[['elbow','shows, with upper'],['wrist','the glove cuff, closed round the hand']],mitt:[['wrist','in the glove cuff on fore']],pole:[['grip top','closed'],['tip','closed']],head:[['neck','in torso']],ski:[]};
