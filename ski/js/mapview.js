// The mountain from the air, in the menu: the camera that looks at it, the pointer on the snow, the names of the runs,
// and the flight from the map down into the skier's eyes in one move, with no cut. Nothing here draws: js/draw/map3d.js
// draws the lines and the marker from what is kept here, and the names are page elements, so they stay large and sharp.
// main.js feeds it the mouse, fingers, keys and pad, and asks it where things are.
import {hit,heightAny,quick,spot,stand,nearRun,Slide,compass,howSteep,DROP,onMap} from './pick.js';
import {wrap} from './ski.js';
const cl=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);},s5=x=>{x=cl(x,0,1);return x*x*x*(x*(x*6-15)+10);};
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l];};
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const slerp=(a,b,t)=>{const c=cl(dot(a,b),-1,1),w=Math.acos(c);if(w<1e-4)return norm(lerp(a,b,t));if(w>3.13){const q=norm(cross(a,Math.abs(a[1])<.9?[0,1,0]:[1,0,0]));return norm(lerp(lerp(a,q,Math.min(1,t*2)),b,Math.max(0,t*2-1)));}const s=Math.sin(w);return add(mul(a,Math.sin((1-t)*w)/s),b,Math.sin(t*w)/s);};
export const FOV=.72;                        // the map's view, top to bottom, in radians: narrower than the eye's, as an aerial picture is
export const MIN=110,MAX=16000,LOW=.17,HIGH=1.46;   // how near and far the map's eye may be, and how flat or steep it may look down
// the way a yaw and a pitch (down is positive) look, and back
export const dir=(yaw,p)=>[Math.sin(yaw)*Math.cos(p),-Math.sin(p),-Math.cos(yaw)*Math.cos(p)];
const angles=d=>[Math.atan2(d[0],-d[2]),Math.asin(cl(-d[1],-1,1))];
// a view with no roll: right and up from forward
export function basis(f){let r=cross(f,[0,1,0]);if(len(r)<1e-6)r=[1,0,0];r=norm(r);return{f,r,u:cross(r,f)};}
// half the view's width and height as tangents, the way js/draw/stage.js eye() makes them: narrow windows keep their width
export function tans(fov,w,h){const asp=w/Math.max(1,h),ty=Math.tan(fov/2/Math.max(1,1.25/asp));return[ty*asp,ty];}
// the forward that sends the ray through screen point (nx, ny), from -1 to 1, along d: the map looks at its target off centre,
// in the middle of the part of the window the menu leaves free
function aim(d,nx,ny,tx,ty){let f=d;const[a0,b0]=angles(d);for(let i=0;i<6;i++){const B=basis(f),q=norm(add(add(f,B.r,nx*tx),B.u,ny*ty)),[a1,b1]=angles(q),[fa,fb]=angles(f);f=dir(fa+wrap(a0-a1),cl(fb+b0-b1,-1.55,1.55));}return f;}
// The camera between A, high above and looking at the point A.T, and B, the skier's eyes, at u from 0 to 1.
// It swings round to come down from above and behind the skier, looking ahead down the slope, and sinks into the head.
// Played backwards it rises out of the head to the map. g keeps it above the snow on the way.
export function between(A,B,u,g){if(u>=1)return{p:B.p.slice(),f:B.f.slice(),r:B.r.slice(),u:B.u.slice(),fov:B.fov};
  const E=B.p,h=Math.hypot(B.f[0],B.f[2])>1e-4?norm([B.f[0],0,B.f[2]]):[0,0,-1],a=sub(A.p,E),r0=Math.max(len(a),.01),el=1.2;
  const a1=[-h[0]*Math.cos(el),Math.sin(el),-h[2]*Math.cos(el)],side=slerp(mul(a,1/r0),a1,ss(0,.7,u));
  const rho=Math.exp(mix(Math.log(r0),Math.log(1.3),s5(u/.84)))*(1-ss(.8,1,u));let p=add(E,side,rho);
  const floor=heightAny(g,p[0],p[2])+2.5*(1-ss(.74,1,u));if(p[1]<floor)p=[p[0],floor,p[2]];
  const ahead=add(E,B.f,25),look=slerp(norm(sub(A.T,p)),norm(sub(ahead,p)),ss(0,.34,u)),f=slerp(slerp(A.f,look,ss(0,.3,u)),B.f,ss(.7,1,u));let{r,u:up}=basis(f);
  const k=ss(.88,1,u);if(k>0){r=norm(lerp(r,B.r,k));up=norm(cross(r,f));r=norm(cross(f,up));}
  return{p,f,r,u:up,fov:mix(A.fov,B.fov,ss(.55,1,u))};}
