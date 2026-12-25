// How powerful this computer is, and what picture fits it. Plain logic with no page and no graphics, so node can test it
// (tools/test/power.mjs). js/main.js draws and waits for the frames; docs/draw.md says how the picture is fitted
export const LEVELS=['basic','light','medium','high'],VERSION=2;   // raise VERSION when the levels change, so saved results are measured again
export const RATIO={basic:1,light:1.5,medium:1.5,high:1.5};   // canvas pixels to a window pixel, at most
// the scene's resolution on top of the level's own (stage.fit) goes this low when choosing a level; while skiing, down to half
export const LEAST={basic:.5,light:.75,medium:.75,high:.75};
// Light and Medium may go lower where a window pixel is more than one screen pixel: .75 of the window's own pixels is still sharp enough
export const least=(level,screen)=>level==='light'||level==='medium'?Math.max(.5,LEAST[level]/Math.min(Math.max(1,screen.dpr||1),RATIO[level])):LEAST[level];
export const BUDGET=13;   // ms: a frame this long or less holds 60 a second with room to spare
// Reference: ms a frame on Peter's laptop (Snapdragon X, WebGL 2), skiing down Skyline with people, at Dec 25's levels. The chip takes fix, plus
// mpx for each million canvas pixels, of which post (glow and film, drawn at full size) stays when the scene's resolution drops. js is the game's own work.
// Fill in again after the levels change: node tools/test/fit.mjs --ref
export const REF={post:.2,
  basic:{fix:1.9,mpx:.4,js:.9},
  light:{fix:3.2,mpx:.9,js:1.4},
  medium:{fix:4.9,mpx:2.7,js:1.7},
  high:{fix:9.7,mpx:5.8,js:2.2}};

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mid=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:0;};
export const rank=level=>LEVELS.indexOf(level);
export function canvasOf(level,screen){const r=Math.min(screen.dpr||1,RATIO[level]);return[Math.round(screen.w*r),Math.round(screen.h*r)];}
export function gpuMs(level,k,screen){const R=REF[level],[w,h]=canvasOf(level,screen),m=w*h/1e6;return R.fix+m*(REF.post+(R.mpx-REF.post)*k*k);}
// what a frame takes on a machine with these factors: the game's code and the chip work side by side, so the longer of the two
export const frameMs=(level,k,screen,f)=>Math.max(f.js*REF[level].js,f.gpu*gpuMs(level,k,screen));
// a machine's factors against the reference, from a frame that took ms, js of it the game's own
export function factors(level,k,screen,ms,js){return{gpu:clamp(ms/gpuMs(level,k,screen),.05,500),js:clamp(js/REF[level].js,.05,500)};}
// the sharpest resolution at which the chip's part of a frame fits into room ms, no lower than least; null when even that is too much
export function sharpest(level,screen,f,room,least){const[w,h]=canvasOf(level,screen),m=w*h/1e6,all=f.gpu*gpuMs(level,1,screen),part=f.gpu*m*(REF[level].mpx-REF.post);
  if(all<=room)return 1;const k=Math.sqrt(Math.max(0,room-all+part)/part);return k>=least?Math.floor(k*100)/100:null;}
// each has the whole frame: the best level that holds 60 a second at .75 or more of its resolution, else basic down to half. A slow
// processor limits the frame rate itself, so the resolution needn't drop below what it allows
export function choose(screen,f){
  for(let i=LEVELS.length-1;i>0;i--){const level=LEVELS[i],k=f.js*REF[level].js<=BUDGET?sharpest(level,screen,f,BUDGET,least(level,screen)):null;if(k!==null)return{level,k};}
  return{level:'basic',k:sharpest('basic',screen,f,Math.max(BUDGET,f.js*REF.basic.js),.5)??.5};}

export const software=chip=>/swiftshader|llvmpipe|lavapipe|softpipe|basic render|\bwarp\b|software/i.test(chip);
// a first guess from what the browser tells: the chip's name, cores, memory in GB, touch, and the window's pixels
export function guess({chip='',cores=0,memory=0,touch=false,pixels=0}={}){const c=chip.toLowerCase();let g='medium';
  if(software(c))return'basic';
  if(/mali|powervr|xclipse|videocore|adreno(?!.*\bx\d)/.test(c))g='light';   // phones and tablets, not Snapdragon laptops
  else if(/intel/.test(c))g=/arc(\(tm\))? ?(pro )?[ab]\d{3}/.test(c)?'high':/\barc\b|\bxe\b|\bxe-|gen-12/.test(c)?'medium':'light';   // older Intel
  else if(/nvidia|geforce|quadro|\brtx\b|radeon(\(tm\))? (pro|rx)/.test(c))g='high';
  else if(/radeon hd|radeon(\(tm\))? r[2-7]\b/.test(c))g='light';
  else if(/apple/.test(c))g=touch?'light':'high';
  if((cores&&cores<=2)||(memory&&memory<=2))g=LEVELS[Math.min(rank(g),1)];
  if(g==='medium'&&pixels>5e6)g='light';
  return g;}

