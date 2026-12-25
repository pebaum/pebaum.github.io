// Buildings, the cars in the lots and the small things of an era (#8, #9). Shapes come from js/buildings.js and places from the era's data,
// so what you see is what you bump into: each building entry is also a solid in js/era.js. Everything built is one mesh and one material;
// the cars are one copy of each of four shapes. Snow on roofs, icicles and the banks slid off the roofs grow with the snow depth on the
// graphics chip, so changing the snow costs nothing here. At dusk the windows light up from inside.
import * as THREE from 'three/webgpu';
import {Fn,If,uniform,float,vec2,vec3,vec4,attribute,positionLocal,positionWorld,normalWorld,cameraPosition,frontFacing,select,mix,dot,normalize,length,max,min,pow,clamp,exp,abs,fract,floor,step,texture,uv,reflect} from 'three/tsl';
import {ss} from './shared.js';
import {buildingParts,car,builtHeights,PAT} from '../buildings.js';import {SHAPES} from '../liftshapes.js';

const sj=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const geom=(a,name)=>{const g=new THREE.BufferGeometry();g.name=name;const pg=new Float32Array(a.pat.length);for(let i=0;i<pg.length;i++)pg[i]=a.pat[i]+Math.min(.98,a.glow[i])*.99;
  g.setAttribute('position',new THREE.BufferAttribute(a.pos,3));g.setAttribute('normal',new THREE.BufferAttribute(a.nor,3));g.setAttribute('aCol',new THREE.BufferAttribute(a.col,4));
  g.setAttribute('uv',new THREE.BufferAttribute(a.uv,2));g.setAttribute('aSnow',new THREE.BufferAttribute(a.snow,3));g.setAttribute('aPG',new THREE.BufferAttribute(pg,1));g.setIndex(new THREE.BufferAttribute(a.idx,1));g.computeBoundingSphere();return g;};
// the paints of cars of the time: earth tones, a few bright ones, white and the odd silver. Linear light
const PAINTS=[[.36,.22,.05],[.10,.17,.06],[.17,.075,.035],[.42,.13,.03],[.55,.50,.38],[.62,.62,.6],[.035,.06,.14],[.25,.04,.03],[.30,.31,.32],[.06,.06,.06],[.45,.30,.08],[.12,.20,.26]];

