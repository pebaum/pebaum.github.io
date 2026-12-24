// People on the mountain, as plain data any engine can draw (js/draw/crowd.js draws them): their figures, their clothes of around 1980, and their poses.
// A figure is one mesh of every part of a person, each vertex tied to one of 19 bones. The poses are baked from the player's own skeleton (js/skeleton.js),
// so people stand, ski, snowplough and sit as the player's body does. Each pose is a block of rows, each row the matrices of all 19 bones,
// sampled over lean or the pose's own rhythm, and over the slope; the graphics chip blends the four nearest rows. Nothing here draws.
import {Skeleton,SK,mat} from './skeleton.js';import {shapes,build,SLOTS,STYLES} from './shapes.js';import {Ragdoll} from './crash.js';import {seed} from './rand.js';import {LOAD} from './lifts.js';
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l];},cl=(x,a,b)=>x<a?a:x>b?b:x;
// the 19 bones, in the order the figure mesh and the pose rows keep them. Where the skeleton has two of a part, the first is the left one
export const BONES=['pelvis','torso','head','upper','fore','mitt','pole','upper','fore','mitt','pole','thigh','shin','boot','ski','thigh','shin','boot','ski'];
const BI={};BONES.forEach((k,i)=>(BI[k]??=[]).push(i));
// what differs from figure to figure besides colour: what is on the head, the hair, the eyes. A vertex belongs to everyone (0) or to one of these
export const VAR={hat:1,band:2,bare:3,short:4,long:5,sun:6,gog:7,eyes:8};
export const STAND=1.78;                       // how tall the skeleton stands; a person of another height is the figure scaled
const SLOT=k=>SLOTS.indexOf(k)+1;

