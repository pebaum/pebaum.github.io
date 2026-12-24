// The ski area: everything within MARGIN metres of a run or a lift, worked out from the place's own runs and lifts, so a new mountain needs no edge
// drawn by hand. The player stays inside it and the picture keeps its detail for it. Beyond it the mountains are a view (docs/brief.md, point 16).
// The distances sit on a grid of about CELL metres and are read smoothly in between, so the edge is a soft line without corners.
export const MARGIN=150,CELL=12;
export class Area{
  constructor(P){const H=this.H=P.ground.H,n=this.n=Math.round(2*H/CELL),c=this.cell=2*H/n,D=new Float64Array(n*n).fill(1e12);
    // the untouched mountain's runs count in every era: hiding a run doesn't close the hill
    const lines=[...new Set([...(P.base?.runs||[]),...P.runs])].map(r=>r.points).concat((P.lifts||[]).map(l=>[l.a,l.b])),cl=v=>v<0?0:v>n-1?n-1:v;
    for(const L of lines)for(let i=0;i<L.length;i++){const a=L[i],b=L[i+1]||a,m=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(c/2)));
      for(let s=0;s<=m;s++)D[cl(Math.floor((a[1]+(b[1]-a[1])*s/m+H)/c))*n+cl(Math.floor((a[0]+(b[0]-a[0])*s/m+H)/c))]=0;}
    nearest(D,n);const out=this.data=new Float32Array(n*n);for(let k=0;k<out.length;k++)out[k]=Math.sqrt(D[k])*c-MARGIN;}
  // metres past the edge at a place on the map; below 0 inside
  out(x,z){const n=this.n,D=this.data,u=Math.min(n-1.001,Math.max(0,(x+this.H)/this.cell-.5)),v=Math.min(n-1.001,Math.max(0,(z+this.H)/this.cell-.5)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*n+i;
    return(D[k]*(1-a)+D[k+1]*a)*(1-b)+(D[k+n]*(1-a)+D[k+n+1]*a)*b;}
  // the way back: from a place outside straight in, until it is `into` metres inside
  back(x,z,into=25){const e=this.cell;for(let i=0;i<400;i++){const d=this.out(x,z);if(d<=-into)break;const gx=this.out(x+e,z)-this.out(x-e,z),gz=this.out(x,z+e)-this.out(x,z-e),l=Math.hypot(gx,gz)||1,s=Math.min(30,Math.max(1,(d+into)*.7));x-=gx/l*s;z-=gz/l*s;}return[x,z];}
}
// The squared distance, in cells, from every cell to the nearest one that is 0: along the rows, then down the columns (Felzenszwalb and Huttenlocher, 2012)
function nearest(D,n){const f=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1);
  const line=(o,st)=>{for(let q=0;q<n;q++)f[q]=D[o+q*st];let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
    for(let q=1;q<n;q++){let s;for(;;){const r=v[k];s=(f[q]+q*q-f[r]-r*r)/(2*(q-r));if(s>z[k])break;k--;}v[++k]=q;z[k]=s;z[k+1]=Infinity;}
    k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const r=v[k];D[o+q*st]=(q-r)*(q-r)+f[r];}};
  for(let j=0;j<n;j++)line(j*n,1);for(let i=0;i<n;i++)line(i,n);}
