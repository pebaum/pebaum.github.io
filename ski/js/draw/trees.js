// The forest: every tree where a real one stood, at its real height, of the kinds that grow at that height on the west side of the crest:
// mountain hemlock with its nodding top and sweeping branches, Pacific silver fir, the narrow spires of subalpine fir, Alaska yellow-cedar
// with hanging sprays, western hemlock lower down, and small trees near the tree line. Branches droop under rounded loads of snow.
//
// Close by each tree is whole: sprays of needles with ragged edges, pillows of snow with thickness and a blue lip, bark, old man's beard,
// dead twigs low on the trunk. Further off the same branches, coarser: the close shape melts into the middle one corner by corner as you
// move away, so nothing pops and nothing is dithered. Beyond that, pictures of the same trees taken from eight sides and two heights when
// the game loads fade in over them with true transparency, and carry the forest out to its far edge, where the ground paints it.
// Trees cast their shadows into the sun's near shadow map through cheap copies drawn only there.
import * as THREE from 'three/webgpu';
import {Fn,uniform,uniformArray,float,int,vec2,vec3,vec4,attribute,positionGeometry,positionWorld,cameraPosition,varying,varyingProperty,texture,If,Discard,
  mix,clamp,dot,cross,normalize,length,max,min,abs,floor,fract,sin,cos,pow,sqrt,log2,step,select,frontFacing,fwidth,atan} from 'three/tsl';
import {ss} from './shared.js';

const TAU=Math.PI*2;
// ---------- the kinds, and how each grows
// crown: widest radius as a share of height; fill: how it narrows (1 a cone, less is fuller below, more a spire); base: where the live crown starts;
// arms: branches in a tier; rise: angle of a branch leaving the trunk; sag: droop under a full load; tip: how its tip turns up again;
// nod: how far the top bends over; spray: width of a spray of needles against its branch's length; hang: how its edges hang down; needle, bark: colours
const KINDS={
  mh:{crown:.21,fill:.8,base:.05,arms:5,rise:-.08,sag:.5,tip:.22,nod:1,spray:.56,hang:.45,needle:[.030,.060,.058],bark:[.12,.07,.052]},
  sf:{crown:.17,fill:.95,base:.14,arms:5,rise:.14,sag:.28,tip:.45,nod:0,spray:.48,hang:.16,needle:[.022,.054,.034],bark:[.21,.205,.195]},
  af:{crown:.13,fill:1.15,base:0,arms:5,rise:.06,sag:.4,tip:.25,nod:0,spray:.52,hang:.25,needle:[.030,.062,.061],bark:[.19,.18,.17]},
  yc:{crown:.19,fill:.9,base:.08,arms:4,rise:.08,sag:.55,tip:.36,nod:1.25,spray:.62,hang:.8,needle:[.045,.068,.033],bark:[.17,.14,.11]},
  wh:{crown:.18,fill:.9,base:.22,arms:5,rise:0,sag:.55,tip:.3,nod:1.1,spray:.56,hang:.5,needle:[.034,.064,.040],bark:[.13,.085,.06]}};
const ORDERK=['mh','sf','af','yc','wh'];
// each variant: a kind and the height it is grown at. A tree takes the variant of its kind nearest its own height and is scaled to fit
const VARIANTS=[['mh',6],['mh',13],['mh',24],['sf',7],['sf',16],['sf',28],['af',5],['af',11],['af',17],['yc',9],['yc',18],['wh',27]];
const NV=VARIANTS.length;
// which kinds grow how far below the tree line, in metres: shares of mountain hemlock, silver fir, subalpine fir, yellow-cedar, western hemlock
const ZONES=[[-80,[.42,.02,.56,0,0]],[60,[.52,.08,.3,.1,0]],[220,[.55,.2,.08,.17,0]],[420,[.45,.33,.02,.17,.03]],[650,[.18,.5,0,.14,.18]],[1000,[.05,.45,0,.1,.4]]];

// distances of our own, in the level's q.trees (stage.js): the close shape melts into the middle one between morph[0] and [1]. A tree's picture takes over
// from its middle shape from imp[0] times its height (at least imp[1], at most imp[2] metres): there its picture is about as sharp as the screen.
// Pictures out to far (fading from far*.72); shadow copies within shadow of the shadow box's middle. Only trees inside the ski area (and MARGIN
// metres past its edge) ever take the close shape: the rest are never near enough
const MARGIN=25;
// where a tree's picture starts to show, and where its middle shape is gone
const handover=(s,D)=>{const a=Math.min(D.imp[2],Math.max(D.imp[1],s*D.imp[0]));return[a,a*1.3+8];};
const CAP=[320,4000,2600,200000];
// drawn after the ground and everything else solid: on some chips, edge smoothing from coverage turns off the early depth test for what comes after
const ORDER=500;                                      // close, middle and shadow copies of each variant; pictures
// the pictures: 8 sides x 2 heights for each variant, in one 2048 square for what the surface is and one for which way it faces
const AZ=8,EL=2,ELV=[-.14,.42],CW=96,CH=192,COLS=21,ROWS=10,AW=COLS*CW,AH=ROWS*CH;

// ---------- growing one tree, in metres, its foot at the origin
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
class Build{constructor(){this.p=[];this.c=[];this.n=[];this.d=[];this.k=[];this.i=[];}
  get count(){return this.p.length/3;}
  v(p,c,n,d,k){this.p.push(p[0],p[1],p[2]);this.c.push(c[0],c[1],c[2]);this.n.push(n[0],n[1],n[2]);this.d.push(d[0],d[1],d[2],d[3]);this.k.push(k[0],k[1],k[2],k[3]);return this.count-1;}}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];};