// ---------- the head of someone else: a face, hair, and what they wear on it. In the head's frame: from the top of the neck, y up, z back
function heads(style,detail,extra){return build(style,{detail,slots:true,extra},({Shape,tube,C})=>{const out=[],put=(s,v)=>out.push([s.data(),v]),Z=Math.PI/2;
  const ring=(rows,c,o={})=>rows.map(([y,rx,rz,oz=0])=>({o:[o.x||0,y,oz],rx,rz,c,g:o.g??.1,k:o.k||2,dk:o.dk}));
  // the neck in a turtleneck, the head and face, a nose, ears and a mouth
  put(new Shape().loft(tube(-.13,.01,6,[[-.13,.054,.056,-.012],[-.06,.056,.058,-.014],[.01,.050,.052,-.016]],C.gaiter,{dk:.9}),14,2,2),0);
  put(new Shape().loft(ring([[-.05,.022,.026,-.064],[-.036,.04,.046,-.054],[-.01,.057,.068,-.032],[.02,.067,.083,-.013],[.06,.073,.092,0],[.10,.074,.094,.006],[.14,.067,.086,.010],[.17,.049,.063,.012],[.186,.022,.028,.012]],C.skin,{g:.16,dk:.6}),20,2,2),0);
  // a nose, ears, a mouth and eyes, where they are big enough to see
  if(detail>=.3){put(new Shape().loft([[.055,.0105,.0115,-.088],[.046,.0095,.009,-.100],[.040,.007,.006,-.106]].map(([y,rx,rz,z])=>({o:[0,y,z],t:Z,rx,rz,c:C.skin,g:.2})),10,1,2),0);
    for(const x of[-.075,.075])put(new Shape().loft(ring([[.035,.007,.014,.012],[.06,.009,.020,.012],[.085,.006,.013,.012]],C.skin,{x,g:.16}),8,2,2),0);
    put(new Shape().loft([[-.008,.017,.004,-.079],[-.014,.015,.004,-.077]].map(([y,rx,rz,z])=>({o:[0,y,z],rx,rz,c:C.lip,g:.3})),10,2,2),0);
    for(const x of[-.031,.031])put(new Shape().loft(ring([[.048,.011,.005,-.084],[.056,.012,.006,-.085],[.064,.010,.005,-.084]],C.eye,{x,g:.6}),8,2,2),VAR.eyes);}
  // hair: cut short, or long over the shoulders
  put(new Shape().loft(ring([[.02,.068,.074,.034],[.07,.079,.095,.016],[.12,.080,.099,.010],[.16,.072,.089,.012],[.19,.051,.063,.012],[.205,.022,.027,.012]],C.hair,{g:.25,dk:.6}),18,2,2),VAR.short);
  put(new Shape().loft(ring([[-.12,.074,.05,.05],[-.06,.08,.064,.044],[.0,.081,.08,.03],[.07,.083,.097,.016],[.12,.082,.10,.010],[.16,.074,.09,.012],[.19,.052,.064,.012],[.205,.022,.027,.012]],C.hair,{g:.25,dk:.6}),18,2,2),VAR.long);
  // a wool hat with a folded cuff and a pompom, or a knitted headband
  put(new Shape().loft(ring([[.072,.080,.099,.008],[.085,.082,.101,.008],[.105,.082,.101,.008],[.115,.080,.099,.008],[.15,.076,.093,.010],[.18,.060,.074,.012],[.20,.034,.042,.012]],null,{g:.08,dk:.5}).map(r=>({...r,c:r.o[1]<.106?C.hat2:C.hat})),18,2,2),VAR.hat);
  put(new Shape().loft(ring([[.198,.012,.012,.012],[.212,.03,.03,.012],[.232,.036,.036,.012],[.252,.03,.03,.012],[.265,.012,.012,.012]],C.hat,{g:.06}).map(r=>({...r,v:-5})),12,2,2),VAR.hat);
  put(new Shape().loft(ring([[.100,.079,.099,.006],[.112,.081,.101,.006],[.128,.081,.101,.006],[.140,.079,.099,.006]],C.band,{g:.08,dk:.3}),18,2,2),VAR.band);
  // sunglasses: two dark lenses and their arms; goggles: one lens and a strap
  for(const x of[-.031,.031])put(new Shape().loft([[.046,.024,.006],[.058,.027,.007],[.070,.024,.006]].map(([y,rx,rz])=>({o:[x,y,-.094],rx,rz,c:C.shade,g:.95})),10,2,2),VAR.sun);
  put(new Shape().loft(ring([[.058,.077,.097,.002],[.064,.077,.097,.002]],C.shade,{g:.6,dk:.2}),18,2,2),VAR.sun);
  put(new Shape().loft([[.036,.070,.028],[.046,.080,.032],[.062,.082,.033],[.078,.078,.030],[.086,.066,.026]].map(([y,rx,rz])=>({o:[0,y,-.082],rx,rz,k:2.6,c:C.lens,g:.95})),18,2,2),VAR.gog);
  put(new Shape().loft(ring([[.054,.080,.100,.004],[.068,.080,.100,.004]],C.strap,{g:.2,dk:.2}),18,2,2),VAR.gog);
  return out;});}

// ---------- a figure: every part of a person in one mesh. mirror: the bones whose shape is drawn mirrored (one glove)
// returns {pos, nor, col (rgb, gloss), uv (kind and ring, mark), bnd (bone, slot, variant, light kept in a fold), idx}
export const EXTRA={skin:[.55,.38,.30],hair:[.12,.07,.035],band:[.6,.08,.06],shade:[.015,.015,.02],lip:[.42,.2,.18],eye:[.05,.035,.025],sleeve:[.02,.10,.50]};
export function figure(style,detail,mirror=new Set()){const P=shapes(style,{detail,slots:true,extra:EXTRA}),H=heads(style,detail,EXTRA),pieces=[];
  BONES.forEach((k,b)=>{if(k==='head')for(const[d,v]of H)pieces.push([d,b,v]);else pieces.push([P[k],b,0]);});
  let nv=0,ni=0;for(const[d]of pieces){nv+=d.pos.length/3;ni+=d.idx.length;}
  const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),col=new Float32Array(nv*4),uv=new Float32Array(nv*2),bnd=new Float32Array(nv*4),idx=nv>65535?new Uint32Array(ni):new Uint16Array(ni),J=SLOT('jacket'),SL=SLOT('sleeve');
  let o=0,q=0;for(const[d,b,v]of pieces){const n=d.pos.length/3,m=mirror.has(b),arm=BONES[b]==='upper'||BONES[b]==='fore';
    for(let i=0;i<n;i++){const s=(o+i)*3;pos[s]=d.pos[i*3]*(m?-1:1);pos[s+1]=d.pos[i*3+1];pos[s+2]=d.pos[i*3+2];nor[s]=d.nor[i*3]*(m?-1:1);nor[s+1]=d.nor[i*3+1];nor[s+2]=d.nor[i*3+2];
      col.set(d.col.subarray(i*4,i*4+4),(o+i)*4);uv[(o+i)*2]=d.uv[i*2];uv[(o+i)*2+1]=d.uv[i*2+1];const sl=d.slot[i];bnd.set([b,arm&&sl===J?SL:sl,v,d.ao[i]],(o+i)*4);}
    for(let i=0;i<d.idx.length;i+=3){idx[q+i]=d.idx[i]+o;idx[q+i+1]=d.idx[i+(m?2:1)]+o;idx[q+i+2]=d.idx[i+(m?1:2)]+o;}o+=n;q+=d.idx.length;}
  return{pos,nor,col,uv,bnd,idx,verts:nv,tris:ni/3};}
