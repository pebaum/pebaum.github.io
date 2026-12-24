// Marks in the snow, and snow in the air near the skier (#15, #23).
//   Tracks: the grooves the skis press, exactly as deep as the body's own skis sink (js/skeleton.js), the holes of the poles and the dents of a fall.
//     They stay for the run: sharp near the skier, coarser further back, a soft line for the rest. They are kept on the CPU as well, so
//     depth(x, z) answers in metres what is drawn; the ground (ground.js) presses them into its shape and its light through field(stage).
//   Spray: powder off the skis in turns and in deep snow, puffs where a body lands, snow shaken off trees. It settles back as loose snow.
// js/game.js calls both as it called today's (js/fx.js): tracks.add(s, pow), dent(p, r, D), wipe(), tracks.old = null;
// spray.ski(s, pow, dt), puff(p, v, k, g), shed(x, y, z, size, k), step(dt, wind), and fills spray.d with 0.
import * as THREE from 'three/webgpu';
import {Fn,If,float,vec2,vec4,texture,uniform,max,abs,clamp,exp,mix,dFdx,dFdy,select} from 'three/tsl';

const cl=(x,a,b)=>x<a?a:x>b?b:x,ssj=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// The shape across a groove, in metres: a floor as wide as the ski, walls that lean out as the snow gets deeper, a low rim of snow pushed up beside it.
// d: distance from the groove's middle line, w: half the floor, D: depth, soft: blurred over this width (a vertex or a pixel)
// The rim ends at w + wall + 2.6 rim widths, well inside what a stamp reaches, so the distances it is drawn from are always true there.
export function groove(d,w,D,soft=0){if(!(D>0))return 0;const wall=.006+.55*D,a=w-soft*.5,b=w+wall+soft*.5,t=ssj(a,b,d),bw=.015+.35*D,z=(d-w-wall-.6*bw)/bw,end=w+wall+2.6*bw;
  return -D*(1-t)+.2*D*bw/(bw+soft)*Math.exp(-z*z)*(1-ssj(end-1.4*bw,end,d));}
// the same in the shader, with its slope across: vec2(height, d height / d d)
const grooveN=(d,w,D,soft)=>{const wall=D.mul(.55).add(.006),a=w.sub(soft.mul(.5)),ba=wall.add(soft),q=clamp(d.sub(a).div(ba),0,1),t=q.mul(q).mul(q.mul(-2).add(3)),dt=q.mul(q.oneMinus()).mul(6).div(ba);
  const bw=D.mul(.35).add(.015),z=d.sub(w).sub(wall).sub(bw.mul(.6)).div(bw),e0=w.add(wall).add(bw.mul(1.2)),tq=clamp(d.sub(e0).div(bw.mul(1.4)),0,1),tp=tq.mul(tq).mul(tq.mul(-2).add(3)).oneMinus();
  const e=exp(z.mul(z).negate()).mul(D.mul(.2).mul(bw).div(bw.add(soft))).mul(tp);
  return vec2(D.mul(t.oneMinus()).negate().add(e),D.mul(dt).sub(e.mul(z).mul(2).div(bw)));};

