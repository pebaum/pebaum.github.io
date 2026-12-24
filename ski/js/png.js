// Reads the map pictures as exact numbers. (A canvas may round or add noise to pixels, so it isn't used.)
export async function readPNG(bytes){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let p=8,w,h,bits,type;const parts=[];
  while(p<bytes.length){const n=dv.getUint32(p),t=String.fromCharCode(...bytes.subarray(p+4,p+8));
    if(t==='IHDR'){w=dv.getUint32(p+8);h=dv.getUint32(p+12);bits=bytes[p+16];type=bytes[p+17];}
    else if(t==='IDAT')parts.push(bytes.subarray(p+8,p+8+n));
    p+=12+n;}
  const ch={0:1,2:3,4:2,6:4}[type],bpp=ch*bits/8,row=w*bpp;
  const raw=new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const out=new Uint8Array(row*h);let q=0;
  for(let y=0;y<h;y++){const f=raw[q++],o=y*row,u=o-row;
    for(let i=0;i<row;i++){const a=i>=bpp?out[o+i-bpp]:0,b=y?out[u+i]:0;let v=raw[q++];
      if(f===1)v+=a;else if(f===2)v+=b;else if(f===3)v+=(a+b)>>1;
      else if(f===4){const c=(y&&i>=bpp)?out[u+i-bpp]:0,e=a+b-c,pa=Math.abs(e-a),pb=Math.abs(e-b),pc=Math.abs(e-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
      out[o+i]=v;}}
  if(bits===16){const s=new Uint16Array(w*h*ch);for(let i=0;i<s.length;i++)s[i]=out[2*i]<<8|out[2*i+1];return{w,h,ch,data:s};}
  return{w,h,ch,data:out};
}
