// The page: loading, menu, map, keys, pad, settings. The mountain and the skiing live in game.js.
// With the new picture the menu is the mountain itself, seen from the air (js/mapview.js, drawn by js/draw/map3d.js):
// point anywhere, press, and the view flies down into the skier's eyes. The old picture (?old) keeps the flat painted map (js/map.js).
import {loadPlace} from './place.js';import {Game} from './game.js';import {SKIES,sunAt} from './look.js';import {FILMS} from './film.js';import {QUALITY} from './render.js';import {Sound} from './sound.js';import {RunMap} from './map.js';import {liftKey,liftHint} from './ride.js';import * as power from './power.js';
import {loadEra,switchEra} from './era.js';import {MapView,dropIn} from './mapview.js';import {nudge,nearRun,stand,INSIDE} from './pick.js';import {STYLE,SKIS} from './ski.js';
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],cl=(x,a,b)=>Math.max(a,Math.min(b,x));
const store=(()=>{const k='ski-settings-2';let s={};try{s=JSON.parse(localStorage.getItem(k))||{};}catch{}return{get:(n,d)=>s[n]??d,set:(n,v)=>{s[n]=v;try{localStorage.setItem(k,JSON.stringify(s));}catch{}}};})();
const D={mode:'free',help:'easy',sky:'blue',film:'clean',hour:16,auto:true,snow:.65,run:'',units:/^en-US/.test(navigator.language||'')?'us':'metric',q:'auto',hand:'keys',calm:.6,numbers:true,vol:.8,fast:false,skis:'shaped',buzz:true,era:null,people:'busy'},S={spot:null,spotRun:-1,spotYaw:null};for(const k in D)S[k]=store.get(k,D[k]);const put=(k,v)=>{S[k]=v;store.set(k,v);};
const HELP={easy:['Easy','The snow holds your speed down and forgives rough landings. You still do all the steering.'],real:['Real','Real speeds and real falls.']};
// how many people share the mountain, in an era with a resort (docs/people.md). js/crowd.js brings them
const PEOPLE=[['none','Nobody','Just you on the mountain'],['few','A few','A few skiers here and there, and no lines'],['busy','Busy','Skiers on every run, and short lines at the lifts'],['holiday','Holiday','A holiday crowd: busy runs and long lines at the lifts']];
const MODES=[['free','Free ski','Go anywhere. No line on the snow to follow.'],['line','Show the way','A faint line of light leads to the bottom.'],['ride','Take me down','It skis itself. Look around and enjoy it.']];
const canvas=$('#view'),load=$('#load'),bar=$('#bar'),say=$('#say'),ASK=new URLSearchParams(location.search),OLD=ASK.has('old');let G,M,V=null,sel=-1,sound=new Sound(),state='load',keys={},look={t:9,x:0},pad=null,last=0,met={n:0,ms:0},auto='high',hov=-1,drawn=false,busy=[];
const fail=(h,t)=>{load.hidden=false;load.classList.remove('gone');say.textContent=h;$('#sub').textContent=t;$('#track').hidden=true;};
let got=0;const TOTAL=13.3e6,wait=()=>new Promise(r=>setTimeout(r,16));
async function get(p){const r=await fetch(p);if(!r.ok)throw new Error('missing '+p);const rd=r.body.getReader(),a=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;a.push(value);n+=value.length;got+=value.length;bar.style.width=Math.min(100,got/TOTAL*88)+'%';}const o=new Uint8Array(n);let k=0;for(const x of a){o.set(x,k);k+=x.length;}return o;}
(async()=>{try{
  // the new picture: three.js with WebGPU, or WebGL 2 where the browser lacks it (?webgl forces that). With ?old, the old picture
  let gl=null,make=null;
  if(!OLD){await chooseBackend();auto=guessNow();const m=await import('./draw/stage.js');make=await m.start(canvas,{webgl:ASK.has('webgl')||asked==='webgl',webgpu:ASK.has('webgpu')||asked==='webgpu',test:ASK.has('test')||ASK.has('bench')});if(!make&&asked){write(memKey,{...mem,trying:null,dead:[...mem.dead,asked]});return location.reload();}if(!make)return fail('This browser can\u2019t draw the mountain','It needs WebGPU or WebGL 2. Try the latest Chrome, Edge or Firefox with hardware acceleration switched on.');}
  else{gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});if(!gl)return fail('This browser can\u2019t draw the mountain','It needs WebGL 2. Try the latest Chrome, Edge or Firefox with hardware acceleration switched on.');
    if(!gl.getExtension('EXT_color_buffer_float'))return fail('This graphics card can\u2019t draw the mountain','It needs floating point pictures, which this one doesn\u2019t offer.');
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state='lost';fail('The graphics card stopped','Reload the page to start again. A lower picture setting may help.');});}
  // the level saved last time, so that the shaders are built once, for that one
  if(make&&S.q==='auto'){const s=read(power.resultKey(chip,make.webgpu?'webgpu':'webgl',screenNow()));if(power.usable(s))auto=s.level;}
  const name=JSON.parse(new TextDecoder().decode(await get('places/index.json')))[0],place=await loadPlace(name,get,t=>{if(t==='Reading the mountain')performance.mark('ski:downloaded');say.textContent=t;});performance.mark('ski:decoded');say.textContent='Laying down the snow';await wait();place.ground.depth(S.snow);
  G=new Game(gl,place,level(),make);window.game=G;G.oneFrame=oneFrame;say.textContent='Making the light';
  if(make){G.R.onLost=()=>{state='lost';fail('The graphics card stopped','Reload the page to start again. A lower picture setting may help.');};G.load();bar.style.width='92%';await G.R.ready();}
  else{const P=Object.values(G.R.P).concat(G.body.P,G.body.D,G.tracks.P,G.spray.P,G.flakes.P);for(let i=0;i<900&&!P.every(p=>G.R.gx.ready(p));i++){bar.style.width=88+Math.min(8,i/40)+'%';await wait();}G.load();performance.mark('ski:compiled');}
  // the era the menu opens in: the one chosen last time if the place has it, else the place's own choice (firstEra in place.json). The old picture opens without one
  const eras=place.place.eras||[],has=id=>eras.some(e=>e.id===id);let era=ASK.has('old')?'':[S.era,place.place.firstEra].find(has)||'';put('era',era);
  if(era){say.textContent=`Building it as it stood ${eras.find(e=>e.id===era).name.toLowerCase()}`;await wait();await switchEra(G,era,get);}
  for(const e of eras)loadEra(place,e.id,get).then(E=>{(place.loaded??={})[e.id]??=E;starts();}).catch(()=>{});
  bar.style.width='100%';G.look.set(S.sky,true);G.look.hour=S.hour;sel=firstRun();
  if(G.R.isThree){V=new MapView(G,{fmt,help:()=>STYLE[S.help],labels:$('#labels'),card:$('#mapcard'),onRun:i=>{S.spot=null;choose(i);},onLift:l=>atLift(l),busy:()=>busy});G.R.map=V;document.body.classList.add('map3d');}
  else M=new RunMap($('#map'),place);
  menu();apply();size();if(make)await fitPicture();choose(sel,true);if(V)V.home(true);state='menu';load.classList.add('gone');setTimeout(()=>{if(state!=='lost')load.hidden=true;},950);requestAnimationFrame(tick);
}catch(e){console.error(e);fail('Something stopped the mountain from loading',String(e.message||e).slice(0,300));}})();
function size(){const lv=level(),r=Math.min(devicePixelRatio||1,power.RATIO[lv]),w=Math.round(innerWidth*r),h=Math.round(innerHeight*r);canvas.width=w;canvas.height=h;G.R.outW=w;G.R.outH=h;if(G.R.level){G.R.level(lv);G.R.fit(S.q==='auto'?autoK:1);}else G.R.q=QUALITY[lv];G.R.resize(w,h);G.fov=(innerWidth<innerHeight?88:78)/57.3;if(tuner)tuner.screen=screenNow();showQ();mapArea();}
// ---------- fitting the picture to this computer: js/power.js decides; here is the measuring and remembering
const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}},write=(k,v)=>{if(k)try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
let chip='',memKey='',mem={},asked=null,fitKey='',autoK=1,tuner=null,refresh=1000/60,still=0,fps=0,fpsN=0,fpsMs=0,sampleIn=2,sampling=false;
const screenNow=()=>({w:innerWidth,h:innerHeight,dpr:devicePixelRatio||1});
// the level drawn at: the one chosen, or what Automatic picked. The old picture has no Basic
const level=()=>power.LEVELS.includes(S.q)?OLD&&S.q==='basic'?'light':S.q:auto;
const guessNow=()=>power.guess({chip,cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,touch:matchMedia('(pointer:coarse)').matches,pixels:innerWidth*innerHeight*(devicePixelRatio||1)**2});
// the graphics chip's name, the ways of drawing this browser has, and which to ask for: the usual one (null), or the other
async function chooseBackend(){const n=[],have=[];
  try{const a=await Promise.race([navigator.gpu?.requestAdapter({powerPreference:'high-performance'}),new Promise(r=>setTimeout(r,3000))]);if(a){have.push('webgpu');const i=a.info||{};n.push(i.vendor,i.architecture,i.device,i.description,(i.isFallbackAdapter??a.isFallbackAdapter)&&'software');}}catch{}
  try{const gl=document.createElement('canvas').getContext('webgl2',{powerPreference:'high-performance'});if(gl){have.push('webgl');const x=gl.getExtension('WEBGL_debug_renderer_info');n.push(gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:gl.RENDERER));gl.getExtension('WEBGL_lose_context')?.loseContext();}}catch{}
  chip=n.filter(Boolean).join(' ').slice(0,200);
  if(ASK.has('webgl')||ASK.has('webgpu'))return;   // the address chose: nothing is learned from it
  memKey=`ski-backend-${power.VERSION}|${chip}`;const b=power.backendFor(read(memKey)||{},have,S.q==='auto');mem=b.mem;asked=b.use;write(memKey,mem);
  // closing the page while it loads isn't a crash
  addEventListener('pagehide',()=>{if(state==='load'&&asked&&!$('#track').hidden)write(memKey,{...mem,trying:null});});}
