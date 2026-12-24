// The light the night lamps throw on the snow, baked once into a map over the whole mountain. Plain numbers, for the picture to read:
// js/draw/light.js samples it at muv(position, map), the same way as every other map of the mountain. Nothing here draws.
// In each texel rgb is the lamps' colour and a their strength over SCALE, so the light on snow facing up is rgb × a × SCALE,
// on the scale of js/look.js: about 1.2 straight under a lamp, a little light left between two poles, and nothing off the lit runs.
export const SCALE=2;
const ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// lamps: [{p, d (where it points, length 1), c (colour), k (strength), cone (cosines where it fades from nothing to full)}], from era.js
export function lampMap(P,n=2048){const g=P.ground,W=g.size*g.cell,c=W/n,L=P.lamps||[],data=new Uint8Array(n*n*4),acc=new Float32Array(n*n*3);let peak=0;
  for(const q of L){const R=Math.min(110,Math.sqrt(q.k/.004)),[lx,ly,lz]=q.p,i0=Math.max(0,Math.floor((lx-R)/c+n/2)),i1=Math.min(n-1,Math.ceil((lx+R)/c+n/2)),j0=Math.max(0,Math.floor((lz-R)/c+n/2)),j1=Math.min(n-1,Math.ceil((lz+R)/c+n/2));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5-n/2)*c,z=(j+.5-n/2)*c,dx=lx-x,dz=lz-z;if(dx*dx+dz*dz>R*R)continue;const dy=ly-g.height(x,z),d2=dx*dx+dy*dy+dz*dz,d=Math.sqrt(d2);if(dy<=0)continue;
      const cos=-(dx*q.d[0]+dy*q.d[1]+dz*q.d[2])/d,e=q.k*ss(q.cone[0],q.cone[1],cos)*(dy/d)/(d2+16);if(e<1e-4)continue;const o=(j*n+i)*3;acc[o]+=q.c[0]*e;acc[o+1]+=q.c[1]*e;acc[o+2]+=q.c[2]*e;}}
  // where a beam meets a slope close by, the light is pressed softly toward 2, so no spot glares
  for(let k=0;k<n*n;k++){const r=acc[k*3],gg=acc[k*3+1],b=acc[k*3+2],m0=Math.max(r,gg,b);if(m0<=0)continue;const m=m0<1.2?m0:1.2+(m0-1.2)/(1+(m0-1.2)/.8);peak=Math.max(peak,m);const o=k*4;data[o]=Math.round(r/m0*255);data[o+1]=Math.round(gg/m0*255);data[o+2]=Math.round(b/m0*255);data[o+3]=Math.max(1,Math.round(Math.min(1,m/SCALE)*255));}
  return{w:n,h:n,data,scale:SCALE,peak,lamps:L.length};}
// the light on the snow at a spot, read back from the map: for tests, and for anything else that wants to know how lit a place is
export function lampAt(M,P,x,z){const g=P.ground,W=g.size*g.cell,n=M.w,i=Math.floor(x/(W/n)+n/2),j=Math.floor(z/(W/n)+n/2);if(i<0||j<0||i>=n||j>=n)return[0,0,0];const o=(j*n+i)*4,a=M.data[o+3]/255*M.scale;return[M.data[o]/255*a,M.data[o+1]/255*a,M.data[o+2]/255*a];}
