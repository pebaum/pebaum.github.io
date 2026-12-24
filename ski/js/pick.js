// The map in the menu asks the mountain: what is under the pointer, what is it like there (height, steepness, which way is down),
// where is the nearest spot one can stand, and roughly where would you slide from it. Nothing here draws or touches the page,
// so the tests ask exactly what the menu asks. Ground.height() is the truth for where the snow lies.
import {Skier,STYLE} from './ski.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x,DEG=180/Math.PI;
// degrees. Steeper than this is a cliff face, not a place to stand. Dropped hands off, the skiing keeps its feet on any slope up to 60°
// for the first second and a half; what knocks a skier over at the start is a tree just below (tools/test/drop.mjs)
export const STEEP=50;
export const EDGE=130;      // metres kept inside the map's edge. The skiing turns back at 120 (game.js)
export const DROP=6.8e-8;   // the drawn ground bends away with distance from the eye (js/draw/shared.js), so the pointer does too
const bil=(a,n,c,x,z)=>{const u=cl(x/c+n/2-.5,0,n-1.001),v=cl(z/c+n/2-.5,0,n-1.001),i=u|0,j=v|0,f=u-i,q=v-j,o=j*n+i;return(a[o]*(1-f)+a[o+1]*f)*(1-q)+(a[o+n]*(1-f)+a[o+n+1]*f)*q;};
export const onMap=(g,x,z,m=0)=>Math.abs(x)<g.H-m&&Math.abs(z)<g.H-m;
// the height anywhere: the map itself, then the middle and far maps out to the horizon
export function heightAny(g,x,z){if(onMap(g,x,z,1))return g.height(x,z);const m=g.midSize*g.midCell/2;return Math.abs(x)<m-1&&Math.abs(z)<m-1?bil(g.mid,g.midSize,g.midCell,x,z):bil(g.far,g.farSize,g.farCell,x,z);}
// the same, quickly, for long rays: the snow map read straight, without the smooth curve or the wind's soft shapes
export function quick(g,x,z){if(onMap(g,x,z,1))return bil(g.heights,g.size,g.cell,x,z);return heightAny(g,x,z);}
const tops=new WeakMap();
function top(g){let t=tops.get(g);if(t&&t.snow===g.snow)return t.y;let y=-1e9;for(const a of[g.heights,g.mid,g.far])for(let i=0;i<a.length;i+=3)if(a[i]>y)y=a[i];tops.set(g,{snow:g.snow,y:y+40});return y+40;}
// Where a ray from the eye o along d (a unit vector) first meets the ground, as it is drawn. null if it never does.
// It strides while the ground is far below and never steps further than ground of 60° could rise, then halves the last step down to a hair.
export function hit(g,o,d,max=90000){const hz=Math.hypot(d[0],d[2]),bend=DROP*hz*hz;
  const gap=(t,h)=>o[1]+d[1]*t-(h(g,o[0]+d[0]*t,o[2]+d[2]*t)-bend*t*t);
  let t=0;const T=top(g);if(o[1]>T){if(d[1]>=0)return null;t=(o[1]-T)/-d[1];}
  if(gap(t,heightAny)<0)return null;
  for(let n=0;n<4000&&t<max;n++){const c=gap(t,quick),s=Math.max(.6+t*.0025,c/(Math.max(0,-d[1])+1.75*hz));const b=t+s;
    if(gap(b,quick)<=0||gap(b,heightAny)<=0){let a=t,e=b;for(let k=0;k<26;k++){const m=(a+e)/2;if(gap(m,heightAny)>0)a=m;else e=m;}
      const u=(a+e)/2,x=o[0]+d[0]*u,z=o[2]+d[2]*u;return{p:[x,heightAny(g,x,z),z],t:u,on:onMap(g,x,z,EDGE)};}
    t=b;}
  return null;}