// Automatic: what was saved last time, else measured now behind the loading screen. The other backend is measured on its first go
async function fitPicture(){const backend=G.R.webgpu?'webgpu':'webgl';
  if(asked&&backend!==asked){mem={...mem,dead:[...mem.dead,asked]};asked=null;}   // the browser couldn't give it
  fitKey=power.resultKey(chip,backend,screenNow());
  if(S.q==='auto'){refresh=await idleFrame();const saved=read(fitKey);
    if(power.usable(saved)&&!(asked&&mem.speed?.[backend]===undefined))startAuto(saved,'saved');
    else if(document.hidden){fitKey='';startAuto({level:auto,k:1},'guessed');}   // a hidden page can't be timed
    else if(softwareNow()){startAuto({level:'basic',k:.5,f:{gpu:100,js:1}},'software');remember();if(memKey)mem=power.learned(mem,backend,100,false);}   // timing it would take minutes
    else{say.textContent='Fitting the picture to this computer';await wait();await wait();
      const t0=performance.now(),r=await measure().catch(e=>(console.error(e),null));
      if(r){startAuto({level:r.level,k:r.k,f:r.factors},'measured',Math.round(performance.now()-t0));remember();if(memKey)mem=power.learned(mem,backend,r.speed,power.rank(r.level)>=2);}
      else{fitKey='';startAuto({level:auto,k:1},'guessed');}}
    size();}
  write(memKey,{...mem,trying:null});}
// whether what draws is software, whatever the other backend has
function softwareNow(){const b=G.R.renderer.backend,i=b.device?.adapterInfo,gl=b.gl;
  return power.software(G.R.webgpu?[i?.vendor,i?.architecture,i?.description,i?.isFallbackAdapter&&'software'].join(' '):String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)));}
const idleFrame=()=>new Promise(res=>{const a=[];let last=0;const f=t=>{if(last)a.push(t-last);last=t;if(a.length<8)requestAnimationFrame(f);else res(a.sort((x,y)=>x-y)[2]);};requestAnimationFrame(f);setTimeout(res,600,1000/60);});
// kept when the graphics chip has finished what it was asked so far. A WebGL fence only hears of it when the chip is spoken to, so it is
// nudged now and then: often enough to be quick, not so often that it slows the frames being timed
function chipDone(){const b=G.R.renderer.backend;if(G.R.webgpu)return b.device.queue.onSubmittedWorkDone();
  const gl=b.gl,s=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
  return new Promise(res=>{const c=new MessageChannel(),t0=performance.now();let at=t0;
    c.port1.onmessage=()=>{const now=performance.now();if(gl.getSyncParameter(s,gl.SYNC_STATUS)===gl.UNSIGNALED&&now-t0<8000){if(now-at>2){at=now;gl.flush();}c.port2.postMessage(0);}else{gl.deleteSync(s);c.port1.close();res();}};c.port2.postMessage(0);});}
// one frame of the game, drawn and waited for, as the measurement sees it (tools/test/fit.mjs --ref too)
const oneFrame=()=>{const t=performance.now();G.idle(1/60);G.draw(1/60);return{js:performance.now()-t,done:chipDone()};};
// the real skiing view down the place's first run, with people: drawn and waited for, then everything put back
async function measure(){const pl=G.place,s=G.s,was={x:s.x[0],z:s.x[2],yaw:s.yaw,run:G.run,ri:G.ri,view:G.view,k:V?.k};
  G.start(Math.max(0,pl.runs.findIndex(r=>r.name===(pl.era?.first||pl.place.first))));const a=G.run.at(300),b=G.run.at(306),y=Math.atan2(b[0]-a[0],-(b[1]-a[1]));
  s.place(a[0],a[1],y);G.camYaw=y;G.view='eyes';G.R.look.fade=1;if(V)V.k=0;G.crowd?.set?.('busy');
  // the shaders for this view are built first (they would be at the first frame anyway), then the clock starts
  const build=()=>G.R.scenePass.compileAsync(G.R.renderer).catch(e=>console.warn(e));
  try{G.idle(1/60);await build();performance.mark('ski:fit-built');await oneFrame().done;performance.mark('ski:fit-first');return await power.measure({level:auto,screen:screenNow(),draw:oneFrame,apply:async(l,k)=>{const was=auto;auto=l;autoK=k;size();if(l!==was)await build();}});}
  finally{s.place(was.x,was.z,was.yaw);G.run=was.run;G.ri=was.ri;G.view=was.view;G.camYaw=was.yaw;if(V)V.k=was.k;crowdSent=null;crowd();}}
function startAuto(s,how,ms){auto=s.level;autoK=s.k;tuner=new power.Tuner({level:auto,k:autoK,screen:screenNow(),factors:s.f,refresh});G.fit={how,level:auto,k:autoK,ms,backend:G.R.webgpu?'webgpu':'webgl',chip};}
function fromMemory(){const s=read(fitKey);if(power.usable(s))startAuto(s,'saved');else{fitKey='';startAuto({level:guessNow(),k:1},'guessed');}}
function remember(){if(tuner&&fitKey)write(power.resultKey(chip,G.fit.backend,screenNow()),{level:tuner.level,k:tuner.k,f:tuner.base});}
// while skiing the tuner hears every frame; a level changes only in calm moments
function fitTick(real){const skiing=state==='play'||state==='ready';
  if(skiing&&real<2000){fpsN++;if((fpsMs+=real)>=2000){fps=1000*fpsN/fpsMs;fpsN=fpsMs=0;}}
  if(!tuner||S.q!=='auto'||state==='photo')return;
  still=skiing&&(state==='ready'||G.s.speed<.5)?still+real/1000:0;
  const act=tuner.frame(real,{skiing,calm:state==='menu'||state==='pause'||still>=2||!!G.chair});
  if(act){const was=auto;auto=act.level;autoK=act.k;if(auto!==was){fps=fpsN=fpsMs=0;size();}else G.R.fit(autoK);Object.assign(G.fit,{level:auto,k:autoK});remember();}}
