// The ground and the snow on the 6 km map (#15). Its shape is shared.js's (S.patchPosition on the squares S.patches picks: the same corners as
// far.js beyond the edge), with the tracks (tracks.js) pressed in near the skier. This file is mostly how the snow looks, in layers that come in
// as the eye comes closer, all fixed to the ground so that nothing swims:
//   the kinds of snow (js/snow.js: powder, settled, wind-packed, crust, groomed, corn, slush, ice), each with its colour, sheen, grain and sparkle;
//   three small textures made once at load: grains and lumps (1.6 m); wind ripples and sastrugi (8 m); soft swells and the old tracks other
//   skiers left, pairs of S-curves down the fall line (48 m, laid in cells turned and shifted so it never repeats);
//   the groomer's corduroy in passes along the runs; small craters and needles on the forest floor; the tracks;
//   light through thin ridges and the walls of tracks, a brightening toward the sun, a sheen on crust, slush and ice, and sparkle;
//   in flat light, a soft shading from where the sun hides behind the cloud, so the slope ahead can be read.
// Little lies in the metre band: a warm low sun on metre-wide wobbles against violet shade looks like stains.
// Toward the map's edge everything fades to far.js's plain look, so the two meet with the same height and colour.
// Textures in the pixel shader: 9 of this file's own (WebGL 2 allows 16 with light.js's); what changes slowly is read at the corners of the squares.
// Filtered reads inside branches carry their own gradients: WebGPU wants implicit ones only in uniform control flow.
import * as THREE from 'three/webgpu';
import {Fn,uniform,uniformArray,float,int,uint,vec2,vec3,vec4,ivec2,texture,textureLoad,uv,attribute,positionWorld,cameraPosition,cameraViewMatrix,If,Loop,Discard,mix,clamp,dot,normalize,length,exp,exp2,pow,max,min,abs,sin,cos,floor,fract,mod,sqrt,log2,select,dFdx,dFdy,varying,bitXor,shiftRight,reflect} from 'three/tsl';
import {ss,muv,rim,patchMesh} from './shared.js';
import {rockLook} from './rock.js';
import {distantLook} from './far.js';
import {field} from './tracks.js';

const TT=[1.6,8,6,24],TS=[512,512,1024,1024];   // the small shapes: the metres each repeats over, and texels across
const U=n=>uint(n);
// two random numbers 0..1 from two whole numbers (PCG, Jarzynski and Olano 2020): no rows or grids, however far from the middle of the map
export const pcg=(a,b)=>{const M=U(1664525),C=U(1013904223),x=uint(a).mul(M).add(C).toVar(),y=uint(b).mul(M).add(C).toVar();
  x.addAssign(y.mul(M));y.addAssign(x.mul(M));x.assign(bitXor(x,shiftRight(x,U(16))));y.assign(bitXor(y,shiftRight(y,U(16))));
  x.addAssign(y.mul(M));y.addAssign(x.mul(M));x.assign(bitXor(x,shiftRight(x,U(16))));y.assign(bitXor(y,shiftRight(y,U(16))));
  return vec2(float(x),float(y)).mul(1/4294967296);};
// the kinds of snow at a spot, with the same steps as kinds() in js/snow.js, so it looks the way it skis
const KIND=['powder','settled','wind','crust','piste','corn','slush','ice'];
const kindsOf=(L,H,W,R)=>{const slush=ss(.55,.85,W).toVar(),wet=ss(.12,.35,W).toVar(),corn=wet.mul(slush.oneMinus()).toVar(),dry=wet.oneMinus().toVar();
  const lid=ss(.45,.7,H).toVar(),deep=ss(.03,.15,L).toVar(),crust=lid.mul(deep).mul(dry).toVar(),powder=lid.oneMinus().mul(deep).mul(dry).toVar();
  const bare=deep.oneMinus().mul(dry).toVar(),ice=ss(.68,.9,H).mul(bare).toVar(),firm=bare.sub(ice).toVar(),piste=firm.mul(R).toVar(),off=firm.sub(piste).toVar(),wind=off.mul(ss(.3,.5,H)).toVar();
  return{powder,settled:off.sub(wind).toVar(),wind,crust,piste,corn,slush,ice};};
// how each kind looks, in the order of KIND: colour (linear); grain and small lumps; bigger lumps; ripples; sastrugi; swells; old tracks;
// sheen and its roughness; share of the snow that sparkles and how big the crystals are; how much light passes through thin edges
const LOOK={alb:[[.955,.965,.975],[.905,.915,.93],[.885,.893,.905],[.885,.9,.92],[.9,.91,.922],[.845,.838,.83],[.66,.685,.71],[.52,.6,.68]],
  fine:[.7,1.1,.7,.5,.55,1.5,1.2,.1],lump:[.8,1.1,.6,.7,.25,-1,1.2,.12],rip:[.25,.35,1,.5,0,.08,0,0],sas:[.05,.2,1,.3,0,0,0,0],
  swell:[1,.9,.6,.8,.3,.6,.8,.35],old:[.8,1,.35,.9,.08,.85,.7,.5],gloss:[0,0,.02,.22,.04,.07,.5,1],rough:[.4,.4,.38,.26,.32,.3,.15,.08],
  spark:[.45,.25,.12,.3,.2,.5,.06,.15],big:[1,1,.9,1.35,1,1.7,1,1.5],trans:[1,.8,.5,.65,.6,.7,.3,.2]};
// ---------- the small shapes, made once at load: heights first, then their slopes. The noise repeats with the texture, so there is no seam
const grad2=(ix,iy,s)=>{const h=pcg(ix.add(int(s*7919)),iy.add(int(s*104729+17)));const a=h.x.mul(6.2831853);return vec2(cos(a),sin(a));};
const perl=(p,n,s)=>{const i=floor(p).toVar(),f=p.sub(i).toVar(),u=f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const w=(dx,dy)=>{const q=mod(i.add(vec2(dx,dy)),n);return dot(grad2(int(q.x),int(q.y),s),f.sub(vec2(dx,dy)));};
  return mix(mix(w(0,0),w(1,0),u.x),mix(w(0,1),w(1,1),u.x),u.y);};
const cells=(p,n,s)=>{const i=floor(p).toVar(),f=p.sub(i).toVar(),d1=float(9).toVar(),d2=float(9).toVar(),id=vec2(0).toVar();
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){const o=vec2(x,y),q=mod(i.add(o),n),h=pcg(int(q.x).add(int(s*31337)),int(q.y)),r=length(o.add(h.mul(.85).add(.075)).sub(f)).toVar(),c=r.lessThan(d1);
    d2.assign(select(c,d1,min(d2,r)));id.assign(select(c,h,id));d1.assign(min(d1,r));}
  return vec4(d1,d2,id);};