// ---------- the sprays of needles, drawn once on the processor into a small atlas: 4 x 8 pictures of 256 x 64 texels.
// Each picture is one sub-branch seen from above, its foot on the left at the branch's stem, its tip on the right at the spray's edge:
// a twig, many short twigs off it, and needles on all of them. Red: how much is there; green: light at the tips, dark near the twigs; blue: bare twig.
// Pictures 6k..6k+5 belong to kind k (ORDERK); the spray is cut into strips WST metres wide along the stem, slanting outward COT metres along
// for each metre out, and each strip shows one picture. The close shape draws each strip as a card of its own; the middle shape finds
// the same strip and picture in the shader, so the two look the same where they meet
const SW=256,SH=64,SC=4,SR=8,WST=.24,COT=1.1;
function sprayAtlas(){const W=SW*SC,H=SH*SR,A=new Float32Array(W*H),G=new Float32Array(W*H),Bt=new Float32Array(W*H),R=rng(4242);
  // a stroke from (x0,y0) to (x1,y1), w0 to w1 texels wide, laid over what is there; g0..g1 its light, bark: 1 for a twig
  const stroke=(ox,oy,x0,y0,x1,y1,w0,w1,g0,g1,bark)=>{const pad=Math.max(w0,w1)/2+1.5,xa=Math.max(0,Math.floor(Math.min(x0,x1)-pad)),xb=Math.min(SW-1,Math.ceil(Math.max(x0,x1)+pad)),
      ya=Math.max(0,Math.floor(Math.min(y0,y1)-pad)),yb=Math.min(SH-1,Math.ceil(Math.max(y0,y1)+pad)),dx=x1-x0,dy=y1-y0,l2=dx*dx+dy*dy||1e-6;
    for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){const px=x+.5-x0,py=y+.5-y0,t=Math.max(0,Math.min(1,(px*dx+py*dy)/l2)),ex=px-t*dx,ey=py-t*dy,d=Math.sqrt(ex*ex+ey*ey);
      const c=Math.max(0,Math.min(1,(w0+(w1-w0)*t)/2-d+.5));if(c<=0)continue;const o=(oy+y)*W+ox+x;G[o]=G[o]*(1-c)+(g0+(g1-g0)*t)*c;Bt[o]=Bt[o]*(1-c)+bark*c;A[o]=A[o]*(1-c)+c;}};
  // needles along a twig from (x0,y0) to (x1,y1): 'flat' spreads them to both sides, 'brush' all round, 'fir' to both sides and forward on top
  const needles=(ox,oy,x0,y0,x1,y1,len,style)=>{const dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1,ux=dx/l,uy=dy/l;
    for(let s=0;s<l;s+=1.25){const t=s/l,px=x0+dx*t,py=y0+dy*t,taper=.5+.5*Math.min(1,(1-t)*2.5);
      for(const side of[1,-1]){if(R()<.1)continue;let a,L=len*taper*(.6+.55*R());
        if(style==='brush'){a=(R()*2-1)*2.8;L*=.4+.6*Math.abs(Math.sin(a));}
        else if(style==='fir'){a=side*(1.05+.55*R());if(R()<.4){a=side*(.3+.35*R());L*=.85;}}
        else a=side*(1.2+.45*R());
        a+=(R()-.5)*.2;const ca=Math.cos(a),sa=Math.sin(a),ex=ux*ca-uy*sa,ey=uy*ca+ux*sa,g=.5+.5*R();
        stroke(ox,oy,px,py,px+ex*L,py+ey*L,1.6,1.15,.3*g,g,0);}}};
  for(let img=0;img<SC*SR;img++){const ox=(img%SC)*SW,oy=Math.floor(img/SC)*SH,k=Math.min(4,Math.floor(img/6)),kind=ORDERK[k];
    const style=kind==='mh'||kind==='af'?'brush':kind==='sf'?'fir':'flat',nl=kind==='af'||kind==='sf'?6.5:5,cy=SH/2+(R()-.5)*3,bend=(R()-.5)*7;
    const twig=t=>[3+t*(SW*.93),cy+bend*t*t+Math.sin(t*9+img)*1.2];
    // twigs off the sub-branch, alternating, reaching forward, shorter toward its tip; on each, shorter twigs again
    const segs=[];
    for(let t=.02+.03*R(),side=R()<.5?1:-1;t<.93;t+=.028+.026*R(),side=-side){const[bx,by]=twig(t),reach=(SH*.4)*(1-t*.45)*(.6+.45*R()),ang=(.6+.35*R())*side,L=reach/Math.sin(Math.abs(ang));
      const ex=bx+Math.cos(ang)*L,ey=by+Math.sin(ang)*L;segs.push([bx,by,ex,ey,1-t*.4,1]);
      for(let j=0,n=kind==='yc'?3:1+Math.floor(R()*2);j<n;j++){const tt=.3+.5*(j+R())/n,sx=bx+(ex-bx)*tt,sy=by+(ey-by)*tt,a2=ang+side*(R()<.5?.55:-.55)*(.7+.5*R()),L2=L*(.25+.2*R())*(1-tt*.4);
        segs.push([sx,sy,sx+Math.cos(a2)*L2,sy+Math.sin(a2)*L2,.55,0]);}}
    // the sub-branch's own twig, under everything
    for(let t=0;t<.95;t+=.02){const[a,b]=twig(t),[c,d]=twig(t+.02);stroke(ox,oy,a,b,c,d,2*(1-t*.55),2*(1-t*.55),.2,.2,1);}
    if(kind==='yc'){ // yellow-cedar: flat sprays of scale leaves, branching again and again, no needles
      for(const[x0,y0,x1,y1,w]of segs)stroke(ox,oy,x0,y0,x1,y1,3.2*w,1.6*w,.45,.85,0);
      for(let t=0;t<.95;t+=.02){const[a,b]=twig(t),[c,d]=twig(t+.02);stroke(ox,oy,a,b,c,d,3.6*(1-t*.5),3.6*(1-t*.5),.4,.55,0);}}
    else{for(const[x0,y0,x1,y1,w,main]of segs){if(main)stroke(ox,oy,x0,y0,x1,y1,1.2,.8,.2,.25,1);needles(ox,oy,x0,y0,x1,y1,nl*w,style);}
      for(let t=0;t<.95;t+=.02){const[a,b]=twig(t),[c,d]=twig(t+.02);needles(ox,oy,a,b,c,d,nl*1.15,style);}}}
  // the smaller copies are made here: each the average of the one above, its coverage then scaled so that as much of each picture stands
  // above one half as in the full-size picture. Cut at one half, a spray keeps its density at every distance, instead of thinning to nothing
  const pass=(a,x0,y0,pw,ph,ww,s)=>{let k=0;for(let y=0;y<ph;y++)for(let x=0;x<pw;x++)if(a[(y0+y)*ww+x0+x]*s>.5)k++;return k/(pw*ph);};
  const target=[];for(let img=0;img<SC*SR;img++)target.push(pass(A,(img%SC)*SW,Math.floor(img/SC)*SH,SW,SH,W,1));
  const levels=[];let a=A,g=G,b=Bt,w=W,h=H;
  for(;;){const o=new Uint8Array(w*h*4),pw=SW*w/W,ph=SH*h/H,sc=new Float32Array(SC*SR).fill(1);
    if(pw>=1&&ph>=1&&w<W)for(let img=0;img<SC*SR;img++){const x0=(img%SC)*pw,y0=Math.floor(img/SC)*ph;if(pass(a,x0,y0,pw,ph,w,1)>=target[img])continue;let lo=1,hi=8;
      for(let it=0;it<12;it++){const m=(lo+hi)/2;if(pass(a,x0,y0,pw,ph,w,m)<target[img])lo=m;else hi=m;}sc[img]=hi;}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=pw>=1&&ph>=1?Math.floor(x/pw)+Math.floor(y/ph)*SC:0,v=a[i];
      o[i*4]=Math.round(Math.min(1,v*sc[k])*255);o[i*4+1]=v>0?Math.round(Math.min(1,g[i]/v)*255):0;o[i*4+2]=v>0?Math.round(Math.min(1,b[i]/v)*255):0;o[i*4+3]=255;}
    levels.push({data:o,width:w,height:h});if(w===1&&h===1)break;
    const nw=Math.max(1,w>>1),nh=Math.max(1,h>>1),na=new Float32Array(nw*nh),ng=new Float32Array(nw*nh),nb=new Float32Array(nw*nh);
    for(let y=0;y<nh;y++)for(let x=0;x<nw;x++){let sa=0,sg=0,sb=0;for(let q=0;q<4;q++){const o2=Math.min(h-1,y*2+(q>>1))*w+Math.min(w-1,x*2+(q&1));sa+=a[o2];sg+=g[o2];sb+=b[o2];}const i=y*nw+x;na[i]=sa/4;ng[i]=sg/4;nb[i]=sb/4;}
    a=na;g=ng;b=nb;w=nw;h=nh;}
  const t=new THREE.DataTexture(levels[0].data,W,H,THREE.RGBAFormat,THREE.UnsignedByteType);t.mipmaps=levels;t.generateMipmaps=false;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=4;t.name='needle sprays';t.needsUpdate=true;return t;}

// A surface F(u,v), u and v from 0 to 1. The middle shape samples it nu by nv; the close one r times finer, and each of its corners also keeps
// where it lies on the middle shape's triangles, so with distance it melts exactly into it. Returns that 'on' mapping, so a close-only layer
// can melt into this surface too. o.only0: a thing of the close shape alone, which melts into o.onto(u,v), or shrinks into the point o.into.
// side: 1 or -1, which way the normals face; the triangles wind the same way
function sheet(F,nu,nv,r,side,data,col,o){
  const nrmAt=(u,v)=>{const e=1e-3,a=sub(F(Math.min(1,u+e),v),F(Math.max(0,u-e),v)),b=sub(F(u,Math.min(1,v+e)),F(u,Math.max(0,v-e)));return mul(nrm(crs(a,b)),side);};
  const grid=(B,nu,nv,coarse)=>{const base=B.count;for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const u=i/(nu-1),v=j/(nv-1),p=F(u,v);B.v(p,coarse?coarse(u,v):p,nrmAt(u,v),data(u,v,p),col(u,v,p));}
    for(let j=0;j<nv-1;j++)for(let i=0;i<nu-1;i++){const a=base+j*nu+i,b=a+1,c=a+nu,d=c+1;if(side>0)B.i.push(a,b,d,a,d,c);else B.i.push(a,d,b,a,c,d);}};
  const[ru,rv]=Array.isArray(r)?r:[r,r];
  if(o.only0){grid(o.B0,(nu-1)*ru+1,(nv-1)*rv+1,o.onto||(()=>o.into));return null;}
  if(o.B1)grid(o.B1,nu,nv,null);
  // where a close corner lies on the middle shape: in the triangle (a,b,d) or (a,d,c) of its cell, as the middle shape draws it
  const P=[];for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)P.push(F(i/(nu-1),j/(nv-1)));
  const on=(u,v)=>{const x=u*(nu-1),y=v*(nv-1),i=Math.min(nu-2,Math.floor(x)),j=Math.min(nv-2,Math.floor(y)),fx=x-i,fy=y-j,a=P[j*nu+i],b=P[j*nu+i+1],c=P[(j+1)*nu+i],d=P[(j+1)*nu+i+1];
    return fx>=fy?add(add(a,mul(sub(b,a),fx-fy)),mul(sub(d,a),fy)):add(add(a,mul(sub(c,a),fy-fx)),mul(sub(d,a),fx));};
  if(o.B0)grid(o.B0,(nu-1)*ru+1,(nv-1)*rv+1,on);
  return on;}