// the ground's slope as the skis feel it, over a footprint e metres across
export function normal(g,x,z,e=.55){const a=[g.height(x-e,z)-g.height(x+e,z),2*e,g.height(x,z-e)-g.height(x,z+e)],l=Math.hypot(...a);return[a[0]/l,a[1]/l,a[2]/l];}
export const steep=(g,x,z,e=.9)=>Math.acos(cl(normal(g,x,z,e)[1],-1,1))*DEG;
// which way a slope faces, as a word: the way down
const WIND=['north','north-east','east','south-east','south','south-west','west','north-west'];
export const compass=yaw=>WIND[((Math.round(yaw/(Math.PI/4))%8)+8)%8];
export const howSteep=a=>a<5?'Flat':a<13?'Gentle':a<21?'Steady':a<29?'Steep':a<38?'Very steep':a<STEEP?'Extreme':'A cliff';
// What a spot is like. yaw is the way down, as the skis would face it (game.js drop())
export function spot(g,x,z){const n=normal(g,x,z),m=normal(g,x,z,1.6),s=Math.hypot(n[0],n[2]);
  return{x,z,h:g.height(x,z),slope:Math.acos(cl(m[1],-1,1))*DEG,yaw:s>1e-9?Math.atan2(n[0],-n[2]):0,down:s>1e-9?[n[0]/s,n[2]/s]:[0,-1],on:onMap(g,x,z,EDGE)};}
// Can a skier stand here: inside the map, not too steep, and clear of trees and of anything solid standing above the snow.
// Clear means Ground.free() would leave it where it is, which is how the game itself places a skier, and the head isn't inside a tree's branches
// A: the ski area (js/area.js), if a spot must lie inside it: then at least INSIDE metres in
export const INSIDE=10;
export function canStand(g,x,z,A){if(!onMap(g,x,z,EDGE)||A&&A.out(x,z)>-INSIDE||steep(g,x,z)>STEEP)return false;const[a,b]=g.free(x,z,1.8,1.6);return a===x&&b===z&&clearOfCrowns(g,x,z);}
// a tree's branches reach about this far from its trunk: the same rule era.js paints the forest's cover with
export const crown=h=>.7+.13*h;
export function clearOfCrowns(g,x,z,m=.4){let ok=true;g.near(x,z,10,(k,d,dx,dz,h)=>{if(ok&&h>2.5&&d<crown(h)+m)ok=false;});return ok;}
// how much forest stands right in front of you, facing down from here: branches within 14 m inside a cone of about 70°
export function blocked(g,x,z){const q=spot(g,x,z),[fx,fz]=q.down;let b=0;g.near(x,z,14,(k,d,dx,dz,h)=>{if(h<3||d<.01)return;const c=(dx*fx+dz*fz)/d;if(c>.82)b+=(1-d/14)*Math.min(1,h/12);});return b;}
// why a spot is no good: 'edge', 'steep', 'tree' or the kind of solid thing in the way
export function why(g,x,z,A){if(A&&A.out(x,z)>-INSIDE)return'outside';if(!onMap(g,x,z,EDGE))return'edge';if(steep(g,x,z)>STEEP)return'steep';let w=null;const y=g.height(x,z);g.hard?.(x,z,1.8,(d,nx,nz,top,s)=>{if(top>=y+.3)w??=s.what==='car'?'car':s.what==='building'?'building':'lift';});if(w)return w;let t=0;g.near(x,z,1.6,()=>t++);return t||!clearOfCrowns(g,x,z)?'tree':null;}
// The nearest spot one can stand on: the spot itself, else pushed clear of the trees as the game would, else the nearest in widening rings,
// where of the spots at the same distance the one with the most open view down the hill wins.
// Returns {x, z, why (what was wrong, or null), moved (metres), stuck (nowhere within reach)}
export function stand(g,x,z,reach=160,A){const L=g.H-EDGE;let X=cl(x,-L,L),Z=cl(z,-L,L);const r0=Math.hypot(X-x,Z-z),out=(a,b,w)=>({x:a,z:b,why:w,moved:Math.hypot(a-x,b-z)});
  // outside the ski area: straight back in, then the nearest place to stand there
  if(A&&A.out(X,Z)>-INSIDE){[X,Z]=A.back(X,Z,INSIDE+15);const s=stand(g,X,Z,reach,A);return{...s,why:'outside',moved:Math.hypot(s.x-x,s.z-z)};}
  if(canStand(g,X,Z,A))return out(X,Z,r0>.01?'edge':null);
  const w=why(g,X,Z,A)||'edge',[a,b]=g.free(X,Z,1.8,1.6);if(Math.hypot(a-X,b-Z)<6&&canStand(g,a,b,A))return out(a,b,w);
  for(let r=1.5;r<=reach;r+=r<12?1.5:r<40?3:6){const n=Math.max(12,Math.ceil(2*Math.PI*r/(r<40?2.5:5)));let best=null,bs=1e9;
    for(let k=0;k<n;k++){const t=(k+.5*(r%2))/n*2*Math.PI,px=X+Math.cos(t)*r,pz=Z+Math.sin(t)*r;if(!canStand(g,px,pz,A))continue;const s=steep(g,px,pz)+18*blocked(g,px,pz);if(s<bs){bs=s;best=[px,pz];}}
    if(best)return out(best[0],best[1],w);}
  return{...out(X,Z,w),stuck:true};}