// old tracks laid into the 48 m texture: along its z, each a pair of grooves 22 to 28 cm apart, softened and partly filled; S-curves as people
// turned, and two traverses. Numbers from a fixed seed, so every load lays the same ones
const OLD=(()=>{let s=20261224;const r=()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0)>>>0)/4294967296,T=TT[3],o=[];
  for(let k=0;k<7;k++){const m1=1+Math.floor(r()*2),D=.015+.1*r()*r(),one=r()<.2,lam=T/m1,a1=lam*(.05+.09*r());o.push({x0:r()*T,m1,a1,m2:m1*2+1,a2:a1*(.04+.1*r()),p1:r()*6.283,p2:r()*6.283,lm:1,lp:r()*6.283,D,sep:one?0:.11+.04*r(),w:one?.1+.05*r():.03+.02*r(),wall:.07+.45*D});}
  for(const k of[1,-1])o.push({x0:r()*T,k,D:.012+.02*r(),sep:.12,w:.04,wall:.08,lm:1,lp:r()*6.283});return o;})();const BAKE=[
  // 1.6 m: soft lumps from 20 cm down to 5 cm; clumps of crystals 1 to 3 cm across, rounded, with crisp edges; and grains of a few millimetres.
  // r: height, g: each clump's own brightness
  P=>{const u=P.div(TT[0]);let h=float(0);[[8,.0026],[16,.0018],[32,.001]].forEach(([n,a],k)=>{h=h.add(perl(u.mul(n),vec2(n),k+1).mul(a));});
    const c=cells(u.mul(90),vec2(90),7),e=ss(0,.16,c.y.sub(c.x)),cl=ss(.75,.05,c.x).mul(e).mul(c.w.mul(.8).add(.4)),g=cells(u.mul(260),vec2(260),9),gr=float(1).sub(ss(0,.55,g.x));
    return vec4(h.add(cl.mul(.0022)).add(gr.mul(gr).mul(.0005)),c.z.mul(.7).add(g.z.mul(.3)),0,0);},
  // 8 m, x along the wind: ripples across it, 10 to 15 cm apart, gentle on the windward side and steep in the lee, their crests meandering,
  // joining and ending in patches; and sastrugi along it, flat-topped with steep sides, in fields. r: ripples, g: sastrugi
  P=>{const u=P.div(TT[1]),W=perl(u.mul(vec2(2,3)),vec2(2,3),21).mul(1.6).add(perl(u.mul(vec2(5,9)),vec2(5,9),22).mul(.5)).add(perl(u.mul(vec2(16,40)),vec2(16,40),25).mul(.12)).toVar(),saw=t=>ss(0,.78,t).sub(ss(.78,1,t));
    const a=saw(fract(u.x.mul(64).add(W))),b=saw(fract(u.x.mul(64).add(W).add(.5))),m=ss(-.04,.04,perl(u.mul(vec2(4,9)),vec2(4,9),24)),env=ss(-.15,.35,perl(u.mul(vec2(3,4)),vec2(3,4),23));
    const rip=mix(a,b,m).mul(env).mul(perl(u.mul(vec2(12,6)),vec2(12,6),26).mul(.5).add(.75)).mul(.0045);
    const ph=u.y.mul(40).add(perl(u.mul(vec2(2,5)),vec2(2,5),31).mul(1.4)).add(perl(u.mul(vec2(6,12)),vec2(6,12),32).mul(.35)),cr=cos(ph.mul(6.2831853)).mul(.5).add(.5);
    const len=ss(-.05,.35,perl(u.mul(vec2(7,40)),vec2(7,40),34)),pa=ss(-.1,.3,perl(u.mul(vec2(2,4)),vec2(2,4),33));
    return vec4(rip.mul(.8),ss(.45,.9,cr).mul(.026).add(ss(.9,.99,cr).mul(.005)).mul(len).mul(pa),0,0);},
  // 6 m: lumps of old snow, 12 to 60 cm, rounded with clear sides (each cell's own height), the way settled, wind-worked and wet snow goes.
  // As dimples, sun cups on corn. r: height, g: the big lump's own number, for its own shade of white
  P=>{const u=P.div(TT[2]),h=float(0).toVar(),id=float(0).toVar();
    [[10,.024,61],[20,.012,62],[40,.006,63]].forEach(([n,a,s],L)=>{const q=u.mul(n),i=floor(q).toVar(),f=q.sub(i).toVar(),s1=float(0).toVar(),best=float(9).toVar();
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){const o=vec2(x,y),c=mod(i.add(o),n),hh=pcg(int(c.x).add(int(s*977)),int(c.y).add(int(s*31))),r=length(o.add(hh.mul(.8).add(.1)).sub(f)).toVar(),w=hh.y.mul(.6).add(.4);
        const k=ss(.62,.18,r);s1.addAssign(k.mul(k).mul(w));If(r.lessThan(best),()=>{best.assign(r);if(L===0)id.assign(hh.x);});}
      h.addAssign(min(s1,1.1).mul(a));});
    return vec4(h,id,0,0);},
  // 24 m: soft swells, 3 to 6 m (nothing in the metre band, where a warm low sun on wobbles against violet shade looks like stains), and old
  // tracks: pairs of grooves 22 to 28 cm apart, softened and partly filled, in S-curves down the fall line, and two traverses. r: swells, g: tracks
  P=>{const T=TT[3],u=P.div(T);let h=float(0);[[4,.1],[8,.03]].forEach(([n,a],k)=>{h=h.add(perl(u.mul(n),vec2(n),41+k).mul(a));});
    let t=float(0);for(const o of OLD){let d;
      if(o.k){d=abs(mod(P.x.sub(P.y.mul(o.k)).sub(o.x0).add(T/2),T).sub(T/2)).mul(Math.SQRT1_2);}
      else{const w1=6.2831853*o.m1/T,w2=6.2831853*o.m2/T,f1=P.y.mul(w1).add(o.p1),f2=P.y.mul(w2).add(o.p2),xc=sin(f1).mul(o.a1).add(sin(f2).mul(o.a2)).add(o.x0),sl=cos(f1).mul(o.a1*w1).add(cos(f2).mul(o.a2*w2));
        d=abs(mod(P.x.sub(xc).add(T/2),T).sub(T/2)).div(sqrt(sl.mul(sl).add(1)));}
      const life=ss(.3,.62,cos(P.y.mul(6.2831853*o.lm/T).add(o.lp)).mul(.5).add(.5)),rut=s=>float(1).sub(ss(o.w,o.w+o.wall,abs(d.sub(s))));
      t=min(t,(o.sep?max(rut(o.sep),rut(-o.sep)):rut(0)).mul(o.D).mul(life).negate());}
    return vec4(h,t,0,0);}];// the slopes of the heights just made, wrapping round the edges: r g from r, b a from g (or b: height, a: grain for the first)