// the furthest figure: a box for each bone, in the colour most of that bone has, the head a face below and a hat or hair above
export function boxes(fig){const B=BONES.length,lo=[],hi=[],cnt=[],pos=[],nor=[],col=[],uv=[],bnd=[],idx=[];
  for(let b=0;b<B;b++){lo.push([1e9,1e9,1e9]);hi.push([-1e9,-1e9,-1e9]);cnt.push({});}
  for(let i=0;i<fig.verts;i++){const b=fig.bnd[i*4],v=fig.bnd[i*4+2];if(v&&v!==VAR.hat)continue;for(let k=0;k<3;k++){lo[b][k]=Math.min(lo[b][k],fig.pos[i*3+k]);hi[b][k]=Math.max(hi[b][k],fig.pos[i*3+k]);}const sl=fig.bnd[i*4+1];cnt[b][sl]=(cnt[b][sl]||0)+1;}
  const box=(b,a,c,slot,v)=>{const o=pos.length/3,F=[[0,1,0],[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]];
    for(const n of F){const ax=n.findIndex(x=>x),s=n[ax],u=(ax+1)%3,w=(ax+2)%3,b0=pos.length/3;for(const[du,dw]of[[0,0],[1,0],[1,1],[0,1]]){const p=[0,0,0];p[ax]=s>0?c[ax]:a[ax];p[u]=du?c[u]:a[u];p[w]=dw?c[w]:a[w];pos.push(...p);nor.push(...n);col.push(.5,.5,.5,.2);uv.push(.5,-1);bnd.push(b,slot,v,1);}
      for(const k of s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])idx.push(b0+k);}};
  for(let b=0;b<B;b++){if(BONES[b]==='head')continue;const top=Object.entries(cnt[b]).sort((x,y)=>y[1]-x[1])[0];box(b,lo[b],hi[b],+top[0],0);}
  const h=BI.head[0],a=lo[h],c=hi[h],mid=.10;box(h,[a[0]*.9,-.13,-.09],[c[0]*.9,mid,.09],SLOT('skin'),0);box(h,[-.08,mid,-.1],[.08,.2,.1],SLOT('hat'),VAR.hat);box(h,[-.08,mid,-.1],[.08,.19,.1],SLOT('hair'),VAR.bare);box(h,[-.08,mid,-.1],[.08,.19,.1],SLOT('band'),VAR.band);
  return{pos:new Float32Array(pos),nor:new Float32Array(nor),col:new Float32Array(col),uv:new Float32Array(uv),bnd:new Float32Array(bnd),idx:new Uint16Array(idx),verts:pos.length/3,tris:idx.length/3};}

// ---------- poses. Each is a block of rows: along a (lean, the pose's rhythm, or one of several) and b (the slope ahead)
export const POSES=[
  {name:'standing',a:'idle',na:5,b:1},           // resting on the left leg, on both, on the right; fixing a glove, and tugging at it (figures.js idle())
  {name:'parallel',a:'lean',na:9,b:1},
  {name:'snowplough',a:'lean',na:5,b:1},
  {name:'straight down',a:'phase',na:4,loop:1,b:1},
  {name:'sitting on a chair',a:'phase',na:8,loop:1},
  {name:'walking with skis',a:'phase',na:8,loop:1},
  {name:'fallen',a:'pick',na:4},
  {name:'getting up',a:'phase',na:8},
  {name:'poling along',a:'phase',na:8,loop:1,b:1},
  {name:'on the rope tow',a:'phase',na:4,loop:1},
  {name:'getting off a chair',a:'phase',na:7}];