// Three squares of marks that follow the skier and wrap around (a texel is the world cell with the same index modulo the size):
// 2 cm near the skier and 8 cm for the last tens of metres, each texel holding the distance to the nearest groove's middle line, its half floor and its depth,
// so the edge is worked out again for every pixel and never shows the texels; and 1 m for the rest of the run, holding how deep the marks are on average.
// The fourth byte is loose snow lying there, thrown by the skis or settled spray.
const N=1024,BLK=64,DMAX=.5,WMAX=.4,DEEP=.6;
const enc=D=>Math.round(Math.sqrt(cl(D/DEEP,0,1))*255),dec=v=>v*v*DEEP;   // depth in a byte: fine steps for the shallow grooves of hard snow
class Level{
  constructor(cell,name,line){this.cell=cell;this.line=line;this.size=N*cell;this.half=this.size/2;this.a=new Uint8Array(N*N*4);this.dirty=new Uint8Array((N/BLK)**2);this.nd=0;this.c=null;
    // how far from the skier this level is drawn: it re-centres in whole blocks once the skier is a quarter of the way to its edge
    this.reach=this.half*.75-BLK*cell;this.band=Math.max(.8,this.reach*.12);
    const t=this.tex=new THREE.DataTexture(this.a,N,N,THREE.RGBAFormat,THREE.UnsignedByteType);t.name=name;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;
    this.clear();}
  clear(){const a=this.a;if(this.line)a.fill(0);else for(let i=0;i<a.length;i+=4){a[i]=255;a[i+1]=a[i+2]=a[i+3]=0;}this.full=true;this.dirty.fill(0);this.nd=0;}
  mark(i,j){const b=((j&(N-1))>>6)*(N/BLK)+((i&(N-1))>>6);if(!this.dirty[b]){this.dirty[b]=1;this.nd++;}}
  // keep the square around x, z: move in whole blocks, and clear what comes in on the far side
  follow(x,z){const s=this.cell*BLK;if(!this.c){this.c=[Math.round(x/s)*s,Math.round(z/s)*s];return;}
    for(const k of[0,1]){const p=k?z:x,d=p-this.c[k];if(Math.abs(d)<this.half*.25)continue;const nc=Math.round(p/s)*s,sh=Math.round((nc-this.c[k])/this.cell);
      if(Math.abs(sh)>=N){this.clear();this.c[k]=nc;continue;}
      // world cells that enter: from the old far edge to the new one
      const lo=Math.round((this.c[k]-this.half)/this.cell),a=sh>0?lo+N:lo+sh,b=sh>0?lo+N+sh:lo,A=this.a;
      for(let q=a;q<b;q++){const t=q&(N-1);for(let r=0;r<N;r++){const o=k?(t*N+r)*4:(r*N+t)*4;if(this.line){A[o]=A[o+1]=A[o+2]=A[o+3]=0;}else{A[o]=255;A[o+1]=A[o+2]=A[o+3]=0;}}
        for(let r=0;r<N;r+=BLK)k?this.mark(r,t):this.mark(t,r);}
      this.c[k]=nc;}}
  // bilinear, as the graphics chip filters it: four bytes at world x, z
  at(x,z,o){const u=x/this.cell-.5,v=z/this.cell-.5,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,A=this.a,p=k=>((((j+(k>>1))&(N-1))*N+((i+(k&1))&(N-1)))*4);
    const p0=p(0),p1=p(1),p2=p(2),p3=p(3);for(let c=0;c<4;c++)o[c]=((A[p0+c]*(1-f)+A[p1+c]*f)*(1-g)+(A[p2+c]*(1-f)+A[p3+c]*f)*g)/255;return o;}
}

