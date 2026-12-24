// The snow as numbers: how high it lies, which way it slopes, how soft it is and where the trees stand.
// The picture is drawn from the same maps, so what you see is what you ski on.
const cl=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// the larger or smaller of two, rounded over k where they meet
const smax=(a,b,k)=>{const t=Math.max(k-Math.abs(a-b),0)/k;return Math.max(a,b)+t*t*k*.25;},smin=(a,b,k)=>{const t=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-t*t*k*.25;};
// how far round a lift's ramp the snow may be built up or dug away (fading out from RAMP_FADE: on ground steeper than a ramp's face no crew builds on),
// and how far from a building's yard a ramp may start to pile it, in metres
const RAMP_FADE=9,RAMP_REACH=14,KEEP=4;
export const PN=256,PSIZE=64;                      // soft shapes the wind leaves: one square tile of 64 m, repeated
export function pillows(){                         // height and slopes, smooth at the edges
  const n=PN,h=new Float32Array(n*n);let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  for(const[c,a]of[[7,.52],[13,.30],[29,.10],[61,.03]]){const g=[];for(let i=0;i<c*c;i++){const t=rnd()*6.2832;g.push([Math.cos(t),Math.sin(t)]);}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const u=i/n*c,v=j/n*c,x=u|0,y=v|0,p=u-x,q=v-y,F=t=>t*t*t*(t*(t*6-15)+10),G=(X,Y,P,Q)=>{const k=g[(Y%c)*c+X%c];return k[0]*P+k[1]*Q;};
      const A=G(x,y,p,q),B=G(x+1,y,p-1,q),C=G(x,y+1,p,q-1),D=G(x+1,y+1,p-1,q-1),fu=F(p),fv=F(q);h[j*n+i]+=a*1.6*((A+(B-A)*fu)*(1-fv)+(C+(D-C)*fu)*fv);}}
  const o=new Float32Array(n*n*4),w=k=>(k+n)%n;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*4;o[k]=h[j*n+i];o[k+1]=(h[j*n+w(i+1)]-h[j*n+w(i-1)])*n/(2*PSIZE);o[k+2]=(h[w(j+1)*n+i]-h[w(j-1)*n+i])*n/(2*PSIZE);}
  return{h,o};}
function blur(src,n,r,tmp){                        // three quick box blurs make a smooth one
  let a=src;const out=new Float32Array(n*n);const b=tmp||new Float32Array(n*n);
  for(let pass=0;pass<3;pass++){const k=1/(2*r+1);
    for(let j=0;j<n;j++){const o=j*n;let s=0;for(let i=-r;i<=r;i++)s+=a[o+cl(i,0,n-1)];for(let i=0;i<n;i++){b[o+i]=s*k;s+=a[o+Math.min(n-1,i+r+1)]-a[o+Math.max(0,i-r)];}}
    const col=new Float64Array(n);for(let j=-r;j<=r;j++){const o=cl(j,0,n-1)*n;for(let i=0;i<n;i++)col[i]+=b[o+i];}
    for(let j=0;j<n;j++){const o=j*n,p=Math.min(n-1,j+r+1)*n,q=Math.max(0,j-r)*n;for(let i=0;i<n;i++){out[o+i]=col[i]*k;col[i]+=b[p+i]-b[q+i];}}
    a=out;}
  return out;}
