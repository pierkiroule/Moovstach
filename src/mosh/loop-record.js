import {CHANNELS,wrap} from '../core/index.js';

// Each recorded clip repeats an integer number of times in the scene cycle.
// This makes nested clips exactly periodic; the tail interpolates to key zero.
export function recordTracks(samples,durationMs,phase){
  if(samples.length<2)return [];
  const elapsed=Math.max(1,samples.at(-1).time);
  const desired=elapsed+Math.max(250,Math.min(1000,elapsed*.3));
  const cycles=Math.max(1,Math.min(60,Math.round(durationMs/desired)));
  const end=Math.min(.85,elapsed/(durationMs/cycles));
  const distinct=samples.filter((s,i)=>i===0||s.time>samples[i-1].time);
  if(distinct.length<2)return [];
  return CHANNELS.map(channel=>({channel,cycles,offset:wrap(-phase*cycles),easing:'smooth',
    keys:distinct.map(s=>({phase:s.time/elapsed*end,value:s.transform[channel]}))}));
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
  return {...base,x:(b.x+d.x)/2+px*cos-py*sin,y:(b.y+d.y)/2+px*sin+py*cos,
    rotation:base.rotation+angle,scaleX:Math.max(.02,Math.min(20,base.scaleX*sx)),scaleY:Math.max(.02,Math.min(20,base.scaleY*sy))};
}
