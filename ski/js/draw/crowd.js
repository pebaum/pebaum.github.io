// People on the mountain, drawn: many at once in a few draws, the near ones whole and the far ones simpler, fading from one to the next
// with no visible jump. Their figures, clothes and poses come from js/figures.js; where they are and what they do from the game's crowd
// (js/crowd.js), twelve numbers each, as docs/people.md says. Nobody on the mountain costs nothing: no draw and no work.
import * as THREE from 'three/webgpu';
import {Fn,attribute,uniform,texture,textureLoad,ivec2,int,float,vec2,vec3,vec4,positionGeometry,normalGeometry,normalLocal,normalWorld,positionWorld,cameraPosition,screenCoordinate,select,mix,dot,normalize,length,max,min,pow,sqrt,step,reflect,cos,sin,floor,fract,abs,smoothstep,If,Discard} from 'three/tsl';
import {figure,boxes,bake,looks,rows,idle,standRows,BONES,NLOOK,POSES} from '../figures.js';import {SLOTS} from '../shapes.js';import {ss,dataTex} from './shared.js';import {fabric} from './body.js';

const CAP=2048,IN=['iA','iB','iC','iD','iE','iF'],NI=IN.length*4,sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// the levels of detail: where each hands over to the next, and how wide the fade is. detail: rings of js/shapes.js; boxes: a box for each bone; bill: a flat figure
// one: blend only along the pose's own way, not the slope (cheaper, for small figures); shadowBoxes: cast the sun's shadow from the boxes instead of the figure
const LODS=[{detail:.45,shadow:true,fab:true},{detail:.15,shadowBoxes:true},{boxes:true,one:true},{bill:true}],EDGE=[15,55,190],FADE=[4,10,30];
// how tall and wide a flat far figure is for each pose, and where it starts below the feet's place (sitting: the seat)
// how much each pose looks about: standing, sitting and on the tow most; skiing a glance now and then; lying not at all
const GAZE=[1,.3,.3,.25,1,.5,0,.2,.4,1,.6];
const FLAT=[[0,1.72,.50],[0,1.62,.52],[0,1.62,.62],[0,1.2,.56],[-.55,.92,.56],[0,1.75,.5],[0,.36,1.45],[0,1.15,.62],[0,1.68,.52],[0,1.72,.5],[0,1.5,.56]];