// now and then a frame is waited for, to know how much there is to spare
function sample(started,real){if(!tuner||S.q!=='auto'||sampling||state!=='play'&&state!=='ready'||(sampleIn-=Math.min(real,100)/1000)>0)return;sampleIn=2;sampling=true;
  const sent=performance.now(),js=sent-started;chipDone().then(()=>{const ms=performance.now()-sent;if(ms<400)tuner.sample(js,Math.max(js,ms));}).finally(()=>sampling=false);}
// what the picture is doing, in a line under its setting
function showQ(){const e=$('#qNote');if(!e||!G)return;const lv=level(),name={basic:'Basic',light:'Light',medium:'Medium',high:'High'}[lv],
  n=fps||(tuner&&S.q==='auto'?Math.min(60,1000/power.frameMs(lv,autoK,screenNow(),tuner.base)):0);
  e.textContent=(S.q==='auto'?`Automatic chose ${name} for this computer.`:`${name}, as you chose.`)+(!n?'':n<10?' Only a few frames a second.':` About ${Math.round(n/5)*5} frames a second.`);}
addEventListener('resize',()=>G&&state!=='load'&&state!=='lost'&&size());
// the part of the window the menu leaves free for the mountain, and the places the names must keep out of
function mapArea(){if(!V)return;const W=innerWidth,H=innerHeight,R=q=>{const e=$(q);if(!e||e.hidden||!e.offsetParent)return null;const r=e.getBoundingClientRect();return r.width&&r.height?[r.left,r.top,r.right,r.bottom]:null;};
  let F=[0,0,W,H];if(W<=760){const g=R('#mapgap');F=g?[0,Math.max(0,g[1]),W,Math.max(80,g[3])]:[0,0,W,H*.46];}else{const p=R('#pick'),d=R('#day');F=[p?p[2]:0,0,W,d?d[1]:H];}
  V.size(W,H,F);busy=['#pick','#day','#gear','#maphint','#mapctl','#set','#toast','#trSky','#trFilm','#trPeople'].map(R).filter(Boolean);}
const us=()=>S.units==='us',fmt={v:x=>Math.round(x*(us()?2.23694:3.6)),vu:()=>us()?'mph':'km/h',h:x=>`${Math.round(us()?x*3.28084:x).toLocaleString('en-US')} ${us()?'ft':'m'}`,cm:x=>us()?`${Math.round(x*39.37)} in`:`${Math.round(x*100)} cm`,m:x=>us()?`${(x*3.28084).toFixed(0)} ft`:`${x.toFixed(1)} m`,dm:x=>us()?`${Math.round(x*3.28084)} ft`:`${Math.round(x)} m`,d:x=>us()?`${(x/1609.34).toFixed(1)} miles`:`${(x/1000).toFixed(1)} km`};
const clock=h=>{const m=Math.floor(h*60+.5)%1440,a=Math.floor(m/60),b=String(m%60).padStart(2,'0');return us()?`${a%12||12}:${b} ${a<12?'AM':'PM'}`:`${String(a).padStart(2,'0')}:${b}`;};
// ---------- menu
const btn=(v,t)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.dataset.v=v;b.append(t);return b;};
function radio(id,list,key,fn){const el=$(id);el.replaceChildren(...list.map(([v,n])=>{const b=btn(v,n);b.onclick=()=>{put(key,v);apply();fn&&fn(v);};return b;}));el.dataset.k=key;}
function mark(){showQ();$$('[data-k]').forEach(g=>{for(const b of g.children){const on=b.dataset.v===String(S[g.dataset.k]);b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;}});
  $('#skyNote').textContent=SKIES[S.sky].note+'.';$('#filmNote').textContent=FILMS.find(f=>f.id===S.film).note+'.';$('#modeNote').textContent=MODES.find(m=>m[0]===S.mode)[2];$('#helpNote').textContent=HELP[S.help][1];$('#skisNote').textContent=(SKIS[S.skis]||SKIS.shaped).note+'.';$('#hourText').textContent=clock(G.look.hour);$('#hour').value=G.look.hour;$('#auto').checked=S.auto;snowSay(S.snow);
  const e=(G.place.place.eras||[]).find(e=>e.id===S.era);$('#eras').hidden=!e;$('#eraNote').textContent=e?e.note+'.':'';
  const pp=PEOPLE.find(p=>p[0]===S.people)||PEOPLE[2];$('#vPeople').textContent=pp[1];$('#peopleNote').textContent=pp[2]+'.';$('#vSky').textContent=SKIES[S.sky].name;$('#vFilm').textContent=FILMS.find(f=>f.id===S.film)?.name||'';}
// the weather and the film open a tray of choices above the strip at the bottom; one at a time, and Esc or the map closes it
function tray(b,open){for(const o of $$('#day .open')){const on=o===b&&(open??o.getAttribute('aria-expanded')!=='true');o.setAttribute('aria-expanded',on);$('#'+o.getAttribute('aria-controls')).hidden=!on;}if(V)mapArea();}
const trayOpen=()=>$$('#day .open').some(o=>o.getAttribute('aria-expanded')==='true');
function snowSay(s){const base=.5+3.6*s,p=.06+.95*Math.pow(s,1.4);$('#snowText').textContent=s<.15?'Thin':s<.4?'Good':s<.75?'Deep':'Bottomless';$('#snowNote').textContent=`${fmt.cm(p)} fresh on ${fmt.m(base)} of old snow`;}
const LV={novice:'',easy:'',intermediate:'m',advanced:'h',expert:'x',freeride:'x'};
function firstRun(){const P=G.place,n=P.runs.map(r=>r.name);let i=n.indexOf(S.run);if(i<0)i=n.indexOf(P.era?.first||P.place.first);return Math.max(0,i);}
function runs(){const pl=G.place,L=pl.runs.map((r,i)=>({r,i})),fav=(pl.era?.favourites||pl.place.favourites||[]).map(n=>L.find(q=>q.r.name===n)).filter(Boolean),rest=L.filter(q=>!fav.includes(q)).sort((a,b)=>b.r.drop-a.r.drop),el=$('#list'),head=t=>{const h=document.createElement('h2');h.textContent=t;return h;};
  const row=({r,i})=>{const b=btn(i,''),d=document.createElement('i'),n=document.createElement('b'),s=document.createElement('span');d.className=LV[r.level]||'';d.title=pl.place.levels?.[r.level]||'';n.textContent=r.name;n.style.fontWeight='inherit';s.textContent=`${fmt.h(r.drop)} down`;b.append(d,n,s);b.setAttribute('aria-label',`${r.name}, ${pl.place.levels?.[r.level]||''}, ${s.textContent}`);b.onclick=()=>{S.spot=null;choose(i);};b.ondblclick=()=>play();b.onmouseenter=()=>{hov=i;if(M)M.draw(sel,hov,S.spot);if(V)V.setHov(i);};return b;};
  // the lifts of an era: a press puts you at the foot of one, and Ski flies you down onto its next chair
  const lift=l=>{const b=document.createElement('button'),d=document.createElement('i'),n=document.createElement('b'),s=document.createElement('span');b.type='button';b.setAttribute('role','radio');b.dataset.lift=l.id;d.className='lift';n.textContent=l.name;n.style.fontWeight='inherit';s.textContent=`${fmt.h(l.ground(l.L)-l.ground(0))} up`;b.append(d,n,s);b.setAttribute('aria-label',`${l.name}, a ${l.tow?'rope tow':'chairlift'}, ${s.textContent}`);b.onclick=()=>atLift(l);b.ondblclick=()=>play();return b;};
  const lifts=V?pl.lifts||[]:[];el.replaceChildren(head('Good ones to start with'),...fav.map(row),...(lifts.length?[head('Ride a lift up'),...lifts.map(lift)]:[]),head('Every run, biggest first'),...rest.map(row));el.onmouseleave=()=>{hov=-1;if(M)M.draw(sel,-1,S.spot);if(V)V.setHov(-1);};}
