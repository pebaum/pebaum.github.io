// Which squares of ground to draw: small ones near the eye, large ones far away.
export class Tiles{
  constructor(gx,maps){this.gx=gx;this.maps=maps;const n=32,pos=new Float32Array((n+1)**2*3),idx=new Uint16Array(n*n*6);let k=0;for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){pos[k++]=i/n;pos[k++]=j/n;pos[k++]=0;}
    k=0;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i;if((i+j)&1){idx.set([a,a+n+1,a+1,a+1,a+n+1,a+n+2],k);}else idx.set([a,a+n+1,a+n+2,a,a+n+2,a+1],k);k+=6;}
    this.m=gx.mesh({pos,idx});this.i=gx.inst(this.m,3,4,2600);this.build();}
  build(){ // highest and lowest ground in blocks, so patches out of sight can be skipped
    const pyr=(src,n,cell)=>{const L=[];let m=n/8,lo=new Float32Array(m*m).fill(1e9),hi=new Float32Array(m*m).fill(-1e9);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j>>3)*m+(i>>3),v=src[j*n+i];if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
      L.push({n:m,c:cell*8,lo,hi});while(m>1){const p=L[L.length-1];m>>=1;const a=new Float32Array(m*m),b=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){const q=[(2*j)*p.n+2*i,(2*j)*p.n+2*i+1,(2*j+1)*p.n+2*i,(2*j+1)*p.n+2*i+1];a[j*m+i]=Math.min(...q.map(x=>p.lo[x]));b[j*m+i]=Math.max(...q.map(x=>p.hi[x]));}L.push({n:m,c:p.c*2,lo:a,hi:b});}return L;};
    const M=this.maps;this.p1=pyr(M.heights,M.size,M.cell);this.p2=pyr(M.mid,M.midSize,M.midCell);this.p3=pyr(M.far,M.farSize,M.farCell);}
  range(x,z,s){for(const[p,n,c]of[[this.p1,this.maps.size,this.maps.cell],[this.p2,this.maps.midSize,this.maps.midCell],[this.p3,this.maps.farSize,this.maps.farCell]]){const H=n*c/2;if(x<-H||z<-H||x+s>H||z+s>H)continue;let L=p.find(l=>l.c>=s*.999)||p[p.length-1];if(L.c<s)break;
      // a square of ground can lie across several blocks: look at all of them, or part of the hill would be skipped
      const q=v=>Math.max(0,Math.min(L.n-1,Math.floor(v/L.c))),i0=q(x+H-c),i1=q(x+s+H+c),j0=q(z+H-c),j1=q(z+s+H+c);let lo=1e9,hi=-1e9;for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){lo=Math.min(lo,L.lo[j*L.n+i]);hi=Math.max(hi,L.hi[j*L.n+i]);}return[lo-6,hi+6];}return[0,8900];}
  select(cam,planes,K,minSize=4){let n=0;const d=this.i.d,top=this.maps.farSize*this.maps.farCell;const root=4*Math.pow(2,Math.ceil(Math.log2(top/8)));
    const go=(x,z,s)=>{const[lo,hi]=this.range(x,z,s);const cx=Math.max(x,Math.min(cam[0],x+s)),cz=Math.max(z,Math.min(cam[2],z+s)),cy=Math.max(lo,Math.min(cam[1],hi));const dist=Math.hypot(cx-cam[0],cy-cam[1],cz-cam[2]);
      const drop=dist*dist*6.8e-8;for(const p of planes){const px=p[0]>0?x+s:x,py=p[1]>0?hi:lo-drop,pz=p[2]>0?z+s:z;if(p[0]*(px-cam[0])+p[1]*(py-cam[1])+p[2]*(pz-cam[2])<0)return;}
      if(s>minSize&&dist<s*K*.92){const h=s/2;go(x,z,h);go(x+h,z,h);go(x,z+h,h);go(x+h,z+h,h);return;}
      if(n<2600&&dist<330000){d[n*4]=x;d[n*4+1]=z;d[n*4+2]=s;n++;}};
    go(-root,-root,root);go(0,-root,root);go(-root,0,root);go(0,0,root);this.n=n;this.gx.up(this.i,n);return n;}
}
