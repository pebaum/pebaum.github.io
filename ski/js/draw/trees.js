// The forest, simply: today's firs (js/trees.js), each where a real tree was seen. Whole shapes close by, simpler ones further off,
// and beyond that the ground paints the forest. Shadows of the trees near the eye come from cheap copies drawn only into the sun's shadow map.
// #16 makes them beautiful.
import * as THREE from 'three/webgpu';
import {Fn,uniform,vec3,vec4,attribute,positionGeometry,normalGeometry,positionWorld,cameraPosition,frontFacing,select,mix,dot,normalize,length,pow,max,min,fract,sin,cos} from 'three/tsl';
import {ss} from './shared.js';
import {fir} from '../trees.js';

const VARS=4;
export default class Trees{
  static id='trees';
  constructor(stage){this.stage=stage;this.T=stage.place.ground.trees;this.last=null;this.lodN=uniform(new THREE.Vector4());this.lodM=uniform(new THREE.Vector4());this.clear=uniform(1.9);this.to=uniform(new THREE.Vector4(0,0,1,0));
    const base=[0,1].map(lod=>Array.from({length:VARS},(_,v)=>{const o=fir(v+1,lod),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(o.pos,3));g.setAttribute('normal',new THREE.BufferAttribute(o.nor,3));g.setAttribute('aCol',new THREE.BufferAttribute(o.col,4));g.setIndex(new THREE.BufferAttribute(o.idx,1));return g;}));
    this.base=base;this.matN=this.material(this.lodN,'near trees');this.matM=this.material(this.lodM,'trees');this.matS=new THREE.MeshBasicNodeMaterial();this.matS.name='tree shadows';this.matS.positionNode=this.place();this.matS.side=THREE.DoubleSide;
    const set=(src,cap,mat,shadow,name)=>{const g=new THREE.InstancedBufferGeometry();for(const k of['position','normal','aCol'])g.setAttribute(k,src.getAttribute(k));g.setIndex(src.getIndex());
      const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4),b=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);b.setUsage(THREE.DynamicDrawUsage);g.setAttribute('aInst',a);g.setAttribute('aInst2',b);
      g.instanceCount=0;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e9);const m=new THREE.Mesh(g,mat);m.frustumCulled=false;m.name=name;stage.add(this,m,{shadow});return{m,g,a,b,n:0,cap};};
    this.near=base[0].map(g=>set(g,420,this.matN,false,'near trees'));this.mid=base[1].map(g=>set(g,5200,this.matM,false,'trees'));this.shd=base[1].map(g=>set(g,900,this.matS,'only','tree shadows'));}
  // where each corner of a tree lies: its shape grown to its height, bent a little, turned, and stood where it was seen
  place(){const S=this.stage.shared;return Fn(()=>{const I=attribute('aInst','vec4'),J=attribute('aInst2','vec4'),c=attribute('aCol','vec4'),q=positionGeometry,s=I.w,seed=J.y;
    const wd=s.mul(fract(seed.mul(7.3)).mul(.34).add(.86)).add(.9),y=q.y.add(c.x.mul(S.snow.z).mul(.012).mul(c.y.add(1))),b=fract(seed.mul(3.7)).sub(.5);
    const px=q.x.mul(wd).add(y.mul(y).mul(s).mul(b).mul(.05)),pz=q.z.mul(wd),cs=cos(J.x),sn=sin(J.x);return vec3(px.mul(cs).add(pz.mul(sn)),y.mul(s),pz.mul(cs).sub(px.mul(sn))).add(I.xyz);})();}
  material(lod,name){const L=this.stage.light,S=this.stage.shared,T=this,m=new THREE.MeshBasicNodeMaterial();m.name=name;m.side=THREE.DoubleSide;m.alphaToCoverage=true;m.positionNode=this.place();
    m.colorNode=Fn(()=>{const I=attribute('aInst','vec4'),J=attribute('aInst2','vec4'),c=attribute('aCol','vec4'),n0=normalGeometry,cs=cos(J.x),sn=sin(J.x),ny=n0.y.mul(.9);
      const N0=normalize(vec3(n0.x.mul(cs).add(n0.z.mul(sn)),ny,n0.z.mul(cs).sub(n0.x.mul(sn)))),N=select(frontFacing,N0,N0.negate().mul(vec3(1,.5,1))).toVar(),snA=select(frontFacing,c.x,0).toVar();
      const vP=positionWorld.sub(cameraPosition).toVar(),dist=length(vP).toVar(),V=vP.negate().div(dist),seed=J.y,vY=positionGeometry.y,d=length(I.xyz.sub(cameraPosition));
      const vA=ss(lod.x,lod.y,d).mul(ss(lod.z,lod.w,d).oneMinus()),vis=L.sunReach(positionWorld.xz,ss(.25,.8,vY)).toVar();
      // snow lying on the branches, and green beneath it
      const m=ss(.62,.40,select(snA.lessThan(.001),1,snA.mul(S.snow.z.mul(.75).add(.45)).negate().add(1).add(seed.sub(.5).mul(.10)))).toVar();
      const alb=mix(mix(vec3(.034,.082,.078),vec3(.062,.112,.074),seed),vec3(.93,.945,.965),m),nl=dot(N,L.sunD);
      const col=L.lit(alb,nl,N.y,vis,mix(.42,1.05,c.y),mix(.25,.38,m)).toVar();col.addAssign(mix(vec3(.010,.022,.018),vec3(0),m).mul(L.shC));
      // light through snow and needles when the sun is behind the tree
      col.addAssign(L.sunC.mul(pow(max(dot(V.negate(),L.sunD),0),4)).mul(vis).mul(mix(vec3(.020,.026,.010),vec3(.17,.16,.14),m)).mul(c.y));col.addAssign(mix(L.shC,L.hor,.5).mul(pow(max(dot(N,V),0).oneMinus(),3)).mul(.10).mul(m));
      const trunk=L.lit(vec3(.075,.055,.045),nl,N.y,vis,.6,.2),out=select(c.w.greaterThan(1.5),trunk,col);
      // close to the eye the branches thin away, so they never fill the view
      const t=dot(vP,T.to.xyz).div(dot(T.to.xyz,T.to.xyz)).clamp(0,.93),al=ss(T.clear.mul(.55),T.clear,dist).mul(mix(1,ss(.6,1.5,length(vP.sub(T.to.xyz.mul(t)))),T.to.w));
      return vec4(min(L.air(out,vP,dist),vec3(6)),vA.mul(al));})();return m;}
  load(){if(!this.T)return;this.cells();this.settle();}
  // sort the forest into squares of 64 m
  cells(){const T=this.T,H=this.stage.place.ground.H,c=this.c=64,W=this.W=Math.ceil(2*H/c),n=T.n;const build=(a,b)=>{const cnt=new Int32Array(W*W+1),k=i=>(((T.z[i]+H)/c)|0)*W+(((T.x[i]+H)/c)|0);for(let i=a;i<b;i++)cnt[k(i)+1]++;for(let i=0;i<W*W;i++)cnt[i+1]+=cnt[i];const at=cnt.slice(),id=new Int32Array(b-a);for(let i=a;i<b;i++)id[at[k(i)]++]=i;return{s:cnt,id};};
    this.big=build(0,T.far);this.small=build(T.far,n);}
  // stand every tree on the snow as it lies now
  settle(){const T=this.T,g=this.stage.place.ground,n=T.n;T.y=new Float32Array(n);const m=g.heights,N=g.size,c=g.cell;for(let i=0;i<n;i++){const u=T.x[i]/c+N/2-.5,v=T.z[i]/c+N/2-.5,a=Math.max(0,Math.min(N-2,u|0)),b=Math.max(0,Math.min(N-2,v|0)),f=u-a,q=v-b,o=b*N+a;T.y[i]=(m[o]*(1-f)+m[o+1]*f)*(1-q)+(m[o+N]*(1-f)+m[o+N+1]*f)*q-g.base*.45;}
    const pack=s=>{s.d=new Float32Array(s.id.length*4);for(let i=0;i<s.id.length;i++){const t=s.id[i];s.d[i*4]=T.x[t];s.d[i*4+1]=T.y[t];s.d[i*4+2]=T.z[t];s.d[i*4+3]=T.s[t];}};pack(this.big);pack(this.small);this.last=null;}
  snow(){if(this.T)this.settle();}
  era(place){this.T=place.ground.trees;if(this.T){this.cells();this.settle();}}
  frame(f){const X=f.X||{},q=f.q,D0=q.treeNear,D1=q.treeMid;this.clear.value=X.clear||1.9;const to=X.to,p=f.cam.p;if(to)this.to.value.set(to[0]-p[0],to[1]-p[1],to[2]-p[2],1);else this.to.value.set(0,0,1,0);
    this.lodN.value.set(-2,-1,D0*.9,D0*1.1);this.lodM.value.set(D0*.9,D0*1.1,D1*.88,D1*1.04);for(const a of this.near.concat(this.mid,this.shd))a.n=0;
    const T=this.T;if(T){const H=this.stage.place.ground.H,c=this.c,W=this.W,x=p[0],z=p[2],fw=f.cam.f,fl=Math.hypot(fw[0],fw[2])||1,fx=fw[0]/fl,fz=fw[2]/fl,cone=Math.abs(fw[1])>.8?-2:.42;
      const seen=(cx,cz,r)=>{const dx=cx-x,dz=cz-z,d=Math.hypot(dx,dz);if(d<r+75)return true;return(dx*fx+dz*fz)/d>cone-r/d;};
      const R=D1*1.08,i0=Math.max(0,((x-R+H)/c)|0),i1=Math.min(W-1,((x+R+H)/c)|0),j0=Math.max(0,((z-R+H)/c)|0),j1=Math.min(W-1,((z+R+H)/c)|0),B=this.stage.light.B*1.4;
      const put=(A,X,Y,Z,s,seed,rot)=>{if(A.n>=A.cap)return;const i=A.n++*4,a=A.a.array,b=A.b.array;a[i]=X;a[i+1]=Y;a[i+2]=Z;a[i+3]=s;b[i]=rot;b[i+1]=seed;b[i+2]=0;b[i+3]=0;};
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const cx=i*c+32-H,cz=j*c+32-H;if(!seen(cx,cz,46))continue;const k=j*W+i;for(const S of[this.big,this.small])for(let t=S.s[k];t<S.s[k+1];t++){
        const X=S.d[t*4],Y=S.d[t*4+1],Z=S.d[t*4+2],d=Math.hypot(X-x,Y-p[1],Z-z);if(d>R)continue;const s=S.d[t*4+3],h=Math.abs(Math.sin(X*12.9898+Z*78.233)*43758.5453)%1,v=(h*37.7%1)*VARS|0,rot=h*6.2832;
        if(d<B)put(this.shd[v],X,Y,Z,s,h,rot);if(d<D0*1.12)put(this.near[v],X,Y,Z,s,h,rot);if(d>D0*.86)put(this.mid[v],X,Y,Z,s,h,rot);}}}
    for(const A of this.near.concat(this.mid,this.shd)){A.g.instanceCount=A.n;if(A.n){for(const at of[A.a,A.b]){at.clearUpdateRanges();at.addUpdateRange(0,A.n*4);at.needsUpdate=true;}}}}
  dispose(){for(const A of this.near.concat(this.mid,this.shd))A.g.dispose();for(const l of this.base)for(const g of l)g.dispose();for(const m of[this.matN,this.matM,this.matS])m.dispose();}
}
