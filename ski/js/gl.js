// A thin layer over WebGL2: programs, textures, targets, and a little matrix maths.
export class GX{
  constructor(gl){this.gl=gl;gl.getExtension('EXT_color_buffer_float');this.linF=!!gl.getExtension('OES_texture_float_linear');this.aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    this.vao0=gl.createVertexArray();this.par=gl.getExtension('KHR_parallel_shader_compile');}
  prog(name,vs,fs){const gl=this.gl,h='#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DArray;\n#define FLIN '+(this.linF?1:0)+'\n';
    const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,h+s);gl.compileShader(o);return o;};
    const p=gl.createProgram(),a=mk(gl.VERTEX_SHADER,vs||FSV),b=mk(gl.FRAGMENT_SHADER,fs);gl.attachShader(p,a);gl.attachShader(p,b);
    for(const[i,n]of['aPos','aNor','aCol','aInst','aInst2','aUV'].entries())gl.bindAttribLocation(p,i,n);gl.linkProgram(p);
    return{p,name,a,b,u:null};}
  ready(q){return!this.par||this.gl.getProgramParameter(q.p,this.par.COMPLETION_STATUS_KHR);}
  finish(q){if(q.u)return;const gl=this.gl;if(!gl.getProgramParameter(q.p,gl.LINK_STATUS)){const e=[gl.getShaderInfoLog(q.a),gl.getShaderInfoLog(q.b),gl.getProgramInfoLog(q.p)].join('\n');throw new Error('shader '+q.name+': '+e);}
    q.u={};let unit=0;const n=gl.getProgramParameter(q.p,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<n;i++){const f=gl.getActiveUniform(q.p,i),nm=f.name.replace(/\[0\]$/,''),l=gl.getUniformLocation(q.p,f.name);
      const smp=[gl.SAMPLER_2D,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,gl.SAMPLER_2D_SHADOW].includes(f.type);q.u[nm]={l,t:f.type,n:f.size,unit:smp?unit++:-1};}}
  use(q,...sets){const gl=this.gl;this.finish(q);gl.useProgram(q.p);
    for(const k in q.u){let v;for(let i=sets.length-1;i>=0;i--)if(sets[i]&&k in sets[i]){v=sets[i][k];break;}if(v===undefined||v===null){if(q.u[k].unit<0)continue;v=this.blank(q.u[k].t);}this.set(q.u[k],v);}}
  blank(t){const gl=this.gl;this._b??={};if(!this._b[t]){const T=t===gl.SAMPLER_3D?gl.TEXTURE_3D:t===gl.SAMPLER_2D_ARRAY?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D;const x=gl.createTexture();gl.bindTexture(T,x);
    if(T===gl.TEXTURE_2D)gl.texImage2D(T,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));else gl.texImage3D(T,0,gl.RGBA8,1,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.NEAREST);this._b[t]={t:x,T};}return this._b[t];}
  set(u,v){const gl=this.gl;if(u.unit>=0){gl.activeTexture(gl.TEXTURE0+u.unit);gl.bindTexture(v.T,v.t);gl.uniform1i(u.l,u.unit);return;}
    switch(u.t){case gl.FLOAT:u.n>1?gl.uniform1fv(u.l,v):gl.uniform1f(u.l,v);break;case gl.INT:case gl.BOOL:gl.uniform1i(u.l,v);break;case gl.FLOAT_VEC2:gl.uniform2fv(u.l,v);break;case gl.FLOAT_VEC3:gl.uniform3fv(u.l,v);break;case gl.FLOAT_VEC4:gl.uniform4fv(u.l,v);break;
      case gl.FLOAT_MAT4:gl.uniformMatrix4fv(u.l,false,v);break;case gl.FLOAT_MAT3:gl.uniformMatrix3fv(u.l,false,v);break;}}
  tex(o){const gl=this.gl,T=o.d?(o.array?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_3D):gl.TEXTURE_2D,t=gl.createTexture();gl.bindTexture(T,t);const[I,F,Y]=FMT(gl)[o.f];gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    const lv=o.levels||[o.data||null];lv.forEach((d,i)=>{const w=Math.max(1,o.w>>i),h=Math.max(1,o.h>>i);const ty=d instanceof Float32Array?gl.FLOAT:Y;if(o.d)gl.texImage3D(T,i,I,w,h,o.array?o.d:Math.max(1,o.d>>i),0,F,ty,d);else gl.texImage2D(T,i,I,w,h,0,F,ty,d);});
    if(o.mip&&!o.levels)gl.generateMipmap(T);const lin=o.near?gl.NEAREST:gl.LINEAR;gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,lin);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,o.mip||o.levels?gl.LINEAR_MIPMAP_LINEAR:lin);
    if(o.levels)gl.texParameteri(T,gl.TEXTURE_MAX_LEVEL,o.levels.length-1);
    const w=o.rep?gl.REPEAT:gl.CLAMP_TO_EDGE;gl.texParameteri(T,gl.TEXTURE_WRAP_S,w);gl.texParameteri(T,gl.TEXTURE_WRAP_T,w);if(o.d&&!o.array)gl.texParameteri(T,gl.TEXTURE_WRAP_R,w);
    if(o.an&&this.aniso)gl.texParameterf(T,this.aniso.TEXTURE_MAX_ANISOTROPY_EXT,o.an);return{t,T,w:o.w,h:o.h,d:o.d};}
  target(w,h,f='rgba16f',o={}){const gl=this.gl;const c=this.tex({w,h,f,...o}),b=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,b);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,c.t,0);
    const r={...c,b,w,h};if(o.depth){r.z=this.tex({w,h,f:'d32',near:1});gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,r.z.t,0);}return r;}
  msaa(w,h,n){const gl=this.gl,b=gl.createFramebuffer();n=Math.min(n,gl.getParameter(gl.MAX_SAMPLES));gl.bindFramebuffer(gl.FRAMEBUFFER,b);const c=gl.createRenderbuffer(),z=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,c);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);
    gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);return{b,c,z2:z,w,h,ms:n};}
  free(r){if(!r)return;const gl=this.gl;if(r.b)gl.deleteFramebuffer(r.b);if(r.t)gl.deleteTexture(r.t);if(r.z)gl.deleteTexture(r.z.t);if(r.c){gl.deleteRenderbuffer(r.c);gl.deleteRenderbuffer(r.z2);}}
  to(r,w,h){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,r?r.b:null);gl.viewport(0,0,w??r.w,h??r.h);}
  full(){const gl=this.gl;gl.bindVertexArray(this.vao0);gl.drawArrays(gl.TRIANGLES,0,3);}
  mesh(o){ // {pos,nor,col,uv,idx}
    const gl=this.gl,v=gl.createVertexArray();gl.bindVertexArray(v);const buf=(d,i,n)=>{if(!d)return;const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,0,0);};
    buf(o.pos,0,o.pn||3);buf(o.nor,1,3);buf(o.col,2,o.cn||4);buf(o.uv,5,2);const e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,o.idx,gl.STATIC_DRAW);
    gl.bindVertexArray(null);return{v,n:o.idx.length,type:o.idx instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT};}
  inst(m,loc,n,cap){const gl=this.gl,b=gl.createBuffer(),d=new Float32Array(cap*n);gl.bindVertexArray(m.v);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d.byteLength,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0);gl.vertexAttribDivisor(loc,1);gl.bindVertexArray(null);return{b,d,n};}
  up(i,count){const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,i.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,i.d,0,count*i.n);}
  draw(m,k,mode){const gl=this.gl;gl.bindVertexArray(m.v);if(k===undefined)gl.drawElements(mode??gl.TRIANGLES,m.n,m.type,0);else if(k>0)gl.drawElementsInstanced(mode??gl.TRIANGLES,m.n,m.type,0,k);}
}
const FMT=gl=>({rgba8:[gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE],rgb8:[gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE],rgba16f:[gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT],r8:[gl.R8,gl.RED,gl.UNSIGNED_BYTE],r32f:[gl.R32F,gl.RED,gl.FLOAT],rg16f:[gl.RG16F,gl.RG,gl.HALF_FLOAT],r16f:[gl.R16F,gl.RED,gl.HALF_FLOAT],d32:[gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT]});
export const FSV=`out vec2 vUV;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
export const M4={
  mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;},
  persp(fy,asp){const f=1/Math.tan(fy/2);return new Float32Array([f/asp,0,0,0,0,f,0,0,0,0,-1,-1,0,0,-.1,0]);},
  // rows from camera axes: x right, y up, z backwards; the camera sits at the origin, since everything is drawn relative to it
  view(x,y,z){return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,0,0,0,1]);},
  basis(x,y,z,p){return new Float32Array([x[0],x[1],x[2],0,y[0],y[1],y[2],0,z[0],z[1],z[2],0,p[0],p[1],p[2],1]);}};
export const V={add:(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>Math.hypot(a[0],a[1],a[2]),norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];},mix:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]};