const SLOPES=(tex,n,T,first)=>Fn(()=>{const i=ivec2(floor(uv().mul(n))).toVar(),at=(x,y)=>textureLoad(tex,ivec2(mod(i.x.add(x).add(n),n),mod(i.y.add(y).add(n),n)),0),e=T/n;
  const a=at(1,0),b=at(-1,0),c=at(0,1),d=at(0,-1),s1=vec2(a.x.sub(b.x),c.x.sub(d.x)).div(2*e),s2=vec2(a.y.sub(b.y),c.y.sub(d.y)).div(2*e);
  return first===1?vec4(s1,at(0,0).x.div(.012),at(0,0).y):first===2?vec4(at(0,0).x,at(0,0).y,s2):vec4(s1,s2);})();

export default class Ground{
  static id='ground';
  constructor(stage){this.stage=stage;const S=this.S=stage.shared,P=stage.place;this.K=uniform(stage.q.detail);this.F=field(stage);
    this.route=uniformArray(Array.from({length:24},()=>new THREE.Vector4()),'vec4');this.guide=uniform(new THREE.Vector4());this.hole=uniform(new THREE.Vector4(0,0,0,0));
    this.hour=uniform(12);this.fall=uniform(0);const wf=(P.place?.wind??225)*Math.PI/180;this.wind=uniform(new THREE.Vector2(-Math.sin(wf),Math.cos(wf)));
    // the groomers' comb, on the same spots as the game's snow (js/snow.js), which the colour reads as shared.tSnow
    const n=P.ground.size/2|0,tc=this.tComb=new THREE.DataTexture(new Uint8Array(n*n*4),n,n,THREE.RGBAFormat,THREE.UnsignedByteType);tc.name='snow: groomer comb';tc.minFilter=tc.magFilter=THREE.LinearFilter;tc.generateMipmaps=false;
    this.mapS=uniform(new THREE.Vector4(n,P.ground.cell*2,0,0));this.comb(P);
    // (the lumps and swells are smooth shapes: 4x anisotropy draws them as 8x did, and reads far less at a glancing look)
    this.D=TT.map((T,i)=>{const t=new THREE.RenderTarget(TS[i],TS[i],{type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,anisotropy:i<2?8:4});
      t.texture.name=['snow: grains','snow: ripples and sastrugi','snow: lumps','snow: swells and old tracks'][i];t.texture.wrapS=t.texture.wrapT=THREE.RepeatWrapping;return t;});
    const m=this.mat=new THREE.MeshBasicNodeMaterial();m.name='ground';m.positionNode=this.shape();m.colorNode=this.paint();
    // every corner's normal is up: said here, so it isn't carried from the corners to every pixel (the sun's shadows ask for it).
    // setupNormal, because a basic material ignores normalNode
    m.setupNormal=()=>vec3(0,1,0).transformDirection(cameraViewMatrix);
    const cap=S.patches.cap;this.cap=cap;this.patch=stage.q.patch;this.geo=patchMesh(cap,this.patch);this.cnt=new Int32Array(40);this.bk=new Uint8Array(cap);
    const mesh=this.mesh=new THREE.Mesh(this.geo,m);mesh.frustumCulled=false;mesh.name='ground';stage.add(this,mesh);}
  // the groomers' comb: each run's direction near it, and how near a run a spot is. Again for each era's runs
  comb(P){const n=this.mapS.value.x,c=this.mapS.value.y;
    // r g: (cos 2a, sin 2a) of the nearest run's direction, so that up and down a run are the same; b: how near a run, 1 on it .. 0 some 150 m off
    const o=this.tComb.image.data.fill(128),best=new Float32Array(n*n).fill(1e9),R=30;
    for(const r of P.runs||[]){const Q=r.points;for(let k=1;k<Q.length;k++){const[ax,az]=Q[k-1],[bx,bz]=Q[k],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz;if(l2<1e-6)continue;
      const a2=Math.atan2(dz,dx)*2,cx=Math.round(127.5+127*Math.cos(a2)),cz=Math.round(127.5+127*Math.sin(a2));
      const i0=Math.max(0,Math.floor((Math.min(ax,bx)-R)/c+n/2-.5)),i1=Math.min(n-1,Math.ceil((Math.max(ax,bx)+R)/c+n/2-.5)),j0=Math.max(0,Math.floor((Math.min(az,bz)-R)/c+n/2-.5)),j1=Math.min(n-1,Math.ceil((Math.max(az,bz)+R)/c+n/2-.5));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5-n/2)*c,z=(j+.5-n/2)*c,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2)),d=Math.hypot(x-ax-dx*t,z-az-dz*t),q=j*n+i;
        if(d<best[q]){best[q]=d;o[q*4]=cx;o[q*4+1]=cz;}}}}
    // nearness: on or beside a run, spread out over some 150 m by a few box blurs
    let a=new Float32Array(n*n);for(let q=0;q<n*n;q++)a[q]=best[q]<R?1:0;const b=new Float32Array(n*n),rr=8;
    for(let pass=0;pass<3;pass++){for(let j=0;j<n;j++){let s=0;for(let i=-rr;i<=rr;i++)s+=a[j*n+Math.min(n-1,Math.max(0,i))];for(let i=0;i<n;i++){b[j*n+i]=s/(2*rr+1);s+=a[j*n+Math.min(n-1,i+rr+1)]-a[j*n+Math.max(0,i-rr)];}}
      for(let i=0;i<n;i++){let s=0;for(let j=-rr;j<=rr;j++)s+=b[Math.min(n-1,Math.max(0,j))*n+i];for(let j=0;j<n;j++){a[j*n+i]=s/(2*rr+1);s+=b[Math.min(n-1,j+rr+1)*n+i]-b[Math.max(0,j-rr)*n+i];}}}
    for(let q=0;q<n*n;q++)o[q*4+2]=Math.round(Math.min(1,a[q]*2.2)*255);
    this.tComb.needsUpdate=true;}
  load(){const S=this.S;for(let i=0;i<4;i++){const n=TS[i],tmp=new THREE.RenderTarget(n,n,{type:THREE.FloatType,depthBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
      const a=new THREE.NodeMaterial();a.name='snow: small shapes';a.fragmentNode=Fn(()=>BAKE[i](uv().mul(TT[i])))();S.run(a,tmp);
      const b=new THREE.NodeMaterial();b.name='snow: their slopes';b.fragmentNode=SLOPES(tmp.texture,n,TT[i],i===0||i===2?1:i===3?2:0);S.run(b,this.D[i]);a.dispose();b.dispose();tmp.dispose();}}
  // ---------- the shape: shared.js's terrain, and the tracks pressed in (blurred over the spacing of the corners)
  shape(){const S=this.S,F=this.F,P0=S.patchPosition(this.K);return Fn(()=>{const q=vec3(P0).toVar(),I=attribute('aInst','vec4');
    If(length(q.xz.sub(F.ctr)).lessThan(400),()=>{q.y.addAssign(F.vertex(q.xz,I.z.div(this.stage.q.patch)));});return q;})();}
  // ---------- the colour
  paint(){const S=this.S,L=this.stage.light,G=this,F=this.F,stage=this.stage,D=this.D.map(t=>t.texture);return Fn(()=>{
    const Q=stage.q.snow;                    // what of the snow this level draws (stage.js), read as the shader is built
    const wp=positionWorld,vP=wp.sub(cameraPosition).toVar(),dist=length(vP).toVar(),Vd=vP.div(dist).toVar(),p=wp.xz.toVar(),rc=p.sub(cameraPosition.xz),alt=wp.y.add(dot(rc,rc).mul(6.8e-8)).toVar();
    if(stage.o?.test)If(G.hole.w.greaterThan(0).and(length(p.sub(G.hole.xy)).lessThan(G.hole.z)),()=>{Discard();});
    // read at the corners of the squares, where it changes slowly over them: haze (colour*a + b); the middle and far maps' slopes, the forest
    // and plowed maps; the groomers' comb and how near a run; the wind's soft shapes, a little smoothed; the run's line of tracks far behind
    const vrel=positionWorld.sub(cameraPosition),vd=length(vrel),hb=varying(L.air(vec3(0),vrel,vd),'v_hazeB'),ha=varying(L.air(vec3(1),vrel,vd).x,'v_hazeA');
    const vr=varying(Fn(()=>{const q=positionWorld.xz,w2=rim(q,S.mapM,2500);return vec3(mix(texture(S.nFar.texture,muv(q,S.mapF)).level(0).rg,texture(S.nMid.texture,muv(q,S.mapM)).level(0).rg,w2),S.wood.sample(muv(q,S.mapM)).level(0).r);})(),'v_rim');
    const vc=varying(texture(G.tComb,muv(positionWorld.xz,G.mapS)).level(0).xyz,'v_comb');
    // (the wind's shapes are none where the snow is plowed: taken off here, so the plowed map isn't carried to the pixels)
    const vp=varying(Fn(()=>{const q=positionWorld.xz,sp=attribute('aInst','vec4').z.div(stage.q.patch);return S.pil.sample(q.div(S.PS).add(S.pilAt)).level(max(2,log2(sp.div(.25)).add(1))).yz.mul(S.flat.sample(muv(q,S.map)).level(0).r.oneMinus());})(),'v_pil');
    const ln=varying(F.line(positionWorld.xz),'v_line');
    // how much ground a pixel covers, and how near the map's edge
    const dpx=dFdx(p).toVar(),dpy=dFdy(p).toVar(),fp=max(length(dpx),length(dpy)).max(1e-5).toVar(),w1=rim(p,S.map,260).toVar(),u=muv(p,S.map).toVar();
    // the big shapes: the snow's slopes and the wind's soft shapes, the kinds of snow, rock and forest, and the tracks
    const g=S.N.sample(u).rg.toVar(),sf=S.surf.sample(u).toVar(),km=S.snowMap.sample(muv(p,S.mapS)).level(0).toVar();   // the game's snow, this spot's kinds
    const nz=S.noise.sample(p.div(210)).toVar(),nb=S.noise.sample(p.yx.div(1700)).toVar(),tk=F.pixel(p,dpx,dpy,fp,ln);
    g.assign(mix(vr.xy,g,w1));const g0=vec2(g).toVar(),steep=length(g0).toVar();g.addAssign(vp.mul(S.snow.x).mul(w1));
    const K=kindsOf(km.x,km.y,km.z,km.w),kv=a=>KIND.reduce((s,k,i)=>a[i]?s.add(K[k].mul(a[i])):s,float(0)),kc=a=>KIND.reduce((s,k,i)=>s.add(K[k].mul(vec3(...a[i]))),vec3(0));
    // fresh snow falling softens every small shape
    const soft=float(1).sub(G.fall.mul(.3)).mul(w1).toVar(),det=vec2(0).toVar(),swl=vec2(0).toVar(),cav=float(0).toVar(),grain=float(.5).toVar(),pit=float(0).toVar(),speck=float(0).toVar(),clump=float(.5).toVar();
    const wa=G.wind,wb=vec2(wa.y.negate(),wa.x),toW=v=>vec2(dot(v,wa),dot(v,wb)),fromW=v=>wa.mul(v.x).add(wb.mul(v.y)),forest=sf.y.mul(w1).toVar();
    const pz=S.noise.sample(p.div(37).add(.13)).grad(dpx.div(37),dpy.div(37)).toVar(),rough=ss(.3,.75,pz.x.mul(.7).add(nz.y.mul(.3))).mul(.8).add(.4).toVar();
    const windy=max(K.wind,ss(S.treeline.sub(250),S.treeline.add(80),alt).mul(forest.oneMinus()).mul(ss(.25,.6,pz.y)).mul(G.fall.oneMinus())).toVar();
    const vis=L.sunReach(p,0).toVar(),dark=L.over.mul(1.4).add(1).toVar(),occ=float(0).toVar(),sxz=L.sunD.xz.div(max(length(L.sunD.xz),1e-3)).toVar(),tanE=L.sunD.y.div(max(length(L.sunD.xz),1e-3)).toVar();
    // Each layer fades as its texture's own levels of detail average it out, so it never crawls; the branches only skip what has gone.
    // near: grains and the smallest lumps, the groomers' corduroy, and the forest floor
    If(fp.lessThan(.03).and(w1.greaterThan(0)),()=>{
      const a=Q.grain?texture(D[0],p.div(TT[0])).grad(dpx.div(TT[0]),dpy.div(TT[0])).toVar():vec4(0,0,0,.5),f1=ss(.03,.012,fp).mul(kv(LOOK.fine)).mul(soft).mul(rough.mul(.5).add(.5));
      if(Q.grain){det.addAssign(a.xy.mul(f1));cav.assign(a.z.mul(f1));grain.assign(mix(.5,a.w,ss(.012,.004,fp)));}
      // groomed runs: soft rounded corduroy ridges a few centimetres apart with sharp grooves between, a little wavy, in passes a tiller wide with
      // seams where they overlap, down the fall line (along the run where it is flat), straight within cells of 24 m. It fades within some 25 m,
      // is weaker in shade and in flat light, and is worn off in streaks down the fall line where people ski as the day goes on
      If(K.piste.greaterThan(.02).and(dist.lessThan(30)),()=>{const q=p.add(nz.xy.sub(.5).mul(14)),cl=floor(q.div(24)),o=cl.add(.5).mul(24).toVar(),fl=S.N.sample(muv(o,S.map)).level(4).xy.toVar();
        const cm=normalize(vc.xy.mul(2).sub(1).add(vec2(1e-4,0))).toVar(),ca=sqrt(cm.x.mul(.5).add(.5)),sa=sqrt(max(cm.x.mul(-.5).add(.5),0)).mul(sign1(cm.y));
        const along=select(length(fl).greaterThan(.06),normalize(fl),vec2(ca,sa)).toVar(),across=vec2(along.y.negate(),along.x).toVar(),hc=pcg(int(cl.x),int(cl.y));
        const va=dot(p.sub(o),along).toVar(),ua=dot(p.sub(o),across).add(a.z.mul(.006)).add(sin(va.mul(.7).add(hc.y.mul(6.28))).mul(.05)).toVar(),pw=4.6,pp=ua.div(pw).add(hc.x).toVar(),pass=floor(pp),fr=fract(pp).toVar(),pitch=.034;
        const ph=k=>{const h=pcg(int(cl.x).add(int(pass.add(k))).add(int(9173)),int(cl.y).add(int(311)));return ua.div(h.y.mul(.16).add(.92).mul(pitch)).add(h.x.mul(7)).add(a.z.mul(.12)).mul(6.2831853);};
        // the pass's own ridges, and across the overlap with the next pass the later one's: round tops and sharp grooves, as the first terms of |sin|'s
        // series, each fading out before it is fine enough to alias (vec2: height, d height / d phase)
        const fw=abs(dot(dpx,across)).add(abs(dot(dpy,across))).div(pitch).toVar(),ov=ss(.94,1,fr).toVar(),H=[1,2,3].slice(0,Q.groom),bk=H.map(k=>ss(.36,.16,fw.mul(k)).mul(4/(Math.PI*(4*k*k-1))).toVar());
        const rd=j=>{const q=ph(j).toVar();return H.reduce((s,k,i)=>s.add(vec2(cos(q.mul(k)).negate(),sin(q.mul(k)).mul(k)).mul(bk[i])),vec2(0));},rg=mix(rd(0),rd(1),ov);
        const st=S.noise.sample(vec2(va.div(13),ua.div(1.7)).add(hc)).grad(vec2(dot(dpx,along).div(13),dot(dpx,across).div(1.7)),vec2(dot(dpy,along).div(13),dot(dpy,across).div(1.7))).y;
        const worn=ss(9.3,13.5,G.hour).mul(ss(.38,.62,st.mul(.8).add(hc.y.mul(.2)))).max(ss(.62,.8,st).mul(.4)).toVar();
        const A=K.piste.mul(worn.oneMinus()).mul(ss(.15,.55,st.add(a.z.mul(.15))).mul(.55).add(.45)).mul(soft).mul(a.z.mul(.3).add(.8)).mul(ss(30,14,dist)).mul(float(1).sub(L.over.mul(.6))).mul(vis.mul(.4).add(.6)).toVar();
        det.addAssign(across.mul(rg.y).mul(A).mul(.0026*6.2831853/pitch));cav.addAssign(rg.x.mul(A).mul(.45));
        const sm=fr.sub(.97).div(.012);det.addAssign(across.mul(sm.mul(exp(sm.mul(sm).negate()))).mul(A).mul(.05).mul(ss(.06,.02,fp)));});
      // the forest floor: craters where clumps fell from the branches, and needles
      if(Q.floor)If(forest.greaterThan(.15).and(dist.lessThan(28)),()=>{const pk=G.pocks(p);det.addAssign(pk.xy.mul(forest).mul(soft).mul(ss(28,14,dist)));pit.addAssign(pk.z.mul(forest).mul(soft));
        speck.assign(select(a.w.lessThan(.03),forest.mul(soft).mul(ss(.006,.002,fp)),float(0)));});});
    // lumps of old snow (dimples, on corn), at two sizes turned against each other so the repeat never shows (one, at a lower level); each big lump its own white
    if(Q.lumps)If(fp.lessThan(.4).and(w1.greaterThan(0)),()=>{const c=.766,s=.643,rot=v=>vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c))),back=v=>vec2(v.x.mul(c).add(v.y.mul(s)),v.y.mul(c).sub(v.x.mul(s))),T2=TT[2]*1.618;
      const m=texture(D[2],p.div(TT[2])).grad(dpx.div(TT[2]),dpy.div(TT[2])).toVar(),n=Q.lumps>1?texture(D[2],rot(p).div(T2).add(.31)).grad(rot(dpx).div(T2),rot(dpy).div(T2)).toVar():null,fm=ss(.4,.15,fp).mul(kv(LOOK.lump)).mul(soft).mul(rough).toVar();
      if(n){det.addAssign(m.xy.mul(.62).add(back(n.xy).mul(.38)).mul(fm));cav.addAssign(m.z.mul(.62).add(n.z.mul(.38)).sub(.55).mul(fm).mul(.5));}
      else{det.addAssign(m.xy.mul(.75).mul(fm));cav.addAssign(m.z.sub(.55).mul(fm).mul(.4));}
      clump.assign(mix(.5,m.w,ss(.4,.1,fp).mul(abs(fm))));
      // close by, each lump's shadow on the snow behind it: look toward the sun over the lumps, 8 and 22 cm away. Their heights differ by .0462 m at
      // most (the bake below), so where the sun stands too high for that to reach, they aren't read
      if(Q.lumpShade)If(fp.lessThan(.15).and(fm.greaterThan(.05)).and(vis.greaterThan(.02)),()=>{const H=k=>texture(D[2],p.add(sxz.mul(k)).div(TT[2])).grad(dpx.div(TT[2]),dpy.div(TT[2])).z;
        const dh=k=>H(k).sub(m.z).mul(.012*.62).mul(fm).sub(tanE.mul(k)),top=float(0).toVar();for(const k of[.08,.22])If(tanE.mul(k).lessThan(fm.mul(.029)),()=>{top.assign(max(top,dh(k)));});
        occ.assign(ss(0,.004,top).mul(ss(.15,.06,fp)).mul(.85));});});
    // the wind's ripples and sastrugi, in patches
    if(Q.ripples)If(fp.lessThan(.35).and(w1.greaterThan(0)).and(max(windy,K.wind.add(K.settled).add(K.crust)).greaterThan(.02)),()=>{const w=texture(D[1],toW(p).div(TT[1])).grad(toW(dpx).div(TT[1]),toW(dpy).div(TT[1])).toVar();
      det.addAssign(fromW(w.xy).mul(ss(.06,.02,fp).mul(max(kv(LOOK.rip),windy)).mul(soft)));det.addAssign(fromW(w.zw).mul(ss(.35,.12,fp).mul(max(kv(LOOK.sas),windy.mul(.8))).mul(S.snow.x.mul(.5).add(.5)).mul(soft)));});
    // soft swells and the old tracks other skiers left (on the runs, the day's own): in cells of 64 m with wavy edges, each turned so its tracks
    // run down the fall line at its middle and shifted so no two show the same piece; more of them near the runs, fewer under fresh snow
    const old=vec2(0).toVar(),oldD=float(0).toVar(),swH=float(0).toVar(),tsh=float(0).toVar();
    If(fp.lessThan(.9).and(w1.greaterThan(0)),()=>{const C=40,q=p.add(nz.xy.sub(.5).mul(16)).div(C),ci=floor(q).toVar(),f=fract(q).toVar(),ex=min(f.x,f.x.oneMinus()),ez=min(f.y,f.y.oneMinus());
      const nbc=ci.add(select(ex.lessThan(ez),vec2(sign1(f.x.sub(.5)),0),vec2(0,sign1(f.y.sub(.5))))).toVar(),wS=ss(0,.09,min(ex,ez)).mul(.5).add(.5).toVar();
      const amp=kv(LOOK.old).mul(float(1).sub(G.fall.mul(.5))).mul(ss(.9,.2,fp)).mul(w1).mul(ss(.02,.16,min(ex,ez))).toVar(),day=ss(9,14.5,G.hour).mul(vc.z).mul(float(1).sub(G.fall)).toVar(),fs=ss(.9,.2,fp).mul(kv(LOOK.swell)).mul(soft).mul(S.snow.y.mul(-.4).add(1.2)).toVar();
      const smp=(cl,k)=>{const h=pcg(int(cl.x).add(int(77)),int(cl.y).sub(int(901))),o=cl.add(.5).mul(C),fl=S.N.sample(muv(o,S.map)).level(5).xy,a0=h.x.mul(6.2831853);
        const al=select(length(fl).greaterThan(.03),normalize(fl),vec2(cos(a0),sin(a0))).toVar(),ac=vec2(al.y.negate(),al.x),tl=v=>vec2(dot(v,ac),dot(v,al)),wl=v=>ac.mul(v.x).add(al.mul(v.y));
        const t=texture(D[3],tl(p.sub(o)).div(TT[3]).add(h)).grad(tl(dpx).div(TT[3]),tl(dpy).div(TT[3])).toVar(),now=select(h.x.lessThan(day.mul(.8)),float(2.2),float(1)),pr=ss(.15,.5,h.y.mul(.6).add(vc.z.mul(.6)).add(day.mul(.4))).mul(k).mul(now);
        swH.addAssign(t.x.mul(fs).mul(k));old.addAssign(wl(t.zw).mul(amp).mul(pr));oldD.addAssign(t.y.negate().mul(amp).mul(pr));
        // close by in sun, the shadow a track's wall throws across its floor: look 6 and 14 cm toward the sun
        if(Q.trackShade)If(fp.lessThan(.05).and(vis.greaterThan(.02)).and(t.y.lessThan(-.004)),()=>{const sl=tl(sxz).div(TT[3]),H=s=>texture(D[3],tl(p.sub(o)).div(TT[3]).add(h).add(sl.mul(s))).grad(tl(dpx).div(TT[3]),tl(dpy).div(TT[3])).y;
          const dh=s=>H(s).sub(t.y).mul(amp).mul(pr).sub(tanE.mul(s));tsh.assign(max(tsh,ss(0,.006,max(dh(.06),dh(.14))).mul(ss(.05,.025,fp))));});};
      smp(ci,wS);If(wS.lessThan(1),()=>{smp(nbc,wS.oneMinus());});});
    {const sx=dFdx(swH),sy=dFdy(swH),dd=dpx.x.mul(dpy.y).sub(dpx.y.mul(dpy.x)),dv=select(abs(dd).lessThan(1e-12),float(1e-12),dd);swl.assign(vec2(dpy.y.mul(sx).sub(dpx.y.mul(sy)),dpx.x.mul(sy).sub(dpy.x.mul(sx))).div(dv).mul(ss(.9,.3,fp)));}
    const gM=g.add(swl).toVar(),NP=normalize(vec3(gM.add(det).x.negate(),1,gM.add(det).y.negate())).toVar();det.addAssign(old);det.addAssign(tk.g.mul(w1));
    const gA=gM.add(det),NM=normalize(vec3(gM.x.negate(),1,gM.y.negate())).toVar(),N=normalize(vec3(gA.x.negate(),1,gA.y.negate())).toVar();
    // the colour of the snow: a little uneven over the hill and from lump to lump, each grain its own, needles in the forest, thrown snow and new snow fresh
    const alb=kc(LOOK.alb).toVar();alb.mulAssign(mix(1,nb.x.mul(.06).add(.965),.8));alb.mulAssign(grain.sub(.5).mul(kv(LOOK.fine).mul(.08)).add(1));alb.mulAssign(clump.sub(.5).mul(.07).mul(dark).add(1));alb.mulAssign(float(1).sub(ss(.35,.8,pz.z).mul(float(.07).sub(K.powder.mul(.04))).mul(w1)));
    alb.assign(mix(alb,vec3(.962,.968,.976),max(tk.loose.mul(.7),G.fall.mul(.6))));alb.assign(mix(alb,vec3(.30,.25,.20),speck.mul(.8)));
    // light (light.js): the sun, the sky by direction, how much sky the spot sees, light off sunlit snow nearby. Less sky down in pits, hollows,
    // old ruts and grooves; in flat light more so, as that is what still shows the shape of the snow
    pit.addAssign(max(cav.negate(),0).mul(.2).add(ss(0,.3,tk.h.negate()).mul(.32)).add(clamp(oldD.mul(2).mul(vis.mul(-.75).add(1)),0,.2)));pit.mulAssign(dark);occ.assign(max(occ,tsh.mul(.9)));
    const ao=float(1).sub(forest.mul(.2)).mul(float(1).sub(min(pit,.6))).toVar(),nl=dot(N,L.sunD).toVar(),nlM=dot(NM,L.sunD).toVar(),visD=vis.mul(occ.oneMinus()).toVar(),col=L.litN(alb,N,visD,ao,.3).toVar();
    // the small shapes a little stronger than the light alone makes them, as the eye sees snow: the film's shoulder would flatten them in bright sun,
    // and in the shade the sky on the sun's side models them
    const wr=v=>clamp(v.add(.3).div(1.3),0,1),dS=normalize(vec3(sxz.mul(.6),1)).toVar();
    const nP=dot(NP,L.sunD);col.addAssign(alb.mul(L.sunC).mul(visD).mul(max(nP,0).sub(max(nlM,0)).mul(1.3).add(wr(nP).sub(wr(nlM)).mul(.4))).mul(w1));
    col.addAssign(alb.mul(L.shC).mul(dot(NP,dS).sub(dot(NM,dS))).mul(vis.mul(-.5).add(1)).mul(1.1).mul(w1));col.assign(max(col,vec3(0)));
    // light through thin ridges and the walls of tracks: where a small face turns from the sun the slope faces, it still glows; deep in a groove the light comes out bluer
    if(Q.sheen)col.addAssign(L.sunC.mul(vis).mul(alb).mul(vec3(.80,.93,1.06)).mul(max(nlM.sub(nl),0).add(ss(0,.25,tk.h.negate()).mul(max(nlM,0)).mul(.4))).mul(kv(LOOK.trans)).mul(w1).mul(.3));
    col.mulAssign(mix(vec3(1),vec3(.86,.95,1.06),min(pit,.6).mul(vis.mul(-.6).add(1))));
    if(Q.sheen){const back=pow(max(dot(Vd,L.sunD),0),3).toVar(),crest=max(cav,0).add(max(tk.h,0).mul(40)).toVar();
      col.addAssign(L.sunC.mul(vis).mul(vec3(1,.86,.66)).mul(back).mul(clamp(crest.mul(1.6),0,1)).mul(kv(LOOK.trans)).mul(.55).mul(w1));}
    const N0=normalize(vec3(g.x.negate(),1,g.y.negate())).toVar();
    // flat light: the sun hidden behind the cloud still lights one side of every bump a little more, so the slope ahead reads
    const dF=normalize(L.sunD.add(vec3(0,.6,0))).toVar();col.addAssign(alb.mul(L.shC).mul(L.over).mul(dot(N,dF).sub(dot(N0,dF)).mul(1.6).add(dot(N0,dF).mul(.34)).sub(.12)).mul(w1));
    col.mulAssign(float(1).sub(L.over.mul(N.y.oneMinus().mul(1.5).add(min(pit,.5).mul(.4))).mul(w1)));
    // snow glows a little where light and shade meet (on the big shapes only), brightens toward the sun, most at a glancing look, and sheens at the horizon
    if(Q.sheen){col.addAssign(L.sunC.mul(vec3(.08,.03,.025)).mul(exp(abs(dot(N0,L.sunD)).mul(-7)).mul(vis)));
      const fwd=max(dot(Vd,L.sunD),0).toVar(),graze=float(1).sub(max(dot(NM,Vd.negate()),0));
      col.addAssign(L.sunC.mul(vis).mul(pow(fwd,5).mul(.08).add(pow(fwd,24).mul(.06))).mul(graze.mul(.6).add(.4)));
      col.addAssign(mix(L.hor,L.zen,.35).mul(pow(max(dot(NM,Vd.negate()),0).oneMinus(),4)).mul(.05));}    // crust, slush and ice: a sheen of the sky, and the sun's glare on ice
    const gl=kv(LOOK.gloss).mul(w1).toVar();
    if(Q.gloss)If(gl.greaterThan(.01),()=>{const ro=kv(LOOK.rough),R=reflect(Vd,N),env=L.painted(normalize(vec3(R.x,max(R.y,.03),R.z))),cv=max(dot(N,Vd.negate()),1e-3),fr=pow(float(1).sub(cv),5).mul(.98).add(.02);
      const Hh=normalize(L.sunD.sub(Vd)),nh=max(dot(N,Hh),0),a2=ro.mul(ro).mul(ro).mul(ro),dd=nh.mul(nh).mul(a2.sub(1)).add(1),Dg=min(a2.div(dd.mul(dd).mul(3.14159)),300);
      col.addAssign(env.mul(fr).mul(gl).mul(.8).add(L.sunC.mul(vis).mul(Dg).mul(fr.add(.04)).mul(gl).mul(.05)));});
    // rock where the snow can't hold (rock.js)
    const rkk=float(0).toVar();If(sf.x.greaterThan(.05).or(w1.lessThan(1)),()=>{const rk=rockLook(stage,{p,y:alt,N:NM,dist,vis,ao});rkk.assign(rk.k.mul(mix(ss(.32,.62,steep),1,w1.oneMinus())));col.assign(mix(col,rk.col,rkk));});
    // forest too far to draw tree by tree
    const fw=mix(vr.z.mul(ss(S.treeline.add(120),S.treeline.sub(260),alt.add(nb.y.sub(.5).mul(300)))),sf.y.mul(ss(S.treeFar.mul(.22),S.treeFar.mul(.9),dist)),w1).toVar();
    If(fw.greaterThan(.01),()=>{const q=vec2(p.x.add(p.y.mul(.3)),p.y.mul(1.1).sub(alt.mul(.7))),q2=vec2(p.y,p.x.add(alt)),n31=()=>S.noise.sample(q.div(31)).grad(dpx.div(31),dpy.div(31));
      // one read of noise for the stands and the streaks, or three
      const one=Q.woods<2?n31().toVar():null,mt=(one?one.x:S.noise.sample(p.div(95)).grad(dpx.div(95),dpy.div(95)).y).mul(.6).add(nz.x.mul(.4)).toVar();
      const st=(one?one.y:n31().y.mul(.55).add(S.noise.sample(q2.div(11)).grad(dpx.div(11),dpy.div(11)).x.mul(.45))).toVar();
      const fc=mix(vec3(.022,.060,.074),alb.mul(vec3(.74,.83,.94)),clamp(S.snow.z.mul(.34).mul(ss(.35,.72,mt)).add(.16).add(st.sub(.5).mul(.9)),.03,.8));
      col.assign(mix(col,L.lit(fc,nlM.mul(.7).add(.18),.4,vis.mul(mt.mul(.3).add(.72)),.70,.35),ss(.18,.62,fw.add(mt.sub(.5).mul(.35)).add(st.sub(.5).mul(.55))).mul(.92)));});
    // at the map's edge: far.js's own look, so the two meet in colour exactly
    If(w1.lessThan(1),()=>{const edge=distantLook(stage,{p,alt,g:vr.xy,dist,rel:vP,vis:L.farReach(p)});col.assign(mix(edge,col,w1));});    // the faint line to the bottom
    If(G.guide.x.greaterThan(0).and(dist.lessThan(420)),()=>{const b=float(1e6).toVar(),sl=float(0).toVar();
      Loop(23,({i})=>{const A=G.route.element(i).toVar(),B=G.route.element(i.add(1)).toVar(),e=B.xy.sub(A.xy).toVar(),k=clamp(dot(p.sub(A.xy),e).div(max(dot(e,e),1e-4)),0,1).toVar(),d=length(p.sub(A.xy).sub(e.mul(k))).toVar();
        If(d.lessThan(b),()=>{b.assign(d);sl.assign(mix(A.z,B.z,k));});});
      const w=dist.mul(.014).add(1),a=exp(b.mul(b).div(w.mul(w)).negate()).mul(ss(4,20,dist)).mul(ss(230,410,dist).oneMinus()).mul(sin(sl.sub(S.T.mul(11)).mul(.075)).mul(.2).add(.8)),lm=dot(col,vec3(.3,.6,.1));
      col.assign(mix(col,mix(vec3(1.62,1.10,.62),vec3(.42,.72,1.12),vis).mul(lm.mul(1.12).add(.03)),clamp(a.mul(G.guide.x),0,1).mul(.55)));});
    const out=min(col,vec3(6)).mul(ha.sub(hb.x)).add(hb).toVar();
    // single crystals catching the sun: fixed to the snow and sized to the pixel, faded out before they could shimmer
    if(Q.sparkle)If(L.glint.greaterThan(0).and(dist.lessThan(48)).and(w1.greaterThan(0)).and(rkk.lessThan(.9)),()=>{
      const s=G.sparkle(p,fp,N,Vd,kv(LOOK.spark).mul(float(1).sub(tk.loose.mul(.5))).mul(float(1).sub(speck)),kv(LOOK.big)).mul(ss(48,26,dist)).mul(rkk.oneMinus()).mul(L.glint);
      out.addAssign(L.sunC.mul(vis.mul(.92).add(.08)).mul(s).mul(2.6).mul(ha.sub(hb.x)));});
    return vec4(out,1);})();}
  // one crystal in some cells of a grid about five pixels wide, at two sizes faded into each other; each crystal's face tilted its own way,
  // so it flashes only when the sun, the face and the eye line up. dens: share of cells with a crystal, big: their size
  sparkle(p,fp,N,Vd,dens,big){const L=this.stage.light,o=float(0).toVar(),lf=log2(fp.div(big).div(.0012)).toVar(),lv=floor(lf),fr=lf.sub(lv),Hv=normalize(L.sunD.sub(Vd)).toVar();
    for(let k=0;k<2;k++){const cs=exp2(lv.add(k)).mul(.006).mul(big),i=floor(p.div(cs)).toVar(),ix=int(i.x),iz=int(i.y),h=pcg(ix.add(int(k*7919+13)),iz),j=pcg(ix.sub(int(5003)),iz.add(int(k*104729+71))),t=pcg(ix.add(int(311)),iz.sub(int(k*613+997)));
      const c=i.add(j.mul(.7).add(.15)).mul(cs),dp=length(p.sub(c)).div(fp.mul(big)),gn=normalize(N.add(vec3(t.x.sub(.5),0,t.y.sub(.5)).mul(1.3))),s=pow(max(dot(gn,Hv),0),200);
      o.addAssign(select(h.x.lessThan(dens),s,float(0)).mul(exp(dp.mul(dp).mul(-1.3))).mul(k===0?fr.oneMinus():fr));}
    return o;}
  // craters where clumps of snow fell from the branches: one in some cells of 70 cm, a bowl with a low rim. vec3(slope, depth for the shade)
  pocks(p){const o=vec3(0).toVar(),C=.7,i=floor(p.div(C)).toVar();
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){const cl=i.add(vec2(x,y)),h=pcg(int(cl.x).add(int(4441)),int(cl.y).sub(int(2903))),j=pcg(int(cl.x).sub(int(77)),int(cl.y).add(int(5381))),c=cl.add(j.mul(.6).add(.2)).mul(C),r=h.y.mul(.16).add(.07),v=p.sub(c),d=length(v).div(r).toVar();
      const on=select(h.x.lessThan(.42).and(d.lessThan(1.35)),float(1),float(0)),D=j.x.mul(.02).add(.008),e=exp(d.sub(1).mul(d.sub(1)).mul(-14)),sl=d.mul(2).mul(D).sub(e.mul(d.sub(1)).mul(28).mul(D).mul(.3)).div(r);
      o.addAssign(vec3(v.div(max(length(v),1e-4)).mul(select(d.lessThan(1),sl,e.mul(d.sub(1)).mul(-8.4).mul(D).div(r))),max(float(1).sub(d.mul(d)),0).mul(D).mul(8)).mul(on));}
    return o;}
  quality(q){this.K.value=q.detail;if(q.patch!==this.patch){this.patch=q.patch;this.geo.dispose();this.mesh.geometry=this.geo=patchMesh(this.cap,q.patch);}}
  frame(f){const P=this.S.patches,a=this.geo.attributes.aInst,A=a.array,src=P.near,n=Math.min(P.nn,this.cap),cnt=this.cnt.fill(0),bk=this.bk;
    // the squares, smallest (nearest) first, so the near ground hides what lies behind it before that is painted
    for(let i=0;i<n;i++){const b=Math.max(0,Math.min(39,Math.round(Math.log2(src[i*4+2]))+6));bk[i]=b;cnt[b]++;}
    let s=0;for(let b=0;b<40;b++){const c=cnt[b];cnt[b]=s;s+=c;}
    for(let i=0;i<n;i++){const o=cnt[bk[i]]++*4;A[o]=src[i*4];A[o+1]=src[i*4+1];A[o+2]=src[i*4+2];A[o+3]=0;}
    a.clearUpdateRanges();a.addUpdateRange(0,Math.max(4,n*4));a.needsUpdate=true;this.geo.instanceCount=n;
    const E=f.E,g=E.guide;this.guide.value.set(g[0],g[1],g[2],g[3]);if(E.route){const r=E.route;for(let i=0;i<24;i++)this.route.array[i].set(r[i*4],r[i*4+1],r[i*4+2],r[i*4+3]);}
    this.hour.value=f.X?.hour??12;this.fall.value=E.snow||0;}
  era(place){this.comb(place);}
  dispose(){this.geo.dispose();this.mat.dispose();for(const t of this.D)t.dispose();this.tComb.dispose();}
}
const sign1=x=>select(x.lessThan(0),float(-1),float(1));