export class Ground{
  constructor(maps,trees){Object.assign(this,maps);this.m=maps;this.trees=trees;this.pil=pillows();this.ph=this.pil.h;this.H=this.size*this.cell/2;this.depth(.5);if(trees)this.plant();}
  // snow: 0 thin early season .. 1 the deepest winter. It settles into hollows and rounds everything off, but slides off cliffs.
  depth(s){this.snow=s;this.laid=(this.laid||0)+1;const n=this.size,b=this.bare,N=n*n;this.base=.5+3.6*s;this.powder=.06+.95*Math.pow(s,1.4);const tight=blur(b,n,1),wide=blur(b,n,s>.66?4:s>.33?3:2);const h=this.heights=new Float32Array(N),su=this.surface,q=su.w,f=n/q,k=.30+.62*s;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=j*n+i,rk=su.data[((j/f|0)*q+(i/f|0))*4]/255,w=wide[o],t=tight[o];const d=w-t,fill=t+d*k*(1-.55*rk)+this.base*(1-.8*rk)*(1+.35*Math.max(-1,Math.min(1,d*.5)));h[o]=fill;}
    if(this.pads)this.plow();if(this.lane)this.dig();this.amp=.35+.75*s;
    // what stands on the snow (a hut on its posts) reaches as far above it as before
    if(this.solids)for(const q of this.solids)if(q.above)q.top=this.height(q.x,q.z)+q.above;return h;}
  spline(x,z){const m=this.heights,n=this.size,cell=this.cell;const u=x/cell+n/2-.5,v=z/cell+n/2-.5,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
    const a0=(1-f)**3/6,a1=(3*f*f*f-6*f*f+4)/6,a2=(-3*f*f*f+3*f*f+3*f+1)/6,a3=f*f*f/6,b0=(1-g)**3/6,b1=(3*g*g*g-6*g*g+4)/6,b2=(-3*g*g*g+3*g*g+3*g+1)/6,b3=g*g*g/6;let h=0;
    for(let k=0;k<4;k++){const r=cl(j-1+k,0,n-1)*n;h+=(k===0?b0:k===1?b1:k===2?b2:b3)*(m[r+cl(i-1,0,n-1)]*a0+m[r+cl(i,0,n-1)]*a1+m[r+cl(i+1,0,n-1)]*a2+m[r+cl(i+2,0,n-1)]*a3);}return h;}
  pillow(x,z){const n=PN,u=x/PSIZE*n,v=z/PSIZE*n,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,a=this.ph,i0=i&n-1,i1=i+1&n-1,j0=(j&n-1)*n,j1=(j+1&n-1)*n;return(a[j0+i0]*(1-f)+a[j0+i1]*f)*(1-g)+(a[j1+i0]*(1-f)+a[j1+i1]*f)*g;}
  surf(c,x,z){const s=this.surface,n=s.w,k=this.size*this.cell/n,u=cl(x/k+n/2-.5,0,n-1.001),v=cl(z/k+n/2-.5,0,n-1.001),i=u|0,j=v|0,f=u-i,g=v-j,o=(j*n+i)*4+c,r=n*4,d=s.data;return((d[o]*(1-f)+d[o+4]*f)*(1-g)+(d[o+r]*(1-f)+d[o+r+4]*f)*g)/255;}
  height(x,z){const p=this.pillow(x,z)*this.amp;return this.spline(x,z)+(this.flat?p*(1-this.flatAt(x,z)):p);}
  // the ground under the snow, levelled where an era has built
  bareAt(x,z){const n=this.size,c=this.cell,b=this.bare,u=cl(x/c+n/2-.5,0,n-1.001),v=cl(z/c+n/2-.5,0,n-1.001),i=u|0,j=v|0,f=u-i,g=v-j,o=j*n+i;return(b[o]*(1-f)+b[o+1]*f)*(1-g)+(b[o+n]*(1-f)+b[o+n+1]*f)*g;}
  // how plowed the snow is here, 0 to 1: the wind's soft shapes don't lie on a plowed road
  flatAt(x,z){const n=this.size,c=this.cell,b=this.flat,u=cl(x/c+n/2-.5,0,n-1.001),v=cl(z/c+n/2-.5,0,n-1.001),i=u|0,j=v|0,f=u-i,g=v-j,o=j*n+i;return((b[o]*(1-f)+b[o+1]*f)*(1-g)+(b[o+n]*(1-f)+b[o+n+1]*f)*g)/255;}
  rock(x,z){return this.surf(0,x,z);}
  // ---------- trees
  plant(){const T=this.trees,r=T.raw,n=T.n,H=this.H;const c=this.tc=8,W=this.tw=Math.ceil(2*H/c),head=this.head=new Int32Array(W*W).fill(-1),next=this.next=new Int32Array(n);T.x=new Float32Array(n);T.z=new Float32Array(n);T.s=new Float32Array(n);
    for(let i=0;i<n;i++){const x=T.x[i]=r[i*4]/10-H,z=T.z[i]=r[i*4+1]/10-H;T.s[i]=r[i*4+2]/100;const k=((z+H)/c|0)*W+((x+H)/c|0);next[i]=head[k];head[k]=i;}}
  near(x,z,R,f){if(!this.trees)return;const c=this.tc,W=this.tw,H=this.H,T=this.trees;const a=Math.max(0,(x-R+H)/c|0),b=Math.min(W-1,(x+R+H)/c|0),p=Math.max(0,(z-R+H)/c|0),q=Math.min(W-1,(z+R+H)/c|0);
    for(let j=p;j<=q;j++)for(let i=a;i<=b;i++)for(let k=this.head[j*W+i];k>=0;k=this.next[k]){const dx=T.x[k]-x,dz=T.z[k]-z,d=dx*dx+dz*dz;if(d<R*R)f(k,Math.sqrt(d),dx,dz,T.s[k]);}}
  // ---------- an era: level ground under stations, buildings and lots, plowed roads, and solid things in the snow. The untouched mountain has none of it.
  // A pad: {pts, w: half width along a line, or 0 for an area; y, or ys with one level per point of a line: the bare ground there; soft: metres to blend back into the hill; plow: snow left after plowing, or null where it lies as anywhere; bank, edge: the plowed snow thrown along its sides}
  level(pads){if(this.bare0)this.bare=this.bare0;this.bare0=null;this.flat=null;this.keep=null;this.pads=pads&&pads.length?pads:null;if(!this.pads)return;this.bare0=this.bare;const b=this.bare=this.bare0.slice();
    for(const p of this.pads)this.each(p,p.soft||0,(o,d,y)=>{const w=d<=0?1:1-ss(0,p.soft,d);b[o]+=(y-b[o])*w;});
    // round a building the snow lies as it would, whatever a lift's ramp nearby needs: nothing is piled against its doors
    const K=this.keep=new Uint8Array(b.length);for(const p of this.pads)if(p.what==='building')this.each(p,KEEP,(o,d)=>{K[o]=Math.max(K[o],(d<=0?1:1-ss(0,KEEP,d))*255);});}
  // plowing only ever takes snow away: where it lies thinner than a pad's plow depth, it stays as it lies
  plow(){const h=this.heights,b=this.bare,N=h.length,inn=this.pm&&this.pm.length===N?this.pm.fill(0):this.pm=new Uint8Array(N),F=this.flat=new Uint8Array(N),banks=[];
    // groomed ground, as at a lift's loading ramp: the snow lies as deep as anywhere, without the wind's soft shapes
    for(const p of this.pads)if(p.groom&&p.plow==null)this.each(p,p.soft||0,(o,d)=>{F[o]=Math.max(F[o],(d<=0?1:1-ss(0,p.soft,d))*255);});
    for(const p of this.pads){if(p.plow==null)continue;const e=p.edge??1.2;this.each(p,e,(o,d)=>{const flat=Math.min(b[o]+p.plow,h[o]);if(d<=0){h[o]=flat;inn[o]=1;F[o]=255;}else{const w=1-ss(0,e,d);h[o]+=(flat-h[o])*w;F[o]=Math.max(F[o],w*255);}});banks.push(p);}
    for(const p of banks){const e=p.edge??1.2,k=(p.bank??.3)*this.base;if(k>0)this.each(p,e+6,(o,d)=>{if(d>0&&!inn[o])h[o]+=k*Math.exp(-(((d-e-1.6)/1.9)**2));});}}
  // ---------- the lifts' lanes. Under a chair lift the snow may not come so near that the chairs or their riders' skis drag in it, and on the
  // loading and unloading ramps it lies just under the seat all along them, built up in a thin winter and dug down in a deep one, as lift crews do.
  // A lane: {a:[x,z] the bottom, u:[ux,uz] up the line, w: half the width of the chairs' path, s0 and step: where C starts and how far apart
  // its values are, C: the highest the snow may lie under the chairs, from c0 to c1 along the line, ramps: [{s0, s1, l0, l1, grade, run, steep}]:
  // a ramp's top lies at C from s0 to s1 along the line and from l0 to l1 across it (to the right, looking up). Round its top the snow keeps
  // within a slope of it, grade for the first run metres and steep beyond, so the ramp falls away until it meets the hill, as a built-up or dug-out one does}
  lanes(list){this.lane=list&&list.length?list:null;}
  dig(){const h=this.heights,n=this.size,c=this.cell,F=this.flat||(this.flat=new Uint8Array(h.length)),best=new Map();
    const cap=(q,s)=>{const f=cl((s-q.s0)/q.step,0,q.C.length-1.001),i=f|0;return q.C[i]+(q.C[i+1]-q.C[i])*(f-i);},end=q=>q.s0+q.step*(q.C.length-1);
    // every cell from sa to sb along a lane and within R of its line, with how far along it and how far to the right of it
    const cells=(q,sa,sb,R,f)=>{const[ax,az]=q.a,[ux,uz]=q.u,rx=-uz,rz=ux;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
      for(const s of[sa,sb])for(const l of[-R,R]){const x=ax+ux*s+rx*l,z=az+uz*s+rz*l;x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
      const i0=Math.max(0,Math.floor(x0/c+n/2-.5)),i1=Math.min(n-1,Math.ceil(x1/c+n/2-.5)),j0=Math.max(0,Math.floor(z0/c+n/2-.5)),j1=Math.min(n-1,Math.ceil(z1/c+n/2-.5));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5-n/2)*c,z=(j+.5-n/2)*c,dx=x-ax,dz=z-az,s=dx*ux+dz*uz,l=dx*rx+dz*rz;if(Math.abs(l)<=R&&s>=sa&&s<=sb)f(j*n+i,s,l);}};
    // the loading and unloading ramps first. A cell goes with the ramp it lies most within: d is how far outside the ramp's top, or below 0 how far inside.
    // On the top the snow lies at C; round it, it is built up or dug down only as far as it lies beyond the slope, which meets the hill with a rounded foot
    const M=RAMP_REACH;for(const q of this.lane)for(const p of q.ramps)cells(q,p.s0-M,p.s1+M,Math.max(-p.l0,p.l1)+M,(o,s,l)=>{const ds=Math.max(p.s0-s,s-p.s1),dl=Math.max(p.l0-l,l-p.l1),
      d=ds>0||dl>0?Math.hypot(Math.max(ds,0),Math.max(dl,0)):Math.max(ds,dl),b=best.get(o);if(!b||d<b[0])best.set(o,[d,cap(q,cl(s,p.s0,p.s1)),p]);});
    for(const[o,[d,y,p]]of best){const v=h[o];let t=y;if(d>0){const g=p.grade*Math.min(d,p.run)+p.steep*Math.max(0,d-p.run),k=Math.min(.8,g*.6)+1e-3;t=smin(smax(v,y-g,k),y+g,k);t+=(v-t)*ss(RAMP_FADE,RAMP_REACH,d);if(this.keep)t+=(v-t)*this.keep[o]/255;}
      if(d<=0||Math.abs(t-v)>.005){h[o]=t;F[o]=Math.max(F[o],(1-ss(0,6,Math.max(d,0)))*255);}}
    // then under every lift's chairs: no higher than its lane allows, with steep walls of snow beside a cut, and none of the wind's soft shapes
    for(const q of this.lane){const core=q.w+2*c;cells(q,q.s0-8,end(q)+8,q.w+2*c+8,(o,s,l)=>{if(s<q.c0||s>q.c1)return;l=Math.abs(l);const m=cap(q,s)+Math.max(0,l-core);if(h[o]>m){h[o]=m;F[o]=255;}else if(l<=core&&h[o]>m-1.3)F[o]=255;});}}
  // calls f(cell, signed distance, level) for every cell of the map within reach of a pad
  each(p,reach,f){const n=this.size,c=this.cell,P=p.pts,w=p.w||0;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const[x,z]of P){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}const m=w+reach+c;
    const i0=Math.max(0,Math.floor((x0-m)/c+n/2-.5)),i1=Math.min(n-1,Math.ceil((x1+m)/c+n/2-.5)),j0=Math.max(0,Math.floor((z0-m)/c+n/2-.5)),j1=Math.min(n-1,Math.ceil((z1+m)/c+n/2-.5));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5-n/2)*c,z=(j+.5-n/2)*c,q=w?online(P,x,z):inpoly(P,x,z),d=w?q.d-w:q.d;if(d<reach)f(j*n+i,d,p.ys?p.ys[q.i]+(p.ys[Math.min(q.i+1,P.length-1)]-p.ys[q.i])*q.t:p.y);}}
  // Solid things: {k:'post',x,z,r} or {k:'box',x,z,hw,hd,a}, each with y0 (its foot) and top. Anything whose top lies under the snow can be skied over.
  solid(list){this.solids=list&&list.length?list:null;this.sg=null;if(!this.solids)return;const c=this.sc=16,W=this.sw=Math.ceil(2*this.H/c),H=this.H,g=this.sg=new Map();
    this.solids.forEach((s,i)=>{const r=s.k==='post'?s.r:Math.hypot(s.hw,s.hd),a=Math.max(0,(s.x-r+H)/c|0),b=Math.min(W-1,(s.x+r+H)/c|0),p=Math.max(0,(s.z-r+H)/c|0),q=Math.min(W-1,(s.z+r+H)/c|0);for(let j=p;j<=q;j++)for(let k=a;k<=b;k++){const key=j*W+k;let L=g.get(key);if(!L)g.set(key,L=[]);L.push(i);}});this.stamp=new Uint32Array(this.solids.length);this.st=0;}
  // f(distance to its outline, negative inside; outward normal x and z; top; the thing) for every solid thing within R
  hard(x,z,R,f){const S=this.solids;if(!S)return;const c=this.sc,W=this.sw,H=this.H,a=Math.max(0,(x-R+H)/c|0),b=Math.min(W-1,(x+R+H)/c|0),p=Math.max(0,(z-R+H)/c|0),q=Math.min(W-1,(z+R+H)/c|0),st=++this.st;
    for(let j=p;j<=q;j++)for(let k=a;k<=b;k++){const L=this.sg.get(j*W+k);if(!L)continue;for(const i of L){if(this.stamp[i]===st)continue;this.stamp[i]=st;const s=S[i],dx=x-s.x,dz=z-s.z;let d,nx,nz;
      if(s.k==='post'){const l=Math.hypot(dx,dz);d=l-s.r;nx=l>1e-6?dx/l:1;nz=l>1e-6?dz/l:0;}
      else{const ca=Math.cos(s.a),sa=Math.sin(s.a),lx=dx*ca+dz*sa,lz=dz*ca-dx*sa,qx=Math.abs(lx)-s.hw,qz=Math.abs(lz)-s.hd;let ux=0,uz=0;
        if(qx>0||qz>0){const ox=Math.max(qx,0),oz=Math.max(qz,0);d=Math.hypot(ox,oz);ux=ox*(lx<0?-1:1)/d;uz=oz*(lz<0?-1:1)/d;}else if(qx>qz){d=qx;ux=lx<0?-1:1;}else{d=qz;uz=lz<0?-1:1;}nx=ux*ca-uz*sa;nz=ux*sa+uz*ca;}
      if(d<R)f(d,nx,nz,s.top,s);}}}
  // a spot to stand on, clear of trees and of anything solid standing above the snow
  free(x,z,push,reach=push-.2){let X=x,Z=z;this.near(x,z,reach,(k,d,dx,dz)=>{X-=dx/(d||1)*(push-d);Z-=dz/(d||1)*(push-d);});
    if(this.solids)for(let i=0;i<6;i++){let m=0;const y=this.height(X,Z);this.hard(X,Z,push,(d,nx,nz,top)=>{if(top<y+.3)return;X+=nx*(push-d);Z+=nz*(push-d);m=1;});if(!m)break;}return[X,Z];}
  // is this point inside something solid, give or take pad
  inside(x,y,z,pad=0){let hit=false;this.hard(x,z,pad,(d,nx,nz,top,s)=>{if(y<top+pad&&y>s.y0-pad)hit=true;});return hit;}
  // the camera stays out of buildings: from what it looks at (a) toward where it wants to be (b), it stops short of anything solid
  clip(a,b,pad=.4){if(!this.solids||this.inside(a[0],a[1],a[2],pad))return b;const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],n=Math.ceil(Math.hypot(dx,dy,dz)/.25);
    for(let i=1;i<=n;i++){const t=i/n;if(this.inside(a[0]+dx*t,a[1]+dy*t,a[2]+dz*t,pad)){const u=(i-1)/n;return[a[0]+dx*u,a[1]+dy*u,a[2]+dz*u];}}return b;}
}
// distance from a point to a closed outline, negative inside
function inpoly(P,x,z){let b=1e18,inn=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const[ax,az]=P[j],[bx,bz]=P[i];if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inn=!inn;const ex=bx-ax,ez=bz-az,t=cl(((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1),0,1),d=(ax+ex*t-x)**2+(az+ez*t-z)**2;if(d<b)b=d;}
  const d=Math.sqrt(b);return{d:inn?-d:d,i:0,t:0};}
// distance from a point to a line of points, with the segment and how far along it
export function online(P,x,z){let b=1e18,bi=0,bt=0;for(let i=0;i<P.length-1;i++){const[ax,az]=P[i],[bx,bz]=P[i+1],ex=bx-ax,ez=bz-az,t=cl(((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1),0,1),d=(ax+ex*t-x)**2+(az+ez*t-z)**2;if(d<b){b=d;bi=i;bt=t;}}
  return{d:Math.sqrt(b),i:bi,t:bt};}