export const PITCH=[-.5,-.25,0];                 // the slopes the skiing poses are baked on, in radians along the way they face
{let r=0;for(const p of POSES){p.nb=p.b?PITCH.length:1;p.base=r;r+=p.na*p.nb;}POSES.rows=r;}
// which rows to blend for one person: [row00, row01, row10, row11, weight along a, weight along b]
export function rows(pose,phase,lean,pitch,out=new Float32Array(6)){const P=POSES[pose|0]||POSES[0];let i0,i1,wa=0;
  if(P.a==='lean'){const x=(cl(lean,-1,1)+1)/2*(P.na-1);i0=Math.floor(x);i1=Math.min(i0+1,P.na-1);wa=x-i0;}
  else if(P.a==='idle'){i0=i1=1;}
  else if(P.a==='pick'){i0=i1=Math.floor((((phase%1)+1)%1)*P.na)%P.na;}
  else if(P.loop){const x=(((phase%1)+1)%1)*P.na;i0=Math.floor(x)%P.na;i1=(i0+1)%P.na;wa=x-Math.floor(x);}
  else{const x=cl(phase,0,1)*(P.na-1);i0=Math.floor(x);i1=Math.min(i0+1,P.na-1);wa=x-i0;}
  let j0=0,j1=0,wb=0;if(P.b){const y=(cl(pitch,PITCH[0],PITCH[PITCH.length-1])-PITCH[0])/(PITCH[1]-PITCH[0]);j0=Math.min(Math.floor(y),P.nb-1);j1=Math.min(j0+1,P.nb-1);wb=y-j0;}
  const r=(i,j)=>P.base+i*P.nb+j;out[0]=r(i0,j0);out[1]=r(i1,j0);out[2]=r(i0,j1);out[3]=r(i1,j1);out[4]=wa;out[5]=wb;return out;}