// how long a flight takes for a camera that starts r metres from the eyes
export const flightTime=r=>cl(1.8+.55*Math.log10(Math.max(r,40)/40),2.1,3.7);

export class MapView{
  // G: the game. o: {fmt (units), help () => the level of help's style, labels (element), card (element), onRun (i), onHover (i)}
  constructor(G,o={}){this.G=G;this.o=o;this.W=1280;this.H=720;this.focus=[.5,.5];this.fov=FOV;this.k=1;
    this.c={x:0,y:0,z:0,yaw:0,pitch:.62,dist:3000};this.goal={...this.c};this.fl=null;this.tw=null;
    this.ptr={sx:0,sy:0,on:false,src:'mouse'};this.at=null;this.sel=-1;this.hov=-1;this.pick=null;this.you=null;this.slide=null;this.v=0;this.drag=false;
    this.cam={p:[0,3000,3000],...basis([0,-.7,-.7])};this.tx=1;this.ty=1;this.reset();}
  get g(){return this.G.place.ground;}
  // a new mountain or era: frame its runs, and make the names again
  reset(){const R=this.G.place.runs;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,dx=0,dz=0;for(const r of R){for(const[x,z]of r.points){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}const a=r.points[0],b=r.points.at(-1),w=r.drop||1;dx+=(b[0]-a[0])*w;dz+=(b[1]-a[1])*w;}
    if(!R.length){x0=z0=-1500;x1=z1=1500;}this.box=[x0,z0,x1,z1];this.uphill=Math.atan2(-dx,dz);this.homeYaw=null;this.runPts=R.map(r=>r.points.map(([x,z])=>[x,0,z]));this.labels();this.v++;}
  // the view that shows every run, looking up the mountain as a painted ski map does: from the side that shows the most of the skiing,
  // nothing hidden behind a ridge. A place can choose for itself in place.json: "view":{"turn":degrees from the way up,"tilt":degrees}
  home(now){this.make();const[x0,z0,x1,z1]=this.box,s=Math.max(x1-x0,z1-z0)*.62+260,v=this.G.place.place.view||{},D=Math.PI/180,tilt=(v.tilt??27)*D,dist=s/Math.max(.25,this.tx*this.fw()*.9)*.94,x=(x0+x1)/2,z=(z0+z1)/2;
    const yaw=v.turn!=null?this.uphill+v.turn*D:(this.homeYaw??=this.bestYaw(x,z,tilt,dist));this.go({x,z,yaw,pitch:tilt,dist},now);}
  // which way to look from: of sixteen, the one that sees the most metres of run inside the free part of the window
  bestYaw(x,z,pitch,dist){const g=this.g,y=heightAny(g,x,z),S=[];for(const r of this.G.place.runs){const P=r.points;let acc=0;for(let k=1;k<P.length;k++){const a=P[k-1],b=P[k],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(acc+=l;acc>=40;acc-=40){const t=1-(acc-40)/l;S.push([mix(a[0],b[0],t),0,mix(a[1],b[1],t)]);}}}
    for(const q of S)q[1]=g.height(q[0],q[2])+3;const[tx,ty]=tans(this.fov,this.W,this.H),F=this.free||[0,0,this.W,this.H];let best=this.uphill,bs=-1;
    for(let k=0;k<16;k++){const yaw=this.uphill+k*Math.PI/8,d=dir(yaw,pitch),p=add([x,y,z],d,-dist),f=aim(d,this.focus[0]*2-1,1-this.focus[1]*2,tx,ty),cam={p,...basis(f)};let n=0;
      for(const q of S){const e=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],dd=dot(e,cam.f);if(dd<1)continue;const sx=(dot(e,cam.r)/dd/tx+1)/2*this.W,sy=(1-dot(e,cam.u)/dd/ty)/2*this.H;if(sx<F[0]||sx>F[2]||sy<F[1]||sy>F[3])continue;
        let seen=1;for(let i=1;i<20;i++){const t=i/20,X=mix(p[0],q[0],t),Z=mix(p[2],q[2],t);if(quick(g,X,Z)>mix(p[1],q[1],t)+2){seen=0;break;}}n+=seen;}
      if(n>bs*1.04){bs=n;best=yaw;}}
    return best;}
  // the share of the window's width the menu leaves free
  fw(){return this.free?(this.free[2]-this.free[0])/this.W:1;}
  // a run, seen from below, filling the free part of the window, from its top to its foot
  run(i,now){const P=this.G.place.runs[i]?.points;if(!P)return;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const[x,z]of P){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
    const a=P[0],b=P.at(-1),yaw=Math.atan2(-(b[0]-a[0]),b[1]-a[1]),L=Math.max(x1-x0,z1-z0),q={...this.goal,x:(x0+x1)/2,z:(z0+z1)/2,yaw,pitch:.66,dist:cl(L*.75/Math.max(.25,this.tx*this.fw())+180,520,6000)};this.fit(q,P);this.go(q,now);}
  // the eye a view q would have
  eyeFor(q){const y=heightAny(this.g,q.x,q.z),d=dir(q.yaw,q.pitch),p=add([q.x,y,q.z],d,-q.dist),f=aim(d,this.focus[0]*2-1,1-this.focus[1]*2,this.tx,this.ty);return{p,...basis(f)};}
  // back away until every point of P shows inside the free part of the window, with room to spare
  fit(q,P){const F=this.free||[0,0,this.W,this.H],m=36,step=Math.max(1,P.length/40|0),pts=[];for(let k=0;k<P.length;k+=step)pts.push([P[k][0],this.g.height(P[k][0],P[k][1])+4,P[k][1]]);const e=P.at(-1);pts.push([e[0],this.g.height(e[0],e[1])+4,e[1]]);
    for(let n=0;n<14&&q.dist<MAX;n++){const cam=this.eyeFor(q);if(pts.every(p=>{const s=this.screen(p,cam);return s&&s[0]>F[0]+m&&s[0]<F[2]-m&&s[1]>F[1]+m&&s[1]<F[3]-m;}))break;q.dist*=1.14;}}
  // look at a spot from where the map's eye is now, nearer
  spot(x,z,dist=900,yaw=this.goal.yaw,now){this.go({x,z,yaw,pitch:Math.max(.62,this.goal.pitch),dist},now);}
  // move the map's eye: at once, or in a short smooth flight that rises a little to see where it is going
  go(q,now){const to={...this.goal,...q};to.dist=cl(to.dist,MIN,MAX);to.pitch=cl(to.pitch,LOW,HIGH);this.bound(to);if(now){Object.assign(this.goal,to);Object.assign(this.c,to);this.c.y=heightAny(this.g,to.x,to.z);this.tw=null;return;}
    const from={...this.c},far=Math.hypot(to.x-from.x,to.z-from.z),T=cl(.9+.32*Math.log2(1+far/400)+.25*Math.abs(Math.log(to.dist/from.dist)),1,2.2);this.tw={from,to,t:0,T,lift:Math.max(0,Math.log(far*.8/Math.max(from.dist,to.dist)))};Object.assign(this.goal,to);}
  bound(q){const L=this.g.H-150;q.x=cl(q.x,-L,L);q.z=cl(q.z,-L,L);}
  // the window's size, and the part of it the menu leaves free: [left, top, right, bottom] in CSS pixels
  size(w,h,free){this.W=w;this.H=h;this.free=free||[0,0,w,h];this.focus=[(this.free[0]+this.free[2])/2/w,(this.free[1]+this.free[3])/2/h];}
  // ---------- hands. Dragging turns, the wheel and pinching come nearer, a right drag or two fingers slide
  turn(dx,dy){const q=this.goal;q.yaw-=dx*.0052;q.pitch=cl(q.pitch+dy*.0042,LOW,HIGH);this.tw=null;}
  zoom(k,sx,sy){const q=this.goal,d=cl(q.dist*k,MIN,MAX),h=sx===undefined?null:this.under(sx,sy);if(h&&onMap(this.g,h.p[0],h.p[2])){const t=1-d/q.dist;q.x+=(h.p[0]-q.x)*t;q.z+=(h.p[2]-q.z)*t;this.bound(q);}q.dist=d;this.tw=null;}
  // sliding: the spot that was grabbed stays under the pointer
  grab(sx,sy){const h=this.under(sx,sy);this.held=h?{y:h.p[1],p:h.p}:{y:this.c.y,p:this.onPlane(sx,sy,this.c.y)};}
  slideTo(sx,sy){const H=this.held;if(!H||!H.p)return;const q=this.onPlane(sx,sy,H.y);if(!q)return;const G=this.goal;G.x+=H.p[0]-q[0];G.z+=H.p[2]-q[2];this.bound(G);Object.assign(this.c,{x:G.x,z:G.z});this.tw=null;this.make();}
  onPlane(sx,sy,y){const{p}=this.cam,d=this.rayAt(sx,sy);if(d[1]>-.02)return null;const t=(y-p[1])/d[1];return t>0?add(p,d,t):null;}
  // keys and the pad: the ground moves under the cross in the middle (mx right, mz away, from -1 to 1), turn, tilt, nearer (zoom < 0)
  steer(dt,i){const q=this.goal,s=q.dist*.85*dt,fx=Math.sin(q.yaw),fz=-Math.cos(q.yaw),rx=Math.cos(q.yaw),rz=Math.sin(q.yaw);
    if(i.mx||i.mz){q.x+=(rx*i.mx+fx*i.mz)*s;q.z+=(rz*i.mx+fz*i.mz)*s;this.bound(q);}if(i.turn)q.yaw+=i.turn*dt*1.5;if(i.tilt)q.pitch=cl(q.pitch+i.tilt*dt*.9,LOW,HIGH);if(i.zoom)q.dist=cl(q.dist*Math.exp(i.zoom*dt*1.7),MIN,MAX);
    if(i.mx||i.mz||i.turn||i.tilt||i.zoom){this.tw=null;this.point(this.focus[0]*this.W,this.focus[1]*this.H,'keys');}}
  point(sx,sy,src='mouse'){this.ptr.sx=sx;this.ptr.sy=sy;this.ptr.on=true;this.ptr.src=src;this.ptr.t=performance.now();}
  away(){this.ptr.on=false;this.at=null;this.mark=null;this.slide=null;this.sl=null;this.setHov(-1);this.v++;this.cardOff();}
  // ---------- every frame
  update(dt){const q=this.goal,c=this.c;
    if(this.tw){const w=this.tw;w.t+=dt;const u=s5(w.t/w.T),A=w.from,B=w.to;c.x=mix(A.x,B.x,u);c.z=mix(A.z,B.z,u);c.yaw=A.yaw+wrap(B.yaw-A.yaw)*u;c.pitch=mix(A.pitch,B.pitch,u);c.dist=Math.exp(mix(Math.log(A.dist),Math.log(B.dist),u)+w.lift*4*u*(1-u));if(w.t>=w.T)this.tw=null;}
    else{const k=1-Math.exp(-dt*14);c.x=mix(c.x,q.x,k);c.z=mix(c.z,q.z,k);c.yaw+=wrap(q.yaw-c.yaw)*k;c.pitch=mix(c.pitch,q.pitch,k);c.dist=Math.exp(mix(Math.log(c.dist),Math.log(q.dist),k));}
    const gy=heightAny(this.g,c.x,c.z);c.y=c.y?mix(c.y,gy,1-Math.exp(-dt*8)):gy;
    // stay above the ground, and see the target past any ridge in between
    for(let i=0;i<60;i++){const p=add([c.x,c.y,c.z],dir(c.yaw,c.pitch),-c.dist);if(p[1]>heightAny(this.g,p[0],p[2])+25+c.dist*.04||c.pitch>=HIGH)break;c.pitch+=.012;q.pitch=Math.max(q.pitch,c.pitch);}
    if(!this.drag&&!this.tw&&this.hidden())q.pitch=Math.min(HIGH,q.pitch+dt*.5);
    this.make();this.hover();if(this.sl&&!this.sl.done){this.sl.done=this.sl.next(1.6);this.slide=this.sl.pts;this.v++;}}
  hidden(){const c=this.c,T=[c.x,c.y+4,c.z],p=this.cam.p;for(let i=1;i<10;i++){const q=lerp(p,T,i/11);if(quick(this.g,q[0],q[2])>q[1]+4)return true;}return false;}
  make(){const c=this.c,d=dir(c.yaw,c.pitch),p=add([c.x,c.y,c.z],d,-c.dist),[tx,ty]=tans(this.fov,this.W,this.H);this.tx=tx;this.ty=ty;
    const f=aim(d,this.focus[0]*2-1,1-this.focus[1]*2,tx,ty);this.cam={p,...basis(f)};this.T=[c.x,c.y,c.z];}
  // ---------- the screen and the ground
  rayAt(sx,sy){const{f,r,u}=this.cam;return norm(add(add(f,r,(sx/this.W*2-1)*this.tx),u,(1-sy/this.H*2)*this.ty));}
  under(sx,sy){return hit(this.g,this.cam.p,this.rayAt(sx,sy));}
  // where a point of the mountain shows on the screen, in CSS pixels, and how far it is; null behind the eye
  screen(q,cam=this.cam){const{p,f,r,u}=cam,x=q[0]-p[0],z=q[2]-p[2],y=q[1]-p[1]-DROP*(x*x+z*z),e=[x,y,z],d=dot(e,f);if(d<.5)return null;return[(dot(e,r)/d/this.tx+1)/2*this.W,(1-dot(e,u)/d/this.ty)/2*this.H,d];}
  // can the eye see this point, or is a ridge in the way
  sees(q){const p=this.cam.p;for(let i=1;i<24;i++){const t=i/24,x=mix(p[0],q[0],t),z=mix(p[2],q[2],t),y=mix(p[1],q[1],t);if(quick(this.g,x,z)>y+2)return false;}return true;}
  // metres a pixel covers, a metre away from the eye
  get pxk(){return 2*this.ty/this.H;}
  // ---------- the pointer: what is under it, the nearest place to stand, and where you'd slide
  hover(){if(!this.ptr.on){return;}const h=this.under(this.ptr.sx,this.ptr.sy);if(!h){if(this.at){this.at=null;this.mark=null;this.slide=null;this.sl=null;this.setHov(-1);this.v++;}this.card();return;}
    const g=this.g,o=this.at,moved=!o||Math.hypot(o.p[0]-h.p[0],o.p[2]-h.p[2])>.4;if(moved){const A=this.G.place.area,st=stand(g,h.p[0],h.p[2],160,A),info=spot(g,st.x,st.z),R=this.G.place.runs,nr=nearRun(R,st.x,st.z,24);
      this.at={p:h.p,st,info,run:nr?nr.i:-1,on:!st.stuck,out:st.why==='outside'};this.setHov(this.at.run);
      this.mark={x:st.x,z:st.z,down:info.down,from:st.moved>.6?[h.p[0],h.p[2]]:null,bad:!!st.stuck,off:false};
      if(!this.sl||Math.hypot(this.sl.x-st.x,this.sl.z-st.z)>1.2){this.sl=st.stuck?null:Object.assign(new Slide(g,st.x,st.z,info.yaw,{...this.feel(),t:6}),{x:st.x,z:st.z,done:false});this.slide=null;}
      this.v++;}
    this.card();}
  setHov(i){if(i===this.hov)return;this.hov=i;this.v++;this.o.onHover?.(i);}
  // the skiing's own help, skis and snow, so the slide is the one you would really have
  feel(){return{style:this.o.help?.(),skis:this.G.s.skis,snow:this.G.snow,area:this.G.place.area};}
  // the spot the pointer would give: the nearest place to stand, and the run it lies on, if any
  get aim(){const a=this.at;return a&&!a.st.stuck?{x:a.st.x,z:a.st.z,run:a.run}:null;}
  // ---------- the names of the runs, the tops, and the lifts of an era
  labels(){const el=this.o.labels;if(!el)return;const P=this.G.place,lv=P.place.levels||{},favs=new Set(P.era?.favourites||P.place.favourites||[]);el.replaceChildren();this.L=[];
    const make=(cls,text,dot)=>{const b=document.createElement(cls==='peak'||cls==='you'?'span':'button');b.className='lab '+cls;if(b.tagName==='BUTTON'){b.type='button';b.tabIndex=-1;}if(dot){const i=document.createElement('i');i.className='lv '+dot;b.append(i);}b.append(text);el.append(b);return b;};
    P.runs.forEach((r,i)=>{const pts=r.points,ln=[0];for(let k=1;k<pts.length;k++)ln.push(ln[k-1]+Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]));const at=s=>{let k=0;while(k<pts.length-2&&ln[k+1]<s)k++;const t=(s-ln[k])/((ln[k+1]-ln[k])||1);return[mix(pts[k][0],pts[k+1]?.[0]??pts[k][0],t),mix(pts[k][1],pts[k+1]?.[1]??pts[k][1],t)];};
      const b=make('run',r.name,LEVEL[r.level]||'easy');b.dataset.i=i;b.setAttribute('aria-label',`${r.name}, ${lv[r.level]||''}`);b.onclick=e=>{e.stopPropagation();this.o.onRun?.(i);};b.onmouseenter=()=>{this.labHov=i;this.setHov(i);};b.onmouseleave=()=>{this.labHov=-1;};
      this.L.push({el:b,kind:'run',i,rank:(favs.has(r.name)?1e6:0)+(r.drop||0),at:[.3,.5,.7,.15].map(f=>at(ln.at(-1)*f)),w:0,h:0,on:false});});
    for(const[name,x,z]of P.place.tops||[])this.L.push({el:make('peak',name),kind:'peak',rank:2e6,at:[[x,z]],w:0,h:0,on:false});
    for(const l of P.lifts||[]){const b=make('lift',l.name);b.onclick=e=>{e.stopPropagation();this.o.onLift?.(l);};this.L.push({el:b,kind:'lift',rank:5e5,at:[.5,.3,.7,.15,.85].map(k=>l.at?l.at(l.L*k):[l.a[0]+(l.b[0]-l.a[0])*k,l.a[1]+(l.b[1]-l.a[1])*k]),w:0,h:0,on:false});}
    for(const b of P.era?.buildings||[])if(b.kind==='lodge')this.L.push({el:make('peak',b.name),kind:'peak',rank:3e5,at:[b.at],w:0,h:0,on:false});
    this.youL={el:make('you','You'),kind:'you',rank:9e9,at:[],w:0,h:0,on:false};this.L.push(this.youL);
    this.sized=false;}
  // put the names where their runs are, the most important first, never on top of each other, never behind a ridge or under the menu
  layout(){const L=this.L;if(!L||!this.o.labels)return;if(!this.sized){for(const l of L){l.w=l.el.offsetWidth;l.h=l.el.offsetHeight;}this.sized=L.every(l=>l.w>0);}
    const k=this.fl?0:this.k,box=[],F=this.free||[0,0,this.W,this.H],g=this.g,busy=this.o.busy?.()||[];this.o.labels.style.opacity=k<.05?0:Math.min(1,(k-.05)*1.6);
    if(k<.05){for(const l of L)if(l.on){l.on=false;l.el.style.visibility='hidden';}return;}if(this.youL)this.youL.at=this.you?[this.you]:[];
    const rank=l=>l.kind==='run'&&(l.i===this.sel||l.i===this.hov)?9e9:l.rank,order=L.slice().sort((a,b)=>rank(b)-rank(a));let n=0;
    for(const l of order){let put=null;if(n<(this.W<700?6:this.W<1100?8:10)||rank(l)>=9e9||l.kind==='lift')for(const a of l.at){const y=heightAny(g,a[0],a[1])+(l.kind==='peak'?30:6),s=this.screen([a[0],y,a[1]]);if(!s)continue;
        const x=s[0]-l.w/2,yy=s[1]-l.h-(l.kind==='peak'?4:8),R=[x-10,yy-6,x+l.w+10,yy+l.h+6];if(R[0]<F[0]+6||R[2]>F[2]-6||R[1]<F[1]+6||R[3]>F[3]-6)continue;
        if(box.some(b=>R[0]<b[2]&&R[2]>b[0]&&R[1]<b[3]&&R[3]>b[1])||busy.some(b=>R[0]<b[2]&&R[2]>b[0]&&R[1]<b[3]&&R[3]>b[1]))continue;if(!this.sees([a[0],y,a[1]]))continue;put=[x,yy,R];break;}
      if(put){box.push(put[2]);if(l.kind!=='lift')n++;l.el.style.transform=`translate(${Math.round(put[0])}px,${Math.round(put[1])}px)`;if(!l.on){l.on=true;l.el.style.visibility='visible';}
        if(l.kind==='run'){l.el.classList.toggle('sel',l.i===this.sel);l.el.classList.toggle('hov',l.i===this.hov&&l.i!==this.sel);}}
      else if(l.on){l.on=false;l.el.style.visibility='hidden';}}}
  // ---------- the card beside the pointer: what the spot is like, and what a press would do
  card(){const el=this.o.card;if(!el)return;const a=this.at;if(!a||this.k<.5||this.drag||this.ptr.src==='touch'&&performance.now()-(this.ptr.t||0)>2600){this.cardOff();return;}
    const f=this.o.fmt,P=this.G.place,R=P.runs[a.run],st=a.st,i=a.info,lv=P.place.levels||{},S=this.sl;let title,note='';
    if(!a.on){title='Outside the ski area';note='Nowhere to start near here';}else if(a.out){title='Outside the ski area';note=`You\u2019ll start at the nearest place inside, ${f.dm(Math.round(st.moved))} away`;}
    else{title=R?`${R.name}`:st.why==='tree'?'In the trees':'Off the runs';
      const m=Math.round(st.moved);if(st.stuck)note='Nowhere to stand near here';else if(st.why==='steep'&&m>0)note=`A cliff. You\u2019ll start ${f.dm(m)} away, where you can stand`;else if(st.why==='tree'&&m>0)note=`You\u2019ll start in the gap ${f.dm(m)} away`;
      else if((st.why==='building'||st.why==='lift'||st.why==='car')&&m>0)note=`Something is built here. You\u2019ll start ${f.dm(m)} away`;else if(st.why==='edge')note='The edge of the map. You\u2019ll start just inside it';
      else if(S&&S.done&&(S.end==='tree'||S.end==='fall')&&S.t<2.5)note='A tree just below. Steer around it as you set off';}
    const facts=a.on?`Elevation ${f.h(i.h)} \u00b7 ${howSteep(i.slope)}, ${Math.round(i.slope)}\u00b0${i.slope>=4?` \u00b7 faces ${compass(i.yaw)}`:''}`:'',lvl=R?lv[R.level]||'':'';
    const act=!a.on||st.stuck?'':(({mouse:'Click to start',touch:'Tap to start',keys:'Enter to start',pad:'Press A to start'}[this.ptr.src]||'Click to start')+(a.out?' there':' here'));
    const key=title+lvl+facts+note+act;if(key!==this.cardKey){this.cardKey=key;el.querySelector('.t').textContent=title;const lb=el.querySelector('.lv');lb.textContent=lvl&&(SIGN[R?LEVEL[R.level]:'']||'')+' '+lvl;lb.hidden=!lvl;lb.className='lv '+(R?LEVEL[R.level]||'easy':'');el.querySelector('.f').textContent=facts;const n=el.querySelector('.n');n.textContent=note;n.hidden=!note;const c=el.querySelector('.a');c.textContent=act;c.hidden=!act;}
    const s=this.screen([st.x,i.h,st.z]);if(!s){this.cardOff();return;}const w=el.offsetWidth,h=el.offsetHeight,F=this.free||[0,0,this.W,this.H];let x=s[0]+26,y=s[1]-h-18;if(x+w>F[2]-8)x=s[0]-26-w;if(y<F[1]+8)y=s[1]+22;x=cl(x,F[0]+8,F[2]-w-8);y=cl(y,F[1]+8,F[3]-h-8);
    el.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;if(el.hidden)el.hidden=false;}
  cardOff(){const el=this.o.card;if(el&&!el.hidden)el.hidden=true;}
  // ---------- flights. down: from the map into the eyes. up: out of the eyes to the map. The eyes are read again every frame
  down(){const A={...this.cam,fov:this.fov,T:this.T.slice()};this.fl={up:false,A,t:0,T:0};this.away();return this.fl;}
  up(B,to){this.go(to,true);this.make();const A={...this.cam,fov:this.fov,T:this.T.slice()};this.fl={up:true,A,B:{...B,p:B.p.slice()},t:0,T:flightTime(len(sub(A.p,B.p)))};return this.fl;}
  // the camera of a flight at this moment. B is where the eyes are now; done says it has arrived
  flight(dt,B){const F=this.fl;if(!F)return null;if(!F.T)F.T=flightTime(len(sub(F.A.p,B.p)));F.t+=dt*(F.fast?5:1);const u=Math.min(1,F.t/F.T),cam=between(F.A,F.up?F.B:B,F.up?1-u:u,this.g);
    this.k=F.up?ss(.45,.95,u):1-ss(.04,.42,u);F.near=len(sub(cam.p,(F.up?F.B:B).p));if(u>=1){this.fl=null;cam.done=true;this.k=F.up?1:0;}return cam;}
}
// the colour of each level of run, as on the map's lines and the list
export const LEVEL={novice:'easy',easy:'easy',intermediate:'mid',advanced:'hard',expert:'xhard',freeride:'xhard'};
// the trail signs used in North America since 1968: green circle, blue square, black diamond, two black diamonds
export const SIGN={easy:'\u25CF',mid:'\u25A0',hard:'\u25C6',xhard:'\u25C6\u25C6'};
// Put the skier at a spot, facing down, as Game.drop() does. On a run, the run comes along from that spot onward,
// so the faint line to the bottom and the automatic skier follow it from there. R still goes back to the top of the run.
export function dropIn(G,x,z,i=-1){if(i<0||!G.place.runs[i])return G.drop(x,z);G.start(i);const s=G.s;s.place(x,z,0);const n=s.normal(x,z),y=Math.atan2(n[0],-n[2]);G.put(x,z,y);
  const r=G.run;r.off=1e9;r.locate(s.x[0],s.x[2]);s.v=[Math.sin(y)*2.5,0,-Math.cos(y)*2.5];}