export default class Crowd{
  static id='crowd';
  constructor(stage){this.stage=stage;const style='1980',B=this.baked=bake(style);
    this.tPose=dataTex(B.data,B.width,B.rows,THREE.RGBAFormat,THREE.FloatType,{near:1,name:'poses'});const L=this.looks=looks();
    this.tLook=dataTex(L.data,L.slots,NLOOK,THREE.RGBAFormat,THREE.FloatType,{near:1,name:'looks'});
    const near=figure(style,LODS[0].detail,B.mirror),mid=figure(style,LODS[1].detail,B.mirror),far=boxes(mid);this.figs=[near,mid,far];this.top=this.height(near,B,POSES[0].base+POSES[0].nb-1);
    // what each person passes to the graphics chip, six sets of four numbers in one buffer (WebGPU allows only eight buffers to a draw)
    this.lod=LODS.map((o,k)=>{const geo=o.bill?this.quad():this.geometry(this.figs[k]),ib=new THREE.InstancedInterleavedBuffer(new Float32Array(CAP*NI),NI);ib.setUsage(THREE.StreamDrawUsage);
      IN.forEach((n,i)=>geo.setAttribute(n,new THREE.InterleavedBufferAttribute(ib,4,i*4)));const A=ib.array;
      geo.instanceCount=0;geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);const mat=o.bill?this.flatMaterial():this.material(o,k),m=new THREE.Mesh(geo,mat);m.name='people '+(o.bill?'far':k);m.frustumCulled=false;
      stage.add(this,m,{shadow:!!o.shadow});const L={o,geo,A,ib,mat,m,n:0,extra:[]};
      // the shadow of the middle figures, from their boxes: the same people, the same buffer
      if(o.shadowBoxes){const sg=this.geometry(this.figs[2]);IN.forEach((n,i)=>sg.setAttribute(n,new THREE.InterleavedBufferAttribute(ib,4,i*4)));sg.instanceCount=0;sg.boundingSphere=geo.boundingSphere;
        const sm=new THREE.MeshBasicNodeMaterial();sm.name='people shadow';sm.positionNode=this.grounded(this.place(true).pos);const s=new THREE.Mesh(sg,sm);s.name='people '+k+' shadow';s.frustumCulled=false;stage.add(this,s,{shadow:'only'});L.extra.push({geo:sg,mat:sm,m:s});}
      return L;});
    // drawn once while loading, with nobody, so every level is compiled before anyone shows; the first frame with nobody hides them all
    this.tmp=new Float32Array(6);this.I={};this.shown=true;}
  // how tall the standing figure is, so a person of a given height is it scaled
  height(fig,B,row){let top=0;const o=(r,b)=>(r*BONES.length+b)*12,D=B.data;for(let i=0;i<fig.verts;i++){if(fig.bnd[i*4+2])continue;const b=fig.bnd[i*4],q=o(row,b),x=fig.pos[i*3],y=fig.pos[i*3+1],z=fig.pos[i*3+2];top=Math.max(top,D[q+4]*x+D[q+5]*y+D[q+6]*z+D[q+7]);}return top;}
  // a figure's corners in one buffer: place, normal, colour and gloss, uv, and bone, slot, variant and light
  geometry(f){const g=new THREE.InstancedBufferGeometry(),a=new Float32Array(f.verts*16);for(let i=0;i<f.verts;i++){const o=i*16;a.set(f.pos.subarray(i*3,i*3+3),o);a.set(f.nor.subarray(i*3,i*3+3),o+3);a.set(f.col.subarray(i*4,i*4+4),o+6);a.set(f.uv.subarray(i*2,i*2+2),o+10);a.set(f.bnd.subarray(i*4,i*4+4),o+12);}
    const b=new THREE.InterleavedBuffer(a,16);for(const[n,s,at]of[['position',3,0],['normal',3,3],['aCol',4,6],['uv',2,10],['aB',4,12]])g.setAttribute(n,new THREE.InterleavedBufferAttribute(b,s,at));g.setIndex(new THREE.BufferAttribute(f.idx,1));return g;}
  quad(){const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0]),3));g.setIndex(new THREE.BufferAttribute(new Uint16Array([0,1,2,0,2,3]),1));return g;}
  // where a corner of a person lies: the four nearest rows of its pose blended, each vertex moved by its bone, then turned, scaled and stood at the feet.
  // Vertices of what this person doesn't wear fold away to nothing
  place(one=false){const T=this.tPose;return{pos:Fn(()=>{const A=attribute('iA','vec4'),R=attribute('iB','vec4'),W=attribute('iC','vec4'),Dq=attribute('iD','vec4'),b=attribute('aB','vec4'),c0=int(b.x).mul(3);
      const wa=W.x,wb=W.y,w=[wa.oneMinus().mul(wb.oneMinus()),wa.mul(wb.oneMinus()),wa.oneMinus().mul(wb),wa.mul(wb)],rs=[R.x,R.y,R.z,R.w];
      const m=[0,1,2].map(k=>{if(one){const r0=textureLoad(T,ivec2(c0.add(k),int(rs[0]))),r1=textureLoad(T,ivec2(c0.add(k),int(rs[1])));return mix(r0,r1,wa).toVar();}let s=vec4(0);for(let i=0;i<4;i++)s=s.add(textureLoad(T,ivec2(c0.add(k),int(rs[i]))).mul(w[i]));return s.toVar();});
      // up close: the head turns about the top of the neck and nods about a point lower in it (its own y is up, z back); a breath swells the chest
      // and lifts the shoulders, and with them the head and the arms
      let L0=positionGeometry,N0=normalGeometry,lift=float(0);
      if(!one){const F=attribute('iF','vec4'),bx=b.x,hd=step(abs(bx.sub(2)),.5),tor=step(abs(bx.sub(1)),.5),yw=F.x.mul(hd),pt=F.y.mul(hd),cY=cos(yw),sY=sin(yw),cP=cos(pt),sP=sin(pt),pv=vec3(0,-.08,0);
        const nod=u=>vec3(u.x,u.y.mul(cP).sub(u.z.mul(sP)),u.y.mul(sP).add(u.z.mul(cP))),yaw=u=>vec3(u.x.mul(cY).add(u.z.mul(sY)),u.y,u.z.mul(cY).sub(u.x.mul(sY)));
        L0=yaw(nod(L0.sub(pv)).add(pv)).toVar();N0=yaw(nod(N0));const sw=F.z.mul(.022).mul(smoothstep(.16,.42,L0.y)).mul(tor).add(1);L0=vec3(L0.x.mul(sw),L0.y,L0.z.mul(sw));
        lift=F.z.mul(.007).mul(max(step(1.5,bx).mul(step(bx,10.5)),tor.mul(smoothstep(.22,.48,L0.y))));}
      const q=vec4(L0,1),p=vec3(dot(m[0],q),dot(m[1],q).add(lift),dot(m[2],q)).toVar(),n=N0,nn=vec3(dot(m[0].xyz,n),dot(m[1].xyz,n),dot(m[2].xyz,n));
      const v=b.z,hw=floor(Dq.w.div(100)),hr=floor(Dq.w.div(10)).sub(hw.mul(10)),ey=Dq.w.sub(floor(Dq.w.div(10)).mul(10)),keep=v.lessThan(.5).or(abs(v.sub(hw)).lessThan(.5)).or(abs(v.sub(hr)).lessThan(.5)).or(abs(v.sub(ey)).lessThan(.5));
      p.assign(select(keep,p,vec3(0)));const E=attribute('iE','vec4'),cy=cos(A.w),sy=sin(A.w),s=W.z,turn=u=>vec3(u.x.mul(cy).sub(u.z.mul(sy)),u.y,u.x.mul(sy).add(u.z.mul(cy)));
      // the snow sloping across the way they face (z of iE) lifts the uphill ski and boot and lowers the other; the legs take it up, the hips stay level.
      // Lying in the snow, the body follows the slope along the way too (w of iE)
      p.y.addAssign(p.x.mul(E.z).sub(p.z.mul(E.w)).mul(float(1).sub(smoothstep(.2,.95,p.y))));
      // tilted forward (about x, the nose down for a positive swing) and to the side (about z, tipping right), as a chair swings; 0 for everyone not seated
      const cf=cos(E.x),sf=sin(E.x),cs=cos(E.y),sn=sin(E.y),tilt=u=>{const a=vec3(u.x,u.y.mul(cf).add(u.z.mul(sf)),u.z.mul(cf).sub(u.y.mul(sf)));return vec3(a.x.mul(cs).add(a.y.mul(sn)),a.y.mul(cs).sub(a.x.mul(sn)),a.z);};
      normalLocal.assign(normalize(turn(tilt(nn))));return turn(tilt(p.mul(s))).add(A.xyz);})()};}
  // a rider whose chair casts no shadow (lifts cast none at this level) casts none either, so no skis hang alone in the snow
  grounded(pos){return select(attribute('iF','vec4').w.greaterThan(.5),vec3(0,-1e5,0),pos);}
  // the dither that hands one level over to the next: the same pixels kept by one and dropped by the other, the same each frame
  cut(){const Dq=attribute('iD','vec4'),sc=screenCoordinate.xy,d=fract(float(52.9829189).mul(fract(dot(sc,vec2(.06711056,.00583715))))),e=fract(float(52.9829189).mul(fract(dot(sc.add(vec2(5.3,1.7)),vec2(.06711056,.00583715)))));
    If(d.lessThan(Dq.x).or(d.greaterThanEqual(Dq.y)).or(e.greaterThanEqual(Dq.z)),()=>{Discard();});}
  // lit as the player's own body is lit: the day's light, the sun's reach, the air; close up, the cloth as well
  material(o,k){const L=this.stage.light,S=this.stage.shared,tL=this.tLook,m=new THREE.MeshBasicNodeMaterial();m.name='people '+k;const P=this.place(!!o.one);m.positionNode=P.pos;if(o.shadow)m.castShadowPositionNode=this.grounded(P.pos);
    m.colorNode=Fn(()=>{this.cut();const c=attribute('aCol','vec4'),b=attribute('aB','vec4'),look=attribute('iC','vec4').w,slot=int(b.y),pc=textureLoad(tL,ivec2(max(slot.sub(1),0),int(look))),use=slot.greaterThan(0).and(pc.w.greaterThan(.5));
      const alb0=select(use,pc.rgb,c.rgb).mul(b.w).toVar(),gl0=c.w,cloth=step(gl0,.35),vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP).toVar(),V=vP.negate().div(dist).toVar();
      const N=normalize(normalWorld).toVar();let alb=alb0,gl=gl0,sheen=cloth.mul(.2);if(o.fab){const F=fabric(S,N,gl0,cloth);N.assign(F.N);alb=alb0.mul(F.m).mul(F.tint);gl=F.gl;sheen=F.sheen;}
      N.assign(select(dot(N,V).lessThan(0),normalize(N.sub(V.mul(dot(N,V).mul(1.02)))),N));const vis=L.sunReach(positionWorld.xz,float(.2)).toVar(),nl=dot(N,L.sunD).toVar(),nv=max(dot(N,V),0).toVar();
      const col=L.lit(alb,nl,N.y,vis,float(1),cloth.mul(.18)).toVar(),H=normalize(L.sunD.add(V));col.addAssign(L.sunC.mul(vis).mul(max(nl,0)).mul(pow(max(dot(N,H),0),mix(14,130,gl))).mul(mix(.03,.55,gl)));
      const R=reflect(V.negate(),N),fr=pow(nv.oneMinus(),5).mul(.55).add(.04),sky=select(R.y.greaterThan(0),mix(L.hor,L.zen,sqrt(max(R.y,0))),L.upC.mul(1.1));
      col.addAssign(mix(sky,L.upC,.1).mul(fr).mul(mix(.25,1,gl)));col.addAssign(alb.mul(L.sunC.mul(vis).mul(max(nl.add(.3),0)).add(L.upC.mul(.6))).mul(pow(nv.oneMinus(),3)).mul(sheen));
      return vec4(min(L.air(col,vP,dist),vec3(5)),1);})();return m;}
  // the furthest people: a flat figure turned to the eye, jacket above, trousers below, a dot of a head, skis under it
  flatMaterial(){const L=this.stage.light,tL=this.tLook,m=new THREE.MeshBasicNodeMaterial();m.name='people far';const slot=k=>SLOTS.indexOf(k);
    m.positionNode=Fn(()=>{const A=attribute('iA','vec4'),F=attribute('iB','vec4'),q=positionGeometry,to=cameraPosition.xz.sub(A.xz),d=normalize(to.add(vec2(1e-4))),r=vec3(d.y,0,d.x.negate());
      return A.xyz.add(r.mul(q.x.mul(F.z))).add(vec3(0,F.x.add(q.y.mul(F.y.sub(F.x))),0));})();
    m.colorNode=Fn(()=>{this.cut();const F=attribute('iB','vec4'),look=int(attribute('iC','vec4').w),q=positionGeometry,u=q.x,y=q.y,h=F.y.sub(F.x),flat=F.z.greaterThan(1),pick=k=>textureLoad(tL,ivec2(slot(k),look)).rgb;
      // the outline: head, body and legs standing; lying down, one long shape
      const hd=length(vec2(u.mul(F.z).div(.13),y.sub(.92).mul(h).div(.13))),body=abs(u).lessThan(select(y.greaterThan(.5),.42,.28)).and(y.lessThan(.86)),inside=select(flat,abs(u).lessThan(.46).and(y.lessThan(.9)),body.or(hd.lessThan(1)));
      If(inside.not(),()=>{Discard();});const top=select(y.greaterThan(.86),pick('hat'),select(y.greaterThan(.5),pick('jacket'),select(y.greaterThan(.06),pick('pants'),pick('ski'))));
      const vP=positionWorld.sub(cameraPosition),dist=length(vP),vis=L.sunReach(positionWorld.xz,float(.2)),col=L.lit(top,float(.35),float(.6),vis,float(1),float(.3));return vec4(min(L.air(col,vP,dist),vec3(5)),1);})();return m;}
  // every frame: each person to the levels of detail they are seen at, nearest first; nobody behind the eye or outside the view
  frame(f){const C=f.X&&f.X.crowd,n=C?Math.min(C.n|0,CAP):0,all=l=>[l.m,...l.extra.map(e=>e.m)];
    if(!n){if(this.shown){for(const l of this.lod){for(const m of all(l))m.visible=false;l.geo.instanceCount=0;}this.shown=false;}return;}
    if(!this.shown){for(const l of this.lod)for(const m of all(l))m.visible=true;this.shown=true;}
    const D=C.data,cam=f.cam.p,fw=f.cam.f,P=f.planes,K=this.lod,H=this.looks.head,tmp=this.tmp,top=this.top,g=f.place?.ground;for(const l of K)l.n=0;
    for(let i=0;i<n;i++){const o=i*12,x=D[o],y=D[o+1],z=D[o+2],hgt=D[o+10]||1.75,sc=hgt/top,cy=y+.9*sc,dx=x-cam[0],dy=cy-cam[1],dz=z-cam[2],r=1.3*sc+1.2,solid=D[o+11]??1;if(solid<=.004)continue;
      if(dx*fw[0]+dy*fw[1]+dz*fw[2]<-r)continue;let out=false;for(const p of P)if(dx*p[0]+dy*p[1]+dz*p[2]<-r){out=true;break;}if(out)continue;
      const d=Math.hypot(dx,dy,dz),pose=D[o+6]|0,look=(D[o+8]|0)&(NLOOK-1),code=H[look*3]*100+H[look*3+1]*10+H[look*3+2],seat=pose===4;
      // up close, each person's small movements: where they look, their breath, the leg they rest on, a glove. How much they look about depends on what they do.
      // And how the snow slopes across them, so both skis lie on it
      let hy=0,hp=0,br=0,sx=0;if(d<EDGE[1]+FADE[1]){const I=idle(f.t,(D[o+8]|0)*131+i*7,this.I),q=GAZE[pose]??0;hy=I.yaw*q;hp=I.pitch*q;br=I.breath;
        if(pose===0)standRows(I,D[o+4],tmp);else rows(pose,D[o+7],D[o+5],D[o+4],tmp);
        if(g&&!seat&&(d<25||this.stage.q.slow<2)){const yw=D[o+3],rx=Math.cos(yw)*.6,rz=Math.sin(yw)*.6;sx=Math.max(-.8,Math.min(.8,(g.height(x+rx,z+rz)-g.height(x-rx,z-rz))/1.2));}}
      else rows(pose,D[o+7],D[o+5],D[o+4],tmp);
      const sz=pose===6?Math.tan(Math.max(-.8,Math.min(.8,D[o+4]))):0;
      // how much of this person each level draws: a share of the pixels, the same ones each frame, handed over across each edge
      for(let k=0;k<K.length;k++){const a=k?sm(EDGE[k-1]-FADE[k-1]/2,EDGE[k-1]+FADE[k-1]/2,d):1,b=k<EDGE.length?sm(EDGE[k]-FADE[k]/2,EDGE[k]+FADE[k]/2,d):0,w=a-b;
        // the share this level keeps runs from where the nearer level's share ended
        if(w<=.003)continue;const L=K[k];if(L.n>=CAP)continue;const j=L.n++*NI,A=L.A;
        A[j]=x;A[j+1]=y;A[j+2]=z;A[j+3]=D[o+3];
        if(L.o.bill){const F=FLAT[pose]||FLAT[0];A[j+4]=F[0]*sc;A[j+5]=F[1]*sc;A[j+6]=F[2]*sc;A[j+7]=0;A[j+8]=0;A[j+9]=0;}
        else{A[j+4]=tmp[0];A[j+5]=tmp[1];A[j+6]=tmp[2];A[j+7]=tmp[3];A[j+8]=tmp[4];A[j+9]=tmp[5];}
        A[j+10]=sc;A[j+11]=look;A[j+12]=k?1-a:0;A[j+13]=k<EDGE.length?1-b:1;A[j+14]=solid;A[j+15]=code;
        A[j+16]=seat?D[o+4]:0;A[j+17]=seat?D[o+5]:0;A[j+18]=k<2?sx:0;A[j+19]=sz;A[j+20]=hy;A[j+21]=hp;A[j+22]=br;A[j+23]=seat&&!this.stage.q.casts?1:0;}}
    for(const L of K){L.geo.instanceCount=L.n;for(const e of L.extra)e.geo.instanceCount=L.n;if(L.n){L.ib.clearUpdateRanges();L.ib.addUpdateRange(0,L.n*NI);L.ib.needsUpdate=true;}}}
  dispose(){for(const l of this.lod){l.geo.dispose();l.mat.dispose();for(const e of l.extra){e.geo.dispose();e.mat.dispose();}}this.tPose.dispose();this.tLook.dispose();}
}