// ---------- small movements of a person standing about or riding, never two in step. They come from game time and who the person is,
// so a test repeats them exactly: where they look, their breath, which leg they rest on, and now and then a glove put right
const hsh=(a,b)=>{let h=Math.imul(a|0,374761393)^Math.imul((b|0)+1013,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;},
  sm=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// a value that holds still, then moves to the next over `turn` seconds; it holds about `len` seconds, the lengths wandering so no rhythm shows
function held(t,len,turn,id,salt,pick){const u=t/len+.3*Math.sin(t/(len*2.9)+hsh(id,salt)*6.283)+hsh(id,salt+1)*50,k=Math.floor(u),a=pick(hsh(id+k*7919,salt+2)),b=pick(hsh(id+(k-1)*7919,salt+2));return b+(a-b)*sm(0,turn/len,u-k);}
// o: yaw and pitch of the head on the neck (radians, pitch up), breath 0 to 1, shift -1 (on the left leg) to 1, glove 0 to 1, tug 0 to 1
export function idle(t,id,o={}){
  // ahead most of the time; now and then about them, down at their skis, or up at the lift
  o.yaw=held(t,2.4+2.6*hsh(id,3),.8,id,10,h=>h<.4?(h-.2)*.5:h<.75?(h-.575)*3.6:(h<.875?-1:1)*.85);
  o.pitch=held(t,3.1+3*hsh(id,4),.9,id,20,h=>h<.72?-.05-.15*h:h<.9?-.42:.16);
  // breathing a little faster or slower for each, never quite regular
  const bp=3.3+1.5*hsh(id,5);o.breath=.5-.5*Math.cos(6.2832*(t/bp+hsh(id,6))+.5*Math.sin(t/(bp*4.7)+hsh(id,7)*6.283));
  // on one leg, then the other, now and then both; once in a while, standing still, a glove pulled straight with two tugs
  const L=7+9*hsh(id,8),u=t/L+.25*Math.sin(t/(L*3.3)+hsh(id,9)*6.283)+hsh(id,11)*50,k=Math.floor(u),f=u-k,leg=h=>h<.42?-1:h<.58?0:1,a=leg(hsh(id+k*7919,12)),b=leg(hsh(id+(k-1)*7919,12));
  o.shift=b+(a-b)*sm(0,1.4/L,f);const tg=f*L-.3*L,g=hsh(id+k*7919,13)<.28&&tg>0&&tg<2.8;
  o.glove=g?sm(0,.6,tg)*(1-sm(2.2,2.8,tg)):0;o.tug=g&&tg>.7&&tg<2.1?.5-.5*Math.cos((tg-.7)*6.2832/.7):0;return o;}
// which rows of the standing pose to blend for these movements: between legs, or from the leg rested on to the glove, or tugging at it
export function standRows(o,pitch,out=new Float32Array(6)){const P=POSES[0];rows(0,0,0,pitch,out);const j0=out[0]-P.base-P.nb,j1=out[2]-P.base-P.nb;let i0,i1,wa;
  if(o.glove>0){if(o.tug>0){i0=3;i1=4;wa=o.tug;}else{i0=Math.round(cl(o.shift,-1,1))+1;i1=3;wa=o.glove;}}else{const x=cl(o.shift,-1,1)+1;i0=Math.min(Math.floor(x),1);i1=i0+1;wa=x-i0;}
  out[0]=P.base+i0*P.nb+j0;out[1]=P.base+i1*P.nb+j0;out[2]=P.base+i0*P.nb+j1;out[3]=P.base+i1*P.nb+j1;out[4]=wa;return out;}

// a skier the skeleton can pose, standing still in the snow on a plane that rises by `pitch` ahead (the way of yaw 0, toward -z)
function stand(o){const tp=Math.tan(o.pitch||0),n=norm([0,1,tp]),sp=o.speed??0,g={powder:.25,trees:null,height:(x,z)=>-tp*z,rock:()=>0,near(){},normal:()=>n};
  const f=norm(add([0,0,-1],n,-dot([0,0,-1],n)));return{x:[0,0,0],v:mul(f,sp),yaw:0,lean:o.lean||0,skid:0,air:0,crouch:o.crouch??.12,tuck:o.tuck||0,brake:o.brake||0,pow:.25,rk:0,g,leanV:0,crouchV:0,slip:0,chat:0,chatHz:0,plough:o.plough||0,shift:o.shift||0,rest:o.rest||0,w:0,in:{},
    n,get speed(){return sp;},frame(){return{n,f,r:cross(f,n)};},normal:()=>n};}
const view=(turn,down=-.18)=>({f:norm([Math.sin(turn),down,-Math.cos(turn)]),u:[0,1,0]});
function skeleton(style){const S=new Skeleton();S.sinkOn=false;const k=(STYLES[style]||STYLES.now).ski;S.skiDim={tail:k.tail,tip:k.tip,w:k.w+k.side};return S;}
// one pose of a person on skis
function onSkis(style,o){const S=skeleton(style),s=stand(o),inp={push:o.push?1:0};S.lastTurn=o.lean<-.14?-1:1;S.phase=o.pushPhase||0;S.pose(s,0,inp,[0,0,0],o.hands||null);S.look(view(o.turn||0,o.down),0);S.arms(s,1/60,inp);return S.parts;}
// sitting on a chair, the seat's point at the feet's place and facing the same way. The hands rest on the thighs
function seated(style,ph){const S=skeleton(style),at=(x,y,z)=>[x,y,-z];S.phase=ph;S.sit({p:[0,0,0],r:[1,0,0],u:[0,1,0],f:[0,0,-1],hands:[at(-.12,.24,.30),at(.12,.24,.30)]},0,{});S.look(view(0,-.3),0);S.arms(null,1/60,{});return S.parts;}
// lying in the snow after a fall: a real fall on flat snow, played to its end and moved so the hips are over the feet's place
function fallen(style,k){const S=skeleton(style),s=stand({speed:6+k*2.5,crouch:.2,lean:[.3,-.5,.1,-.2][k]}),g=s.g;seed(31+k*17);const d=new Ragdoll(g,s,k===2?'tree':'land');for(let i=0;i<9*60&&!d.done;i++)d.step(1/60);
  S.tumble(d);const c=d.p[0];return S.parts.map(([n,m,h])=>{const q=m.slice();q[12]-=c[0];q[14]-=c[2];return[n,q,h];});}
// rigid blend of two poses, bone by bone: rotations turned through the shortest way, places moved straight. Parts pair up by name, the
// first left glove with the first, whatever order each pose lists them in. A mirrored part (one glove) is turned back before and mirrored again after
function blend(A,B,t){const fx=m=>{const q=m.slice();q[0]=-q[0];q[1]=-q[1];q[2]=-q[2];return q;},byName={},seen={};for(const[n,m]of B)(byName[n]||=[]).push(m);
  return A.map(([n,a0,h])=>{const k=seen[n]=(seen[n]||0),b0=byName[n]?.[k]||a0;seen[n]++;const mi=det(a0)<0,a=mi?fx(a0):a0,b=det(b0)<0?fx(b0):b0;
  let m=fromQuat(slerp(quat(a),quat(b),t));m[12]=a[12]+(b[12]-a[12])*t;m[13]=a[13]+(b[13]-a[13])*t;m[14]=a[14]+(b[14]-a[14])*t;if(mi)m=fx(m);return[n,m,h];});}
function quat(m){const t=m[0]+m[5]+m[10];let x,y,z,w;if(t>0){const s=Math.sqrt(t+1)*2;w=.25*s;x=(m[6]-m[9])/s;y=(m[8]-m[2])/s;z=(m[1]-m[4])/s;}
  else if(m[0]>m[5]&&m[0]>m[10]){const s=Math.sqrt(1+m[0]-m[5]-m[10])*2;w=(m[6]-m[9])/s;x=.25*s;y=(m[4]+m[1])/s;z=(m[8]+m[2])/s;}else if(m[5]>m[10]){const s=Math.sqrt(1+m[5]-m[0]-m[10])*2;w=(m[8]-m[2])/s;x=(m[4]+m[1])/s;y=.25*s;z=(m[9]+m[6])/s;}
  else{const s=Math.sqrt(1+m[10]-m[0]-m[5])*2;w=(m[1]-m[4])/s;x=(m[8]+m[2])/s;y=(m[9]+m[6])/s;z=.25*s;}return[x,y,z,w];}
function slerp(a,b,t){let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];if(d<0){b=b.map(v=>-v);d=-d;}if(d>.9995){const r=a.map((v,i)=>v+(b[i]-v)*t),l=Math.hypot(...r);return r.map(v=>v/l);}
  const th=Math.acos(d),s=Math.sin(th),wa=Math.sin((1-t)*th)/s,wb=Math.sin(t*th)/s;return a.map((v,i)=>v*wa+b[i]*wb);}