// The tree's surfaces carry what they are made of: data [material, open sky 0..1, metres along, metres across], colour [r, g, b, half width in metres].
// material: 0 bark, 1 needles, 2 snow, 3 old man's beard, 4 dead twigs
export function grow(vi,load=.6){
  const[kn,H]=VARIANTS[vi],K=KINDS[kn],R=rng(vi*7919+101),B0=new Build(),B1=new Build(),BS=new Build();
  const base=K.base*(.8+.4*R()),Rmax=H*K.crown*(.9+.2*R()),small=H<8;
  // crown radius at height y: widest at the crown's foot, narrowing to the top
  const crownAt=y=>{const t=Math.max(0,(y/H-base)/(1-base));return Rmax*Math.pow(Math.max(0,1-t),K.fill)*(1+.05*Math.sin(t*7+vi))+.008*H*(1-t);};
  // how open to the sky a point is: dark deep in the crown and low down, open at the tips and the top
  const openAt=p=>{const r=Math.hypot(p[0],p[2]),Rc=Math.max(.05,crownAt(Math.max(0,p[1])));return Math.min(1,.16+.84*Math.pow(Math.min(1,r/Rc),.85))*(.7+.3*Math.min(1,Math.max(0,p[1])/H));};
  const tint=K.needle.map(c=>c*(.9+.2*R())),bark=K.bark.map(c=>c*(.9+.2*R())),stem=bark.map(c=>c*.6);
  // ---- the trunk, leaning a hair, its top nodding over in the hemlocks and cedars
  const lean=[(R()-.5)*.012*H,(R()-.5)*.012*H],nodA=R()*TAU,nodL=Math.min(2.4,.11*H)*K.nod,r0=.012*H+.045,yTop=H*.985;
  const axis=y=>{const t=y/H,n=Math.max(0,y-(yTop-nodL)),k=nodL>0?n*n/nodL:0;return[lean[0]*t*t+Math.cos(nodA)*k*.4,Math.min(y,yTop)-k*.3,lean[1]*t*t+Math.sin(nodA)*k*.4];};
  const rAt=y=>Math.max(.005,r0*Math.pow(Math.max(0,1-y/H*.97),1.15)*(1+.35*Math.exp(-Math.max(0,y)*2.2)));
  const y0=-Math.min(3.5,.16*H),trunk=(u,v)=>{const y=y0+(yTop-y0)*u,a=v*TAU,c=axis(Math.max(0,y)),r=rAt(y)*(1+.04*Math.sin(a*3+y));return[c[0]+Math.cos(a)*r,y<0?y:c[1],c[2]+Math.sin(a)*r];};
  const tn=Math.max(3,Math.round((yTop-y0)/2.2)+1),bk=()=>[...bark,0];
  sheet(trunk,tn,5,3,1,(u,v,p)=>[0,openAt(p)*.85,y0+(yTop-y0)*u,v*TAU*r0],bk,{B0,B1});
  sheet(trunk,Math.max(2,Math.round(tn/2)),4,1,1,()=>[0,.6,0,0],bk,{B1:BS});
  // ---- branches, tier by tier. The main tiers make the middle shape; between them the close shape has smaller ones
  const sag=K.sag*(.55+.75*load),Tm=Math.max(.34,Math.min(.85,.034*H)),minor=1;
  const yb=Math.max(.25,base*H+(small?.05:.3)),top=yTop-.12;let spin=R()*TAU;
  const branch=b=>{const{az,len,main}=b,d=[Math.cos(az),0,Math.sin(az)],s=[-d[2],0,d[0]],rise=K.rise+(R()-.5)*.12,sg=sag*(.8+.4*R())*(1-.35*b.t),tp=K.tip*(.7+.6*R());
    // the branch's own line t (0 at the trunk, 1 at the tip): out from the trunk, sagging under its load, the tip turning up again
    const A=t=>add(add(b.at,mul(d,len*t*(1-.06*t*t))),[0,len*(Math.sin(rise)*t-sg*Math.pow(t,1.7)+tp*sg*Math.pow(t,4)),0]);
    // the needles start a little out from the trunk: inside, the stem is bare
    const tb=(main?.14:.08)+.1*R(),T=u=>tb+(1-tb)*u,hw=u=>len*K.spray*.74*Math.pow(Math.sin(Math.PI*Math.min(1,.05+u*.92)),.5)*(.6+.4*u)+.03;
    const hang=K.hang*(.8+.4*R()),tw=(R()-.5)*.25,sprayAt=(u,x)=>{const w=hw(u);return-hang*w*(x/w)*(x/w)*.8+tw*x*u;};
    // the spray of needles over u (along its length) and v (across), its edges hanging
    const S=(u,v)=>{const x=(2*v-1)*hw(u);return add(add(A(T(u)),mul(s,x)),[0,sprayAt(u,x),0]);};
    // where the pictures of needles lie on it: metres along the stem, shifted by a whole number of strips so each branch shows its own; metres across
    const shift=WST*Math.floor(R()*997),tint2=tint.map(c=>c*(.9+.2*R()));
    const nd=(u,v,p)=>[1,openAt(p),T(u)*len+shift,(2*v-1)*hw(u)],nc=u=>[...tint2,hw(u)];
    // close by, the spray is cut into cards three strips long, each a little higher or lower than its neighbours and tipped its own way, so the
    // spray has depth and gaps between its sub-branches; a second, narrower layer of cards hangs under it. With distance the cards melt onto the
    // one spray of the middle shape (onto), or for the layer underneath and for a small branch of the close shape alone, shrink away into the stem
    const cards=(onto,under)=>{const cl=x=>Math.max(0,Math.min(1,x)),uOf=um=>cl((um/len-tb)/(1-tb)),CL=WST*3,wk=under?.72:1.04,dy=under?-(.045+.04*R())*Math.min(1.4,len):0,sh=under?WST*(5+Math.floor(R()*60)):0;
      for(const side of[1,-1])for(let k=Math.floor((tb*len+shift)/CL)-1;k*CL-shift<len*.995;k++){const base=k*CL-shift+(side>0?0:CL*.5);if(base+CL<tb*len)continue;
        const lift=(R()-.6)*.035*Math.min(1.4,len)+dy,tilt=(R()-.5)*.35,curl=(R()-.3)*.05,into=A(T(uOf(base+CL*.5)));
        const at=(i,j)=>{let um=base+i*CL,av=0;for(let q=0;q<2;q++){av=j*hw(uOf(um))*wk;um=base+i*CL+av*COT;}const u=uOf(um);return[u,.5+side*av/(2*hw(u)),um,av];};
        const F=(i,j)=>{const[u,v]=at(i,j);return add(S(u,v),[0,lift*(.4+.6*j)+curl*j*j+tilt*(i-.5)*CL*j*.5,0]);};
        sheet(F,3,3,1,-1,(i,j,p)=>{const[,,um,av]=at(i,j);return[1,openAt(p)*(under?.75:1),um+shift+sh,side*av];},(i,j)=>[...tint2,hw(at(i,j)[0])],
          {only0:1,B0,into,onto:onto&&!under&&((i,j)=>{const[u,v]=at(i,j);return onto(u,cl(v));})});}};    // its load of snow: two to four rounded clumps along the branch, run together, narrower than the spray, their edges curling under into a lip
    const n=3+Math.floor(R()*4),cl2=[];for(let i=0;i<n;i++)cl2.push([(i+.5+(R()-.5)*.7)/n,.5+.55*R(),(.35+.3*R())/n]);
    const lump=u=>{let v=.22;for(const[c,a,w]of cl2)v=Math.max(v,a*Math.exp(-(((u-c)/w)**2)));return v;};
    const u0=.04+.05*R(),u1=.84+.12*R(),T0=Math.min(.5,.1+.1*len)*Math.pow(load,.65)*(.85+.3*R()),cov=.36+.14*R(),ph=R()*9,ph2=R()*9;
    const P=(u,v)=>{const uu=u0+(u1-u0)*u,l=lump(u),taper=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.4),wob=1+.13*Math.sin(u*29+ph)+.08*Math.sin(u*61+ph2),
        sw=hw(uu)*cov*(.72+.4*l)*Math.pow(taper,.35)*wob,th=T0*l*taper*(1+.1*Math.sin(u*37+ph2));
      // round across the top, flatter where it is thick, its edge curling under a little
      const a=(2*v-1)*(Math.PI/2+.5),e=Math.sin(a),c=Math.cos(a),bul=1+.12*Math.sin(u*17+ph)*Math.sin(a*3+ph2),x=Math.sign(e)*Math.pow(Math.abs(e),.8)*sw*bul,hgt=c>0?Math.pow(c,.55):c*.18;
      return add(add(A(T(uu)),mul(s,x)),[0,sprayAt(uu,x)+.015+th*hgt*bul,0]);};
    // the snow's underside lies in the shade of the branch
    const sd=(u,v,p)=>{const a=(2*v-1)*(Math.PI/2+.5);return[2,Math.min(1,openAt(p)*1.15+.08)*(Math.cos(a)<0?.55:1),T(u0+(u1-u0)*u)*len,2*v-1];},sc=()=>[.93,.945,.965,0];
    const ru=Math.max(2,Math.min(5,Math.ceil(len/.45)));
    if(main){const on=sheet(S,3,3,3,-1,nd,nc,{B1});cards(on);cards(null,1);if(T0>.01)sheet(P,3,3,[ru,3],-1,sd,sc,{B0,B1});
      // the stem, bare near the trunk, out of sight under the needles further on; it fades with the needles close to the eye
      const rb=t=>(.004+.006*Math.sqrt(len))*(1-.75*t),st=(u,v)=>{const t=u*.7,a=v*TAU;return add(A(t),add([0,Math.cos(a)*rb(t)-.01,0],mul(s,Math.sin(a)*rb(t))));};
      sheet(st,4,4,1,-1,(u,v)=>[.25,.32,u*.7*len,v*.04],()=>[...stem,0],{only0:1,B0,onto:u=>A(u*.7)});
      // the shadow copy: one card for the branch and its snow
      sheet((u,v)=>add(S(u,v),[0,T0*.6*Math.sin(Math.PI*u),0]),2,2,1,-1,()=>[1,.5,0,0],()=>[0,0,0,0],{B1:BS});}
    else{const into=A(.35),on=sheet(S,3,2,1,-1,nd,nc,{B1});cards(on);if(T0>.01)sheet(P,3,3,[ru,2],-1,sd,sc,{only0:1,B0,into});}
    // old man's beard hanging under the lower branches, close by only
    if(b.t<.65&&R()<.4){const u=.2+.45*R(),tp0=add(A(u),[0,-.025,0]),l=.12+.3*R(),w=.06+.1*R(),a=R()*TAU,e=[Math.cos(a),0,Math.sin(a)],dark=R()<.4;
      sheet((uu,vv)=>add(add(tp0,mul(e,(vv-.5)*w*(1-uu*.5))),[0,-uu*l,0]),2,2,1,1,(uu,vv)=>[3,.6,uu*l,(vv-.5)*w*(1-uu*.5)],()=>dark?[.10,.075,.055,l]:[.36,.40,.31,l],{only0:1,B0,into:tp0});}};
  for(let y=yb;y<top;y+=Tm*(.85+.3*R())){
    for(let m=0;m<=minor;m++){const yy=y+m*Tm/(minor+1)+(R()-.5)*.08;if(yy>top)break;
      // right up the leader there are short branches, so no tree ends in a bare pole
      const Rc=Math.max(crownAt(yy),.1+.22*Math.min(1,(yTop-yy)/2.5));
      const n=Math.max(3,K.arms-(R()<.3?1:0));spin+=2.39996;
      for(let k=0;k<n;k++){const az=spin+k/n*TAU+(R()-.5)*.5,len=Rc*(m===0?.92+.22*R():.7+.25*R()),c=axis(yy);
        branch({az,len,y:yy,at:[c[0]+Math.cos(az)*rAt(yy)*.8,c[1],c[2]+Math.sin(az)*rAt(yy)*.8],main:m===0,t:yy/H});}}}
  // the leader carries needles to its tip: two narrow sprays crossing along the top of the trunk, so no tree ends in a bare pole
  {const y0l=Math.max(yb,yTop-Math.max(1,.1*H)),L=yTop-y0l+.05,w0=Math.min(.24,.008*H+.08);
    for(const a of[nodA,nodA+Math.PI/2]){const e=[Math.cos(a),0,Math.sin(a)],F=(u,v)=>{const y=y0l+u*L,q=axis(Math.min(y,yTop));return add(q,mul(e,(2*v-1)*w0*(1-u*.85)));};
      sheet(F,3,3,2,1,(u,v,p)=>[1.25,.6,u*L,(2*v-1)*w0*(1-u*.85)],u=>[...tint,w0*(1-u*.85)],{B0,B1});}}
  // dead branches low on the trunk, bare and grey, close by only
  for(let y=.3;y<base*H+.2&&y<H*.45;y+=.22+.25*R()){const az=R()*TAU,l=Math.min(1.6,.25+.06*H)*(.4+.7*R()),c=axis(y),d=[Math.cos(az),0,Math.sin(az)],s=[-d[2],0,d[0]],o=[c[0]+d[0]*rAt(y)*.7,c[1],c[2]+d[2]*rAt(y)*.7];
    for(const w of[[0,1,0],s])sheet((u,v)=>add(add(add(o,mul(d,u*l)),[0,-u*u*l*.25,0]),mul(w,(v-.5)*l*.55*(.3+u))),2,2,1,1,(u,v)=>[4,.5,u*l,(v-.5)*l*.55*(.3+u)],()=>[.11,.10,.095,l],{only0:1,B0,into:o});}
  // everything in units of the tree's height, so each tree is scaled to its own
  const pack=Bd=>{const s=1/H;return{pos:new Float32Array(Bd.p.map(v=>v*s)),co:new Float32Array(Bd.c.map(v=>v*s)),nor:new Float32Array(Bd.n),dat:new Float32Array(Bd.d),col:new Float32Array(Bd.k),
    idx:Bd.count>65535?new Uint32Array(Bd.i):new Uint16Array(Bd.i),n:Bd.count,tris:Bd.i.length/3};};
  let rx=0;for(let i=0;i<B1.p.length;i+=3)rx=Math.max(rx,Math.hypot(B1.p[i],B1.p[i+2]));
  return{H,kind:kn,R:rx/H,L0:pack(B0),L1:pack(B1),LS:pack(BS)};}

