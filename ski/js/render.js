// Puts one frame together: sky, land, forest, skier, powder, then film.
import {GX,M4,V} from './gl.js';import {TERRAIN_VS,TERRAIN_FS,BAKE_FS,Tiles} from './terrain.js';import {Trees} from './trees.js';import {SKY_FS,STAR_VS,STAR_FS,stars,noiseTex} from './sky.js';import {FILMS,BRIGHT_FS,DOWN_FS,UP_FS,RAYS_FS,FILM_FS} from './film.js';import {PN} from './ground.js';
export const QUALITY={
  light:{scale:.75,msaa:2,K:3.4,min:8,near:26,mid:170,far:1000,fill:480,shadow:1024,flakes:1500,treeFar:1000},
  medium:{scale:1,msaa:4,K:4.2,min:4,near:34,mid:260,far:1700,fill:700,shadow:1536,flakes:3200,treeFar:1700},
  high:{scale:1,msaa:4,K:5,min:4,near:50,mid:380,far:2300,fill:900,shadow:2048,flakes:5200,treeFar:2300}};
QUALITY.basic=QUALITY.light;   // the new picture (draw/stage.js) has a level below Light; here Basic draws as Light
const NORMAL_FS=`in vec2 vUV;out vec4 o;uniform sampler2D uSrc;uniform float uCell;void main(){ivec2 q=ivec2(gl_FragCoord.xy),m=textureSize(uSrc,0)-1;
  #define H(x,y) texelFetch(uSrc,clamp(q+ivec2(x,y),ivec2(0),m),0).r
  float a=H(1,0)-H(-1,0),b=H(0,1)-H(0,-1),c=H(1,1)-H(-1,1)+H(1,-1)-H(-1,-1),d=H(1,1)-H(1,-1)+H(-1,1)-H(-1,-1);o=vec4((a*2.+c)/(8.*uCell),(b*2.+d)/(8.*uCell),0.,1.);}`;
