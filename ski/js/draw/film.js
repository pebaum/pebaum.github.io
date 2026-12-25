// Glow and the film looks, the last pass of the picture. Each look sees in its own way: one 3D colour table, made in code at the start from
// its row in FILMS (js/film.js), gives its curves and colours for one texture read; then its own grain, glow, lens and frame.
// Only the two old formats move, and their notes say so: their grain, weave, breathing, dust, hairs and light leaks keep to the format's own
// frames a second (18 for the film, 30 for the tape), while the skiing and the view stay at full speed. In every other look nothing changes
// from frame to frame but the grain. Everything that moves comes from game time and a fixed hash, so a test can repeat a moment exactly.
import * as THREE from 'three/webgpu';
import {Fn,If,uniform,uniformArray,vec2,vec3,vec4,float,texture,texture3D,textureSize,uv,screenCoordinate,screenSize,mix,clamp,dot,length,exp,pow,max,min,abs,floor,fract,sin,cos,smoothstep,step,select,log2} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {FILMS,LUT,table} from '../film.js';

const hash=(a,b=0)=>{let h=(Math.imul(a|0,374761393)+Math.imul(b|0,668265263))|0;h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return(h>>>0)/4294967296;};
const half=THREE.DataUtils.toHalfFloat;

export default class Film{
  static id='film';
  constructor(stage){this.stage=stage;const u=v=>uniform(v),v2=()=>uniform(new THREE.Vector2()),v3=()=>uniform(new THREE.Vector3()),v4=()=>uniform(new THREE.Vector4());
    // the look: exposure; glow and halo; halo colour; softness, grain amount and size, vignette; the gate
    this.ex=u(1);this.gl=v4();this.haloC=v3();this.lens=v4();this.gate=v4();this.fade=u(1);this.flash=u(0);this.seed=u(0);
    // the old formats: weave x and y, the light leak and its side; dust specks (x, y, size, dark or light); a hair (x, y, bend, length)
    this.mv=v4();this.leak=v4();this.dust=uniformArray([new THREE.Vector4(),new THREE.Vector4(),new THREE.Vector4(),new THREE.Vector4()],'vec4');this.hair=v4();this.scr=v4();this.ghi=u(0);
    // the tape: colour smear, scan lines, wobble, the strip; the skew at the top and the tear at the bottom
    this.tp=v4();this.tear=v4();
    // one colour table a look, all made now so that changing the look never waits
    this.tables={};for(const F of FILMS){const n=LUT.n,t=new THREE.Data3DTexture(table(F,n,half),n,n,n);t.format=THREE.RGBAFormat;t.type=THREE.HalfFloatType;t.minFilter=t.magFilter=THREE.LinearFilter;
      t.wrapS=t.wrapT=t.wrapR=THREE.ClampToEdgeWrapping;t.unpackAlignment=1;t.generateMipmaps=false;t.name='film table '+F.id;t.needsUpdate=true;this.tables[F.id]=t;}
    this.lut=texture3D(this.tables[FILMS[0].id]);
    this.src=stage.scenePass.getTextureNode('output');this.glow=bloom(this.src,1,.55,.85);this.glow.smoothWidth.value=.9;this.quality(stage.q);}
  // the pass is built again for a level: with or without the glow (q.glow, the size of its passes), and sharpening a picture drawn smaller
  quality(q){if(q.glow)this.glow.setResolutionScale(q.glow);this.stage.pipeline.outputNode=this.grade(this.src,q.glow?this.glow.getTextureNode():null,q.sharp);this.stage.pipeline.needsUpdate=true;}
  grade(src,glow,sharp){const F=this,S=this.stage.shared;return Fn(()=>{
    const res=screenSize,asp=res.x.div(res.y),u0=uv(),fc=screenCoordinate,H=res.y,px=float(1).div(1080);   // px: one pixel at 1080 lines, as a share of the height
    // where this pixel is in the gate, in heights from the middle, up being up (uv() runs down the screen in three's full-screen pass)
    const yu=u0.y.oneMinus(),p=vec2(u0.x.sub(.5).mul(asp),yu.sub(.5)).toVar(),u=u0.toVar();
    // the old formats: the film weaves in the gate; the tape's lines shiver and sway, the top skews, the bottom strip tears
    u.addAssign(vec2(F.mv.x.div(asp),F.mv.y));
    const line=floor(u0.y.mul(480)),onTape=F.tp.x.greaterThan(0);
    If(onTape,()=>{const j=fract(sin(line.mul(12.9898).add(F.seed.mul(78.233))).mul(43758.5)).sub(.5);
      u.x.addAssign(j.mul(.0007).add(sin(line.mul(.023).add(F.tear.z)).mul(.0005)).mul(F.tp.z).add(smoothstep(.95,1,yu).mul(F.tear.x)));
      const inStrip=step(yu,F.tear.w);u.x.addAssign(inStrip.mul(F.tear.y.add(fract(sin(line.mul(7.13).add(F.seed)).mul(9431.7)).sub(.5).mul(.02))));});
    // light through the lens: soft for the small film, softer toward its corners; for the tape, soft lines that ring at their edges,
    // and colour far wider than the brightness, running to the right. The tape works on the signal's curve, as the tape did
    const d=px.mul(F.lens.x).mul(dot(p,p).mul(1.6).add(1)).toVar(),c=vec3(0).toVar();
    If(onTape,()=>{const o=vec2(px.div(asp),0),ov=vec2(0,px.mul(1.1)),Yk=vec3(.299,.587,.114),sq=v=>max(v,vec3(0)).sqrt(),at=k=>sq(src.sample(u.add(o.mul(k))).rgb);
      const b=at(0),Yt=k=>dot(at(k),Yk),Y0=dot(b,Yk),Yv=dot(sq(src.sample(u.add(ov)).rgb),Yk).add(dot(sq(src.sample(u.sub(ov)).rgb),Yk));
      const Ys=Y0.mul(.3).add(Yt(-3).add(Yt(3)).mul(.18)).add(Yt(-6).add(Yt(6)).mul(.08)).add(Yv.mul(.09)),Yw=Yt(-9).add(Yt(9)).mul(.5),Y=Ys.add(Ys.sub(Yw).mul(.5));
      const ct=(k,w)=>{const g=at(k);return g.sub(dot(g,Yk)).mul(w);},ch=b.sub(Y0).mul(.15).add(ct(-6,.15)).add(ct(6,.25)).add(ct(16,.25)).add(ct(28,.2));
      c.assign(max(ch.mul(F.tp.x).add(Y),vec3(0)).pow(2));}).Else(()=>{
      c.assign(src.sample(u).rgb);
      // drawn smaller than the window: sharpened against the scene's four neighbouring pixels, never past them, so nothing rings or crawls
      if(sharp){const t=vec2(1).div(vec2(textureSize(src,0))),n=[vec2(t.x,0),vec2(t.x.negate(),0),vec2(0,t.y),vec2(0,t.y.negate())].map(o=>src.sample(u.add(o)).rgb.toVar());
        const lo=min(min(n[0],n[1]),min(n[2],n[3])),hi=max(max(n[0],n[1]),max(n[2],n[3]));
        c.assign(clamp(c.add(c.mul(4).sub(n[0]).sub(n[1]).sub(n[2]).sub(n[3]).mul(sharp*.25)),min(lo,c),max(hi,c)));}
      If(F.lens.x.greaterThan(0),()=>{const s=vec2(d.div(asp),d).mul(.7),a=src.sample(u.add(s)).rgb,b=src.sample(u.sub(s)).rgb,e=src.sample(u.add(vec2(s.x,s.y.negate()))).rgb,g=src.sample(u.sub(vec2(s.x,s.y.negate()))).rgb;
        c.assign(mix(c,a.add(b).add(e).add(g).mul(.25),clamp(F.lens.x,0,1)));});});
    // glow from bright things, and the red fringe light scattered back inside the film makes around bright edges
    if(glow){const gw=glow.sample(u).rgb;c.addAssign(gw.mul(F.gl.x).mul(.085));c.addAssign(gw.mul(F.haloC).mul(F.gl.y).mul(.16));}
    // exposure (it breathes a little in the old formats), then the look's whole way of seeing: one read of its colour table
    c.mulAssign(F.ex);const lo=float(LUT.lo),span=float(LUT.hi-LUT.lo),n=float(LUT.n);
    const t=clamp(log2(c.add(Math.pow(2,LUT.lo))).sub(lo).div(span),0,1),o=F.lut.sample(t.mul(n.sub(1).div(n)).add(float(.5).div(n))).rgb.toVar();
    const l=dot(o,vec3(.3,.59,.11)).toVar();
    // grain: sized to the picture's height, softer than a pixel, strongest in the middle tones and fine in bright snow
    If(F.gl.z.greaterThan(0),()=>{const gp=p.div(F.gl.w).add(vec2(F.seed.mul(.618),F.seed.mul(.382)).mul(97.1)),g1=texture(S.tNoise,gp.div(256)).level(0),g2=texture(S.tNoise,gp.mul(1.93).div(256).add(.37)).level(0);
      const gr=g1.z.add(g2.z).sub(1),tone=max(pow(clamp(l.mul(l.oneMinus()).mul(4),0,1),.8).mul(.85).add(.15).mul(smoothstep(1.02,.8,l).mul(.6).add(.4)),F.ghi.mul(smoothstep(.995,.94,l)));   // ghi: grain kept in bright snow, as small film shows it
      o.addAssign(vec3(gr).add(vec3(g1.x,g1.y,g2.x).sub(.5).mul(.35)).mul(F.gl.z).mul(tone));});
    // the tape: faint lines (a smooth wave, gone where the window is too small to hold it), hiss along each line, streaks of colour noise,
    // now and then a short white streak where the tape lost its coating, and the torn strip at the bottom
    If(onTape,()=>{o.mulAssign(float(1).sub(F.tp.y.mul(smoothstep(520,820,H)).mul(cos(u0.y.mul(480*Math.PI)).mul(.5).add(.5))));
      const hs=texture(S.tNoise,vec2(p.x.mul(250),line).add(vec2(F.seed.mul(31.7),F.seed.mul(73.1))).div(256)).level(0).z.sub(.5),
        n1=texture(S.tNoise,vec2(p.x.mul(30),line.mul(.5)).add(vec2(F.seed.mul(21.3),F.seed.mul(41.9))).div(256)).level(0).z.sub(.5),n2=texture(S.tNoise,vec2(p.x.mul(30),line.mul(.5)).add(vec2(F.seed.mul(57.1),F.seed.mul(13.7)).add(128)).div(256)).level(0).z.sub(.5);
      o.addAssign(vec3(hs).mul(.045).add(vec3(n1,n1.mul(-.3).sub(n2.mul(.3)),n2).mul(.035)));
      const r1=fract(sin(line.mul(3.171).add(F.seed.mul(1.913))).mul(43758.55)),r2=fract(sin(line.mul(7.37).add(F.seed.mul(.731))).mul(24634.6)),x1=u0.x.sub(r2.mul(.9));
      o.assign(mix(o,vec3(.93,.93,.96),step(r1,.0001).mul(smoothstep(0,.008,x1)).mul(smoothstep(.09,.04,x1)).mul(.85)));
      const st=step(yu,F.tear.w),sn=texture(S.tNoise,vec2(p.x.mul(300),line).add(F.seed.mul(17.3)).div(256)).level(0).z;o.assign(mix(o,vec3(sn.mul(.8).add(l.mul(.5))),st.mul(.55)));
      o.addAssign(st.mul(smoothstep(.004,0,abs(yu.sub(F.tear.w.mul(.55))))).mul(.35));});
    // the old film: dust, the odd hair, and now and then light leaking in at an edge
    If(F.leak.w.greaterThan(-.5),()=>{
      for(let k=0;k<4;k++){const dk=F.dust.element(k),r=length(p.sub(dk.xy)),blot=smoothstep(dk.z,dk.z.mul(.35),r.mul(texture(S.tNoise,p.mul(31).add(k*.29)).level(0).x.mul(.6).add(.7)));o.assign(mix(o,select(dk.w.greaterThan(0),vec3(.97,.95,.9),o.mul(.18)),blot.mul(step(.0002,dk.z)).mul(.85)));}
      // a scratch down the film, there for a few seconds, wandering a little
      const sx=p.x.sub(F.scr.x).sub(sin(p.y.mul(7.3).add(F.scr.w)).mul(.0018)),sl=smoothstep(F.scr.z,F.scr.z.mul(.3),abs(sx)).mul(abs(F.scr.y)).mul(step(.0003,F.scr.z)).mul(texture(S.tNoise,vec2(F.scr.w.mul(.013),p.y.mul(.9))).level(0).x.mul(.9).add(.35).min(1));
      o.assign(mix(o,select(F.scr.y.greaterThan(0),vec3(.93,.91,.86),o.mul(.35)),sl));
      const hp=p.sub(F.hair.xy),hx=hp.x,hy=hp.y.sub(hx.mul(hx).mul(F.hair.z)),hl=smoothstep(.0011,.0004,abs(hy)).mul(smoothstep(F.hair.w,F.hair.w.mul(.8),abs(hx))).mul(step(.001,F.hair.w));o.assign(mix(o,o.mul(.15),hl.mul(.9)));
      const side=select(F.leak.y.greaterThan(0),p.x,p.x.negate()),lk=smoothstep(max(F.gate.x,.5).mul(-.1),max(F.gate.x,.5).mul(.5),side).mul(F.leak.x);o.addAssign(vec3(1,.45,.12).mul(lk).mul(lk.mul(.5).add(.5)));});
    // the lens darkens the corners; the gate gives the frame its shape, with soft rounded corners
    o.mulAssign(float(1).sub(F.lens.z.mul(smoothstep(.35,1.05,length(p.mul(vec2(float(1).div(max(F.gate.x,asp)).mul(2),2))).mul(.62)))));
    If(F.gate.x.greaterThan(0),()=>{const hs=vec2(F.gate.x.mul(.5),.5),r=F.gate.y,e=abs(p).sub(hs.sub(r)),sd=length(max(e,vec2(0))).add(min(max(e.x,e.y),0)).sub(r);o.mulAssign(smoothstep(.0025,-.0025,sd));});
    o.assign(mix(o,vec3(.93,.95,.98),clamp(F.flash,0,1)));o.mulAssign(F.fade);o.addAssign(fract(fract(dot(fc,vec2(.0671,.00584))).mul(52.98)).sub(.5).div(255));return vec4(o,1);})();}
  frame(f){const F=this.stage.film,L=this.stage.look,E=f.E,K=F.look||{},M=F.moves,T=F.tape,t=f.t??this.stage.t;   // game time: a paused game holds its film frame
    this.lut.value=this.tables[F.id]||this.tables[FILMS[0].id];const gr=K.grain||[(F.grain||0)*.8,1/720],hc=F.id==='evening'?[1,.22,.06]:[1,.34,.14];
    this.gl.value.set(K.glow??F.bloom,K.halo??F.hal,gr[0],gr[1]);this.ghi.value=K.grainHi||0;this.haloC.value.set(hc[0],hc[1],hc[2]);this.lens.value.set(K.soft||0,0,K.vig??F.vig,0);const g=K.gate||0;this.gate.value.set(g?g[0]:0,g?g[1]:0,0,0);
    this.fade.value=L.fade;this.flash.value=L.flash;
    // glow only from what is brighter than sunlit snow (the sun, glints, lamps), so it never veils the snow; the old formats bloom from bright snow too
    this.glow.threshold.value=M?.85:2.4;this.glow.smoothWidth.value=M?.9:1.6;
    // the format's own frame: grain and everything that moves keeps to it
    const fps=M?M.fps:24,fr=Math.floor(t*fps);this.seed.value=fr%9973;let ex=1;
    if(M){const a=hash(fr,1)-.5,b=hash(fr,2)-.5;this.mv.value.set((a*.5+Math.sin(t*.71)*.3)*M.weave,(b+Math.sin(t*.53+1.3)*.45)*M.weave,0,0);
      ex*=1+(hash(fr,5)-.5)*M.breathe+Math.sin(t*1.7+Math.sin(t*.43)*2)*M.breathe*.5;
      // dust: most frames clean, now and then a speck or two, dark or light; a hair stays a while and shivers
      for(let k=0;k<4;k++){const on=M.dust&&hash(fr,10+k)<.17,e=this.dust.array[k];if(on)e.set((hash(fr,20+k)-.5)*1.25,hash(fr,30+k)-.5,.0022+.007*Math.pow(hash(fr,40+k),2),hash(fr,50+k)<.25?1:0);else e.set(9,9,.001,0);}
      // a scratch: some stretches of film carry one for a few seconds, mostly dark, wandering a little
      const ws=Math.floor(t/8.5);if(M.dust&&hash(ws,90)<.55){const dark=hash(ws,93)<.7;this.scr.value.set((hash(ws,91)-.5)*(g?g[0]:1.78)*.8+Math.sin(t*.37+hash(ws,94)*6)*.004+(hash(fr,92)-.5)*.0012,dark?-.5:.45,.0007+.0007*hash(ws,95),t*.8);}else this.scr.value.set(9,0,0,0);
      const hs=Math.floor(t/3.1);if(M.hair&&hash(hs,60)<.12){this.hair.value.set(((hash(hs,61)<.5?-1:1)*(.45+hash(hs,62)*.17)*(g?g[0]/(4/3):1))+(hash(fr,63)-.5)*.004,(hash(hs,64)-.5)*.7+(hash(fr,65)-.5)*.004,(hash(hs,66)-.5)*40,.02+hash(hs,67)*.05);}else this.hair.value.set(9,9,0,.01);
      const lw=Math.floor(t/37),lt=t-lw*37-hash(lw,70)*30,lk=M.leak&&hash(lw,71)<.6?Math.max(0,Math.sin(Math.min(1,Math.max(0,lt/1.4))*Math.PI))*.55:0;this.leak.value.set(lk,hash(lw,72)<.5?1:-1,0,0);
      if(!M.dust&&!M.hair&&!M.leak)this.leak.value.w=-1;}
    else{this.mv.value.set(0,0,0,0);this.leak.value.set(0,0,0,-1);this.scr.value.set(9,0,0,0);}
    this.ex.value=ex;
    // the tape: smear, scan lines, wobble; its top skew wanders, the strip at the bottom tears
    if(T){const sk=Math.floor(t*2.3);this.tp.value.set(T.smear,T.lines,T.wobble,T.strip);this.tear.value.set((hash(sk,80)-.5)*.006*T.wobble,(hash(fr,81)-.5)*.05*T.strip,(t*1.3)%(Math.PI*2),.022*T.strip);}
    else{this.tp.value.set(0,0,0,0);this.tear.value.set(0,0,0,-1);}}
  dispose(){this.glow.dispose();for(const t of Object.values(this.tables))t.dispose();}
}