// ---------- small sums for the shaders
const hash13=Fn(([p0])=>{const p=fract(vec3(p0).mul(.1031)).toVar();p.addAssign(dot(p,p.zyx.add(31.32)));return fract(p.x.add(p.y).mul(p.z));});
const hash12=Fn(([p0])=>{const p=fract(vec3(p0.x,p0.y,p0.x).mul(.1031)).toVar();p.addAssign(dot(p,p.yzx.add(33.33)));return fract(p.x.add(p.y).mul(p.z));});
const noise3=Fn(([p])=>{const i=floor(p).toVar(),f=fract(p).toVar(),u=f.mul(f).mul(f.mul(-2).add(3)).toVar(),h=(x,y,z)=>hash13(i.add(vec3(x,y,z)));
  return mix(mix(mix(h(0,0,0),h(1,0,0),u.x),mix(h(0,1,0),h(1,1,0),u.x),u.y),mix(mix(h(0,0,1),h(1,0,1),u.x),mix(h(0,1,1),h(1,1,1),u.x),u.y),u.z);});
const asin=x=>atan(x,sqrt(max(float(1).sub(x.mul(x)),1e-6)));
const turn=(v,yaw)=>{const c=cos(yaw),s=sin(yaw);return vec3(v.x.mul(c).add(v.z.mul(s)),v.y,v.z.mul(c).sub(v.x.mul(s)));};
const hashJS=(x,z,k)=>{const s=Math.sin(x*12.9898+z*78.233+k*37.719)*43758.5453;return s-Math.floor(s);};

