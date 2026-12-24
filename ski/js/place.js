// Loads one mountain. Everything about it lives in places/NAME/: the maps, the trees, the runs, and place.json with its names.
// An era of the mountain (era-ID.json) is laid over it afterwards by era.js.
import {readPNG} from './png.js';import {Ground} from './ground.js';import {Area} from './area.js';
export async function loadPlace(name,get,say=()=>{}){
  const dir=`places/${name}/`,txt=async f=>JSON.parse(new TextDecoder().decode(await get(dir+f)));
  const[place,map,runs]=await Promise.all([txt('place.json'),txt('map.json'),txt('runs.json')]);
  const wood=map.trees>0;const names=['height.png','surface.png','mid.png','far.png'].concat(wood?['midwood.png','trees.png']:[]);
  const got=await Promise.all(names.map(f=>get(dir+f)));say('Reading the mountain');
  const im=[];for(let i=0;i<names.length;i++)im.push(await readPNG(got[i]));
  const m16=(i,[lo,st])=>{const a=new Float32Array(i.data.length);for(let k=0;k<a.length;k++)a[k]=lo+i.data[k]*st;return a;};
  const maps={size:map.size,cell:map.cell,bare:m16(im[0],map.height),surface:im[1],midSize:map.midSize,midCell:map.midCell,mid:m16(im[2],map.mid),
    farSize:map.farSize,farCell:map.farCell,far:m16(im[3],map.far),wood:im[4]||null};
  let trees=null;if(wood){ // three blocks of rows: across, down, height
    const d=im[5].data,n=map.trees,q=d.length/3,raw=new Uint16Array(n*4);for(let i=0;i<n;i++){raw[i*4]=d[i];raw[i*4+1]=d[q+i];raw[i*4+2]=d[2*q+i];}trees={raw,n,far:map.treesFar};}
  // a place with eras keeps the forest as it was seen, before today's runs were cleared, so each era can make its own clearings
  const seen=trees&&place.eras?.length?{raw:trees.raw.slice(),n:trees.n,far:trees.far}:null;
  if(trees)trees=clear(trees,runs,map.size*map.cell);
  const P={name,place,maps,runs,trees,seen,ground:new Ground(maps,trees)};P.area=new Area(P);return P;
}
// A named run is open ground: trees that landed right on its line are left out.
function clear(T,runs,W){const c=4,n=Math.ceil(W/c),m=new Uint8Array(n*n),H=W/2;for(const r of runs)for(let i=1;i<r.points.length;i++){const[a,b]=r.points[i-1],[x,z]=r.points[i],l=Math.hypot(x-a,z-b);for(let s=0;s<=l;s+=2){const p=(a+(x-a)*s/l+H)/c,q=(b+(z-b)*s/l+H)/c;for(let j=Math.floor(q-1.1);j<=q+1.1;j++)for(let k=Math.floor(p-1.1);k<=p+1.1;k++)if(j>=0&&k>=0&&j<n&&k<n)m[j*n+k]=1;}}
  const R=T.raw;let o=0,far=0;for(let i=0;i<T.n;i++){const k=(R[i*4]/10/c|0),j=(R[i*4+1]/10/c|0);if(m[j*n+k])continue;if(o!==i)R.copyWithin(o*4,i*4,i*4+4);o++;if(i<T.far)far++;}return{raw:R,n:o,far};}