export default class Buildings{
  static id='buildings';
  constructor(stage){this.stage=stage;this.depth=uniform(.5);this.night=uniform(0);this.storm=uniform(0);this.lampC=uniform(new THREE.Vector3(1,.70,.42));
    this.mat=this.material('buildings',false);this.carMat=this.material('cars',true);this.mesh=null;this.cars=[];
    // how high everything built stands, for light.js's bake of the sun's reach: made full size now, before anything is drawn, and filled per era
    const S=stage.shared,n=this.bn=1024;S.tBuilt.image={data:new Uint8Array(n*n),width:n,height:n};S.tBuilt.needsUpdate=true;
    this.build(stage.place);}
  // ---------- how everything built is lit: the painted light of light.js, the grain of each surface, snow on whatever faces up,
  // glass that mirrors the sky by day and glows from inside at dusk
  material(name,cars){const L=this.stage.light,S=this.stage.shared,T=this,m=new THREE.MeshBasicNodeMaterial();m.name=name;
    const aS=attribute('aSnow','vec3'),aPG=attribute('aPG','float'),paint=cars?attribute('aPaint','vec4'):null;
    // positionLocal already carries each car's place here, so the snow is added to it
    m.positionNode=Fn(()=>positionLocal.add(aS.mul(T.depth).mul(cars?paint.w:1)))();
    m.colorNode=Fn(()=>{const c=attribute('aCol','vec4'),pat=floor(aPG).toVar(),glow=fract(aPG).div(.99).toVar(),t=uv().toVar(),is=k=>step(abs(pat.sub(k)),.5);
      const n0=normalize(normalWorld),N=select(frontFacing,n0,n0.negate()).toVar(),vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP).toVar(),V=vP.negate().div(dist).toVar();
      const alb=vec3(c.rgb).toVar(),gl=float(c.a).toVar(),near=ss(60,4,dist).toVar(),wp=positionWorld.toVar();
      if(cars)alb.assign(mix(alb,paint.rgb,is(PAT.paint)));
      // the grain of each surface, strongest close by and gone far away where it could only shimmer
      const nz=texture(S.tNoise,t.mul(vec2(.37,.05))).toVar(),fine=texture(S.tNoise,t.mul(vec2(2.3,.31)).add(.27)).toVar();
      // boards and battens: a batten over every joint, each board its own tone, weathered paler and greyer toward the top
      const bu=t.x.div(.31),bid=floor(bu),bt=texture(S.tNoise,vec2(bid.mul(.137),.5)).x,bat=ss(.035,.02,abs(fract(bu).sub(.5)).mul(.31).sub(.155).abs());
      const board=mix(bt.mul(.32).add(.78),1.16,bat).mul(fine.y.mul(.25).add(.88)).mul(ss(.012,.0,abs(fract(bu).sub(.5)).mul(.31).sub(.123).abs()).mul(.25).oneMinus());
      // lap siding: a shadow under each course
      const lv=t.y.div(.2),lap=mix(.66,1,ss(0,.18,fract(lv))).mul(texture(S.tNoise,vec2(floor(lv).mul(.21),t.x.mul(.02))).y.mul(.16).add(.92));
      // stone: courses of rough blocks with dark joints
      const sr=floor(t.y.div(.32)),su=t.x.div(.46).add(sr.mul(.5)),sid=texture(S.tNoise,vec2(floor(su).mul(.173),sr.mul(.311))).toVar(),joint=ss(.0,.06,min(fract(su),fract(su).oneMinus()).mul(.46)).mul(ss(0,.05,min(fract(t.y.div(.32)),fract(t.y.div(.32)).oneMinus()).mul(.32)));
      const stone=mix(.35,sid.x.mul(.55).add(.75),joint).toVar();
      // shakes on a roof: rows of split cedar, each its own length and tone
      const kr=floor(t.y.div(.26)),ku=t.x.div(.22).add(texture(S.tNoise,vec2(kr.mul(.19),.3)).x.mul(3)),kid=texture(S.tNoise,vec2(floor(ku).mul(.151),kr.mul(.29))).x,shake=mix(.55,1,ss(0,.12,fract(t.y.div(.26)))).mul(kid.mul(.4).add(.75));
      // logs: round, with pale chinking between
      const lg=fract(t.y.div(.28)),log=mix(1.6,abs(lg.sub(.5)).mul(-1.1).add(1.05),ss(.04,.09,min(lg,lg.oneMinus())));
      // standing seams on a metal roof
      const seam=ss(.03,.0,abs(fract(t.x.div(.45)).sub(.5)).sub(.47).abs()).mul(.25).add(1);
      // fieldstone: rough round stones of many sizes and tones, dark mortar between. Worked out only where it is used
      const fsv=float(1).toVar();
      If(is(PAT.fieldstone).greaterThan(.5),()=>{const q=t.div(.36),ip=floor(q),fp=fract(q),d1=float(9).toVar(),d2=float(9).toVar(),tone=float(.5).toVar();
        for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const j=texture(S.tNoise,ip.add(vec2(dx,dy)).mul(.0731).add(.13)).level(0),dd=length(vec2(dx,dy).add(j.xy.mul(.8).add(.1)).sub(fp)).toVar();
          If(dd.lessThan(d1),()=>{d2.assign(d1);d1.assign(dd);tone.assign(j.z);}).ElseIf(dd.lessThan(d2),()=>{d2.assign(dd);});}
        fsv.assign(mix(float(.28),tone.mul(.6).add(.68).mul(d1.mul(-.6).add(1.05)),ss(.03,.16,d2.sub(d1))));});
      const k=mix(float(1),mix(float(1),board,is(1)).mul(mix(float(1),lap,is(2))).mul(mix(float(1),stone,is(3))).mul(mix(float(1),shake,is(4))).mul(mix(float(1),log,is(7))).mul(mix(float(1),seam,is(8))).mul(fsv),near.mul(.75).add(.25));
      alb.mulAssign(k);
      // weathering: wood greys and pales a little high up, darkens where snow and splash wet it near the ground
      alb.mulAssign(mix(float(1),nz.x.mul(.3).add(.82),is(1).add(is(2)).add(is(7)).add(is(12))));
      // snow lying on whatever faces up, more in a storm: rails, sills, the deck; the roofs carry their own
      const lay=ss(.55,.9,N.y).mul(clamp(S.snow.z.mul(.7).add(T.storm.mul(.5)),0,1)).mul(is(PAT.glass).add(is(PAT.hall)).add(is(PAT.snow)).add(is(PAT.ice)).oneMinus()).mul(cars?.6:1).toVar();
      const snowA=vec3(.94,.95,.965).mul(texture(S.tNoise,wp.xz.div(3.1)).x.mul(.06).add(.97));alb.assign(mix(alb,snowA,max(lay,is(PAT.snow))));gl.assign(mix(gl,.06,max(lay,is(PAT.snow))));
      const snowy=max(lay,is(PAT.snow)).toVar(),wrap=mix(.14,.34,snowy);
      const vis=L.sunReach(wp.xz,.4).toVar(),nl=dot(N,L.sunD).toVar(),col=L.lit(alb,nl,N.y,vis,mix(.82,1,snowy),wrap).toVar(),H=normalize(L.sunD.add(V));
      col.addAssign(L.sunC.mul(vis).mul(max(nl,0)).mul(pow(max(dot(N,H),0),mix(14,140,gl))).mul(mix(.03,.5,gl)));
      // snow glows a little toward the sky at grazing angles, as the ground's does
      col.addAssign(mix(L.hor,L.zen,.35).mul(pow(max(dot(N,V),0).oneMinus(),4)).mul(.10).mul(snowy));
      // ice: pale and bright where the sun comes through
      const ice=is(PAT.ice);col.addAssign(L.sunC.mul(vis).mul(pow(max(dot(V.negate(),L.sunD),0),3)).mul(.6).mul(ice));
      // glass: the sky and the snow mirrored, more at a slant, a dark room behind; warm light from inside at dusk. A hall's glass shows the daylight through it
      const hall=is(PAT.hall).toVar(),gs=is(PAT.glass).add(hall).toVar(),R=reflect(V.negate(),N).toVar(),fr=pow(clamp(dot(N,V).oneMinus(),0,1),5).mul(.9).add(.08).toVar();
      const env=mix(L.skyC(normalize(vec3(R.x,max(R.y,.02),R.z))),mix(L.upC,L.shC,.5).mul(.8),ss(.05,-.25,R.y)).toVar();
      const room=T.lampC.mul(T.night.mul(2.6).add(.02)).mul(glow).mul(texture(S.tNoise,wp.xz.div(7.3).add(wp.y.div(5))).x.mul(.7).add(.5))
        .add(mix(L.hor,L.zen,.3).mul(T.night.oneMinus()).mul(hall).mul(glow.mul(.3).add(.32)));
      const glass=env.mul(fr).add(room.mul(fr.oneMinus())).add(L.sunC.mul(vis).mul(pow(max(dot(R,L.sunD),0),400)).mul(6));
      col.assign(mix(col,glass,gs));
      return vec4(min(L.air(col,vP,dist),vec3(6)),1);})();return m;}
  // ---------- the meshes for the place as it is now, made again when an era is laid on or taken off
  build(place){this.clear();const st=this.stage,E=place.era,g=place.ground;const list=E?.buildings||[];this.round=SHAPES.round=st.q.round;
    if(list.length){const M=buildingParts(list,(x,z)=>g.bareAt(x,z)),m=new THREE.Mesh(geom(M.arrays(),'buildings'),this.mat);m.name='buildings';m.frustumCulled=false;m.renderOrder=-1;st.add(this,m);this.mesh=m;this.copies=st.shadowSquares(this,m);}
    // cars: one copy of each kind, many times, each with its paint and the snow it carries
    const cars=place.cars||[];for(let kind=0;kind<4;kind++){const C=cars.filter(c=>c.kind===kind);if(!C.length)continue;const g0=geom(car(kind).arrays(),'car '+kind),pa=new Float32Array(C.length*4);
      C.forEach((c,i)=>{const p=PAINTS[Math.floor(c.tone*PAINTS.length)%PAINTS.length],v=.85+.3*((c.tone*7.31)%1);pa.set([p[0]*v,p[1]*v,p[2]*v,.25+c.snow*1.1],i*4);});
      g0.setAttribute('aPaint',new THREE.InstancedBufferAttribute(pa,4));const m=new THREE.InstancedMesh(g0,this.carMat,C.length);m.name='cars '+kind;const mt=new THREE.Matrix4(),q=new THREE.Quaternion(),one=new THREE.Vector3(1,1,1),up=new THREE.Vector3(0,1,0);
      C.forEach((c,i)=>{q.setFromAxisAngle(up,-c.a);mt.compose(new THREE.Vector3(c.x,c.y0,c.z),q,one);m.setMatrixAt(i,mt);});m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.renderOrder=-1;st.add(this,m);this.cars.push(m);this.copies.push(...st.shadowSquares(this,m));}
    SHAPES.round=1;this.quality(st.q);
    // the height of everything built, for the sun's reach
    const S=st.shared,H=g.H,img=S.tBuilt.image;img.data.set(builtHeights(list,this.bn,H));S.tBuilt.needsUpdate=true;}
  clear(){for(const o of[this.mesh,...this.cars,...this.copies||[]])if(o){this.stage.remove(this,o);o.geometry.dispose();o.dispose?.();}this.mesh=null;this.cars=[];this.copies=[];}
  quality(q){if(q.round!==this.round){this.build(this.stage.place);return;}for(const c of this.copies)c.castShadow=c.visible=q.casts;}
  // ---------- every frame: how much snow lies on the roofs, and the windows lit from dusk
  frame(f){const E=f.E,g=this.stage.place.ground,s=g.snow??.5;this.depth.value=.12+.95*s+Math.min(1,E.snow||0)*.08;this.night.value=sj(4,-4,E.elev??10);this.storm.value=Math.min(1,E.snow||0);}
  era(place){this.build(place);}
  dispose(){this.clear();this.mat.dispose();this.carMat.dispose();}
}