export class Renderer{
  constructor(gl,place,q='high'){this.gx=new GX(gl);this.gl=gl;this.place=place;this.q=QUALITY[q];this.film=FILMS[0];this.t=0;this.look={fov:1.2,fade:1,flash:0};const g=this.gx;
    this.P={land:g.prog('land',TERRAIN_VS,TERRAIN_FS),sky:g.prog('sky',0,SKY_FS),star:g.prog('star',STAR_VS,STAR_FS),bake:g.prog('bake',0,BAKE_FS),norm:g.prog('norm',0,NORMAL_FS),bright:g.prog('bright',0,BRIGHT_FS),down:g.prog('down',0,DOWN_FS),up:g.prog('up',0,UP_FS),rays:g.prog('rays',0,RAYS_FS),film:g.prog('film',0,FILM_FS)};
    this.trees=new Trees(this,place.ground);if(place.trees)for(const k of['P','Z','F','S'])this.P['t'+k]=this.trees[k];}
  load(){const g=this.gx,gl=this.gl,m=this.place.maps;gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    const f32=(d,n)=>g.tex({w:n,h:n,f:'r32f',data:d,near:1});this.tMid=f32(m.mid,m.midSize);this.tFar=f32(m.far,m.farSize);
    this.tMidN=this.normals(this.tMid,m.midSize,m.midCell);this.tFarN=this.normals(this.tFar,m.farSize,m.farCell);
    this.tSurf=g.tex({w:m.surface.w,h:m.surface.h,f:'rgba8',data:m.surface.data,mip:1,an:4});this.tWood=m.wood?g.tex({w:m.wood.w,h:m.wood.h,f:'r8',data:m.wood.data,mip:1,an:4}):null;
    this.tPil=g.tex({w:PN,h:PN,f:'rgba16f',data:this.place.ground.pil.o,mip:1,rep:1,an:4});const nz=noiseTex();this.tNoise=g.tex({w:nz.n,h:nz.n,f:'rgba8',data:nz.o,mip:1,rep:1,an:4});
    const s=stars();this.star=g.mesh(s);this.bake=[0,1].map(()=>g.target(1024,1024,'rgba8'));this.bk=0;this.bkey='';this.snow();this.trees.load();
    const n=this.q.shadow;const t=g.target(n,n,'rgba8',{depth:1,near:1});this.tz={...t.z,b:t.b,w:n,h:n};}
  normals(src,n,cell){const g=this.gx,gl=this.gl,t=g.target(n,n,'rg16f',{an:8});g.to(t);g.use(this.P.norm,{uSrc:src,uCell:cell});g.full();gl.bindTexture(gl.TEXTURE_2D,t.t);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);return t;}
  // the snow lies differently: new heights, new slopes, trees stood up again
  snow(){const g=this.gx,gl=this.gl,m=this.place.maps,G=this.place.ground;m.heights=G.heights;if(this.tH)gl.deleteTexture(this.tH.t);if(this.tN)g.free(this.tN);this.tH=g.tex({w:m.size,h:m.size,f:'r32f',data:G.heights,near:1});this.tN=this.normals(this.tH,m.size,m.cell);let top=-1e9;for(let i=0;i<G.heights.length;i+=7)if(G.heights[i]>top)top=G.heights[i];this.top=top;
    if(!this.tiles)this.tiles=new Tiles(g,m);else this.tiles.build();if(this.trees.big)this.trees.settle();this.bkey='';}
  resize(w,h){const g=this.gx,q=this.q;w=Math.max(16,Math.round(w*q.scale));h=Math.max(16,Math.round(h*q.scale));if(this.w===w&&this.h===h&&this.mq===q.msaa)return;this.w=w;this.h=h;this.mq=q.msaa;for(const r of[this.ms,this.hdr,this.ray,...(this.bl||[]),...(this.bu||[])])g.free(r);this.ms=g.msaa(w,h,q.msaa);this.hdr=g.target(w,h);this.bl=[];this.bu=[];let a=w>>1,b=h>>1;for(let i=0;i<6&&b>6;i++){this.bl.push(g.target(a,b));this.bu.push(g.target(a,b));a>>=1;b>>=1;}this.ray=g.target(Math.max(8,w>>2),Math.max(8,h>>2));}
  common(cam,E,dt){const m=this.place.maps,G=this.place.ground,q=this.q;const sea=this.place.place.seaAt??1330;return{uCam:cam.p,uSunD:E.sunD,uSunC:E.sunC,uShC:E.sh,uUpC:E.up,uZen:E.zen,uHor:E.hor,uGlow:E.glow,uFa:E.fa,uFs:E.fs,uAir:[E.thick*2.1e-5*(1+E.thick*.30),1/1500,this.place.place.valley??1000,1.1+E.over*3],uSeaV:[sea-60+E.sea*70,E.sea>.02?Math.min(1,E.sea*1.6):0,.6+E.sea,0],uT:E.t,uWind:[E.drift/Math.max(E.t,.01),E.drift*.35/Math.max(E.t,.01)],uNoise:this.tNoise,
      uH:this.tH,uN:this.tN,uPil:this.tPil,uSurf:this.tSurf,uMid:this.tMid,uMidN:this.tMidN,uWood:this.tWood,uFar:this.tFar,uFarN:this.tFarN,uMap:[m.size,m.cell,0,this.top+30],uMapM:[m.midSize,m.midCell,0,0],uMapF:[m.farSize,m.farCell,0,0],uSnow:[G.amp,G.snow,Math.min(1,.28+.62*G.snow+E.snow*.12),G.powder],
      uTreeline:this.place.place.treeline??1600,uTreeFar:q.treeFar,uGlint:E.over>.6?0:1.5*(1-E.over),uTrk:null};}
  sun(C,E){const k=E.trueSun.map(v=>v.toFixed(3)).join()+(E.moon?'m':'')+this.place.ground.snow;if(k!==this.bkey){const first=!this.bkey;this.bkey=k;const d=Math.max(E.sunD[0]*(this.bd?.[0]??9)+E.sunD[1]*(this.bd?.[1]??0)+E.sunD[2]*(this.bd?.[2]??0));if(first||d<.99995){this.bd=E.sunD;const g=this.gx,t=this.bake[1-this.bk];g.to(t);g.use(this.P.bake,C);g.full();this.bk=1-this.bk;this.mixT=first?1:0;}}
    this.mixT=Math.min(1,(this.mixT??1)+.05);C.uBakeA=this.bake[1-this.bk];C.uBakeB=this.bake[this.bk];C.uBakeK=this.mixT;if(this.mixT>=1)C.uBakeA=C.uBakeB;}
  render(cam,E,X,dt){const g=this.gx,gl=this.gl,q=this.q,P=this.P;this.t+=dt;const asp=this.w/this.h,ty=Math.tan(this.look.fov/2/Math.max(1,1.25/asp)),tx=ty*asp,{p,f,r,u}=cam;
    const view=M4.view(r,u,V.mul(f,-1)),pr=(n,F)=>new Float32Array([1/tx,0,0,0,0,1/ty,0,0,0,0,(F+n)/(n-F),-1,0,0,2*F*n/(n-F),0]),VP=M4.mul(pr(.45,280000),view),VPn=M4.mul(pr(.04,60),view);
    const C=this.common(cam,E,dt);C.uVP=VP;C.uRot=new Float32Array([...r,...u,...f.map(v=>-v)]);C.uTan=[tx,ty];C.uRoute=E.route||null;C.uClear=X.clear||1.9;C.uTo=X.to?[X.to[0]-p[0],X.to[1]-p[1],X.to[2]-p[2],1]:[0,0,1,0];C.uGuide=E.guide||[0,0,0,0];gl.disable(gl.BLEND);gl.depthMask(true);
    this.sun(C,E);if(X.tracks)X.tracks.before(C,X.at);if(X.body)X.body.before(this,C);
    // sharp shadows from the trees around you. The picture moves in whole steps so its edges never crawl
    this.trees.frame(p,f,q);if(this.place.trees&&(E.over<.8)){const S=100,n=this.tz.w,z=E.sunD,x=V.norm(V.cross([0,1,.0001],z)),y=V.cross(z,x),st=2*S/n,c=V.add(p,[f[0]*48,0,f[2]*48]);const a=Math.round(V.dot(c,x)/st)*st-V.dot(p,x),b=Math.round(V.dot(c,y)/st)*st-V.dot(p,y),d=V.dot(c,z)-V.dot(p,z);const W=M4.view(x,y,z);W[12]=-a;W[13]=-b;W[14]=-d;const M=M4.mul(new Float32Array([1/S,0,0,0,0,1/S,0,0,0,0,-1/170,0,0,0,0,1]),W);
      g.to(this.tz);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.CULL_FACE);gl.colorMask(false,false,false,false);this.trees.shadow({...C,uVP:M});gl.colorMask(true,true,true,true);C.uTreeZ=this.tz;C.uTreeM=M;C.uTreeOn=1;}else C.uTreeOn=0;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.ms.b);gl.viewport(0,0,this.w,this.h);gl.disable(gl.DEPTH_TEST);g.use(P.sky,C,{uCl:[E.puffs*(1-E.over*.3),E.high,E.over,0],uStars:E.stars,uMoonOn:E.moon?1:0,uTrue:E.trueSun});g.full();
    if(E.stars>.01){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);g.use(P.star,C,{uPx:this.h/900,uStars:E.stars});gl.bindVertexArray(this.star.v);gl.drawElements(gl.POINTS,this.star.n,this.star.type,0);gl.disable(gl.BLEND);}
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
    const pl=[];for(const[s,t]of[[1,tx],[-1,tx]])pl.push(V.norm(V.add(V.mul(f,t),r,s)));for(const[s,t]of[[1,ty],[-1,ty]])pl.push(V.norm(V.add(V.mul(f,t),u,s)));
    const k=this.tiles.select(p,pl,q.K,q.min);gl.enable(gl.CULL_FACE);gl.frontFace(gl.CCW);g.use(P.land,C,{uK:q.K});g.draw(this.tiles.m,k);gl.disable(gl.CULL_FACE);
    if(this.place.trees){gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);this.trees.draw(C,q);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);}
    if(X.body&&X.body.full)X.body.draw({...C,uVP:VP});
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);if(X.spray)X.spray.draw(C);gl.depthMask(true);
    if(X.body&&!X.body.full){gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);X.body.draw({...C,uVP:VPn});gl.enable(gl.BLEND);}
    gl.disable(gl.DEPTH_TEST);if(X.flakes)X.flakes.draw(C,q.flakes,asp);gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.ms.b);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.hdr.b);gl.blitFramebuffer(0,0,this.w,this.h,0,0,this.w,this.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    // glow
    const F=this.film;let src=this.hdr;this.bl.forEach((t,i)=>{g.to(t);g.use(i?P.down:P.bright,{uSrc:src});g.full();src=t;});let acc=this.bl.at(-1);for(let i=this.bl.length-2;i>=0;i--){g.to(this.bu[i]);g.use(P.up,{uSrc:acc,uBase:this.bl[i],uK:.92});g.full();acc=this.bu[i];}
    const sv=[V.dot(E.sunD,r),V.dot(E.sunD,u),V.dot(E.sunD,f)];let rk=0,sx=.5,sy=.5;if(sv[2]>.12&&E.over<.9){sx=sv[0]/sv[2]/tx*.5+.5;sy=sv[1]/sv[2]/ty*.5+.5;const e=Math.max(Math.abs(sx-.5),Math.abs(sy-.5));rk=Math.max(0,1-Math.max(0,e-.5)*2.2)*(.10+.10*Math.min(1,E.thick/3))*(E.moon?.25:1);}
    g.to(this.ray);if(rk>.002){g.use(P.rays,{uSrc:this.bl[Math.min(1,this.bl.length-1)],uSunS:[sx,sy,rk]});g.full();}else{gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);const W=this.outW||this.w,H=this.outH||this.h;gl.viewport(0,0,W,H);
    g.use(P.film,{uSrc:this.hdr,uGlowT:acc,uRaysT:this.ray,uGrain:this.tNoise,uRes:[W,H],uA:[F.con,F.sat,F.lift,1+(E.night||0)*.35],uB:[F.bloom,F.hal,F.grain,F.vig],uC:[F.frame||0,F.weave||0,F.soft||0,F.mono||0],uTint:F.tint,uShT:F.sh,uHi:F.hi,uSeed:Math.floor(this.t*16)%997,uFade:this.look.fade,uFlash:this.look.flash});g.full();}
}