function fromQuat([x,y,z,w]){return mat([1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)],[2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)],[2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)],[0,0,0]);}
// the 19 bone matrices of a pose, in the bones' order. A bone placed mirrored (one glove) is turned back, and drawn with the mirrored shape
const det=q=>q[0]*(q[5]*q[10]-q[6]*q[9])-q[4]*(q[1]*q[10]-q[2]*q[9])+q[8]*(q[1]*q[6]-q[2]*q[5]);
function toBones(parts){const seen={},out=new Array(BONES.length);for(const[n,m]of parts){const i=seen[n]=(seen[n]||0),b=BI[n]?.[i];seen[n]++;if(b===undefined)continue;out[b]=m.slice();}
  for(let b=0;b<out.length;b++)if(!out[b])out[b]=mat([1,0,0],[0,1,0],[0,0,1],[0,-50,0]);return out;}

// every pose, baked: rows x 19 bones x 3 rows of 4 (the top three rows of each matrix). Also which bones are mirrored
export function bake(style){const R=POSES.rows,data=new Float32Array(R*BONES.length*12),mirror=new Set(),all=new Array(R),put=(row,parts)=>{all[row]=toBones(parts);};
  const each=(p,fn)=>{const P=POSES[p];for(let i=0;i<P.na;i++)for(let j=0;j<P.nb;j++)put(P.base+i*P.nb+j,fn(i/(P.loop?P.na:Math.max(1,P.na-1)),P.b?PITCH[j]:0,i));};
  const W=t=>Math.sin(t*6.2832);
  each(0,(t,pitch,i)=>onSkis(style,{pitch,speed:0,crouch:.07,rest:1,shift:i<3?i-1:0,down:-.12,hands:i<3?[[-.21,.97,-.23],[.22,.96,-.21]]:i===3?[[-.06,1.07,-.31],[.03,1.10,-.25]]:[[-.05,1.07,-.34],[.06,1.11,-.20]]}));
  each(1,(t,pitch)=>onSkis(style,{pitch,speed:9,crouch:.24,lean:t*2-1}));
  each(2,(t,pitch)=>onSkis(style,{pitch,speed:3.5,crouch:.30,plough:1,lean:(t*2-1)*.35,turn:(t*2-1)*.3,down:-.3}));
  each(3,(t,pitch)=>onSkis(style,{pitch,speed:15,tuck:1,crouch:.55+.03*W(t)}));
  each(4,t=>seated(style,t*6.2832/1.3));
  const up=onSkis(style,{speed:0,crouch:.10});
  each(5,t=>onSkis(style,{speed:1.2,crouch:.14,push:1,pushPhase:t*6.2832,turn:.2*W(t)}));
  const lying=[0,1,2,3].map(k=>fallen(style,k));each(6,(t,p,i)=>lying[i]);
  const kneel=onSkis(style,{speed:0,crouch:.62,tuck:.7,down:-.5});each(7,t=>t<.45?blend(lying[0],kneel,t/.45):blend(kneel,up,(t-.45)/.55));
  each(8,(t,pitch)=>onSkis(style,{pitch,speed:1.8,crouch:.12,rest:.5,push:1,pushPhase:t*6.2832}));
  each(9,t=>onSkis(style,{speed:2.5,crouch:.14,hands:[[-.30,1.10,-.42],[-.22,1.10,-.22]],turn:-.3+.1*W(t)}));
  // getting off: from sitting as on the chair (its seat LOAD over the ramp's snow, which is where the feet's place is) through a rise off the seat's edge to standing
  const E=t=>t*t*(3-2*t),sat=seated(style,0).map(([n,m,h])=>{const q=m.slice();q[13]+=LOAD;return[n,q,h];}),rise=onSkis(style,{speed:0,crouch:.48,tuck:.45,down:-.45});
  each(10,t=>t<.4?blend(sat,rise,E(t/.4)):blend(rise,up,E((t-.4)/.6)));
  // a bone placed mirrored (one glove) is drawn with its shape mirrored, chosen by the first pose; every matrix is kept turning the right way, so no face turns inward
  const first=all[POSES[0].base+POSES[0].nb-1];first.forEach((m,b)=>{if(det(m)<0)mirror.add(b);});let mixed=0;const mixedAt=[];
  all.forEach((M,row)=>M.forEach((m0,b)=>{const m=m0.slice();if((det(m)<0)!==mirror.has(b)){mixed++;mixedAt.push([row,BONES[b]]);}if(det(m)<0){m[0]=-m[0];m[1]=-m[1];m[2]=-m[2];}const o=(row*BONES.length+b)*12;
    for(let r=0;r<3;r++){data[o+r*4]=m[r];data[o+r*4+1]=m[4+r];data[o+r*4+2]=m[8+r];data[o+r*4+3]=m[12+r];}}));
  return{data,mirror,mixed,mixedAt,rows:R,width:BONES.length*3};}

