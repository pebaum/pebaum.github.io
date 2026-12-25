// What every part of the new picture reads about the mountain: its maps as textures, time, wind and snow,
// the height of the drawn ground, and which squares of ground are in view. How things are lit is in light.js.
import * as THREE from 'three/webgpu';
import {Fn,uniform,float,int,vec2,vec3,vec4,ivec2,texture,textureLoad,uv,attribute,positionGeometry,cameraPosition,If,mix,clamp,dot,length,max,abs,floor,fract,log2} from 'three/tsl';
import {PN,PSIZE} from '../ground.js';
import {noiseTex} from '../sky.js';

// a smooth step that also runs backwards when a > b, like ss() in today's shaders
export const ss=(a,b,x)=>{const t=clamp(float(x).sub(a).div(float(b).sub(a)),0,1);return t.mul(t).mul(t.mul(-2).add(3));};
export const h21=Fn(([q])=>{const p=fract(vec2(q).mul(vec2(123.34,345.45))).toVar();p.addAssign(dot(p,p.add(34.345)));return fract(p.x.mul(p.y));});
// a map's texture coordinate for a ground position, and a weight that falls to 0 at the map's edge
export const muv=(p,m)=>p.div(m.x.mul(m.y)).add(.5);
export const rim=(p,m,w)=>ss(0,w,m.x.mul(m.y).mul(.5).sub(max(abs(p.x),abs(p.y))).sub(m.y.mul(2)));
// heights read texel by texel, since 32-bit float textures can't be filtered everywhere
const bilOf=tex=>Fn(([p,m])=>{const u=clamp(p.div(m.y).add(m.x.mul(.5)).sub(.5),vec2(0),vec2(m.x.sub(1.001))).toVar(),i=floor(u),f=u.sub(i).toVar(),q=ivec2(i).toVar();
  const a=textureLoad(tex,q,0).r,b=textureLoad(tex,q.add(ivec2(1,0)),0).r,c=textureLoad(tex,q.add(ivec2(0,1)),0).r,d=textureLoad(tex,q.add(ivec2(1,1)),0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);});
// the same smooth curve as Ground.spline()
const bspOf=tex=>Fn(([p,m])=>{const u=p.div(m.y).add(m.x.mul(.5)).sub(.5).toVar(),i=floor(u),f=u.sub(i).toVar(),q=ivec2(i).toVar(),n=ivec2(int(m.x).sub(1)).toVar(),g=f.oneMinus().toVar();
  const w=(t,c)=>[c.mul(c).mul(c),t.mul(t).mul(t).mul(3).sub(t.mul(t).mul(6)).add(4),t.mul(t).mul(t).mul(-3).add(t.mul(t).mul(3)).add(t.mul(3)).add(1),t.mul(t).mul(t)].map(v=>v.div(6).toVar());
  const wx=w(f.x,g.x),wy=w(f.y,g.y);let h=float(0);
  for(let y=0;y<4;y++){let r=float(0);for(let x=0;x<4;x++)r=r.add(wx[x].mul(textureLoad(tex,clamp(q.add(ivec2(x-1,y-1)),ivec2(0),n),0).r));h=h.add(wy[y].mul(r));}return h;});