// a run from its top (i), or with i < 0 the spot in S.spot: on a run it brings that run along, at a lift's foot it faces the lift.
// On the 3D map the skier is only put there when Ski is pressed, since putting the skier down also lays the whole snow map (Game.put)
function choose(i,quiet){sel=i;const r=i>=0?G.place.runs[i]:null;if(r){put('run',r.name);S.spot=null;S.lift=null;}if(!V)place();
  const on=r?i:S.spotRun;if(S.auto)G.look.hour=on>=0?G.best(on).t:S.hour;S.hour=G.look.hour;
  for(const b of $$('#list button')){const on=b.dataset.lift?i<0&&S.lift?.id===b.dataset.lift:+b.dataset.v===i;b.setAttribute('aria-checked',on);b.tabIndex=on||(i<0&&!S.lift&&b===$('#list button'))?0:-1;if(on&&!quiet)b.scrollIntoView?.({block:'nearest'});}
  if(M)M.draw(sel,-1,S.spot);
  if(V){V.sel=on;const f=r?null:G.place.ground.free(S.spot[0],S.spot[1],1.8,1.6);V.pick=f&&{x:f[0],z:f[1]};V.v++;if(!quiet&&r)V.run(i);if(state==='pause'){$('#back').hidden=true;kept=null;V.you=null;}}
  $('#go').textContent=r?`Ski ${r.name}`:S.lift?`Ride ${S.lift.name} up`:'Ski from here';mark();posed();}
function place(){if(sel>=0)G.start(sel);else if(S.spotYaw!=null){G.run=null;G.ri=-1;G.put(S.spot[0],S.spot[1],S.spotYaw);}else if(V)dropIn(G,S.spot[0],S.spot[1],S.spotRun);else G.drop(...S.spot);if(V)G.R.look.fade=1;}
function posed(){G.view='orbit';G.orbit=[-G.s.yaw+.5,.09,5.4,1.15,.55,1.15];met={n:0,ms:0};}
// a spot on the 3D map: nudged off a tree right below it, and onto the run it lies on, if any
function pickSpot(a){const g=G.place.ground,n=nudge(g,a.x,a.z,V.feel()),r=nearRun(G.place.runs,n.x,n.z,24);S.spot=[n.x,n.z];S.spotRun=r?r.i:-1;S.spotYaw=null;S.lift=null;choose(-1);}
// at the foot of a lift, facing it, a few metres below where you get on
function atLift(l){const p=l.tow?{x:l.a[0]+l.u[0]*6,z:l.a[1]+l.u[1]*6}:l.spot(l.load);S.spot=[p.x-l.u[0]*6,p.z-l.u[1]*6];S.spotRun=-1;S.spotYaw=l.yaw;S.lift=l;choose(-1);V?.spot(S.spot[0],S.spot[1],650,l.yaw);}
function menu(){const pl=G.place.place;$('#name').textContent=pl.title;document.title='Ski '+pl.title;runs();
  radio('#mode',MODES,'mode');radio('#help',Object.entries(HELP).map(([k,h])=>[k,h[0]]),'help');radio('#skis',Object.entries(SKIS).map(([k,s])=>[k,s.name]),'skis');radio('#sky',Object.entries(SKIES).map(([k,s])=>[k,s.name]),'sky',v=>G.look.set(v,true));radio('#film',FILMS.map(f=>[f.id,f.name]),'film');radio('#people',PEOPLE.map(p=>[p[0],p[1]]),'people');
  // #14 puts a small live picture of each film look in its .pic
  for(const b of $$('#film button')){const p=document.createElement('span');p.className='pic';p.setAttribute('aria-hidden','true');b.prepend(p);}
  radio('#q',[['auto','Automatic'],['basic','Basic'],['light','Light'],['medium','Medium'],['high','High']],'q',()=>{if(OLD){auto='high';met={n:0,ms:0};}else{fps=fpsN=fpsMs=0;if(S.q==='auto'&&!tuner)fromMemory();}size();});radio('#units',[['us','mph and feet'],['metric','km/h and metres']],'units',()=>{runs();choose(sel,true);});radio('#hand',[['keys','Keys'],['mouse','Mouse']],'hand');
  const eras=pl.eras||[];if(eras.length){radio('#era',eras.map(e=>[e.id,e.name]),'era',v=>setEra(v));$('#era').hidden=eras.length<2;}$('#night').onclick=()=>night();
  for(const b of $$('#day .open'))b.onclick=()=>tray(b);
  const h=$('#hour');h.oninput=()=>{G.look.hour=S.hour=+h.value;put('hour',S.hour);put('auto',false);mark();};$('#auto').onchange=e=>{put('auto',e.target.checked);const on=sel>=0?sel:S.spotRun;if(S.auto&&on>=0)G.look.hour=S.hour=G.best(on).t;mark();};
  const sn=$('#snow');sn.value=S.snow;sn.oninput=()=>snowSay(+sn.value);sn.onchange=()=>{put('snow',+sn.value);G.depth(S.snow);if(V)V.v++;mark();};
  const bind=(id,k)=>{const e=$(id);if(e.type==='checkbox'){e.checked=!!S[k];e.onchange=()=>{put(k,e.checked);apply();};}else{e.value=S[k];e.oninput=()=>{put(k,+e.value);apply();};}};bind('#calm','calm');bind('#vol','vol');bind('#numbers','numbers');bind('#fast','fast');bind('#buzz','buzz');
  $('#credit').replaceChildren(...pl.credit.map(t=>{const p=document.createElement('p');p.textContent=t;return p;}));
  $$('[role=radiogroup]').forEach(g=>g.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!d)return;e.preventDefault();e.stopPropagation();const c=[...g.querySelectorAll('button')],i=(c.indexOf(document.activeElement)+d+c.length)%c.length;c[i].focus();c[i].click();}));
  if(M){const mp=$('#map'),pt=e=>{const b=mp.getBoundingClientRect(),k=Math.max(b.width/mp.width,b.height/mp.height)||1;return[(e.clientX-b.left-(b.width-mp.width*k)/2)/k,(e.clientY-b.top-(b.height-mp.height*k)/2)/k];};
    mp.onmousemove=e=>{const p=pt(e),k=M.near(...p);if(k!==hov){hov=k;M.draw(sel,hov,S.spot);}const[x,z]=M.at(...p);$('#mapsay').textContent=k>=0?G.place.runs[k].name:G.place.area?.out(x,z)>-INSIDE?'Outside the ski area. Click to start at the nearest place inside':'Click to start here';};mp.onmouseleave=()=>{hov=-1;$('#mapsay').textContent='';M.draw(sel,-1,S.spot);};
    mp.onclick=e=>{const[u,v]=pt(e),k=M.near(u,v);if(k>=0){S.spot=null;choose(k);}else{const[x,z]=M.at(u,v),st=stand(G.place.ground,x,z,160,G.place.area);S.spot=st.stuck?[x,z]:[st.x,st.z];S.spotRun=-1;S.spotYaw=null;choose(-1);}};}
  if(V){mapHands();for(const b of $$('#mapctl button'))b.onclick=()=>mapButton(b.dataset.m);hint('mouse');$('#menu').addEventListener('scroll',()=>mapArea(),{passive:true});
    // the map is the first stop for Tab, and says how to use it
    canvas.tabIndex=0;canvas.setAttribute('aria-label','The mountain from the air. Arrow keys move a ring over the hill, Q and E turn it, plus and minus come closer or go back, Enter starts there.');}
  $('#pbtn').replaceChildren(V?'Map':'Menu',Object.assign(document.createElement('kbd'),{textContent:'Esc'}));$('#go').onclick=()=>play();$('#back').onclick=()=>resume();$('#gear').onclick=()=>{const o=$('#set').hidden;$('#set').hidden=!o;$('#gear').setAttribute('aria-expanded',o);$('#gear').textContent=o?'Close settings':'Keys and settings';mapArea();};$('#pbtn').onclick=()=>pause();}