export default class Trees{
  static id='trees';
  constructor(stage){this.stage=stage;this.T=null;this.D=stage.q.trees;this.heavy=this.loadNow();
    this.eye=uniform(new THREE.Vector3());this.morph=[uniform(new THREE.Vector2()),uniform(new THREE.Vector2(1e7,2e7))];this.imp=uniform(new THREE.Vector4());
    this.clear=uniform(1.9);this.to=uniform(new THREE.Vector4(0,0,1,0));this.cut=uniform(.02);this.wind=uniform(new THREE.Vector4());
    this.boxR=Array.from({length:NV},()=>new THREE.Vector4(.2,.58,0,0));this.box=uniformArray(this.boxR,'vec4');this.pxk=uniform(.0013);
    this.leafR=VARIANTS.map(([k])=>new THREE.Vector4(...KINDS[k].needle,ORDERK.indexOf(k)));this.atlas=sprayAtlas();this.leaf=uniformArray(this.leafR,'vec4');
    this.mat=[this.material(0),this.material(1)];this.matS=new THREE.MeshBasicNodeMaterial();this.matS.name='tree shadows';this.matS.side=THREE.DoubleSide;this.matS.positionNode=this.shape(2);this.matS.colorNode=vec4(0,0,0,1);
    this.v=Array.from({length:NV},()=>({}));this.build();
    const at=name=>{const t=new THREE.RenderTarget(AW,AH,{type:THREE.UnsignedByteType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true});t.texture.name=name;return t;};
    this.atA=at('tree pictures');this.atB=at('tree picture normals');this.impMat=this.picture();this.pictures();this.quality(stage.q);
    this.last=null;this.lastFar=null;}
  loadNow(){return Math.min(1,.28+.62*this.stage.place.ground.snow);}
  // ---- the meshes of each variant, and the lists of trees drawn with them
  build(){const st=this.stage;this.grown=[];
    for(let i=0;i<NV;i++){const G=grow(i,this.heavy),V=this.v[i];this.grown.push(G);this.boxR[i].set(G.R*1.06,.58,0,0);
      for(const[key,src,cap,mat,shadow,name]of[['m0',G.L0,CAP[0],this.mat[0],false,'close trees'],['m1',G.L1,CAP[1],this.mat[1],false,'trees'],['ms',G.LS,CAP[2],this.matS,'only','tree shadows']]){
        const old=V[key],g=new THREE.InstancedBufferGeometry();
        for(const[k,a,n]of[['position',src.pos,3],['aCo',src.co,3],['normal',src.nor,3],['aD',src.dat,4],['aC',src.col,4]])g.setAttribute(k,new THREE.BufferAttribute(a,n));g.setIndex(new THREE.BufferAttribute(src.idx,1));
        const a=old?old.a:new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4),k=old?old.k:new THREE.InstancedBufferAttribute(new Uint8Array(cap*4),4,true);
        if(!old){a.setUsage(THREE.StreamDrawUsage);k.setUsage(THREE.StreamDrawUsage);}
        g.setAttribute('aT',a);g.setAttribute('aK',k);g.instanceCount=0;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);
        if(old){old.mesh.geometry.dispose();old.mesh.geometry=g;old.g=g;old.n=0;continue;}
        const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=ORDER;mesh.name=`${name}: ${VARIANTS[i][0]} ${VARIANTS[i][1]} m`;st.add(this,mesh,{shadow});V[key]={mesh,g,a,k,n:0,cap};}}}
  // ---- where a corner of a tree lies: its shape at this distance, grown to the tree's height, turned, and stood where the tree was seen.
  // lod 0 close, 1 middle, 2 shadow copy. aT: x, y, z of the foot, height; aK: turn, width, seed, variant
  shape(lod){const T=this;return Fn(()=>{const I=attribute('aT','vec4'),K=attribute('aK','vec4'),s=I.w,dist=length(I.xyz.add(vec3(0,s.mul(.5),0)).sub(T.eye));
    const q=(lod===0?mix(positionGeometry,attribute('aCo','vec3'),ss(T.morph[0].x,T.morph[0].y,dist)):positionGeometry).toVar();
    // a slow sway in the wind, strongest at the top, gone further off
    const sw=T.wind.w.mul(q.y.mul(q.y)).mul(sin(T.wind.z.mul(1.1).add(K.z.mul(TAU))).mul(.6).add(sin(T.wind.z.mul(.43).add(K.z.mul(17))).mul(.4))).mul(ss(60,25,dist));
    const w=K.y.mul(.26).add(.87),p=turn(vec3(q.x.mul(w),q.y,q.z.mul(w)),K.x.mul(TAU));
    return p.mul(s).add(I.xyz).add(vec3(T.wind.x,0,T.wind.y).mul(sw));})();}
  // the colour of a tree's surfaces, lit. lod 0 close, 1 middle.
  // How much of a surface is there is worked out as a field in pixels (positive inside, negative outside), so every edge is sharp and smoothed over
  // one pixel by the edge smoothing, never a see-through stipple. Anything that would turn smaller than a pixel becomes its mass instead
  material(lod){const S=this.stage.shared,L=this.stage.light,T=this,m=new THREE.MeshBasicNodeMaterial();m.name=lod?'trees':'close trees';m.side=THREE.DoubleSide;
    m.alphaToCoverage=true;m.positionNode=this.shape(lod);
    const K=attribute('aK','vec4'),yaw=K.x.mul(TAU),pg=positionGeometry;
    const vN=varying(turn(attribute('normal','vec3'),yaw),'vTN'),vO=varying(turn(vec3(pg.x,0,pg.z),yaw),'vTO'),vD=varying(attribute('aD','vec4'),'vTD'),vC=varying(attribute('aC','vec4'),'vTC'),vH=varying(pg.y,'vTH'),vV=int(varying(floor(K.w.mul(255).add(.5)),'vTV'));
    const vP=varying(lod===1?Fn(()=>{const I=attribute('aT','vec4'),d=length(I.xyz.add(vec3(0,I.w.mul(.5),0)).sub(T.eye)),st=clamp(I.w.mul(T.imp.x),T.imp.y,T.imp.z),en=st.mul(1.3).add(8);return ss(en,st.add(en).mul(.5),d);})():float(1),'vTP');
    m.receivedShadowPositionNode=positionWorld.add(normalize(vN).mul(select(frontFacing,.06,-.06)));
    m.colorNode=Fn(()=>{const pw=positionWorld,rel=pw.sub(cameraPosition).toVar(),dist=length(rel).toVar(),V=rel.negate().div(dist).toVar(),mt=vD.x,um=vD.z,vm=vD.w;
      // without edge smoothing (solid) the thin parts, which would crawl, are drawn as mass or left out; simple: fewer reads of noise
      const {solid,simple}=T.stage.q.trees,needle=solid?.43:.5,blur=solid?.5:0,ragged=solid?.6:1;
      const N=normalize(vN).mul(select(frontFacing,1,-1)).toVar(),fa=float(1e3).toVar(),alb=vec3(vC.xyz).toVar(),ao=vD.y.toVar(),snow=float(0).toVar(),wrap=float(.3).toVar(),glow=float(0).toVar();
      const fU=fwidth(um).toVar(),fV=fwidth(vm).toVar(),scol=vec3(.93,.945,.965).toVar(),ps=max(fU,fV).add(1e-5).toVar();       // ps: metres one pixel covers on this surface
      // noise, read once for every surface and outside the branches below (WebGPU wants textures read and slopes taken where every pixel goes the same way):
      // along the surface (g about 5 cm, r about 20 cm), fixed to the world (g about 9 cm), across the bark, and the wind's soft lumps, small, for the pillows
      const nS=texture(S.tNoise,vec2(um,vm).div(.8)).toVar(),nW=texture(S.tNoise,vec2(pw.x.add(pw.y.mul(.71)),pw.z.sub(pw.y.mul(.53))).div(1.5)).toVar();
      const nB=simple?vec4(.5):texture(S.tNoise,vec2(vm.div(.36),um.div(7.2))).toVar(),lp=simple?vec4(0):texture(S.tPil,pw.xz.div(.9).add(pw.y.mul(.31))).toVar(),lq=simple?vec4(0):texture(S.tPil,pw.zx.div(.27).add(pw.y.mul(.7))).toVar(),out=normalize(vO.add(vec3(1e-4,0,0))).toVar();
      // the needles' picture: which strip of the spray this is, its picture, the place in it, and how fine the picture is drawn here
      const hw=max(vC.w,.02).toVar(),av=abs(vm).toVar(),qs=um.sub(av.mul(COT)).div(WST).toVar(),sk=floor(qs).toVar(),tv=qs.sub(sk),tu=av.div(hw).mul(1.02).toVar();
      const pic=T.leaf.element(vV).w.mul(6).add(floor(hash12(vec2(sk,select(vm.greaterThan(0),1.7,3.1))).mul(5.999))).toVar(),pc=pic.mod(SC),pr=floor(pic.div(SC));
      const uvA=vec2(pc.add(clamp(tu,0,1).mul((SW-2)/SW)).add(1/SW).div(SC),pr.add(mix(tv,tv.oneMinus(),step(.5,hash12(vec2(sk.add(.37),pic)))).mul((SH-2)/SH)).add(1/SH).div(SR));
      const lod=log2(max(max(fV.div(hw).mul(SW),fU.add(fV.mul(COT)).div(WST).mul(SH)),1e-3)).add(blur).toVar(),sp=texture(T.atlas,uvA).level(clamp(lod,0,6)).toVar(),fsp=max(fwidth(sp.x),.01).toVar();
      // how much of the branches is there: close to the eye they thin away, needle by needle, so they never fill the view; around a fallen
      // skier the eye looks at, too; and the middle shape thins away behind its picture as that takes over. Smooth, and never a pattern on the screen
      const tw=clamp(dot(rel,T.to.xyz).div(max(dot(T.to.xyz,T.to.xyz),1e-4)),0,.93),dTo=length(rel.sub(T.to.xyz.mul(tw)));
      const pres=min(ss(T.clear.mul(.5),T.clear,dist),mix(1,ss(.6,1.5,dTo),T.to.w)).mul(vP).toVar();
      // the snow's ragged outline, as a field
      const xs=float(.73).sub(av.add(nS.g.sub(.5).mul(.5*ragged)).add(nW.g.sub(.5).mul(.3*ragged))).toVar(),fxs=fwidth(xs).toVar(),fH=max(fwidth(vH),1e-5).toVar();
      If(mt.lessThan(.5),()=>{ // bark: plates split by deep furrows that wander up the trunk, cracked across, with crusts of lichen
        const k=ss(.012,.1,ps).toVar(),q=vm.div(.042).add(nB.r.mul(4.4)).toVar(),ridge=abs(fract(q).sub(.5)).mul(2);
        const plate=ss(.93,.72,ridge),crack=ss(.93,.985,fract(um.div(.13).add(nB.g.mul(1.4)))),bump=fract(q).sub(.5).mul(plate.oneMinus()).toVar();
        alb.mulAssign(mix(plate.mul(crack.mul(-.45).add(1)).mul(.7).add(.3).mul(nS.g.mul(.35).add(.82)),.8,k));
        alb.assign(mix(alb,vec3(.40,.43,.38),ss(.62,.72,nB.g).mul(.55).mul(k.oneMinus())));
        N.assign(normalize(N.add(cross(vec3(0,1,0),N).mul(bump.mul(1.4).mul(k.oneMinus())))));ao.mulAssign(mix(plate.mul(.35).add(.65),1,k));wrap.assign(.2);
        fa.assign(vP.mul(1.3).sub(.25).sub(vH).div(fH));If(dist.lessThan(.3),()=>{fa.assign(-1e3);});
      }).ElseIf(mt.lessThan(1.5),()=>{ // needles: the picture, kept as dense as it is when it is drawn small (each smaller picture is an average); far off, one mass with a ragged edge
        const fN=sp.x.sub(mix(1.12,needle,pres)).div(fsp);
        fa.assign(fN);If(tu.greaterThan(1.02),()=>{fa.assign(-1e3);});
        // the leader: a narrow spike of short twigs, ragged at its edge
        If(mt.greaterThan(1.1),()=>{fa.assign(hw.mul(hash12(vec2(floor(um.div(.06)),select(vm.greaterThan(0),1,2))).mul(.45).add(.5)).mul(pres).sub(av).div(ps));});
        // light at the needle tips, dark near the twigs, the twigs themselves; snow lying along the middle of the spray; the dark underside
        alb.mulAssign(mix(.5,1.18,sp.y).mul(nS.g.mul(.24).add(.88)));alb.assign(mix(alb,vec3(.07,.055,.045),sp.z.mul(.85)));glow.assign(.7);wrap.assign(.55);
        snow.assign(ss(.45,.85,N.y).mul(ss(.15,.75,S.snow.z)).mul(ss(.62,.42,sp.y.add(nS.g.sub(.5).mul(.5)).add(nW.r.sub(.5).mul(.3)))).mul(ss(3.5,1.5,lod)).mul(select(frontFacing,1,0)));
        ao.mulAssign(select(frontFacing,1,.6).mul(mix(.7,1,sp.y)));
        // the light sees a spray as part of the crown: its normal bent outward, up on top and down underneath, tipped a little from twig to twig
        N.assign(normalize(mix(N,normalize(out.add(vec3(0,select(frontFacing,.55,-.3),0))),.5).add(vec3(sp.y.sub(.5).mul(.4),0,nS.r.sub(.5).mul(.35)))));
      }).ElseIf(mt.lessThan(2.5),()=>{ // snow: soft lumps close by, a ragged edge with the needles showing through, and a blue lip in the shade underneath
        N.assign(normalize(N.add(vec3(lp.y,0,lp.z).mul(ss(.05,.008,ps)).mul(.3)).add(vec3(lq.y,0,lq.z).mul(ss(.015,.003,ps)).mul(.16))));snow.assign(1);wrap.assign(.45);ao.mulAssign(select(frontFacing,1,.42));
        scol.assign(mix(vec3(.93,.945,.965),vec3(.78,.87,.99),ss(.1,-.7,N.y)).mul(nS.g.sub(.5).mul(.08).mul(ss(.02,.004,ps)).add(1)));
        const fr=ss(.006,.04,fU),cut=fr.mul(-.2),soft=mix(.03,.22,fr);
        fa.assign(xs.sub(cut).sub(pres.oneMinus().mul(.9)).div(max(fxs,1e-4)));snow.assign(ss(cut.sub(soft).add(.02),soft,xs));
        alb.assign(T.leaf.element(vV).xyz.mul(nS.g.mul(.4).add(.75)));
      }).ElseIf(mt.lessThan(3.5),()=>{ // old man's beard: hanging strands, and further off the tuft they make
        if(solid){fa.assign(-1e3);return;}
        const x=vm.add(sin(um.mul(31).add(vm.mul(420))).mul(.004)).div(.007).toVar(),j=hash12(vec2(floor(x),4.2)),len=vC.w.mul(j.mul(j).mul(.85).add(.15)).mul(pres),fS=float(.12).sub(abs(fract(x).sub(.5))).sub(um.div(len).mul(.08)).div(max(fV.div(.007),1e-3)).sub(select(j.lessThan(.35),1e3,0)),fT=nS.g.sub(um.div(vC.w).mul(.6)).sub(.3).div(.06);
        fa.assign(min(mix(fS,fT,ss(.002,.008,ps)),len.sub(um).div(max(fU,1e-4))));glow.assign(.8);wrap.assign(.6);
      }).Else(()=>{ // dead twigs: a fan of bare grey sticks, thinning to their tips
        if(solid){fa.assign(-1e3);return;}
        const j=fract(atan(vm,um.add(.02)).mul(9.5)),d=abs(j.sub(.5)).div(9.5).mul(um.add(.02)),r=um.div(max(vC.w,.05)).oneMinus().mul(.004).add(.0015).mul(pres);
        fa.assign(min(r.sub(d).div(max(fV,1e-4)),vC.w.mul(.95).sub(um).div(max(fU,1e-4))));});
      // none, half or all of the pixel's samples: shares in between made layered needles flicker on the laptop's chip
      const a=floor(clamp(fa.add(.5),0,1).mul(2).add(.5)).mul(.5).toVar();
      // lit by sun and sky with the whole normal; light through the needles, and through the snow where it is thin at its edges, when the sun is behind
      const vis=L.sunReach(pw.xz,clamp(vH,0,1)).toVar(),A=mix(alb,scol,snow).toVar(),col=L.litN(A,N,vis,ao,wrap).toVar(),back=pow(max(dot(V.negate(),L.sunD),0),4).mul(vis),rim=pow(max(dot(N,V),0).oneMinus(),2);
      col.addAssign(L.sunC.mul(back).mul(mix(vec3(.05,.07,.02).mul(glow),vec3(.16,.16,.15).mul(rim),snow)).mul(ao));
      col.addAssign(mix(L.shC,L.hor,.5).mul(rim.mul(max(dot(N,V),0).oneMinus())).mul(.08).mul(snow).mul(ao));
      const res=vec4(min(L.air(col,rel,dist),vec3(6)),a).toVar();
      If(a.lessThan(T.cut),()=>{Discard();});
      return res;})();
    return m;}
  // ---- the pictures of the trees, taken once from 8 sides and 2 heights: what each texel is (snow, open sky, bark, coverage) and which way it faces
  bake(){const R=this.stage.renderer,scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(0,AW,AH,0,1,800);cam.position.set(0,0,400);cam.updateMatrixWorld();cam.updateProjectionMatrix();
    const side=uniform(0),bm=new THREE.MeshBasicNodeMaterial();bm.name='tree picture';bm.side=THREE.DoubleSide;
    const vD=varying(attribute('aD','vec4'),'vBD'),vC=varying(attribute('aC','vec4'),'vBC'),vR=varying(attribute('aRect','vec4'),'vBR'),vN=varying(attribute('normal','vec3'),'vBN');
    bm.colorNode=Fn(()=>{const n=normalize(vN).mul(select(frontFacing,1,-1)),mt=vD.x,sn=select(mt.greaterThan(1.5),1,0),mat=select(mt.lessThan(.5),.5,0);
      return select(side.greaterThan(.5),vec4(n.mul(.5).add(.5),1),vec4(sn,vD.y,mat,1));})();
    bm.maskNode=Fn(()=>{const p=positionWorld.xy,mt=vD.x,inside=p.x.greaterThan(vR.x).and(p.x.lessThan(vR.z)).and(p.y.greaterThan(vR.y)).and(p.y.lessThan(vR.w));
      return inside.and(mt.lessThan(2.5)).and(mt.lessThan(.5).or(mt.greaterThan(1.5)).or(abs(vD.w).lessThan(vC.w.mul(.86))));})();
    const geos=[],ims=[],M=new THREE.Matrix4(),A=new THREE.Matrix4();
    for(let v=0;v<NV;v++){const G=this.grown[v],L1=G.L1,g=new THREE.BufferGeometry();for(const[k,a,n]of[['position',L1.pos,3],['normal',L1.nor,3],['aD',L1.dat,4],['aC',L1.col,4]])g.setAttribute(k,new THREE.BufferAttribute(a,n));
      g.setIndex(new THREE.BufferAttribute(L1.idx,1));geos.push(g);const im=new THREE.InstancedMesh(g,bm,AZ*EL),rect=new Float32Array(AZ*EL*4),hw=this.boxR[v].x,hh=this.boxR[v].y;
      for(let e=0;e<EL;e++)for(let a=0;a<AZ;a++){const c=v*AZ*EL+e*AZ+a,x0=(c%COLS)*CW,y0=Math.floor(c/COLS)*CH;
        // the tree turned to show side a, tipped toward the eye by the height it looks from, and fitted into its cell
        M.makeTranslation(x0+CW/2,y0+CH/2,0).multiply(A.makeScale(CW/(2*hw),CH/(2*hh),CW/(2*hw))).multiply(A.makeRotationX(ELV[e])).multiply(A.makeRotationY(a/AZ*TAU)).multiply(A.makeTranslation(0,-.5,0));
        im.setMatrixAt(e*AZ+a,M);rect.set([x0+.75,y0+.75,x0+CW-.75,y0+CH-.75],(e*AZ+a)*4);}
      g.setAttribute('aRect',new THREE.InstancedBufferAttribute(rect,4));im.instanceMatrix.needsUpdate=true;im.frustumCulled=false;scene.add(im);ims.push(im);}
    const keep=R.getRenderTarget(),cc=R.getClearColor(new THREE.Color()),ca=R.getClearAlpha();R.setClearColor(0x000000,0);
    for(const[t,s]of[[this.atA,0],[this.atB,1]]){side.value=s;R.setRenderTarget(t);R.render(scene,cam);}
    R.setRenderTarget(keep);R.setClearColor(cc,ca);for(const g of geos)g.dispose();bm.dispose();for(const m of ims)m.dispose();this.baked=this.heavy;}
  // the pictures standing where the trees are: each faces the eye and shows the tree from the side and height it is seen from,
  // blending the two nearest of each, lit as the trees are lit
  picture(){const L=this.stage.light,T=this,m=new THREE.MeshBasicNodeMaterial();m.name='tree pictures';m.transparent=true;m.depthWrite=false;m.side=THREE.DoubleSide;
    const vF=varyingProperty('vec4','vIF'),vU=varyingProperty('vec4','vIU');
    m.positionNode=Fn(()=>{const I=attribute('aT','vec4'),K=attribute('aK','vec4'),s=I.w,w=K.y.mul(.26).add(.87),vi=floor(K.w.mul(255).add(.5)),c=I.xyz.add(vec3(0,s.mul(.5),0)).toVar();
      const toE=T.eye.sub(c).toVar(),d=length(toE).toVar(),E=toE.div(d).toVar(),box=T.box.element(int(vi)),hw=box.x.mul(s).mul(w).toVar(),hh=box.y.mul(s);
      // the side the tree is seen from, in its own frame, and the height it is seen from, both counted in pictures
      const az=fract(atan(E.x.negate(),E.z).div(TAU).add(K.x).add(2)).mul(AZ),el=clamp(asin(E.y).sub(ELV[0]).div(ELV[1]-ELV[0]),0,1);
      const st=clamp(s.mul(T.imp.x),T.imp.y,T.imp.z).toVar(),en=st.mul(1.3).add(8).toVar(),right=normalize(cross(vec3(0,1,0),E)).toVar(),up=cross(E,right),g=positionGeometry.xy;
      const al=ss(st,st.add(en).mul(.5),d).mul(ss(T.imp.w,T.imp.w.mul(.72),d));
      vF.assign(vec4(az,el,vi,al));vU.assign(vec4(g.x.mul(.5).add(.5),g.y.mul(.5).add(.5),g.y.mul(box.y).add(.5),K.x));
      // in front of its own middle shape while that fades away under it
      // (shrunk by as much as it comes nearer, so it covers the same part of the view)
      const pull=hw.mul(1.25).mul(ss(en.add(5),st,d)),k=d.sub(pull).div(d),p=c.add(right.mul(g.x.mul(hw).mul(k))).add(up.mul(g.y.mul(hh).mul(k))).add(E.mul(pull));
      return select(al.greaterThan(.003),p,T.eye.sub(vec3(0,1e4,0)));})();
    m.colorNode=Fn(()=>{const rel=positionWorld.sub(cameraPosition).toVar(),dist=length(rel).toVar(),V=rel.negate().div(dist).toVar(),az=vF.x,el=vF.y,vi=vF.z;
      const a0=floor(az).toVar(),fa=az.sub(a0).toVar(),a1=a0.add(1).mod(AZ),e0=floor(min(el,.999)).toVar(),fe=el.sub(e0).toVar(),e1=min(e0.add(1),EL-1);
      const cell=(a,e)=>{const c=vi.mul(AZ*EL).add(e.mul(AZ)).add(a),col=c.mod(COLS),row=floor(c.div(COLS));return vec2(col.add(vU.x.mul((CW-2)/CW).add(1/CW)).div(COLS),float(1).sub(row.add(vU.y.mul((CH-2)/CH).add(1/CH)).div(ROWS)));};
      const u00=cell(a0,e0),u10=cell(a1,e0),u01=cell(a0,e1),u11=cell(a1,e1),w=vec4(fa.oneMinus().mul(fe.oneMinus()),fa.mul(fe.oneMinus()),fa.oneMinus().mul(fe),fa.mul(fe));
      const ta=T.atA.texture,tb=T.atB.texture;
      const A=texture(ta,u00).mul(w.x).add(texture(ta,u10).mul(w.y)).add(texture(ta,u01).mul(w.z)).add(texture(ta,u11).mul(w.w)).toVar();
      const B=texture(tb,u00).mul(w.x).add(texture(tb,u10).mul(w.y)).add(texture(tb,u01).mul(w.z)).add(texture(tb,u11).mul(w.w)).toVar();
      const cov=A.w,q=A.xyz.div(max(cov,.004)).toVar(),nb=B.xyz.div(max(B.w,.004)).mul(2).sub(1);
      const nw=normalize(turn(nb,vU.w.mul(TAU)).add(vec3(0,.04,0))).toVar();
      // small on the screen a tree keeps its own shape: a crisp crown with a gap of air around it, its snowy top and its lit side.
      // Its outline is cut sharper the smaller it is, so a far forest reads as many trees and not as felt; the picture's own smaller copies,
      // averaged, keep it still as you move
      const px=T.box.element(int(vi)).x.mul(2).div(dist.mul(T.pxk)),far=ss(14,4,px).toVar();
      const snow=q.x.toVar(),ao=q.y,leaf=T.leaf.element(int(vi)).xyz;
      const vis=L.reach(positionWorld.xz,clamp(vU.z,0,1)),alb=mix(mix(leaf,vec3(.085,.07,.06),ss(.2,.4,q.z)),vec3(.93,.945,.965),snow);
      const col=L.lit(alb,dot(nw,L.sunD),nw.y,vis,ao,mix(.5,.35,snow)).toVar();
      col.addAssign(L.sunC.mul(pow(max(dot(V.negate(),L.sunD),0),4)).mul(vis).mul(mix(vec3(.03,.042,.012),vec3(.16,.16,.15),snow)).mul(ao));
      col.addAssign(mix(L.shC,L.hor,.5).mul(pow(max(dot(nw,V),0).oneMinus(),3)).mul(.08).mul(snow).mul(ao));
      const cv=mix(clamp(cov.mul(1.12),0,1),ss(.16,.56,cov),far);
      return vec4(min(L.air(col,rel,dist),vec3(6)),cv.mul(vF.w));})();
    return m;}
  pictures(){const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    this.ia=new THREE.InstancedBufferAttribute(new Float32Array(CAP[3]*4),4);this.ik=new THREE.InstancedBufferAttribute(new Uint8Array(CAP[3]*4),4,true);
    g.setAttribute('aT',this.ia);g.setAttribute('aK',this.ik);g.instanceCount=0;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);
    const mesh=this.imesh=new THREE.Mesh(g,this.impMat);mesh.frustumCulled=false;mesh.name='tree pictures';this.stage.add(this,mesh);}
  // ---- the forest as data: every tree sorted into squares of 64 m, with its kind, turn and width, and its foot on the snow
  load(){this.T=this.stage.place.ground.trees;this.prepare();this.bake();}
  prepare(){const T=this.T;this.lastFar=null;if(!T){this.TD=null;return;}const g=this.stage.place.ground,n=T.n,H=g.H,c=64,W=this.W=Math.ceil(2*H/c);
    const cnt=new Int32Array(W*W+1),key=new Int32Array(n),cl=v=>Math.max(0,Math.min(W-1,v));
    for(let i=0;i<n;i++){const k=cl(((T.z[i]+H)/c)|0)*W+cl(((T.x[i]+H)/c)|0);key[i]=k;cnt[k+1]++;}
    for(let k=0;k<W*W;k++)cnt[k+1]+=cnt[k];const at=cnt.slice(0,W*W),id=this.id=new Int32Array(n);for(let i=0;i<n;i++)id[at[key[i]]++]=i;this.cs=cnt;
    this.TD=new Float32Array(n*4);this.TK=new Uint8Array(n*4);this.IN=new Uint8Array(n);this.cy=new Float32Array(W*W*2);this.settle(true);}
  // stand every tree on the snow as it lies now, and choose its kind by its height and how far below the tree line it grows
  settle(kinds){const T=this.T;if(!T||!this.TD)return;const area=this.stage.place.area,g=this.stage.place.ground,n=T.n,m=g.heights,N=g.size,c=g.cell,sink=g.base*.45,TL=this.stage.place.place.treeline??1600;
    T.y=T.y&&T.y.length===n?T.y:new Float32Array(n);const TD=this.TD,TK=this.TK,id=this.id,cy=this.cy.fill(0);for(let k=0;k<cy.length;k+=2){cy[k]=1e9;cy[k+1]=-1e9;}
    const byKind=ORDERK.map(k=>VARIANTS.map((v,i)=>[v,i]).filter(([v])=>v[0]===k).map(([v,i])=>[i,Math.log(v[1])]));
    for(let p=0;p<n;p++){const i=id[p],x=T.x[i],z=T.z[i],s=T.s[i],u=x/c+N/2-.5,v=z/c+N/2-.5,a=Math.max(0,Math.min(N-2,u|0)),b=Math.max(0,Math.min(N-2,v|0)),f=u-a,q=v-b,o=b*N+a;
      const h=(m[o]*(1-f)+m[o+1]*f)*(1-q)+(m[o+N]*(1-f)+m[o+N+1]*f)*q,y=h-sink;T.y[i]=y;TD[p*4]=x;TD[p*4+1]=y;TD[p*4+2]=z;TD[p*4+3]=s;
      const k=(Math.floor(z/64+this.W/2))*this.W+Math.floor(x/64+this.W/2);if(k>=0&&k*2<cy.length){if(y<cy[k*2])cy[k*2]=y;if(y+s>cy[k*2+1])cy[k*2+1]=y+s;}
      if(!kinds)continue;
      // the kind: shares by depth below the tree line, then the variant of that kind nearest the tree's height
      const dz=TL-h,r=hashJS(x,z,1);let zi=0;while(zi<ZONES.length-1&&dz>ZONES[zi][0])zi++;const z0=ZONES[Math.max(0,zi-1)],z1=ZONES[zi],t=zi===0?0:Math.max(0,Math.min(1,(dz-z0[0])/(z1[0]-z0[0]))),sh=z0[1].map((w,j)=>w+(z1[1][j]-w)*t);
      let kk=0,acc=sh[0],tot=sh.reduce((a,b)=>a+b,0);while(kk<4&&r*tot>acc){kk++;acc+=sh[kk];}
      const ls=Math.log(Math.max(1,s));let best=-1,bd=9;for(const[vi,lh]of byKind[kk]){const e=Math.abs(ls-lh);if(e<bd){bd=e;best=vi;}}
      // nothing of that kind grows so tall or so small: the nearest of any kind that does
      if(bd>.55)for(const L of byKind)for(const[vi,lh]of L){const e=Math.abs(ls-lh)+.3;if(e<bd){bd=e;best=vi;}}
      TK[p*4]=hashJS(x,z,2)*255;TK[p*4+1]=hashJS(x,z,3)*255;TK[p*4+2]=hashJS(x,z,4)*255;TK[p*4+3]=best;this.IN[p]=!area||area.out(x,z)<MARGIN?1:0;}
    this.lastFar=null;}
  snow(){if(!this.T)return;const l=this.loadNow();this.settle(false);if(Math.abs(l-this.heavy)>.04){this.heavy=l;this.build();this.bake();}}
  era(place){this.T=place.ground.trees;this.prepare();}
  // the old way an era hands over its forest
  swap(T){this.T=T;this.prepare();}
  quality(q){const D=this.D=q.trees;this.morph[0].value.set(D.morph[0],D.morph[1]);this.imp.value.set(D.imp[0],D.imp[1],D.imp[2],D.far);this.cut.value=q.msaa?.02:.5;for(const m of this.mat)m.alphaToCoverage=!!q.msaa;this.lastFar=null;}
  // ---- every frame: which trees are drawn whole, which as pictures, which cast shadows
  frame(f){const D=this.D,c=f.cam.p,X=f.X||{},E=f.E;this.eye.value.set(c[0],c[1],c[2]);this.clear.value=X.clear||1.9;const to=X.to;
    if(to)this.to.value.set(to[0]-c[0],to[1]-c[1],to[2]-c[2],1);else this.to.value.set(0,0,1,0);
    const wl=Math.hypot(1,.35);this.wind.value.set(1/wl,.35/wl,f.t,Math.min(12,E?.wind||0)*.0006);this.pxk.value=2*Math.tan(f.fov/2)/Math.max(16,f.h||720);
    // the ground paints the forest beyond the pictures
    this.stage.shared.treeFar.value=D.far;
    for(const V of this.v){V.m0.n=0;V.m1.n=0;V.ms.n=0;}
    if(this.TD){this.near(f);this.far(f);}
    // a list with no trees isn't drawn at all (off the eye's layer, or the shadow maps'), save the first kind's, which keeps the shaders compiled
    const L=this.stage.LAYER;for(let i=0;i<NV;i++)for(const B of[this.v[i].m0,this.v[i].m1,this.v[i].ms]){B.g.instanceCount=B.n;B.mesh.layers[B.n||!i?'enable':'disable'](B===this.v[i].ms?L.shadow:L.see);
      if(B.n)for(const a of[B.a,B.k]){a.clearUpdateRanges();a.addUpdateRange(0,B.n*4);a.needsUpdate=true;}}}
  near(f){const D=this.D,TD=this.TD,TK=this.TK,IN=this.IN,cs=this.cs,cy=this.cy,W=this.W,H=W*32,c=f.cam.p,P=f.planes,L=this.stage.light,bx=L.box.value,R=handover(1e3,D)[1]+2,RS=D.shadow;
    const put=(B,p)=>{if(B.n>=B.cap)return;const o=B.n*4,q=p*4;B.a.array[o]=TD[q];B.a.array[o+1]=TD[q+1];B.a.array[o+2]=TD[q+2];B.a.array[o+3]=TD[q+3];B.k.array[o]=TK[q];B.k.array[o+1]=TK[q+1];B.k.array[o+2]=TK[q+2];B.k.array[o+3]=TK[q+3];B.n++;};
    // a tree can cast into the sun's box only if, seen along the sun, some of it falls within the box's sides
    const lx=L.bx.value,ly=L.by.value,half=f.q.shadow?L.B:L.B2,casts=(x,y,z,s)=>{const dx=x-bx.x,dz=z-bx.z,r=half+s*.25+1,b=dx*ly.x+(y-bx.y)*ly.y+dz*ly.z,t=b+s*ly.y;return Math.abs(dx*lx.x+dz*lx.z)<r&&Math.max(b,t)>-r&&Math.min(b,t)<r;};
    const seen=(x,y,z,r)=>{for(const p of P)if(p[0]*(x-c[0])+p[1]*(y-c[1])+p[2]*(z-c[2])<-r)return false;return true;};
    const x0=Math.min(c[0]-R,bx.x-RS),x1=Math.max(c[0]+R,bx.x+RS),z0=Math.min(c[2]-R,bx.z-RS),z1=Math.max(c[2]+R,bx.z+RS);
    const i0=Math.max(0,Math.floor((x0+H)/64)),i1=Math.min(W-1,Math.floor((x1+H)/64)),j0=Math.max(0,Math.floor((z0+H)/64)),j1=Math.min(W-1,Math.floor((z1+H)/64));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*W+i,a=cs[k],b=cs[k+1];if(a===b)continue;const cx=i*64-H+32,cz=j*64-H+32;
      const dc=Math.hypot(cx-c[0],cz-c[2]),ds=Math.hypot(cx-bx.x,cz-bx.z),view=dc<R+46&&seen(cx,(cy[k*2]+cy[k*2+1])/2,cz,46+(cy[k*2+1]-cy[k*2])/2),shade=ds<RS+46;if(!view&&!shade)continue;
      for(let p=a;p<b;p++){const q=p*4,x=TD[q],y=TD[q+1],z=TD[q+2],s=TD[q+3],V=this.v[TK[q+3]];
        if(shade&&Math.hypot(x-bx.x,z-bx.z)<RS&&casts(x,y,z,s))put(V.ms,p);
        if(!view)continue;const d=Math.hypot(x-c[0],y+s*.5-c[1],z-c[2]);if(d>handover(s,D)[1]+1||!seen(x,y+s*.5,z,s*.62))continue;
        if(d<D.morph[1]&&IN[p])put(V.m0,p);else put(V.m1,p);}}}
  // the pictures change slowly, so they are only gathered again after a real move or turn: far squares first, so nearer pictures lie over them
  far(f){const D=this.D,c=f.cam.p,fw=f.cam.f,hl=Math.hypot(fw[0],fw[2]),fx=hl>.2?fw[0]/hl:0,fz=hl>.2?fw[2]/hl:0,l=this.lastFar;
    if(l&&Math.hypot(l.x-c[0],l.z-c[2])<10&&Math.abs(l.y-c[1])<30&&fx*l.fx+fz*l.fz>.97&&(hl>.2)===l.flat)return;
    this.lastFar={x:c[0],y:c[1],z:c[2],fx,fz,flat:hl>.2};
    const W=this.W,H=W*32,cs=this.cs,R=D.far,near=D.imp[1]-46,asp=(f.w||16)/(f.h||9),half=Math.atan(Math.tan(f.fov/2)*asp)+.55,ch=Math.cos(Math.min(Math.PI,half)),list=this.flist||(this.flist=[]);list.length=0;
    const i0=Math.max(0,Math.floor((c[0]-R+H)/64)),i1=Math.min(W-1,Math.floor((c[0]+R+H)/64)),j0=Math.max(0,Math.floor((c[2]-R+H)/64)),j1=Math.min(W-1,Math.floor((c[2]+R+H)/64));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*W+i;if(cs[k]===cs[k+1])continue;const dx=i*64-H+32-c[0],dz=j*64-H+32-c[2],dc=Math.hypot(dx,dz);
      if(dc-46>R||dc+46<near)continue;if(hl>.2&&dc>60&&(dx*fx+dz*fz)/dc<Math.cos(Math.min(Math.PI,half+Math.atan(46/dc))))continue;list.push(Math.round(dc)*1e5+k);}
    list.sort((a,b)=>a-b);let n=0,m=0;for(;m<list.length;m++){const k=list[m]%1e5;const add=this.cs[k+1]-this.cs[k];if(n+add>CAP[3])break;n+=add;}
    // the nearest that fit, written farthest first
    const A=this.ia.array,K=this.ik.array;let o=0;for(let x=m-1;x>=0;x--){const k=list[x]%1e5,a=cs[k],b=cs[k+1];A.set(this.TD.subarray(a*4,b*4),o*4);K.set(this.TK.subarray(a*4,b*4),o*4);o+=b-a;}
    this.imesh.geometry.instanceCount=o;for(const a of[this.ia,this.ik]){a.clearUpdateRanges();a.addUpdateRange(0,Math.max(4,o*4));a.needsUpdate=true;}}
  dispose(){for(const V of this.v)for(const B of[V.m0,V.m1,V.ms])B.g.dispose();for(const m of[...this.mat,this.matS,this.impMat])m.dispose();this.atA.dispose();this.atB.dispose();this.imesh.geometry.dispose();}
}