const v4=()=>uniform(new THREE.Vector4());
export const dataTex=(data,w,h,format,type,o={})=>{const t=new THREE.DataTexture(data,w,h,format,type);t.generateMipmaps=!!o.mip;t.minFilter=o.near?THREE.NearestFilter:o.mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;t.magFilter=o.near?THREE.NearestFilter:THREE.LinearFilter;
  if(o.rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;if(o.an)t.anisotropy=o.an;t.name=o.name||'';t.needsUpdate=true;return t;};
// new contents for a texture that shaders already hold: the same texture object, made again on the graphics chip when its size changes
export const fill=(t,data,w,h)=>{const im=t.image;if(im.width!==w||im.height!==h){t.image={data,width:w,height:h};t.dispose();}else im.data=data;t.needsUpdate=true;};
const half=a=>{const o=new Uint16Array(a.length);for(let i=0;i<a.length;i++)o[i]=THREE.DataUtils.toHalfFloat(a[i]);return o;};
// How far a square seems when choosing its size: the true distance near the eye, stretched up to 1 + a times from d0 to d1 metres, so the ground far off
// is drawn with fewer, larger triangles. Smaller ones would only shade the same pixels again along their edges. Shapes and colours within d0 don't change.
// The same sum chooses the squares in Patches.select and blends between their sizes in patchPosition, so neighbours of two sizes still meet.
// Off (a = 0) for now: it also coarsens the ski area's own far side, which keeps its detail (docs/draw.md)
export const WARP={a:0,d0:250,d1:2000};
// Past the ski area (js/area.js) the ground is only seen from 100 m or more away, except from the air in the menu. There a square's distance counts
// c metres more for every metre past the area's edge and the `keep` metres around it, so it is drawn coarser. Inside, nothing changes. The metres are
// added, not multiplied, so this distance grows at most 1 + c times as fast as the real one and squares of two sizes still meet
export const AREA={c:.5,keep:100};
const ssj=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export const lodDist=(d,W=WARP)=>d*(1+W.a*ssj(W.d0,W.d1,d));

export class Shared{
  constructor(stage){this.stage=stage;const place=stage.place,m=place.maps,G=place.ground;
    this.T=uniform(0);this.drift=uniform(new THREE.Vector2());this.snow=v4();this.treeline=uniform(1600);this.treeFar=uniform(2300);this.map=v4();this.mapM=v4();this.mapF=v4();
    this.W={...WARP};this.warp=uniform(new THREE.Vector3(this.W.a,this.W.d0,this.W.d1));this.A={...AREA};this.areaU=uniform(new THREE.Vector2(this.A.c,this.A.keep));
    // the maps
    this.tH=dataTex(G.heights,m.size,m.size,THREE.RedFormat,THREE.FloatType,{near:1,name:'snow height'});
    this.tFlat=dataTex(new Uint8Array(m.size*m.size),m.size,m.size,THREE.RedFormat,THREE.UnsignedByteType,{name:'plowed'});
    this.tBuilt=dataTex(new Uint8Array(4),1,1,THREE.RedFormat,THREE.UnsignedByteType,{name:'built height'});
    this.tMid=dataTex(m.mid,m.midSize,m.midSize,THREE.RedFormat,THREE.FloatType,{near:1,name:'middle height'});
    this.tFar=dataTex(m.far,m.farSize,m.farSize,THREE.RedFormat,THREE.FloatType,{near:1,name:'far height'});
    this.tSurf=dataTex(m.surface.data,m.surface.w,m.surface.h,THREE.RGBAFormat,THREE.UnsignedByteType,{mip:1,an:4,name:'surface'});
    this.tWood=m.wood?dataTex(m.wood.data,m.wood.w,m.wood.h,THREE.RedFormat,THREE.UnsignedByteType,{mip:1,an:4,name:'wood'}):dataTex(new Uint8Array(4),1,1,THREE.RedFormat,THREE.UnsignedByteType,{name:'wood'});
    this.tPil=dataTex(half(G.pil.o),PN,PN,THREE.RGBAFormat,THREE.HalfFloatType,{mip:1,rep:1,an:4,name:'wind shapes'});
    const nz=noiseTex();this.tNoise=dataTex(nz.o,nz.n,nz.n,THREE.RGBAFormat,THREE.UnsignedByteType,{mip:1,rep:1,an:4,name:'noise'});
    // the kinds of snow (js/snow.js): loose, hard, wet, groomed in rgba, n by n spots cell metres apart. Read at muv(p, mapS). Sent again whenever the game's map changes
    this.tSnow=dataTex(new Uint8Array(4),1,1,THREE.RGBAFormat,THREE.UnsignedByteType,{mip:1,an:4,name:'snow kinds'});this.mapS=v4();this.snowV=-1;
    // metres past the ski area's edge (js/area.js), below 0 inside, on the area's own grid. Read at muv(p, map) like the other maps of the mountain
    this.tOut=dataTex(half(new Float32Array([-1000])),1,1,THREE.RedFormat,THREE.HalfFloatType,{name:'past the ski area'});this.areaSeen=null;
    const nt=(n,name)=>{const t=new THREE.RenderTarget(n,n,{type:THREE.HalfFloatType,format:THREE.RGFormat,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,anisotropy:8});t.texture.name=name;return t;};
    this.nH=nt(m.size,'snow slopes');this.nMid=nt(m.midSize,'middle slopes');this.nFar=nt(m.farSize,'far slopes');
    // texture nodes for the parts
    this.surf=texture(this.tSurf);this.N=texture(this.nH.texture);this.midN=texture(this.nMid.texture);this.farN=texture(this.nFar.texture);this.wood=texture(this.tWood);this.pil=texture(this.tPil);this.noise=texture(this.tNoise);this.flat=texture(this.tFlat);this.built=texture(this.tBuilt);this.snowMap=texture(this.tSnow);
    this.PS=PSIZE;this.pilAt=.5/PN;this.bilH=bilOf(this.tH);this.bspH=bspOf(this.tH);this.bilMid=bilOf(this.tMid);this.bilFar=bilOf(this.tFar);
    // the height of the drawn ground at p (x, z), as Ground.height(): the smooth snow, the wind's soft shapes where nothing was plowed, and the middle and far maps toward the edge.
    // sp is the size of one step of the drawn grid there, so the soft shapes stay calm far away
    const S=this;this.height=Fn(([p,sp])=>{const w1=rim(p,S.map,260).toVar(),h=float(0).toVar();
      If(w1.greaterThan(0),()=>{const pil=texture(S.tPil,p.div(PSIZE).add(S.pilAt)).level(log2(max(1,sp.mul(256/PSIZE)))).r,fl=texture(S.tFlat,muv(p,S.map)).level(0).r;h.assign(S.bspH(p,S.map).add(pil.mul(S.snow.x).mul(fl.oneMinus())));});
      If(w1.lessThan(1),()=>{const w2=rim(p,S.mapM,2500).toVar(),m=float(0).toVar();If(w2.greaterThan(0),()=>{m.assign(S.bilMid(p,S.mapM));});If(w2.lessThan(1),()=>{m.assign(mix(S.bilFar(p,S.mapF),m,w2));});h.assign(mix(m.add(S.snow.y.mul(2)),h,w1));});
      return h;});
    this.patches=new Patches(this);this.quad=new THREE.QuadMesh();this.slopes();}
  // where a corner of a square of ground lies: today's terrain, with the odd corners sliding onto the even ones as a square nears its next size up,
  // so squares of two sizes meet without a crack. K is the quality's detail. Ground and far mountains both use this, so they meet on the same corners
  // patch: the QUALITY field saying how many quads a square has along a side (read as the shader is built)
  patchPosition(K,patch='patch'){const S=this;return Fn(()=>{const n=S.stage.q[patch],I=attribute('aInst','vec4'),g=positionGeometry.xy,s=I.z.div(n),p0=I.xy.add(g.mul(I.z)).toVar(),c=cameraPosition;
    const hm=mix(S.bilFar(p0,S.mapF),S.bilMid(p0,S.mapM),rim(p0,S.mapM,2500)),dx=p0.sub(c.xz),d0=length(vec3(dx.x,hm.sub(c.y),dx.y)),W=S.warp,A=S.areaU,o=texture(S.tOut,muv(p0,S.map)).level(0).r;
    const d=d0.mul(ss(W.y,W.z,d0).mul(W.x).add(1)).add(max(o.sub(A.y),0).mul(A.x));
    const m=clamp(d.div(I.z.mul(K)).sub(1.25).div(.55),0,1).toVar(),p=p0.sub(fract(g.mul(n/2)).mul(2).mul(s).mul(m)).toVar(),h=S.height(p,s.mul(m.add(1))),r=p.sub(c.xz);
    return vec3(p.x,h.sub(dot(r,r).mul(6.8e-8)),p.y);})();}
  // the slope of each map, worked out on the graphics chip from its heights
  slopes(){const m=this.stage.place.maps,mk=(tex,size,cell)=>{const mat=new THREE.NodeMaterial();mat.name='slopes';mat.fragmentNode=Fn(()=>{const q=ivec2(floor(uv().mul(size))).toVar(),e=ivec2(size-1);
      const H=(x,y)=>textureLoad(tex,clamp(q.add(ivec2(x,y)),ivec2(0),e),0).r,a=H(1,0).sub(H(-1,0)),b=H(0,1).sub(H(0,-1)),c=H(1,1).sub(H(-1,1)).add(H(1,-1)).sub(H(-1,-1)),d=H(1,1).sub(H(1,-1)).add(H(-1,1)).sub(H(-1,-1));
      return vec4(a.mul(2).add(c).div(8*cell),b.mul(2).add(d).div(8*cell),0,1);})();return mat;};
    this.slopeMats=[[mk(this.tH,m.size,m.cell),this.nH],[mk(this.tMid,m.midSize,m.midCell),this.nMid],[mk(this.tFar,m.farSize,m.farCell),this.nFar]];}
  // draw a full screen material into a target
  run(mat,target){const R=this.stage.renderer,keep=R.getRenderTarget();this.quad.material=mat;R.setRenderTarget(target);this.quad.render(R);R.setRenderTarget(keep);}
  load(){const m=this.stage.place.maps,G=this.stage.place.ground;let top=-1e9;for(let i=0;i<G.heights.length;i+=7)if(G.heights[i]>top)top=G.heights[i];this.top=top;
    this.map.value.set(m.size,m.cell,0,top+30);this.mapM.value.set(m.midSize,m.midCell,0,0);this.mapF.value.set(m.farSize,m.farCell,0,0);
    if(G.flat)this.tFlat.image.data.set(G.flat);else this.tFlat.image.data.fill(0);this.tFlat.needsUpdate=true;for(const[mat,t]of this.slopeMats)this.run(mat,t);
    const A=this.stage.place.area;if(A!==this.areaSeen){this.areaSeen=A;if(A)fill(this.tOut,half(A.data),A.n,A.n);else fill(this.tOut,half(new Float32Array([-1000])),1,1);}}
  // the snow lies differently: send the heights and the plowed map again, and work out the slopes.
  // Named heights, not snow, because this.snow is the uniform every part reads, and an own property hides a method of the same name
  heights(){const G=this.stage.place.ground;this.tH.image.data=G.heights;this.tH.needsUpdate=true;this.patches.build();this.load();}
  // an era brings its own surface map; heights and the plowed map follow from the snow being laid again
  era(place){const s=place.maps.surface;if(this.tSurf.image.data!==s.data){this.tSurf.image.data=s.data;this.tSurf.needsUpdate=true;}this.heights();}
  frame(f){const E=f.E,G=this.stage.place.ground,P=this.stage.place.place;this.T.value=E.t;this.drift.value.set(E.drift,E.drift*.35);
    this.warp.value.set(this.W.a,this.W.d0,this.W.d1);this.areaU.value.set(this.A.c,this.A.keep);
    this.snow.value.set(G.amp,G.snow,Math.min(1,.28+.62*G.snow+E.snow*.12),G.powder);this.treeline.value=P.treeline??1600;this.treeFar.value=f.q.trees.far;
    const K=f.s&&f.s.snow;if(K&&(K!==this.snowK||K.version!==this.snowV)){this.snowK=K;this.snowV=K.version;fill(this.tSnow,K.map,K.n,K.n);this.mapS.value.set(K.n,K.cell,0,0);}
    this.patches.select(f.cam.p,f.planes,f.q.detail,f.q.least);}
  dispose(){for(const t of[this.tH,this.tFlat,this.tBuilt,this.tMid,this.tFar,this.tSurf,this.tWood,this.tPil,this.tNoise,this.tSnow,this.tOut])t.dispose();for(const t of[this.nH,this.nMid,this.nFar])t.dispose();}
}

// one square of ground, 32 by 32 cells, drawn once for every square chosen. aInst holds each one's corner and size
export function patchMesh(cap,n=32){const pos=new Float32Array((n+1)**2*3),nor=new Float32Array((n+1)**2*3),idx=new Uint16Array(n*n*6);let k=0;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){pos[k]=i/n;pos[k+1]=j/n;nor[k+1]=1;k+=3;}
  k=0;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i;if((i+j)&1)idx.set([a,a+n+1,a+1,a+1,a+n+1,a+n+2],k);else idx.set([a,a+n+1,a+n+2,a,a+n+2,a+1],k);k+=6;}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setIndex(new THREE.BufferAttribute(idx,1));
  // StreamDrawUsage: three.js sends a DynamicDrawUsage buffer whole at every draw. These are sent only when marked, and only the part in use
  const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.StreamDrawUsage);g.setAttribute('aInst',a);g.instanceCount=0;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);return g;}