// frames drawn one after another, two under way at once as the browser draws them, each waited for: the time between their ends is what a
// frame takes. draw() draws one and returns {js, done: a promise kept when the chip has finished it}. A warm-up of settle ms after the first
// frame comes first (at most `most` frames): a level drawn for the first time runs slow for a while. Three frames over `slow` ms end it at once
export async function timed(draw,{settle=500,n=5,most=32,limit=3000,slow=400,now=()=>performance.now()}={}){
  const t0=now(),gaps=[],js=[];let last=null,first=0,warm=null,open=null,left=n,bad=0;
  const reap=async()=>{let t;const end=await Promise.race([open,new Promise(r=>t=setTimeout(r,8000,null))]);clearTimeout(t);
    if(end===null)return Infinity;if(last===null){first=end-t0;warm=now();}else gaps.push(end-last);last=end;return gaps.at(-1)??0;};
  // one frame more than asked: the last one's end can be slow to hear of, with no work following it
  for(let i=0;;i++){const f=draw();js.push(f.js);const done=Promise.resolve(f.done).then(now);
    if(open){const gap=await reap();if(gap>slow)bad++;if(gap===Infinity||bad>=3)return{ms:Math.min(gap,8000),js:mid(js.slice(1)),slow:true};}
    open=done;if(i>=3&&(now()-t0>limit||warm!==null&&(now()-warm>=Math.min(settle,limit*.4)||i>=most)&&--left<0))break;}
  if(!gaps.length)await reap();
  const ms=mid(gaps.slice(-n))||Math.min(first,8000),low=gaps.slice(-10).sort((a,b)=>a-b)[1];return{ms,low,js:mid(js.slice(-n)),slow:ms>slow};}

// The loading screen's measurement: draw at the guessed level, predict the best one and switch to it.
// A second look at the new level isn't worth its wait: just built, it runs slow for a while. The fine-tuning puts right what the prediction missed. apply(level,k) changes
// the picture. Returns {level,k,factors,speed: the machine's chip factor at the guessed level, the same view for both backends,ms: how long}
export async function measure({level,screen,apply,draw,limit=3000,now=()=>performance.now()}){
  const t0=now(),run=async(level,k)=>{await apply(level,k);return timed(draw,{limit:limit-(now()-t0),now});};
  const first=await run(level,1),f=factors(level,1,screen,first.ms,first.js),c=choose(screen,f);
  const speed=(first.low??first.ms)/gpuMs(level,1,screen);   // its quicker frames, so another program's hiccups count less
  await apply(c.level,c.k);return{level:c.level,k:c.k,factors:f,speed,ms:Math.round(now()-t0)};}