function apply(){G.help(S.help);G.skis(S.skis);G.film(S.film);G.mode=S.mode;G.calm=S.calm;sound.vol=S.vol;document.body.classList.toggle('nonum',!S.numbers);mark();crowd();}
// People show in an era with a resort, once js/crowd.js is there, and only in the new picture, which draws them. The game hears only when the choice really changes
let crowdSent=null,crowdTo=null;function crowd(){const on=!!V&&!!G.place.era&&!!G.crowd,v=on?S.people:'none';if($('#peopleCell').hidden===on){$('#peopleCell').hidden=!on;$('#day').classList.toggle('five',on);if(!on&&!$('#trPeople').hidden)tray(null);mapArea();}
  if(v!==crowdSent||G.crowd!==crowdTo){crowdSent=v;crowdTo=G.crowd;G.crowd?.set?.(v);}}
// ---------- eras and ready-made starts
let switching=false;
async function setEra(id){if(switching)return;switching=true;const P=G.place,name=sel>=0?P.runs[sel]?.name:null,e=(P.place.eras||[]).find(e=>e.id===id);toast(e?`Building it as it stood ${e.name.toLowerCase()}`:'Taking away everything built');await wait();await wait();
  try{await switchEra(G,id||null,get);}catch(x){console.error(x);}
  const n=P.runs.map(r=>r.name);let i=name?n.indexOf(name):-1;if(i<0)i=Math.max(0,n.indexOf(P.era?.first||P.place.first));S.spot=null;S.spotRun=-1;S.lift=null;kept=null;$('#back').hidden=true;
  if(M)M=new RunMap($('#map'),P);runs();if(V){V.reset();V.you=null;}choose(i,true);if(V)V.home();toast('');switching=false;starts();crowd();}
// night skiing: the first era with lights on its runs, on the first lit run, an hour or so after the sun has gone
function nightStart(){const P=G.place;for(const e of P.place.eras||[]){const E=P.loaded?.[e.id];if(E?.lights?.length)return{era:e.id,name:e.name,run:E.lights[0].run};}return null;}
function nightHour(){const p=G.place.place;for(let h=15;h<23.9;h+=.25)if(sunAt(p,h).e<-9)return h;return 20;}
function starts(){const n=G&&nightStart();$('#starts').hidden=!n;if(n)$('#nightNote').textContent=`After dark on ${n.run}, under the lights`+((S.era||'')===n.era?'':`. Switches to ${n.name.toLowerCase()}`);}
async function night(){const n=nightStart();if(!n||switching)return;if((S.era||'')!==n.era){put('era',n.era);mark();await setEra(n.era);}
  put('auto',false);put('sky','blue');G.look.set('blue',true);G.look.hour=S.hour=nightHour();put('hour',S.hour);const i=G.place.runs.findIndex(r=>r.name===n.run||r.was===n.run);S.spot=null;choose(i>=0?i:sel);if(i>=0)$('#go').textContent=`Ski ${n.run} at night`;}
let toastT=0;function toast(t){const e=$('#toast');e.textContent=t;e.hidden=!t;toastT=t?12:0;if(V)mapArea();}
let ttl=0;function title(a,b,s=4.2){$('#tName').textContent=a;$('#tNote').textContent=b;$('#title').classList.add('on');ttl=s;}
let tipT=0;function tip(t,s=4){const e=$('#tip');e.textContent=t;e.classList.add('on');tipT=s;}
let kept=null;
function show(){document.body.classList.remove('menu');$('#back').hidden=true;kept=null;begin();}
// Ski. Putting the skier down lays the whole snow map for this moment (Game.put calls G.snow.settle), so it happens once, here
function play(){if(V){if(state==='fly'||switching)return;place();G.view='eyes';G.idle(0,true);apply();fly(false);return;}
  if(sel>=0)G.start(sel);else G.drop(...S.spot);G.view='eyes';apply();show();go();}
// at the start the skier stands still, with the keys in plain words, until the first key, click, touch or button.
// Take me down and a lift set off at once
const skiing=()=>state==='play'||state==='ready',coarse=()=>matchMedia('(pointer:coarse)').matches,keysT=()=>S.hand==='mouse'?'Move the mouse to turn    ↓ slow down    ↑ push or tuck':'← → turn    ↓ slow down    ↑ push or tuck';
let readyPad=null;function go(){state=S.mode==='ride'||G.chair?'play':'ready';readyPad=null;started();}
function setOff(){if(state!=='ready')return;state='play';tip(keysT(),4);}
function started(){const r=G.place.runs[sel],on=G.place.runs[S.spotRun],L=sel<0&&G.chair?S.lift:null;if(L){title(L.name,L.tow?'Hold on to the rope. E skips to the top':'The next chair picks you up. E skips to the top');return;}title(r?r.name:on?on.name:G.place.place.title,r?`${fmt.h(r.drop)} down`:`Elevation ${fmt.h(G.s.x[1])}`);
  if(S.mode==='ride')tip(`Move the mouse to look around. Esc for the ${V?'map':'menu'}.`,8);else if(state==='ready')tip(`${keysT()}\n${coarse()?'Touch the snow to set off':'Press ↑ to set off'}    Esc for the ${V?'map':'menu'}`,1e9);else tip(keysT(),8);}
// the flight down from the map into the eyes; the skiing starts the moment it arrives
function fly(back){tray(null);document.body.classList.add('flying');$('#back').hidden=true;V.you=null;V.resuming=back;V.down();state='fly';flyPad=null;const k=$('#skip');k.textContent=coarse()?'Flying down to your start \u00b7 tap to land now':'Flying down to your start \u00b7 any key to land now';k.hidden=false;begin();}
// any key, click, tap or button hurries the flight to its end, without a cut
let flyPad=null;const skip=()=>{if(state==='fly'&&V?.fl)V.fl.fast=true;};
function landed(){document.body.classList.remove('flying','menu');kept=null;V.k=0;V.pick=null;V.v++;V.layout();$('#skip').hidden=true;if(V.resuming){V.resuming=false;state='play';return;}if(S.lift&&sel<0)liftKey(G);go();}
function resume(){if(!kept)return play();if(V){if(state==='fly')return;G.view=kept;G.idle(0,true);apply();fly(true);return;}state='play';G.view=kept;apply();show();}
// everything about the run stays as it was, so you can carry on. On the 3D map the eye rises out of the head to look down on where you are
function pause(end){if(!skiing()&&state!=='photo')return;state='pause';showQ();kept=G.view==='orbit'?'eyes':G.view;keys={};mk={};padPrev=null;document.body.classList.add('menu');document.body.classList.remove('shooting');try{document.exitPointerLock();}catch{}$('#back').hidden=!!end;$('#stat').textContent=stats();const pk=G.place.runs[sel];$('#go').textContent=pk?`Ski ${pk.name} again`:'Ski from here again';(end?$('#go'):$('#back')).focus();$('#hour').value=G.look.hour;mark();
  if(V){mapArea();const[x,z]=G.at||[G.s.x[0],G.s.x[2]];V.you=[x,z];V.pick=null;V.sel=sel>=0?sel:S.spotRun;V.k=0;V.up({...G.cam,fov:G.R.look.fov},{x,z,yaw:G.camYaw??G.s.yaw,pitch:.8,dist:700});}}
