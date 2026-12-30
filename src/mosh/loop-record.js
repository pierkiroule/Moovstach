import {CHANNELS,wrap} from '../core/index.js';
import {interpolateField} from './deform.js';

const mix=(a,b,t)=>Object.fromEntries(CHANNELS.map(k=>[k,a[k]+(k==='rotation'?wrap(b[k]-a[k]+Math.PI,2*Math.PI)-Math.PI:b[k]-a[k])*t]));
const smoothStep=t=>t*t*(3-2*t);
function between(a,b,t){return {transform:mix(a.transform,b.transform,t),field:interpolateField(a.field,b.field,t)};}

// Uniform temporal sampling, gentle 3-point smoothing, separately eased
// closure. Dense linear tracks do not introduce a stop at every recorded key.
export function recordTimeline(samples,durationMs){
  const distinct=samples.filter((s,i)=>i===0||s.time>samples[i-1].time);
  if(distinct.length<2)return null;
  const elapsed=Math.max(1,distinct.at(-1).time);
  const desired=Math.max(1000,elapsed+Math.max(300,Math.min(1200,elapsed*.4)));
  const cycles=Math.max(1,Math.min(60,Math.round(durationMs/desired)));
  const end=Math.min(.82,elapsed/(durationMs/cycles));
  const count=Math.max(2,Math.min(1800,Math.ceil(elapsed/33)));
  const raw=[];let cursor=0;
  for(let i=0;i<=count;i++){
    const time=elapsed*i/count;
    while(cursor<distinct.length-2&&distinct[cursor+1].time<time)cursor++;
    const a=distinct[cursor],b=distinct[cursor+1],t=(time-a.time)/(b.time-a.time);
    raw.push({...between(a,b,t),phase:i/count*end});
  }
  const keys=raw.map((k,i)=>i===0||i===raw.length-1?k:{...between(k,between(raw[i-1],raw[i+1],.5),.35),phase:k.phase});
  const steps=Math.max(5,Math.min(45,Math.ceil((durationMs/cycles)*(1-end)/33)));
  for(let i=1;i<steps;i++)keys.push({...between(keys[count],keys[0],smoothStep(i/steps)),phase:end+(1-end)*i/steps});
  return {cycles,end,keys};
}
export function timelineTracks(timeline,offset){
  if(!timeline)return [];
  return CHANNELS.map(channel=>({channel,cycles:timeline.cycles,offset,easing:'linear',
    keys:timeline.keys.map(k=>({phase:k.phase,value:k.transform[channel]}))}));
}
export function recordTracks(samples,durationMs,phase){
  const t=recordTimeline(samples,durationMs);
  return t?timelineTracks(t,wrap(-phase*t.cycles)):[];
}

export function sampleShape(shape,phase){
  if(!shape)return null;
  if(shape.live)return shape.field;
  const {keys,cycles,offset}=shape,p=wrap(phase*cycles+offset);
  let lo=0,hi=keys.length;
  while(lo<hi){const m=(lo+hi)>>1;if(keys[m].phase<=p)lo=m+1;else hi=m;}
  const a=keys[(lo+keys.length-1)%keys.length],b=keys[lo%keys.length];
  const span=wrap(b.phase-a.phase);return interpolateField(a.field,b.field,span?wrap(p-a.phase)/span:0);
}

// Similarity transform of two touch points around their midpoint.
export function touchTransform(base,initial,current,elastic=false){
  const a=initial[0],b=current[0];
  if(initial.length<2||current.length<2)return {...base,x:base.x+b.x-a.x,y:base.y+b.y-a.y};
  const c=initial[1],d=current[1],dx=c.x-a.x,dy=c.y-a.y,ex=d.x-b.x,ey=d.y-b.y;
  const len=Math.hypot(dx,dy);
  if(len<.001)return {...base,x:base.x+b.x-a.x,y:base.y+b.y-a.y};
  const ratio=Math.max(.08,Math.min(12,Math.hypot(ex,ey)/len));
  const angle=Math.atan2(ey,ex)-Math.atan2(dy,dx),cos=Math.cos(angle),sin=Math.sin(angle);
  const x=base.x-(a.x+c.x)/2,y=base.y-(a.y+c.y)/2;
  let sx=ratio,sy=ratio,px=x*ratio,py=y*ratio;
  if(elastic){
    const axis=Math.atan2(dy,dx)-base.rotation,weight=Math.cos(axis)**2;
    sx=ratio**weight;sy=ratio**(1-weight);
    const c0=Math.cos(base.rotation),s0=Math.sin(base.rotation);
    const lx=(x*c0+y*s0)*sx,ly=(-x*s0+y*c0)*sy;
    px=lx*c0-ly*s0;py=lx*s0+ly*c0;
  }
  // Mirroring is a negative scale: clamp the magnitude but keep the sign so a
  // flipped fragment stays flipped while it is pinched.
  const bounded=(value,reference)=>Math.sign(reference||1)*Math.max(.02,Math.min(20,Math.abs(value)));
  return {...base,x:(b.x+d.x)/2+px*cos-py*sin,y:(b.y+d.y)/2+px*sin+py*cos,
    rotation:base.rotation+angle,scaleX:bounded(base.scaleX*sx,base.scaleX),scaleY:bounded(base.scaleY*sy,base.scaleY)};
}