// Fine-tuning while skiing. Only the resolution changes, at most once in two seconds: down after a second of missed
// frames, up only after 15 s with plenty to spare, and much longer after a step up that failed. Steps are 10%, but when the measurements say it's far
// off, it goes there at once: down by up to 30% when a first small step
// didn't help, or up after 4 s. Readings can be too high for good, so 15 s
// without one late frame are worth a try of 10% all the same. The level changes only in a calm moment, after
// 5 s in which the resolution alone wasn't enough. base: the factors measured at the start; live: from frames waited for while skiing. A chip
// with time to spare slows itself down, so live readings can be high: there's room to sharpen when either says so, and always back up to home,
// where it started
export class Tuner{
  constructor({level,k=1,screen,factors={gpu:1,js:1},refresh=1000/60}){Object.assign(this,{level,k,screen,refresh,home:{level,k},base:factors,live:null,samples:[],t:0,changed:0,
    win:[],sum:0,missed:false,spare:0,low:0,high:0,upAt:null,failed:2,failedWait:15000,levelAt:null,levelWait:15000,fps:0,steady:0,downAt:-1e9});}
  get target(){return Math.max(1000/60,this.refresh);}   // never more than 60 a second, even on a faster screen
  // a frame waited for while skiing: the game's own work, and then how long until the chip was done
  sample(js,ms){const s=this.samples;s.push(factors(this.level,this.k,this.screen,ms,js));if(s.length>5)s.shift();this.live={gpu:mid(s.map(v=>v.gpu)),js:mid(s.map(v=>v.js))};}
  get now(){return this.live||this.base;}
  get hopeful(){return{gpu:Math.min(this.base.gpu,this.now.gpu),js:this.now.js};}
  chipBusy(){return this.now.gpu*gpuMs(this.level,this.k,this.screen)>this.target*.5;}
  codeBusy(){return this.now.js*REF[this.level].js>this.target*.5;}
  set(level,k,down=false){if(down)this.downAt=this.t;if(level!==this.level){this.low=this.high=0;this.samples.length=0;this.live=null;this.upAt=null;this.failed=2;this.failedWait=15000;}
    Object.assign(this,{level,k:Math.round(k*1000)/1000,changed:this.t,win:[],sum:0,spare:0,steady:0,missed:false});return{level,k:this.k};}
  // a frame shown ms after the one before. skiing: the mountain was drawn from the skier. calm: a moment when the level may change.
  // Returns {level,k} when the picture should change, else null
  frame(ms,{skiing=true,calm=false}={}){if(!(ms>0&&ms<=400)){this.win=[];this.sum=0;return null;}this.t+=ms;
    if(!skiing){this.win=[];this.sum=0;}
    else{const w=this.win;w.push(ms);this.sum+=ms;while(this.sum-w[0]>=1000)this.sum-=w.shift();
      if(this.sum>=1000){const act=this.judge(ms);if(act)return act;}}
    return calm&&this.t-this.changed>=2000?this.shift():null;}
  // missed: three or more late frames within the second, or all of them a little slow. One long hitch is neither
  judge(ms){const w=this.win,T=this.target,since=this.t-this.changed,best=[...w].sort((a,b)=>a-b).slice(0,-2),{level,k,screen}=this;
    this.fps=1000*w.length/this.sum;this.missed=w.filter(v=>v>T*1.25&&v<T*2.5).length>=3||best.reduce((a,b)=>a+b,0)/best.length>T*1.05;
    const chip=this.chipBusy(),i=rank(level),next=LEVELS[i+1],f=this.hopeful;
    this.low=i>0&&(k<least(level,this.screen)-.001||this.missed&&(chip?k<=.501:this.codeBusy()))?this.low+ms:0;
    this.high=next&&k>.999&&!this.missed&&(i<rank(this.home.level)||f.js*REF[next].js<=BUDGET&&sharpest(next,screen,f,BUDGET*.9,least(next,this.screen))!==null)?this.high+ms:0;
    if(this.missed||w.some(v=>v>T*1.25))this.steady=0;else this.steady+=ms;
    if(this.missed){this.spare=0;
      if(since>=2000&&k>.5&&chip){
        // a step up that failed: the same step waits far longer before it's tried again
        if(this.upAt!==null&&this.t-this.upAt<30000){this.failed=k;this.failedWait=Math.min(this.failedWait*4,300000);}
        this.upAt=null;return this.set(level,this.t-this.downAt<4000?Math.max(.5,Math.min(k*.9,Math.max(k*.7,sharpest(level,screen,this.now,BUDGET,.5)??.5))):Math.max(.5,k*.9),true);}
      return null;}
    if(this.upAt!==null&&this.t-this.upAt>=30000){if(k>=this.failed-.001){this.failed=2;this.failedWait=15000;}this.upAt=null;}   // the step up held
    const want=this.failed>1?sharpest(level,screen,f,BUDGET,.5)??.5:0,far=want>=k*1.15,up=far?want:k/.9>.97?1:k/.9;
    if(k<1&&(level===this.home.level&&up<=this.home.k+.001||f.gpu*gpuMs(level,up,screen)<=BUDGET||this.steady>=15000)){this.spare+=ms;if(this.spare>=(far?4000:up>=this.failed-.001?this.failedWait:15000)&&since>=2000){this.upAt=this.t;return this.set(level,up);}}
    else this.spare=0;
    return null;}
  // in a calm moment: a level down when the resolution hasn't been enough, a level up when the next one has had room for long
  shift(){const i=rank(this.level);
    if(this.low>=5000){const level=LEVELS[i-1];if(this.levelAt!==null&&this.t-this.levelAt<120000)this.levelWait=Math.min(this.levelWait*4,300000);this.levelAt=null;
      return this.set(level,sharpest(level,this.screen,this.now,BUDGET,least(level,this.screen))??least(level,this.screen));}
    if(this.high>=this.levelWait){const level=LEVELS[i+1];this.levelAt=this.t;return this.set(level,sharpest(level,this.screen,this.hopeful,BUDGET,least(level,this.screen))??least(level,this.screen));}
    return null;}
}

// ---------- remembering
export function resultKey(chip,backend,screen){const r=Math.min(screen.dpr||1,1.5),m=screen.w*screen.h*r*r/1e6;return`ski-fit-${VERSION}|${chip}|${backend}|${Math.round(Math.log(m)/Math.log(1.25))}`;}
export const usable=s=>!!s&&LEVELS.includes(s.level)&&s.k>=.5&&s.k<=1&&s.f?.gpu>0&&s.f?.js>0;
// The two ways of drawing. mem: {first, speed:{webgpu,webgl}, lower is faster, again, trying, dead:[]}. avail: what the browser has.
// mayTry: whether this start will measure it. use: the one to ask for, or null for the usual one. mem.trying is written before the start,
// so one that crashes it is never tried again
export function backendFor(mem={},avail=[],mayTry=true){
  const m={...mem,dead:[...(mem.dead||[])]};if(m.trying){m.dead.push(m.trying);m.trying=null;}
  const other=m.first==='webgpu'?'webgl':'webgpu',s=m.speed||{};let use=null;
  if(m.first&&avail.includes(other)&&!m.dead.includes(other)&&(s[other]!==undefined?s[other]<s[m.first]:mayTry&&m.again))use=m.trying=other;
  return{use,mem:m};}
// what a start learned: the backend it drew with, how fast it was, and whether it holds High at 60 a second
export function learned(mem,backend,speed,holds){const m={...mem,speed:{...mem.speed,[backend]:Math.round(speed*100)/100},trying:null};
  if(!m.first){m.first=backend;m.again=!holds;}
  return m;}
