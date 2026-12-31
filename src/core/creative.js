// Optional per-fragment effects, independent of the recorded transform tracks.
export const CREATIVE_EFFECTS=Object.freeze({
  none:'None',typewriter:'Typewriter',wave:'Wave',scatter:'Scatter',
  draw:'Draw on',erase:'Draw & erase',liveInk:'Live Ink',
  breathe:'Breathing',pulse:'Pulse',shimmer:'Shimmer',bloom:'Bloom',drift:'Drift'
});
const clamp=n=>Math.min(1,Math.max(0,Number(n)||0));
export const MAX_INK_POINTS=8000;
export const SOUND_BINS=64;
export const neutralCreative=()=>({kind:'none',amount:.35,speed:1,reactive:false});
export function normalizeCreative(raw){
  const v=raw??{},kind=Object.hasOwn(CREATIVE_EFFECTS,v.kind)?v.kind:'none';
  const envelope=Array.isArray(v.envelope)&&v.envelope.length===SOUND_BINS&&v.envelope.every(n=>Number.isFinite(n))?v.envelope.map(clamp):undefined;
  return {kind,amount:clamp(v.amount??.35),speed:Math.max(.5,Math.min(2,Number(v.speed)||1)),reactive:!!v.reactive,...(envelope?{envelope}:{})};
}
export function effectChoices(kind,expert=false){
  if(kind==='group')return ['none','breathe','pulse','bloom'];
  const base=kind==='text'?['typewriter','wave','scatter']:kind==='drawing'?['draw','erase','liveInk']:['breathe','pulse'];
  return [...new Set(['none',...base,...(expert?['breathe','pulse','shimmer','bloom','drift','liveInk','wave']:['breathe','pulse'])])];
}
export function sampleEnvelope(envelope,phase){
  if(!envelope?.length)return 0;
  const p=((phase%1+1)%1)*envelope.length,i=Math.floor(p),t=p-i;
  return envelope[i%envelope.length]*(1-t)+envelope[(i+1)%envelope.length]*t;
}
export function createEnvelope(samples){
  const valid=samples.map((v,i)=>Number.isFinite(v)?i:-1).filter(i=>i>=0);
  if(!valid.length)return Array(SOUND_BINS).fill(0);
  return Array.from({length:SOUND_BINS},(_,i)=>{
    if(Number.isFinite(samples[i]))return clamp(samples[i]);
    let best=valid[0],distance=Infinity;
    for(const j of valid){const d=Math.min(Math.abs(i-j),SOUND_BINS-Math.abs(i-j));if(d<distance){distance=d;best=j;}}
    return clamp(samples[best]);
  });
}
export function audioEnergy(sample){
  return clamp(Math.sqrt(clamp(sample?.level))*.85+(sample?.bass??0)*.15+(sample?.treble??0)*.1);
}
export function creativePose(config,phase,{sample=null,staticView=false,kind=null,durationMs=4000,inkDurationMs=null}={}){
  const c=config??neutralCreative(),p=((phase%1)+1)%1,osc=p*(c.speed>=2?2:1),s=Math.sin(2*Math.PI*osc);
  const window= Math.max(.08,Math.min(.96,(inkDurationMs?inkDurationMs/durationMs:.78)/c.speed));
  const energy=c.reactive?(sample===null?sampleEnvelope(c.envelope,phase):audioEnergy(sample)):0;
  const depth=c.amount*(c.reactive?energy:1);
  let reveal=1,scale=1,wobble=0,scatter=0,alpha=1,drift=0;
  if(staticView)return {reveal,scale,wobble,scatter,alpha,drift,phase:osc};
  switch(c.kind){
    case 'typewriter':case 'draw':reveal=Math.min(1,p/window);if(c.reactive)wobble=depth*.018;break;
    case 'erase':reveal=p<.5?p*2:2-p*2;break;
    case 'bloom':if(kind==='drawing'||kind==='text')reveal=c.reactive?energy:Math.min(1,p/.7);else scale=1+depth*.18;break;
    case 'liveInk':case 'wave':wobble=depth*(c.kind==='wave'?.055:.025);break;
    case 'scatter':scatter=depth*.11*(.5-.5*Math.cos(p*2*Math.PI));break;
    case 'breathe':scale=1+depth*.14*(c.reactive?1:s);break;
    case 'pulse':scale=1+depth*.22*(c.reactive?1:Math.pow(Math.max(0,s),3));break;
    case 'shimmer':alpha=1-depth*.4*(c.reactive?energy:.5+.5*s);break;
    case 'drift':drift=depth*12*s;break;
  }
  return {reveal,scale,wobble,scatter,alpha,drift,phase:osc};
}
export function validCreative(raw){
  return raw&&Object.hasOwn(CREATIVE_EFFECTS,raw.kind)&&Number.isFinite(raw.amount)&&raw.amount>=0&&raw.amount<=1&&Number.isFinite(raw.speed)&&raw.speed>=.5&&raw.speed<=2&&typeof raw.reactive==='boolean'&&
    (raw.envelope===undefined||Array.isArray(raw.envelope)&&raw.envelope.length===SOUND_BINS&&raw.envelope.every(n=>Number.isFinite(n)&&n>=0&&n<=1));
}
export function validGenerated(m){
  if(m.kind==='text')return typeof m.text==='string'&&m.text.length<=240&&Array.isArray(m.letters)&&m.letters.length>0&&m.letters.length<=240&&m.letters.every((n,i)=>Number.isFinite(n)&&n>=0&&n<=1&&(i===0||n>=m.letters[i-1]));
  if(m.kind!=='drawing')return true;
  return (m.durationMs===undefined||Number.isFinite(m.durationMs)&&m.durationMs>0&&m.durationMs<=86400000)&&Array.isArray(m.strokes)&&m.strokes.length>0&&m.strokes.reduce((n,s)=>n+(s?.points?.length??MAX_INK_POINTS+1),0)<=MAX_INK_POINTS&&m.strokes.every(s=>s&&
    typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color)&&Number.isFinite(s.width)&&s.width>0&&s.width<=1&&Array.isArray(s.points)&&s.points.length>0&&s.points.every((p,i)=>p&&[p.x,p.y,p.t].every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&(i===0||p.t>=s.points[i-1].t)));
}