export class TrackField{
  constructor(stage){this.stage=stage;this.L=[new Level(.02,'tracks: near',0),new Level(.08,'tracks: behind',0),new Level(1,'tracks: the run',1)];
    this.ctr=uniform(new THREE.Vector2(1e7,1e7));this.fc=[1e7,1e7];this.q=new Float32Array(4);this.any=false;
    const sd=this.stg=new THREE.DataTexture(new Uint8Array(BLK*BLK*4),BLK,BLK,THREE.RGBAFormat,THREE.UnsignedByteType);sd.name='tracks: upload';sd.generateMipmaps=false;
    this.box=new THREE.Box2(new THREE.Vector2(0,0),new THREE.Vector2(BLK,BLK));this.to=new THREE.Vector2();}
  follow(x,z){for(const l of this.L)l.follow(x,z);}
  // where the levels are drawn from: the skier at this frame (the same for depth() and the picture)
  centre(x,z){this.fc[0]=x;this.fc[1]=z;this.ctr.value.set(x,z);}
  // a groove from a to b: half floor w, depth D, loose snow thrown beside it (0..1)
  stamp(ax,az,bx,bz,w,D,loose=0){if(!(D>0))return;this.any=true;const wall=.006+.55*D,bw=.015+.35*D,end=w+wall+2.6*bw,ex=bx-ax,ez=bz-az,l2=ex*ex+ez*ez,ew=enc(D),ww=Math.round(cl(w/WMAX,0,1)*255);
    for(const L of this.L){if(!L.c)continue;const c=L.cell,R=L.line?c*1.2:Math.min(DMAX-.01,end+2*c),i0=Math.floor((Math.min(ax,bx)-R)/c),i1=Math.ceil((Math.max(ax,bx)+R)/c),j0=Math.floor((Math.min(az,bz)-R)/c),j1=Math.ceil((Math.max(az,bz)+R)/c);
      const lo0=L.c[0]-L.half,lo1=L.c[1]-L.half,A=L.a;if(i1*c<lo0||i0*c>lo0+L.size||j1*c<lo1||j0*c>lo1+L.size)continue;
      const I0=Math.max(i0,Math.ceil(lo0/c)),I1=Math.min(i1,Math.floor((lo0+L.size)/c)-1),J0=Math.max(j0,Math.ceil(lo1/c)),J1=Math.min(j1,Math.floor((lo1+L.size)/c)-1);
      for(let j=J0;j<=J1;j++){const z=(j+.5)*c;for(let i=I0;i<=I1;i++){const x=(i+.5)*c,t=l2>1e-12?cl(((x-ax)*ex+(z-az)*ez)/l2,0,1):0,dx=x-ax-ex*t,dz=z-az-ez*t,d=Math.sqrt(dx*dx+dz*dz),o=(((j&(N-1))*N)+(i&(N-1)))*4;let ch=false;
        if(L.line){const cov=Math.min(1,1.6*(w+.5*wall)/c)*(1-ssj(c*.25,c*.95,d));if(cov<=0)continue;const v=enc(D*cov);if(v>A[o]){A[o]=v;ch=true;}
          const q=Math.round(loose*cov*120);if(q>A[o+3]){A[o+3]=q;ch=true;}if(ch)L.mark(i,j);continue;}
        if(d>R)continue;const dv=Math.round(d/DMAX*255);
        // the nearest groove gives the shape; where two are as near, the deeper
        if(dv<A[o]||(dv===A[o]&&ew>A[o+2])){A[o]=dv;A[o+1]=ww;A[o+2]=ew;ch=true;}
        if(loose>0&&d>w){const q=Math.round(loose*255*Math.exp(-(((d-w-wall)/(bw*2.2))**2)));if(q>A[o+3]){A[o+3]=q;ch=true;}}
        if(ch)L.mark(i,j);}}}}  // snow thrown on the snow: brighter, lumpier ground
  sprinkle(x,z,a){for(const L of this.L){if(!L.c||L.line&&a<.02)continue;const c=L.cell,i=Math.floor(x/c),j=Math.floor(z/c),lo0=L.c[0]-L.half,lo1=L.c[1]-L.half;if(x<lo0||z<lo1||x>=lo0+L.size||z>=lo1+L.size)continue;
    const o=(((j&(N-1))*N)+(i&(N-1)))*4,q=Math.min(255,L.a[o+3]+Math.round(a*(L.line?60:255)));if(q!==L.a[o+3]){L.a[o+3]=q;L.mark(i,j);}}}
  wipe(){for(const L of this.L){L.clear();L.c=null;}this.any=false;}
  // which level draws a point, the same sums as the shader: the finest that reaches it, fading over a band
  weights(x,z,o){const L=this.L,dx=Math.abs(x-this.fc[0]),dz=Math.abs(z-this.fc[1]),m=Math.max(dx,dz);for(let k=0;k<3;k++)o[k]=L[k].c?1-ssj(L[k].reach-L[k].band,L[k].reach,m):0;return o;}
  // the snow surface at x, z, in metres below untouched snow (negative on a rim of pushed-up snow). What the picture shows, at its finest
  depth(x,z){if(!this.any)return 0;const L=this.L,w=this.weights(x,z,this.w3||(this.w3=[0,0,0])),q=this.q;let h=0;
    if(w[2]>0){L[2].at(x,z,q);h=-dec(q[0])*w[2];}
    for(const k of[1,0])if(w[k]>0){L[k].at(x,z,q);h=h+(groove(q[0]*DMAX,q[1]*WMAX,dec(q[2]),0)-h)*w[k];}
    return -h;}
  // loose snow at x, z, 0..1
  loose(x,z){const L=this.L,w=this.weights(x,z,this.w3||(this.w3=[0,0,0])),q=this.q;let a=0;for(const k of[2,1,0])if(w[k]>0){L[k].at(x,z,q);a=a+(q[3]-a)*w[k];}return a;}
  // send what changed to the graphics chip, a block at a time
  upload(R){for(const L of this.L){if(L.full||L.nd>40){L.tex.needsUpdate=true;L.full=false;L.dirty.fill(0);L.nd=0;continue;}if(!L.nd)continue;
      const S=this.stg.image.data,A=L.a,nb=N/BLK;
      for(let b=0;b<L.dirty.length;b++){if(!L.dirty[b])continue;L.dirty[b]=0;const bx=(b%nb)*BLK,by=(b/nb|0)*BLK;
        for(let r=0;r<BLK;r++)S.set(A.subarray(((by+r)*N+bx)*4,((by+r)*N+bx+BLK)*4),r*BLK*4);
        this.stg.needsUpdate=true;this.to.set(bx,by);R.copyTextureToTexture(this.stg,L.tex,this.box,this.to);}
      L.nd=0;}}
  // ---------- in the shader
  // the marks at ground point p, in a vertex: their height, blurred over soft metres (the spacing of the vertices). Each level is read only inside its reach
  vertex(p,soft){const L=this.L,c=this.ctr,m=max(abs(p.x.sub(c.x)),abs(p.y.sub(c.y))).toVar(),k=i=>float(1).sub(clampS(L[i].reach-L[i].band,L[i].reach,m)),h=float(0).toVar();
    If(m.lessThan(L[2].reach),()=>{const x=texture(L[2].tex,p.div(L[2].size)).level(0).x;h.assign(x.mul(x).mul(-DEEP).mul(k(2)));});
    for(const i of[1,0])If(m.lessThan(L[i].reach),()=>{const r=texture(L[i].tex,p.div(L[i].size)).level(0).toVar();h.assign(mix(h,grooveN(r.x.mul(DMAX),r.y.mul(WMAX),r.z.mul(r.z).mul(DEEP),soft.max(L[i].cell)).x,k(i)));});
    return h;}
  // the run's soft line far behind, in a vertex: vec4(height, slope x, slope z, loose snow), already faded in by distance from the skier.
  // The ground spreads it over its triangles, so the pixel shader keeps its textures for the near marks
  line(p){return Fn(()=>{const L=this.L[2],c=this.ctr,m=max(abs(p.x.sub(c.x)),abs(p.y.sub(c.y))).toVar(),e=L.cell,o=vec4(0).toVar();
    If(m.lessThan(L.reach),()=>{const at=q=>texture(L.tex,q.div(L.size)).level(0),v=at(p).toVar(),h=x=>x.mul(x).mul(-DEEP),h0=h(v.x).toVar();
      o.assign(vec4(h0,h(at(p.add(vec2(e,0))).x).sub(h0).div(e),h(at(p.add(vec2(0,e))).x).sub(h0).div(e),v.w).mul(float(1).sub(clampS(L.reach-L.band,L.reach,m))));});
    return o;})();}
  // the marks at p, in a pixel: height, slope (d height / dx, dz) and loose snow, from the two sharp levels over the soft line (ln, from line()).
  // dpx, dpy: how p changes from pixel to pixel. Call it outside branches
  pixel(p,dpx,dpy,soft,ln){const L=this.L,c=this.ctr,m=max(abs(p.x.sub(c.x)),abs(p.y.sub(c.y))).toVar(),k=[0,1].map(i=>float(1).sub(clampS(L[i].reach-L[i].band,L[i].reach,m)).toVar());
    // each level is read to 3 m past its reach (where it counts for nothing), so the slope from pixel to pixel is sound wherever it counts.
    // v: the distance from a groove, the height, its change with that distance, loose snow; where not read, an untouched spot
    const v=[0,1].map(i=>{const o=vec4(DMAX,0,0,0).toVar();If(m.lessThan(L[i].reach+3),()=>{const r=texture(L[i].tex,p.div(L[i].size)).level(0).toVar(),d=r.x.mul(DMAX),q=grooveN(d,r.y.mul(WMAX),r.z.mul(r.z).mul(DEEP),soft.max(L[i].cell*.5)).toVar();o.assign(vec4(d,q.x,q.y,r.w));});return o;});
    const det=dpx.x.mul(dpy.y).sub(dpx.y.mul(dpy.x)),dt=select(abs(det).lessThan(1e-14),float(1e-14),det).toVar();
    const grad=x=>{const vx=dFdx(x),vy=dFdy(x);return vec2(dpy.y.mul(vx).sub(dpx.y.mul(vy)),dpx.x.mul(vy).sub(dpy.x.mul(vx))).div(dt);};
    const lv=i=>({h:v[i].y,g:grad(v[i].x).mul(v[i].z)});
    const A=lv(0),B=lv(1),h=mix(mix(ln.x,B.h,k[1]),A.h,k[0]),g=mix(mix(ln.yz,B.g,k[1]),A.g,k[0]),loose=mix(mix(ln.w,v[1].w,k[1]),v[0].w,k[0]);
    return{h,g,loose,near:k[0]};}
}const clampS=(a,b,x)=>{const t=clamp(x.sub(a).div(b-a),0,1);return t.mul(t).mul(t.mul(-2).add(3));};
const FIELDS=new WeakMap();
// the marks of a stage, made by whichever part asks first
export function field(stage){let f=FIELDS.get(stage);if(!f){f=new TrackField(stage);FIELDS.set(stage,f);}return f;}