// ---------- looks of around 1980: 256 of them, chosen once from a fixed seed. Each fills every colour slot and picks the head's variants
export const NLOOK=256;
export function looks(){let s=1980;const r=()=>(s=(s*48271)%2147483647)/2147483647,pick=a=>a[Math.floor(r()*a.length)],jit=(c,k=.12)=>c.map(v=>Math.max(0,v*(1+(r()-.5)*k)));
  const JACKET=[[.25,.45,.75],[.62,.05,.03],[.02,.04,.18],[.85,.6,.04],[.8,.25,.02],[.78,.78,.76],[.04,.25,.08],[.25,.05,.35],[.02,.35,.38],[.35,.2,.08],[.02,.02,.025],[.02,.1,.5],[.75,.08,.25],[.55,.55,.1]];
  const SWEATER=[[.7,.65,.55],[.6,.06,.04],[.03,.05,.16],[.3,.3,.3],[.5,.42,.3],[.06,.2,.08]];
  const PANTS=[[.02,.03,.08],[.02,.02,.025],[.06,.12,.28],[.06,.12,.28],[.45,.05,.03],[.2,.11,.05],[.03,.03,.1]];
  const HAIR=[[.02,.015,.01],[.06,.035,.02],[.12,.07,.035],[.45,.32,.15],[.25,.08,.03],[.35,.33,.31],[.6,.45,.25]],SKIN=[[.68,.47,.38],[.6,.41,.31],[.5,.32,.22],[.4,.25,.16],[.25,.14,.08],[.14,.08,.05],[.72,.52,.42]];
  const BRIGHT=[[.62,.05,.03],[.85,.6,.04],[.78,.78,.76],[.02,.1,.5],[.8,.25,.02],[.04,.25,.08],[.02,.02,.025]],LENS=[[.9,.45,.12],[.85,.7,.1],[.2,.35,.7],[.6,.3,.5]];
  const N=SLOTS.length,data=new Float32Array(NLOOK*N*4),head=new Uint8Array(NLOOK*3),set=(i,k,c)=>{const o=(i*N+SLOT(k)-1)*4;data[o]=c[0];data[o+1]=c[1];data[o+2]=c[2];data[o+3]=1;};
  for(let i=0;i<NLOOK;i++){const jk=jit(pick(JACKET)),vest=r()<.22,bib=r()<.15,stripe=r()<.35,mit=r()<.3;
    set(i,'jacket',jk);set(i,'sleeve',vest?jit(pick(SWEATER)):jk);set(i,'stripe',stripe?jit(pick(BRIGHT)):jk);set(i,'trim',r()<.5?[.03,.03,.035]:jk.map(v=>v*.5));set(i,'pants',bib?jk:jit(pick(PANTS)));
    set(i,'leather',mit?jit(pick(BRIGHT)):jit([.13,.062,.024],.3));set(i,'palm',mit?jit(pick(BRIGHT)).map(v=>v*.8):jit([.19,.105,.045],.3));
    const bt=jit(pick([[.62,.05,.03],[.85,.6,.04],[.78,.78,.76],[.02,.1,.5],[.02,.02,.025],[.3,.035,.02]]));set(i,'boot',bt);set(i,'bootAcc',r()<.5?[.04,.04,.045]:bt.map(v=>v*.6));
    const sk=jit(pick([[.62,.045,.03],[.85,.62,.04],[.8,.8,.78],[.02,.02,.025],[.02,.12,.55],[.8,.28,.02]]));set(i,'ski',sk);set(i,'ski2',jit(pick(BRIGHT)));set(i,'shaft',pick([[.55,.57,.6],[.03,.03,.035],[.6,.05,.03],[.02,.1,.5]]));
    const h1=jit(pick(BRIGHT)),h2=r()<.6?[.78,.78,.76]:jit(pick(BRIGHT));set(i,'hat',h1);set(i,'hat2',h2);set(i,'band',jit(pick(BRIGHT)));
    const hair=jit(pick(HAIR),.2),skin=jit(pick(SKIN),.08);set(i,'hair',hair);set(i,'skin',skin);set(i,'lip',skin.map(v=>v*.7));set(i,'eye',[.03,.02,.015]);set(i,'shade',[.012,.012,.016]);set(i,'lens',pick(LENS));
    set(i,'gaiter',r()<.5?jit(pick(SWEATER)):jit(pick(BRIGHT)));
    const hw=r(),hr=r(),ey=r();head[i*3]=hw<.5?VAR.hat:hw<.72?VAR.band:VAR.bare;head[i*3+1]=hr<.55?VAR.short:VAR.long;head[i*3+2]=ey<.45?VAR.gog:ey<.8?VAR.sun:VAR.eyes;}
  return{data,head,slots:N};}
