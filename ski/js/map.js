// The little map in the menu: the real shape of the hill, painted, with its runs on it.
const mix=(a,b,t)=>a+(b-a)*t,cl=(x,a,b)=>x<a?a:x>b?b:x;
const INK={novice:'#1f9d49',easy:'#1f9d49',intermediate:'#1769e0',advanced:'#111a2e',expert:'#111a2e',freeride:'#111a2e'};
export class RunMap{
  constructor(cv,place){this.cv=cv;this.p=place;const R=place.runs;let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const r of R)for(const[x,z]of r.points){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,z);d=Math.max(d,z);}const W=cv.width,H=cv.height,m=170,s=Math.max((b-a+2*m)/W,(d-c+2*m)/H);this.s=s;this.o=[(a+b)/2-W*s/2,(c+d)/2-H*s/2];this.paint();}
  px(x,z){return[(x-this.o[0])/this.s,(z-this.o[1])/this.s];}
  at(u,v){return[u*this.s+this.o[0],v*this.s+this.o[1]];}
  paint(){const{cv,p,s,o}=this,W=cv.width,H=cv.height,G=p.ground,n=G.size,h=G.heights,c=G.cell,S=G.surface,k=S.w/n;const x=cv.getContext('2d');if(!x)return;const im=x.createImageData(W,H),D=im.data;
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=cl(Math.round((i*s+o[0])/c+n/2-.5),2,n-3),v=cl(Math.round((j*s+o[1])/c+n/2-.5),2,n-3),q=v*n+u,gx=(h[q+2]-h[q-2])/(4*c),gz=(h[q+2*n]-h[q-2*n])/(4*c),l=Math.hypot(gx,1,gz),L=cl((gx*.62+gz*.42+.62)/l/.97,0,1);const m=((v*k|0)*S.w+(u*k|0))*4,t=S.data[m+1]/255,r=S.data[m]/255;
      const e=(j*W+i)*4;let R=mix(118,255,L),Q=mix(156,247,L),B=mix(224,234,L);const f=t*.62;R=mix(R,mix(52,120,L),f);Q=mix(Q,mix(92,150,L),f);B=mix(B,mix(120,148,L),f);if(r>.5){R*=.8;Q*=.82;B*=.88;}D[e]=R;D[e+1]=Q;D[e+2]=B;D[e+3]=255;}
    this.base=im;}
  draw(sel,hov,spot){const x=this.cv.getContext('2d');if(!x)return;x.putImageData(this.base,0,0);x.lineJoin=x.lineCap='round';const line=(r,w,c)=>{x.beginPath();r.points.forEach((p,i)=>{const q=this.px(...p);i?x.lineTo(...q):x.moveTo(...q);});x.lineWidth=w;x.strokeStyle=c;x.stroke();};
    this.p.runs.forEach((r,i)=>{if(i!==sel)line(r,i===hov?6:2.6,i===hov?'#fff':INK[r.level]||'#111a2e');if(i===hov)line(r,3,INK[r.level]);});if(sel>=0){const r=this.p.runs[sel];line(r,12,'#0b1f44');line(r,7,'#ffc64a');this.dot(x,this.px(...r.points[0]));}
    if(spot)this.dot(x,this.px(...spot));
    x.font='600 21px Archivo,Arial,sans-serif';x.textAlign='center';for(const[n,X,Z]of this.p.place.tops||[]){const q=this.px(X,Z);x.lineWidth=5;x.strokeStyle='rgba(255,255,255,.9)';const u=cl(q[0],110,this.cv.width-110),v=cl(q[1],30,this.cv.height-12);x.strokeText(n,u,v);x.fillStyle='#0b1f44';x.fillText(n,u,v);}}
  dot(x,q){x.beginPath();x.arc(q[0],q[1],11,0,7);x.fillStyle='#ffc64a';x.fill();x.lineWidth=4;x.strokeStyle='#0b1f44';x.stroke();}
  near(u,v,R=15){let b=R*R,k=-1;this.p.runs.forEach((r,i)=>{let a=null;for(const p of r.points){const q=this.px(...p);if(a){const ex=q[0]-a[0],ey=q[1]-a[1],t=cl(((u-a[0])*ex+(v-a[1])*ey)/(ex*ex+ey*ey||1),0,1),d=(a[0]+ex*t-u)**2+(a[1]+ey*t-v)**2;if(d<b){b=d;k=i;}}a=q;}});return k;}
}