// ---------- the part the game calls
const _ski=()=>({c:[0,0,0],f:[0,0,1],r:[1,0,0],u:[0,1,0],tail:.84,tip:.91,w:.05,sink:0,on:true});
export class Tracks{
  static id='tracks';
  constructor(stage){this.stage=stage;this.F=field(stage);this.old=null;this.sk=[_ski(),_ski()];this.nsk=0;this.prev=[[0,0],[0,0]];this.pow=0;}
  // the body's skis: its own list when it has one, else read from the ski parts it posed
  skis(s){const B=this.stage.part?.body,own=B&&B.skis;if(own){this.nsk=own.length;return own;}const o=this.sk;let n=0;
    if(B&&B.parts)for(const q of B.parts){if(q[0]!=='ski'||n>1)continue;const m=q[1],k=o[n++];k.c[0]=m[12];k.c[1]=m[13];k.c[2]=m[14];k.r[0]=m[0];k.r[1]=m[1];k.r[2]=m[2];k.f[0]=m[4];k.f[1]=m[5];k.f[2]=m[6];k.u[0]=m[8];k.u[1]=m[9];k.u[2]=m[10];k.sink=B.sinkD||0;k.on=!(s&&s.air>0);}
    this.nsk=n;return o;}
  // one step of skiing. Each ski's groove follows the path of the point under the boot, as wide as the ski, so its edges run as smooth as the
  // skiing; a ski sliding sideways sweeps wider. The first step after standing still or landing presses the whole ski in.
  add(s,pow){this.pow=pow;const sk=this.skis(s),ns=this.nsk;if(ns<2||s.air>0||s.down){this.old=null;return;}const F=this.F;F.follow(s.x[0],s.x[2]);
    const P=this.prev,old=this.old,n=s.n||[0,1,0];
    for(let e=0;e<ns&&e<2;e++){const q=sk[e],p=P[e];if(!q.on)continue;const fl=Math.hypot(q.f[0],q.f[2])||1,fx=q.f[0]/fl,fz=q.f[2]/fl,cx=q.c[0],cz=q.c[2],D=Math.max(0,q.sink);
      // a ski on its edge cuts a narrower groove
      const edge=Math.abs(q.r[0]*n[0]+q.r[1]*n[1]+q.r[2]*n[2]),w=(q.w||.05)*(1-.45*Math.min(1,edge*2.2)),loose=Math.min(1,(s.spray||0)*.06)*(.3+pow);
      const mx=cx-p[0],mz=cz-p[1],m=Math.hypot(mx,mz);
      if(!old||m>2.5){F.stamp(cx-fx*q.tail,cz-fz*q.tail,cx+fx*.42,cz+fz*.42,w,D,loose);}
      else if(m>1e-4){const side=Math.abs(mx*fz-mz*fx)/m;F.stamp(p[0],p[1],cx,cz,w+side*.42,D,loose);}
      p[0]=cx;p[1]=cz;}
    this.old=true;}  // a round dent: a pole's tip, or a body landing
  dent(p,r,D){const F=this.F;F.follow(p[0],p[2]);F.stamp(p[0],p[2],p[0],p[2],r*.55,D,r>.2?.6:.15);}
  wipe(){this.F.wipe();this.old=null;}
  // the metres the snow surface lies below untouched snow at x, z, as drawn: exactly the ski's sink right under a ski; negative on the rims
  depth(x,z){return this.F.depth(x,z);}
  frame(f){const s=f.X?.s||f.s,F=this.F;if(s){F.follow(s.x[0],s.x[2]);F.centre(s.x[0],s.x[2]);}F.upload(this.stage.renderer);}
  dispose(){for(const L of this.F.L)L.tex.dispose();this.F.stg.dispose();}
}

// ---------- spray (being built: it keeps the calls the game makes)
export class Spray{
  static id='spray';
  constructor(stage){this.stage=stage;this.n=3600;this.d=new Float32Array(this.n*10);this.k=0;this.c=0;this.e=null;}
  ski(){}
  puff(){}
  shed(){}
  step(){}
  frame(){}
}