// what the run so far adds up to, once there is anything to tell
const stats=()=>{const s=G.s,m=Math.floor(G.runT/60);if(G.top-G.low<3)return'';return `Down ${fmt.h(G.top-G.low)} in ${m<1?'under a minute':m===1?'1 minute':m+' minutes'}. Fastest ${fmt.v(s.top)} ${fmt.vu()}.`;};
function begin(){if(!sound.on){try{sound.start();}catch{}}else sound.C.resume();canvas.focus();if(matchMedia('(pointer:fine)').matches)try{const p=canvas.requestPointerLock();p?.catch?.(()=>{});}catch{}}
// ---------- the 3D map's hands: the mouse and fingers on the mountain, the buttons beside it, keys and the pad
const mapOn=()=>V&&(state==='menu'||state==='pause')&&!V.fl;
function hint(src){if(!V||hint.src===src)return;hint.src=src;const t=src==='touch';$('#maphint .big').textContent=`${t?'Tap':'Click'} anywhere on the mountain to start there`;
  $('#maphint .small').textContent={mouse:'Drag to turn it \u00b7 Scroll to come closer \u00b7 Right-drag to slide',touch:'Drag to turn it \u00b7 Pinch to come closer \u00b7 Two fingers to slide',keys:'Arrows move \u00b7 Q E turn \u00b7 + \u2212 closer, farther \u00b7 Enter starts here',pad:'Left stick moves \u00b7 Right stick turns \u00b7 Triggers closer, farther \u00b7 A starts here'}[src];
  if(src==='keys'||src==='pad')$('#maphint .big').textContent='Move the ring to where you want to start';mapArea();}
function mapHands(){const P0=new Map();let two=null;
  canvas.addEventListener('focus',()=>{if(mapOn()&&canvas.matches(':focus-visible')){hint('keys');V.point(V.focus[0]*V.W,V.focus[1]*V.H,'keys');}});
  canvas.addEventListener('pointerdown',e=>{if(state==='fly'){skip();return;}if(!mapOn())return;if(trayOpen())tray(null);canvas.focus();try{canvas.setPointerCapture(e.pointerId);}catch{}P0.set(e.pointerId,{x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:performance.now(),b:e.button,type:e.pointerType,slide:e.button===2||e.button===1||e.shiftKey});hint(e.pointerType==='touch'?'touch':'mouse');
    if(P0.size===2){const[a,b]=[...P0.values()];two={d:Math.hypot(a.x-b.x,a.y-b.y),ang:Math.atan2(b.y-a.y,b.x-a.x)};V.grab((a.x+b.x)/2,(a.y+b.y)/2);V.drag=true;V.away();}else if(P0.get(e.pointerId).slide)V.grab(e.clientX,e.clientY);e.preventDefault();});
  canvas.addEventListener('pointermove',e=>{if(!mapOn())return;const p=P0.get(e.pointerId);if(!p){if(e.pointerType==='mouse'){V.point(e.clientX,e.clientY,'mouse');hint('mouse');}return;}
    const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(!p.moved&&Math.hypot(p.x-p.x0,p.y-p.y0)>7)p.moved=true;if(!p.moved)return;if(!V.drag){V.drag=true;V.away();}
    if(P0.size>=2&&two){const[a,b]=[...P0.values()],d=Math.hypot(a.x-b.x,a.y-b.y),ang=Math.atan2(b.y-a.y,b.x-a.x),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;V.zoom(two.d/Math.max(d,1),mx,my);V.goal.yaw+=Math.atan2(Math.sin(ang-two.ang),Math.cos(ang-two.ang));V.slideTo(mx,my);two={d,ang};return;}
    if(p.slide)V.slideTo(e.clientX,e.clientY);else V.turn(dx,dy);});
  const up=e=>{const p=P0.get(e.pointerId);if(!p)return;P0.delete(e.pointerId);if(P0.size<2)two=null;if(P0.size===1){const q=[...P0.values()][0];q.x0=q.x;q.y0=q.y;q.moved=true;}if(!P0.size)V.drag=false;
    if(e.type==='pointerup'&&!p.moved&&p.b===0&&!P0.size&&performance.now()-p.t<700&&mapOn()){V.point(e.clientX,e.clientY,p.type==='touch'?'touch':'mouse');V.update(0);const a=V.aim;if(a)pickSpot(a);}};
  canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('pointerleave',e=>{if(mapOn()&&e.pointerType==='mouse'&&!P0.size)V.away();});
  canvas.addEventListener('dblclick',e=>{if(mapOn()&&S.spot&&sel<0)play();});
  canvas.addEventListener('contextmenu',e=>{if(V&&state!=='play')e.preventDefault();});
  canvas.addEventListener('wheel',e=>{if(!mapOn())return;V.zoom(Math.exp(cl(e.deltaY*(e.deltaMode?40:1),-300,300)*.0013),e.clientX,e.clientY);e.preventDefault();},{passive:false});}
function mapButton(m){if(!mapOn())return;if(m==='in')V.zoom(.6);else if(m==='out')V.zoom(1.65);else if(m==='left'){V.goal.yaw+=.55;V.tw=null;}else if(m==='right'){V.goal.yaw-=.55;V.tw=null;}else if(m==='home')V.home();}
// Enter, or A on the pad: start where the ring is. The first press chooses the spot, the second skis from it
function enterMap(src){if(!mapOn())return;if(!V.ptr.on||src!==V.ptr.src&&src!=='mouse')V.point(V.focus[0]*V.W,V.focus[1]*V.H,src);V.update(0);const a=V.aim;if(!a)return;
  if(S.spot&&sel<0&&Math.hypot(S.spot[0]-a.x,S.spot[1]-a.z)<3.5)play();else pickSpot(a);}
// the run before or after the chosen one, in the list's order, and fly there
function stepRun(d){const L=$$('#list button[data-v]').map(b=>+b.dataset.v);if(!L.length)return;const k=L.indexOf(sel),i=L[(k<0?0:k+d+L.length)%L.length];S.spot=null;choose(i);}
let mk={},padPrev=null;const MAPKEYS=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE','PageUp','PageDown','Equal','Minus','NumpadAdd','NumpadSubtract']);
function mapKey(e,down){if(!mapOn())return false;const t=e.target;if(t&&t!==document.body&&t!==canvas&&t!==document.documentElement)return false;
  if(MAPKEYS.has(e.code)){mk[e.code]=down;if(down){hint('keys');V.point(V.focus[0]*V.W,V.focus[1]*V.H,'keys');}e.preventDefault();return true;}if(!down)return false;
  if(e.code==='Enter'||e.code==='NumpadEnter'||e.code==='Space'){enterMap(V.ptr.on?V.ptr.src:'keys');e.preventDefault();return true;}if(e.code==='Home'||e.code==='KeyH'){V.home();return true;}return false;}