// Which squares of ground to draw: small ones near the eye, large ones far away (today's tiles.js).
// Squares inside the 6 km map go to ground.js and the rest to far.js. A square that would lie across the map's edge is always split,
// so the two meet on the same corners.
export class Patches{
  constructor(S){this.S=S;const M=S.stage.place.maps;this.maps=M;this.edge=M.size*M.cell/2;this.cap=2600;this.near=new Float32Array(this.cap*4);this.far=new Float32Array(this.cap*4);this.nn=0;this.nf=0;this.build();}
  build(){const pyr=(src,n,cell)=>{const L=[];let m=n/8,lo=new Float32Array(m*m).fill(1e9),hi=new Float32Array(m*m).fill(-1e9);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j>>3)*m+(i>>3),v=src[j*n+i];if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
      L.push({n:m,c:cell*8,lo,hi});while(m>1){const p=L[L.length-1];m>>=1;const a=new Float32Array(m*m),b=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){const q=[(2*j)*p.n+2*i,(2*j)*p.n+2*i+1,(2*j+1)*p.n+2*i,(2*j+1)*p.n+2*i+1];a[j*m+i]=Math.min(...q.map(x=>p.lo[x]));b[j*m+i]=Math.max(...q.map(x=>p.hi[x]));}L.push({n:m,c:p.c*2,lo:a,hi:b});}return L;};
    const M=this.maps,G=this.S.stage.place.ground;this.p1=pyr(G.heights,M.size,M.cell);this.p2=pyr(M.mid,M.midSize,M.midCell);this.p3=pyr(M.far,M.farSize,M.farCell);this.outPyr();}
  // the least of the metres past the ski area over each square, level by level, so a square's distance is never more than any of its corners'
  outPyr(){const A=this.S.stage.place.area;this.po=null;if(!A)return;let n=A.n,c=A.cell,v=A.data;const L=[{n,c,v}];
    while(n>1){const m=Math.ceil(n/2),w=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){let lo=1e9;for(let b=0;b<2;b++)for(let a=0;a<2;a++){const t=v[Math.min(n-1,2*j+b)*n+Math.min(n-1,2*i+a)];if(t<lo)lo=t;}w[j*m+i]=lo;}
      n=m;c*=2;v=w;L.push({n,c,v});}
    this.po={L,H:A.H,c0:A.cell};}
  // within one grid step of the square, as the graphics chip reads between grid points; beyond the map the edge's numbers, as the chip clamps there
  outMin(x,z,s){const P=this.po;if(!P)return-1e9;const H=P.H,c0=P.c0,L=P.L.find(l=>l.c>=s)||P.L[P.L.length-1],q=v=>Math.max(0,Math.min(L.n-1,Math.floor((v+H)/L.c)));
    const i0=q(x-c0),i1=q(x+s+c0),j0=q(z-c0),j1=q(z+s+c0);let lo=1e9;for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const t=L.v[j*L.n+i];if(t<lo)lo=t;}return lo;}
  range(x,z,s){const M=this.maps;for(const[p,n,c]of[[this.p1,M.size,M.cell],[this.p2,M.midSize,M.midCell],[this.p3,M.farSize,M.farCell]]){const H=n*c/2;if(x<-H||z<-H||x+s>H||z+s>H)continue;let L=p.find(l=>l.c>=s*.999)||p[p.length-1];if(L.c<s)break;
      const q=v=>Math.max(0,Math.min(L.n-1,Math.floor(v/L.c))),i0=q(x+H-c),i1=q(x+s+H+c),j0=q(z+H-c),j1=q(z+s+H+c);let lo=1e9,hi=-1e9;for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){lo=Math.min(lo,L.lo[j*L.n+i]);hi=Math.max(hi,L.hi[j*L.n+i]);}return[lo-6,hi+6];}return[0,8900];}
  // planes: the four sides of the view, each pointing inward. K: how near a square may come before it splits. minSize: the smallest square
  select(cam,planes,K,minSize){let nn=0,nf=0;const N=this.near,F=this.far,top=this.maps.farSize*this.maps.farCell,root=4*Math.pow(2,Math.ceil(Math.log2(top/8))),E=this.edge,W=this.S.W,A=this.S.A;
    const go=(x,z,s)=>{const[lo,hi]=this.range(x,z,s);const cx=Math.max(x,Math.min(cam[0],x+s)),cz=Math.max(z,Math.min(cam[2],z+s)),cy=Math.max(lo,Math.min(cam[1],hi)),dist=Math.hypot(cx-cam[0],cy-cam[1],cz-cam[2]);
      const drop=dist*dist*6.8e-8;for(const p of planes){const px=p[0]>0?x+s:x,py=p[1]>0?hi:lo-drop,pz=p[2]>0?z+s:z;if(p[0]*(px-cam[0])+p[1]*(py-cam[1])+p[2]*(pz-cam[2])<0)return;}
      const inside=x>=-E&&x+s<=E&&z>=-E&&z+s<=E,touches=x<E&&x+s>-E&&z<E&&z+s>-E;
      if(s>minSize&&(lodDist(dist,W)+A.c*Math.max(0,this.outMin(x,z,s)-A.keep)<s*K*.92||(touches&&!inside))){const h=s/2;go(x,z,h);go(x+h,z,h);go(x,z+h,h);go(x+h,z+h,h);return;}
      if(dist>330000)return;if(inside){if(nn<this.cap){N[nn*4]=x;N[nn*4+1]=z;N[nn*4+2]=s;N[nn*4+3]=dist;nn++;}}else if(nf<this.cap){F[nf*4]=x;F[nf*4+1]=z;F[nf*4+2]=s;F[nf*4+3]=dist;nf++;}};
    go(-root,-root,root);go(0,-root,root);go(-root,0,root);go(0,0,root);this.nn=nn;this.nf=nf;
    // nearest first, so the graphics chip can skip shading ground that a nearer hill hides. The fourth number of each square is its distance
    if(this.sort!==false){this.order(N,nn);this.order(F,nf);}}
  order(A,n){const ix=this.ix||(this.ix=new Int32Array(this.cap)),tmp=this.tmp||(this.tmp=new Float32Array(this.cap*4));for(let i=0;i<n;i++)ix[i]=i;
    ix.subarray(0,n).sort((a,b)=>A[a*4+3]-A[b*4+3]);for(let i=0;i<n;i++){const k=ix[i]*4;tmp[i*4]=A[k];tmp[i*4+1]=A[k+1];tmp[i*4+2]=A[k+2];tmp[i*4+3]=A[k+3];}A.set(tmp.subarray(0,n*4));}
}
