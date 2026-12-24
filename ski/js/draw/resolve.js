// The 4x picture's resolve on WebGPU: the four samples of each pixel averaged in a pass of our own, bright samples weighing less.
// On Windows with a Qualcomm chip the render pass's own resolve fills small patches with pieces of other parts of the frame at some window sizes,
// different on every frame (a driver fault, docs/draw.md). Resolved here instead it is clean at every size, for about 0.3 ms at 1920x1080.
// The weighting keeps thin dark ropes, poles and branches whole against bright snow, where a plain average lets the snow wash them out.
// It also dims bright specks smaller than a pixel, such as glints and far lamp bulbs. K sets how strongly.
// This is WGSL text, not TSL, because three.js gives shaders no way to read a colour target's samples. WebGL 2 keeps its own resolve.
const K=1;
const CODE=`@group(0) @binding(0) var src: texture_multisampled_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let x = f32((i << 1u) & 2u); let y = f32(i & 2u);
  return vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let q = vec2i(at.xy); var s = vec4f(0.0); var ws = 0.0;
  for (var i = 0; i < 4; i++) {
    let c = textureLoad(src, q, i);
    let w = 1.0 / (1.0 + ${K.toFixed(3)} * dot(c.rgb, vec3f(0.2126, 0.7152, 0.0722)));
    s += c * w; ws += w;
  }
  return s / ws;
}`;
const CLEAR={r:0,g:0,b:0,a:0};

export class Resolve{
  // follows the scene pass: three.js draws the scene, then this pass resolves it, before the glow and the film read it
  constructor(stage){this.stage=stage;this.pl=null;this.src=null;this.bg=null;this.dst=null;this.view=null;
    const sp=stage.scenePass,draw=sp.updateBefore.bind(sp);sp.updateBefore=frame=>{const r=draw(frame);this.run();return r;};}
  // the scene pass's target, for a sample count: with 4x the samples are kept for this pass and the render pass resolves nothing
  static set(rt,webgpu){const own=webgpu&&rt.samples>1;rt.resolveColorBuffer=!own;rt.storeMultisampledColorBuffer=own;rt.storeMultisampledDepthBuffer=false;}
  run(){const rt=this.stage.scenePass.renderTarget;if(rt.samples<2||rt.resolveColorBuffer)return;const b=this.stage.renderer.backend,d=b.get(rt.texture);if(!d.msaaTexture||!d.texture)return;const dev=b.device;
    if(!this.pl){const m=dev.createShaderModule({label:'resolve',code:CODE});this.pl=dev.createRenderPipeline({label:'resolve',layout:'auto',vertex:{module:m,entryPoint:'vs'},fragment:{module:m,entryPoint:'fs',targets:[{format:d.texture.format}]},primitive:{topology:'triangle-list'}});}
    if(this.src!==d.msaaTexture){this.src=d.msaaTexture;this.bg=dev.createBindGroup({label:'resolve',layout:this.pl.getBindGroupLayout(0),entries:[{binding:0,resource:this.src.createView()}]});}
    if(this.dst!==d.texture){this.dst=d.texture;this.view=d.texture.createView({baseMipLevel:0,mipLevelCount:1});}
    const enc=dev.createCommandEncoder({label:'resolve'}),p=enc.beginRenderPass({label:'resolve',colorAttachments:[{view:this.view,loadOp:'clear',storeOp:'store',clearValue:CLEAR}]});
    p.setPipeline(this.pl);p.setBindGroup(0,this.bg);p.draw(3);p.end();dev.queue.submit([enc.finish()]);}
}