function mapSteer(dt){const k=c=>mk[c]?1:0,i={mx:k('ArrowRight')+k('KeyD')-k('ArrowLeft')-k('KeyA'),mz:k('ArrowUp')+k('KeyW')-k('ArrowDown')-k('KeyS'),turn:k('KeyE')-k('KeyQ'),tilt:k('PageDown')-k('PageUp'),zoom:k('Minus')+k('NumpadSubtract')-k('Equal')-k('NumpadAdd')};if(i.mx||i.mz||i.turn||i.tilt||i.zoom)V.steer(dt,i);
  const p=[...(navigator.getGamepads?.()||[])].find(x=>x&&x.connected&&x.axes.length>1);if(!p)return;const dz=x=>Math.abs(x)<.16?0:(x-Math.sign(x)*.16)/.84,b=n=>p.buttons[n]?.value||0,now=p.buttons.map(x=>x.value),hit=n=>padPrev&&b(n)>.5&&!(padPrev[n]>.5);
  const j={mx:dz(p.axes[0]),mz:-dz(p.axes[1]),turn:dz(p.axes[2]||0)+b(15)-b(14),tilt:dz(p.axes[3]||0),zoom:b(6)-b(7)};if(j.mx||j.mz||j.turn||j.tilt||j.zoom){hint('pad');V.steer(dt,j);V.ptr.src='pad';}
  if(hit(0)){hint('pad');enterMap('pad');}else if(hit(9)){if(state==='pause'&&kept&&!$('#back').hidden)resume();else play();}else if(hit(1)&&state==='pause'&&kept&&!$('#back').hidden)resume();else if(hit(4)||hit(12))stepRun(-1);else if(hit(5)||hit(13))stepRun(1);padPrev=now;}
// ---------- hands
const MAP={ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r',ArrowUp:'u',KeyW:'u',ArrowDown:'d',KeyS:'d',Space:'j'};
const nextFilm=k=>{const i=FILMS.findIndex(f=>f.id===S.film),f=FILMS[(i+k+FILMS.length)%FILMS.length];put('film',f.id);apply();tip(`${f.name}. ${f.note}.`,3);},shift=d=>{G.look.hour=(G.look.hour+d+24)%24;S.hour=G.look.hour;put('hour',S.hour);put('auto',false);mark();tip(clock(S.hour),1.5);};
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;if(state==='photo'){photoKey(e);return;}if(state==='fly'){if(!e.repeat)skip();e.preventDefault();return;}
  if(!skiing()){if(e.code==='Escape'&&trayOpen()){const o=$$('#day .open').find(o=>o.getAttribute('aria-expanded')==='true');tray(null);o?.focus();return;}if(mapKey(e,true))return;if(e.code==='Escape'&&state==='pause'&&kept&&!$('#back').hidden)resume();return;}
  if(MAP[e.code]){setOff();keys[MAP[e.code]]=1;e.preventDefault();return;}if(e.repeat)return;
  switch(e.code){case'Escape':case'KeyP':case'KeyM':pause();break;case'KeyF':nextFilm(e.shiftKey?-1:1);break;case'KeyT':{const k=Object.keys(SKIES),n=k[(k.indexOf(S.sky)+1)%k.length];put('sky',n);G.look.set(n);mark();tip(`${SKIES[n].name}. ${SKIES[n].note}.`,3);break;}
    case'KeyG':put('mode',S.mode==='line'?'free':'line');apply();tip(S.mode==='line'?'Showing the way':'Free ski');break;case'KeyV':G.view=G.view==='eyes'?'follow':'eyes';G.vSm=null;break;case'KeyR':G.again();tip('Back at the top');break;case'KeyH':put('numbers',!S.numbers);$('#numbers').checked=S.numbers;apply();break;case'KeyC':enterPhoto();break;case'KeyE':lift();break;
    case'BracketLeft':shift(-.5);break;case'BracketRight':shift(.5);break;}});
addEventListener('keyup',e=>{if(MAP[e.code])keys[MAP[e.code]]=0;if(mk[e.code])mk[e.code]=false;});addEventListener('blur',()=>{keys={};mk={};if(skiing())pause();});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&skiing()&&look.had)pause();look.had=!!document.pointerLockElement;});
const gaze=(x,y)=>{G.gaze[0]=cl(G.gaze[0]+x,-2.7,2.7);G.gaze[1]=cl(G.gaze[1]-y,-1.0,1.1);look.t=0;};
document.addEventListener('mousemove',e=>{if(skiing()&&(document.pointerLockElement||e.buttons)){if(state==='play'&&S.hand==='mouse'&&S.mode!=='ride'&&!G.chair)look.x=cl(look.x+e.movementX*.0045,-1,1);else gaze(e.movementX*.0021,e.movementY*.0021);}else if(state==='photo'&&e.buttons){G.orbit[0]-=e.movementX*.0042;G.orbit[1]=cl(G.orbit[1]+e.movementY*.0034,-.3,1.45);}});
canvas.addEventListener('wheel',e=>{if(state==='photo'){G.orbit[2]=cl(G.orbit[2]*Math.exp(e.deltaY*.001),1.6,60);e.preventDefault();}},{passive:false});
canvas.addEventListener('click',()=>{setOff();if(skiing()&&!document.pointerLockElement&&matchMedia('(pointer:fine)').matches)begin();});
// fingers: slide left and right to turn, two fingers to slow down
const touch={};canvas.addEventListener('touchstart',e=>{setOff();for(const t of e.changedTouches)touch[t.identifier]={x:t.clientX,s:0};touch.n=e.touches.length;e.preventDefault();},{passive:false});
canvas.addEventListener('touchmove',e=>{for(const t of e.changedTouches){const q=touch[t.identifier];if(q)q.s=cl((t.clientX-q.x)/(innerWidth*.16),-1,1);}e.preventDefault();},{passive:false});for(const n of['touchend','touchcancel'])canvas.addEventListener(n,e=>{for(const t of e.changedTouches)delete touch[t.identifier];touch.n=e.touches.length;});
let pv='eyes',shot=false;
function enterPhoto(){if(G.doll)return;state='photo';pv=G.view;G.view='orbit';G.orbit=[-G.s.yaw+2.5,.12,4.6,1.0,0,0];document.body.classList.add('shooting');try{look.had=false;document.exitPointerLock();}catch{}tip('Drag to move round, wheel to go nearer, F film, [ ] time, S save a picture, C to ski on',9);}
function photoKey(e){const c=e.code;if(c==='KeyC'||c==='Escape'){document.body.classList.remove('shooting');state='play';G.view=pv;begin();e.preventDefault();}else if(c==='KeyF')nextFilm(1);else if(c==='BracketLeft')shift(-.25);else if(c==='BracketRight')shift(.25);else if(c==='KeyS')shot=true;}
function input(dt){const i={steer:0,brake:0,tuck:0,jump:0,push:0},v=G.s.speed;let st=(keys.r?1:0)-(keys.l?1:0),br=keys.d?1:0,up=keys.u?1:0,ho=keys.j?1:0;
  if(S.hand==='mouse'&&!st){st=Math.sign(look.x)*Math.pow(Math.abs(look.x),1.3);look.x*=Math.exp(-dt*1.1);}
  const p=[...(navigator.getGamepads?.()||[])].find(x=>x&&x.connected&&x.axes.length>1);if(p){const dz=x=>Math.abs(x)<.14?0:(x-Math.sign(x)*.14)/.86,b=n=>p.buttons[n]?.value||0;if(p.buttons.some(q=>q.value>.5)||p.axes.some(x=>Math.abs(x)>.3))hintIdle=0;const a=dz(p.axes[0]);if(a)st=Math.sign(a)*Math.pow(Math.abs(a),1.35);br=Math.max(br,b(6),b(1));up=Math.max(up,b(7),b(12));ho=ho||b(0)>.5?1:0;const lx=dz(p.axes[2]||0),ly=dz(p.axes[3]||0);if(lx||ly)gaze(lx*dt*2.4,ly*dt*1.8);if(b(9)>.5&&!pad)pause();pad=b(9)>.5;if(b(3)>.5&&!padY)lift();padY=b(3)>.5;rumble(p,dt);}
  if(touch.n){const a=Object.values(touch).filter(t=>t&&t.s!==undefined);if(a.length)st=a.reduce((m,t)=>Math.abs(t.s)>Math.abs(m)?t.s:m,0);if(touch.n>1)br=1;else if(v<3&&!st)up=1;}
  i.steer=st;i.brake=br;i.push=up&&v<4.2?1:0;i.tuck=up&&v>=4.2?up:0;i.jump=ho;return i;}
  // the snow in the hands: a controller's two motors follow what the skis feel, and a fall jolts them
  let rt=0,jolt=0,hum=false;function rumble(p,dt){jolt=Math.max(0,jolt-dt*3);const a=p.vibrationActuator;if(!a||!S.buzz||(rt-=dt)>0)return;rt=.1;const b=G.doll?[0,0]:G.s.buzz,s=Math.min(1,Math.max(b[0],jolt)),w=Math.min(1,b[1]);
    if(s+w<.02&&!hum)return;hum=s+w>=.02;try{a.playEffect('dual-rumble',{startDelay:0,duration:130,strongMagnitude:s,weakMagnitude:w})?.catch?.(()=>{});}catch{}}