// Where a skier who has fallen gets up: a step or two from where the body came to rest, clear of trunks and branches, with the most open
// view down the hill; nearer is better. Within reach metres; else clear of the trunks alone, as the game did before
export function getUp(g,x,z,reach=6){let best=null,bs=1e9;for(let r=0;r<=reach;r+=.75){const n=r?Math.max(8,Math.ceil(2*Math.PI*r/.9)):1;
    for(let k=0;k<n;k++){const t=k/n*2*Math.PI,px=x+Math.cos(t)*r,pz=z+Math.sin(t)*r;if(!canStand(g,px,pz))continue;const s=r*.9+14*blocked(g,px,pz)+.08*steep(g,px,pz);if(s<bs){bs=s;best=[px,pz];}}
    if(best&&bs<=(r+.75)*.9)break;}
  return best||g.free(x,z,1.4,1.2);}
// A spot you can stand on may still have a tree right below it, which you would slide into before you could turn.
// Look within 2.5 m for a spot whose first second and a half is clear, so you still land within 3 m of where you pointed.
// Returns {x, z, clear}: clear is false if nothing near was clear, and the spot is kept as it was. o: the skiing's own {style, skis, snow}
export function nudge(g,x,z,o={}){const A=o.area;const ok=(a,b)=>{const q=spot(g,a,b),S=new Slide(g,a,b,q.yaw,{...o,t:1.5}).run();return S.end!=='tree'&&S.end!=='fall';};
  if(ok(x,z))return{x,z,clear:true};
  for(const r of[.8,1.6,2.5])for(let k=0;k<10;k++){const t=k/10*2*Math.PI+r,a=x+Math.cos(t)*r,b=z+Math.sin(t)*r;if(canStand(g,a,b,A)&&ok(a,b))return{x:a,z:b,clear:true};}
  return{x,z,clear:false};}
// The run whose line passes nearest a spot, within R metres: {i, d, k (the point before), t (how far to the next one)}
export function nearRun(runs,x,z,R=1e9){let b=null;runs.forEach((r,i)=>{const P=r.points;for(let k=0;k<P.length-1;k++){const[ax,az]=P[k],[bx,bz]=P[k+1],ex=bx-ax,ez=bz-az,t=cl(((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1),0,1),d=Math.hypot(ax+ex*t-x,az+ez*t-z);if(d<R&&(!b||d<b.d))b={i,d,k,t};}});return b;}
// Roughly where you would slide with your hands off: the skiing itself, run on its own. It can go a little at a time,
// so the menu never waits for it: next(ms) carries on for that long and says whether it has finished.
export class Slide{
  constructor(g,x,z,yaw,o={}){const s=this.s=new Skier(g);s.style=o.style||STYLE.easy;if(o.skis)s.skis=o.skis;if(o.snow)s.snow=o.snow;s.place(x,z,yaw);const v=o.v??2.5;s.v=[Math.sin(yaw)*v,0,-Math.cos(yaw)*v];
    this.g=g;this.T=o.t??7;this.t=0;this.pts=[[x,s.x[1],z]];this.len=0;this.end=null;this.top=0;}
  next(ms=2){const s=this.s,g=this.g,dt=1/30,t0=performance.now();while(!this.end&&performance.now()-t0<ms){s.step(dt);this.t+=dt;
      for(const e of s.events)if(e.t==='fall')this.end=e.why==='tree'?'tree':'fall';s.events.length=0;this.top=Math.max(this.top,s.speed);
      const p=this.pts[this.pts.length-1],d=Math.hypot(s.x[0]-p[0],s.x[2]-p[2]);if(d>=2.5||this.end){this.pts.push([s.x[0],s.x[1],s.x[2]]);this.len+=d;}
      if(!this.end&&this.t>1.2&&s.speed<.3)this.end='stop';if(!this.end&&!onMap(g,s.x[0],s.x[2],125))this.end='edge';if(!this.end&&this.t>=this.T)this.end='on';}
    return!!this.end;}
  // all of it at once, for the tests
  run(){while(!this.next(50));return this;}
}
