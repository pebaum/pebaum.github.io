// Every sound is made here from filtered noise: wind, snow under the skis, breath. "music" is an empty channel, ready for generative music later.
const cl=(x,a,b)=>Math.max(a,Math.min(b,x));
// how each kind of snow sounds under the skis, in the order of KINDS in snow.js (powder, settled, wind-packed, crust, groomed, corn, slush, ice):
// how loud the glide is, its lowest and highest pitch, how loud the edge and spray are, scrape, squeak, and the deep whump of moving snow
const SND=[[.42,300,1500,.55,0,0,1],[.8,600,3200,.8,0,.05,.2],[.9,900,4600,.9,.12,.9,0],[.8,450,2600,.7,.12,.2,.6],[1,1000,6200,1.1,.04,.12,0],[.9,500,3400,.85,0,0,.15],[.85,140,1100,.6,0,0,.5],[1.35,2800,10500,.5,1,0,0]];
export class Sound{
  constructor(){this.on=false;this.vol=.8;}
  start(ctx){const C=this.C=ctx||new (window.AudioContext||window.webkitAudioContext)();const g=(v,to)=>{const n=C.createGain();n.gain.value=v;n.connect(to);return n;};
    this.out=C.createGain();this.out.gain.value=0;const lim=C.createDynamicsCompressor();lim.threshold.value=-10;lim.ratio.value=8;this.out.connect(lim);lim.connect(C.destination);this.music=g(1,this.out);this.fx=g(1,this.out);
    const len=7*C.sampleRate,mk=(pink)=>{const b=C.createBuffer(2,len,C.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let a=0,e=0,f=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;if(pink){a=.997*a+.029*w;e=.985*e+.032*w;f=.95*f+.048*w;d[i]=(a+e+f+w*.02)*1.6;}else d[i]=w*.5;}
        const F=C.sampleRate*.4|0;for(let i=0;i<F;i++){const t=i/F;d[i]=d[i]*Math.sqrt(t)+d[len-F+i]*Math.sqrt(1-t);}}return b;};
    const pink=mk(true),white=mk(false),loop=(b,rate=1)=>{const s=C.createBufferSource();s.buffer=b;s.loop=true;s.loopEnd=(len-C.sampleRate*.4)/C.sampleRate;s.playbackRate.value=rate;s.start(0,Math.random()*4);return s;};
    const chain=(src,types,to)=>{let n=src;const f=types.map(([t,fr,q])=>{const b=C.createBiquadFilter();b.type=t;b.frequency.value=fr;b.Q.value=q;n.connect(b);n=b;return b;});const v=g(0,to);n.connect(v);return{f,v};};
    this.low=chain(loop(pink,.7),[['lowpass',240,.5]],this.fx);this.mid=chain(loop(pink),[['bandpass',620,.8]],this.fx);this.hi=chain(loop(white,.9),[['bandpass',1500,3.5]],this.fx);
    this.hiss=chain(loop(white),[['highpass',1400,.4],['lowpass',7000,.4]],this.fx);this.cut=chain(loop(white,.8),[['bandpass',1100,.9],['highshelf',3000,1]],this.fx);this.br=chain(loop(pink,1.2),[['bandpass',900,1.1]],this.fx);
    // more of the snow: the deep whump of powder moving, and the squeak of wind-packed snow
    this.deep=chain(loop(pink,.8),[['lowpass',380,.7]],this.fx);this.squeak=chain(loop(white,1.05),[['bandpass',2100,6]],this.fx);
    // the scrape of rock and ice, and a rattle, both juddering with the chattering edges at the rate the ripples pass under them
    {const lfo=C.createOscillator(),shake=(src,f,q,depth)=>{const bp=C.createBiquadFilter(),am=C.createGain(),dep=C.createGain(),v=g(0,this.fx);bp.type='bandpass';bp.frequency.value=f;bp.Q.value=q;am.gain.value=1;dep.gain.value=depth;src.connect(bp);bp.connect(am);am.connect(v);lfo.connect(dep);dep.connect(am.gain);return{f:[bp],v,dep};};
      lfo.type='triangle';lfo.frequency.value=20;lfo.start();this.ice=shake(loop(white,1.1),2900,5,0);this.rat=shake(loop(white,.95),1700,1.6,.9);this.rat.lfo=lfo;}
    this.noise=white;this.ph=0;this.cracks=0;this.on=true;
    // lifts: the motor and the big wheel at a station, and the rope running over the sheaves
    this.motor=chain(loop(pink,.45),[['lowpass',170,1.2],['peaking',62,6]],this.fx);this.whir=chain(loop(white,.6),[['bandpass',380,2.2],['lowpass',900,.5]],this.fx);
    // people near you: two voices for the two nearest skiers, their skis hissing past from where they are
    this.folk=[0,1].map(()=>{const c=chain(loop(white,.9+Math.random()*.2),[['bandpass',1800,.9],['highshelf',3500,2]],this.fx),p=C.createStereoPanner?C.createStereoPanner():null;if(p){c.v.disconnect();c.v.connect(p);p.connect(this.fx);}c.p=p;return c;});
    const o=C.createOscillator(),og=C.createGain(),lp=C.createBiquadFilter();o.type='sawtooth';o.frequency.value=59;lp.type='lowpass';lp.frequency.value=180;og.gain.value=0;o.connect(lp);lp.connect(og);og.connect(this.fx);o.start();this.drone=og;}
  set(p,v,k=.07){p.setTargetAtTime(v,this.C.currentTime,k);}
  // the two nearest people skiing within 30 m: louder the nearer and faster they are, loudest as their edges bite in the middle of a turn and
  // quiet at the change of edges; a snowplough scrapes steadily. Placed left or right of where you look. Nothing at all with nobody about
  people(G){const V=this.folk,C=G.crowd,e=G.cam?.p,r=G.cam?.r;if(!V)return;let a=-1,b=-1,da=900,db=900;
    if(C?.n&&e&&r){const D=C.data;for(let i=0;i<C.n;i++){const o=i*12,p=D[o+6];if(p<1||p>3||D[o+9]<1.5||D[o+11]<1)continue;const dx=D[o]-e[0],dz=D[o+2]-e[2],d2=dx*dx+dz*dz;if(d2<da){db=da;b=a;da=d2;a=i;}else if(d2<db){db=d2;b=i;}}}
    [[a,da],[b,db]].forEach(([i,d2],k)=>{const v=V[k];if(i<0){this.set(v.v.gain,0,.3);return;}const D=C.data,o=i*12,sp=D[o+9],ph=D[o+7],dx=D[o]-e[0],dz=D[o+2]-e[2],d=Math.sqrt(d2)||1;
      const bite=D[o+6]===2?.6:D[o+6]===3?.3:.3+.7*Math.abs(Math.sin(ph*2*Math.PI));this.set(v.v.gain,cl(sp/12,0,1.4)*bite/(1+d2/16)*.45,.05);
      if(v.p)this.set(v.p.pan,cl((dx*r[0]+dz*r[2])/d,-1,1)*.9,.05);this.set(v.f[0].frequency,1100+sp*95,.1);});}
  frame(dt,G,paused){if(!this.on)return;const s=G.s,fall=G.doll,air=s.air>0,v=fall?Math.min(20,fall.speed):s.speed,w=G.wind,rel=fall?v:Math.hypot(s.v[0]-w[0],s.v[1],s.v[2]-w[2]),pw=G.place.ground.powder,sn=G.place.ground.snow;this.set(this.out.gain,paused?.10*this.vol:this.vol,.25);
    const W=cl(rel/26,0,1.5),q=1-.35*(G.E?.snow||0);this.set(this.low.v.gain,(.07+W*W*1.0)*q);this.set(this.mid.v.gain,(.02+W*W*.65)*q);this.set(this.mid.f[0].frequency,380+W*620+120*Math.sin(G.t*.7));this.set(this.hi.v.gain,Math.pow(W,2.6)*.12);this.set(this.hi.f[0].frequency,900+W*1100+240*Math.sin(G.t*1.3)*Math.sin(G.t*.41));
    // skis: each kind of snow sounds its own way, mixed by how much of it is under you. Powder hushes, groomed snow hisses and rips, ice scrapes and rattles,
    // wind-packed snow squeaks, slush is low and wet, a crust cracks each time it gives. Snow falling muffles it all
    const on=!air&&!fall?1:0,ed=cl(Math.abs(s.lean||0),0,1.2),K=s.kk,mf=1-.35*(G.E?.snow||0),L=s.loose??pw;let gl=0,hp=0,lp=0,eg=0,sc=0,sq=0,dp=0;
    if(K)for(let i=0;i<8;i++){const k=K[i],r=SND[i];gl+=k*r[0];hp+=k*r[1];lp+=k*r[2];eg+=k*r[3];sc+=k*r[4];sq+=k*r[5];dp+=k*r[6];}
    else{gl=1-.55*pw;hp=700+(1-pw)*700;lp=1900+(1-pw)*3800;eg=1-.35*pw;dp=pw;}
    this.set(this.hiss.v.gain,on*cl(v/24,0,1)*(.12+.10*ed)*gl*mf);this.set(this.hiss.f[0].frequency,hp+v*12);this.set(this.hiss.f[1].frequency,lp+v*60);
    const c=on*cl(s.spray*.085,0,1)*cl(v/5,0,1)+(fall?cl(v*.05,0,.6):0),slide=cl(Math.abs(s.slip||0)/3,0,1);this.set(this.cut.v.gain,c*.62*eg*mf,.04);this.set(this.cut.f[0].frequency,hp*.35+lp*.12+v*20,.05);
    this.set(this.ice.v.gain,on*(cl(s.rk||0,0,1)*cl(v/8,0,1)*.4+sc*cl(v/10,0,1)*(.12+.3*slide+.15*ed)+c*(1-sn)*.04),.03);this.set(this.ice.f[0].frequency,2600+sc*2600+v*25,.05);
    this.set(this.rat.v.gain,on*cl(s.chat||0,0,1)*.32,.03);this.set(this.ice.dep.gain,.85*cl(s.chat||0,0,1),.05);this.set(this.rat.lfo.frequency,cl(s.chatHz||20,6,60),.05);
    this.set(this.squeak.v.gain,on*sq*cl(v/10,0,1)*(.05+.1*ed)*mf,.05);this.set(this.squeak.f[0].frequency,1900+v*30,.1);
    this.set(this.deep.v.gain,on*dp*cl(L*2,0,1)*cl(v/12,0,1)*(.008+.028*ed)*mf,.06);
    const br=s.breaks||0;if(br<this.cracks)this.cracks=br;if(br>this.cracks){if(on)this.crunch(Math.min(3,br-this.cracks));this.cracks=br;}
    this.ph+=dt*(1.2+.05*v);const b=Math.max(0,Math.sin(this.ph)),o=Math.max(0,-Math.sin(this.ph));this.set(this.br.v.gain,(b*b*.12+o*o*.17)*(.16+.012*v)*cl(1.2-W*.6,.2,1),.05);this.set(this.br.f[0].frequency,b>0?1250:620,.05);
    this.lifts(G);this.people(G);}
  // lifts: a station hums as you come near, louder where the motor is; on a chair the rope whirs over the sheaves and your grip clacks over each tower
  lifts(G){const L=G.place.lifts,x=G.chair?.seat?.p||G.s.x;let m=0,w=0;
    if(L?.length)for(const l of L)for(const st of l.stations()){const d=Math.hypot(st.x-x[0],st.y0-x[1]+4,st.z-x[2]),k=Math.max(0,1-d/(st.drive?70:40));m=Math.max(m,k*k*(st.drive?1:.45));}
    const c=G.chair;if(c&&!c.L.tow&&c.phase==='ride'&&c.seat){w=1;const s=c.seat.s;if(this.lastS!==undefined&&this.lastL===c.L)for(const t of c.L.towers)if(!t.end&&(this.lastS-t.s)*(s-t.s)<0)this.clack(c.L.d.seats>=3?5:4);this.lastS=s;this.lastL=c.L;}
    else if(c?.L.tow){w=.6;m=Math.max(m,.5);this.lastS=undefined;}else this.lastS=undefined;
    this.set(this.motor.v.gain,m*.16,.2);this.set(this.drone.gain,m*.035,.2);this.set(this.whir.v.gain,w*.05,.3);}
  // the grip rolling over a tower's sheave train: a quick run of clacks
  clack(n=4){if(!this.on)return;const C=this.C,t0=C.currentTime;for(let i=0;i<n;i++){const t=t0+i*.085+Math.random()*.01,s=C.createBufferSource(),f=C.createBiquadFilter(),g=C.createGain();s.buffer=this.noise;f.type='bandpass';f.frequency.value=1700+i*90;f.Q.value=4;
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+.07);s.connect(f);f.connect(g);g.connect(this.fx);s.start(t,Math.random()*5,.09);}}
  hit(k,soft=.5){if(!this.on)return;const C=this.C,t=C.currentTime,o=C.createOscillator(),g=C.createGain();o.frequency.setValueAtTime(95,t);o.frequency.exponentialRampToValueAtTime(38,t+.16);g.gain.setValueAtTime(cl(k*.09,.05,.9),t);g.gain.exponentialRampToValueAtTime(.001,t+.28);o.connect(g);g.connect(this.fx);o.start(t);o.stop(t+.3);
    const n=C.createBufferSource(),f=C.createBiquadFilter(),h=C.createGain();n.buffer=this.noise;f.type='lowpass';f.frequency.value=1500+1500*(1-soft);h.gain.setValueAtTime(cl(k*.07,.04,.8),t);h.gain.exponentialRampToValueAtTime(.001,t+.35);n.connect(f);f.connect(h);h.connect(this.fx);n.start(t,Math.random()*5,.4);}
  // a crust giving way under the skis: a sharp crack and the thud of dropping through
  crunch(n=1){if(!this.on)return;const C=this.C,t=C.currentTime;for(let i=0;i<n;i++){const a=t+i*.03+Math.random()*.02,burst=(type,fr,q,peak,len)=>{const s=C.createBufferSource(),f=C.createBiquadFilter(),h=C.createGain();s.buffer=this.noise;f.type=type;f.frequency.value=fr;f.Q.value=q;
      h.gain.setValueAtTime(0,a);h.gain.linearRampToValueAtTime(peak,a+.003);h.gain.exponentialRampToValueAtTime(.001,a+len);s.connect(f);f.connect(h);h.connect(this.fx);s.start(a,Math.random()*5,len+.05);};
    burst('bandpass',600+Math.random()*900,.8,1.1,.05+Math.random()*.04);burst('lowpass',260,.7,.6,.09);}}
}