// ---------- every frame
function tick(now){if(state==='lost')return;requestAnimationFrame(tick);const started=performance.now(),real=now-last,dt=Math.min(.05,real/1000||.016);last=now;if(document.hidden)return;
  // Automatic fits the picture while you ski (js/power.js). The old picture picks its level while the menu is up and never changes it while you ski
  if(!OLD)fitTick(real);
  else if(S.q==='auto'&&state!=='photo'&&real<400&&real>0){met.ms+=real;if(++met.n===70){const a=met.ms/met.n;met.slow=a>26;if(state==='menu'&&met.slow&&auto!=='light'){auto=auto==='high'?'medium':'light';size();}met.n=0;met.ms=0;}}
  if(S.fast&&state==='play'){G.look.hour=(G.look.hour+dt/60)%24;S.hour=G.look.hour;}
  const onMap=V&&(state==='menu'||state==='pause'||state==='fly');
  if(state==='menu'){if(V){mapSteer(dt);V.update(dt);}else G.orbit[0]=-G.s.yaw+.5+Math.sin(now*.00012)*.22;G.idle(dt);}
  else if(state==='fly'){G.idle(dt,true);const p=[...(navigator.getGamepads?.()||[])].find(x=>x&&x.connected),now=p?p.buttons.map(b=>b.pressed):[];if(flyPad&&now.some((x,i)=>x&&!flyPad[i]))skip();flyPad=now;}
  else if(state==='play'){look.t+=dt;if(look.t>1.6&&G.s.speed>3&&S.mode!=='ride'){const k=Math.exp(-dt*1.6);G.gaze[0]*=k;G.gaze[1]*=k;}G.step(dt,input(dt));events();}
  else if(state==='ready'){G.idle(dt);const p=[...(navigator.getGamepads?.()||[])].find(x=>x&&x.connected),now=p?p.buttons.map(b=>b.pressed).concat(p.axes.map(x=>Math.abs(x)>.35)):[];if(readyPad&&now.some((x,i)=>x&&!readyPad[i]))setOff();readyPad=now;}
  else if(state==='photo'||state==='pause'){if(V&&state==='pause'){mapSteer(dt);if(!V.fl)V.update(dt);}G.idle(state==='photo'?0:dt,true);}
  if(state!=='lost'){if(onMap)drawMap(dt);else{G.draw(dt);sample(started,real);}if(!drawn){drawn=true;performance.mark('ski:first-frame');}}if(shot){shot=false;save();}sound.frame(dt,G,state!=='play');hud(dt);liftHintFrame(dt);}
// the picture through the map's eye, or through the eye of a flight between the map and the skier
function drawMap(dt){let cam=V.cam,fov=V.fov;if(V.fl){const c=V.flight(dt,{...G.cam,fov:G.R.look.fov});cam=c;fov=c.fov;if(state==='fly')G.body.full=(V.fl?.near??0)>.9;if(c.done&&state==='fly')landed();}
  const keep=G.cam;G.cam=cam;G.R.look.fov=fov;G.draw(dt);G.cam=keep;V.layout();}
// ---------- lifts: near a loading spot a hint offers the ride. E, pad Y or a tap on the hint gets you on, and on the chair skips to the top.
// On the chair the hint fades after a few seconds, out of the way of the view, and comes back with any key, mouse, touch or pad
let padY=false,hintT=0,hintS=null,hintIdle=0;function lift(){if(skiing()){setOff();liftKey(G);if(G.chair)tipOff();}hintT=0;hintIdle=0;}
const tipOff=()=>{tipT=0;$('#tip').classList.remove('on');},wake=()=>{hintIdle=0;};for(const t of['keydown','mousemove','pointerdown'])addEventListener(t,wake,true);
function liftHintFrame(dt){hintIdle+=dt;document.body.classList.toggle('riding',!!G?.chair);$('#lift').classList.toggle('quiet',!!G?.chair&&hintIdle>4);if((hintT-=dt)>0)return;hintT=.15;
  // the lift's button stands above the box with the keys, however many lines that has
  const tp=$('#tip');$('#lift').style.setProperty('--tipH',Math.max(46,tp.classList.contains('on')?tp.offsetHeight:0)+'px');
  const h=skiing()&&G?liftHint(G):null;if(h===hintS)return;hintS=h;hintIdle=0;const e=$('#lift');e.hidden=!h;if(h){const k=document.createElement('kbd');k.textContent='E';e.replaceChildren(k,h);}}
$('#lift').onclick=()=>{lift();canvas.focus();};
function events(){for(const e of G.events){if(e.t==='land'){if(e.hit>1.4)sound.hit(e.hit,G.s.loose??G.place.ground.powder);if(e.air>1.1)tip(`${e.air.toFixed(1)} seconds in the air`,2.5);}else if(e.t==='fall'){sound.hit(9,.4);jolt=1;}else if(e.t==='thump'){sound.hit(e.hit*.7,.8);jolt=Math.max(jolt,Math.min(1,e.hit*.12));}else if(e.t==='bump'||e.t==='shed'){sound.hit(2+(e.q||0),.9);if(e.t==='bump')jolt=Math.max(jolt,.5);}else if(e.t==='area')tip('The edge of the ski area. The runs are behind you',4);else if(e.t==='back')tip('Back inside the ski area',2.5);
    else if(e.t==='seat')tipOff();
    else if(e.t==='done'){if(S.mode==='ride')G.events.length=0,pause(true);else tip(`The bottom. ${stats()}`.trim()+`\nR to go again, Esc for the ${V?'map':'menu'}.`,8);if(state!=='play')break;}}G.events.length=0;}
let ht=0;function hud(dt){if(tipT>0&&(tipT-=dt)<=0)$('#tip').classList.remove('on');if(ttl>0&&(ttl-=dt)<=0)$('#title').classList.remove('on');if(toastT>0&&(toastT-=dt)<=0)toast('');if((ht+=dt)<.1||!skiing())return;ht=0;$('#spd').textContent=fmt.v(G.doll?G.doll.speed:G.s.speed);$('#spu').textContent=fmt.vu();$('#alt').textContent=fmt.h(G.s.x[1]);}
async function save(){try{const b=await new Promise(r=>canvas.toBlob(r,'image/png'));const u=URL.createObjectURL(b),im=$('#shot');im.src=u;im.hidden=false;tip('Right-click the picture to save it. C to ski on.',6);setTimeout(()=>{im.hidden=true;},9000);}catch{tip('The picture couldn\u2019t be made');}}
