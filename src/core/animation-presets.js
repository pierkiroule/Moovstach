import {CHANNELS} from './motion.js';
import {wrap} from './math.js';
export const ANIMATION_PRESETS=Object.freeze({
  float:'Flotter',sway:'Osciller',breathe:'Respirer',bounce:'Rebondir',spin:'Tourner'
});
// Standard looping tracks; no new document fields and no real-time effect engine.
export function presetTracks(base,id,phase=0){
  if(!Object.hasOwn(ANIMATION_PRESETS,id))return [];
  const poses=Array.from({length:16},(_,i)=>{
    const p=i/16,s=Math.sin(2*Math.PI*p),v={...base};
    if(id==='float'){v.y+=18*s;v.x+=5*Math.sin(4*Math.PI*p);}
    if(id==='sway')v.rotation+=.24*s;
    if(id==='breathe'){const k=1+.13*s;for(const c of ['scaleX','scaleY'])v[c]=Math.sign(base[c]||1)*Math.max(.02,Math.min(20,Math.abs(base[c]*k)));}
    if(id==='bounce')v.y-=30*Math.abs(s);
    if(id==='spin')v.rotation+=2*Math.PI*p;
    return {phase:p,v};
  });
  return CHANNELS.map(channel=>({channel,cycles:1,offset:wrap(-phase),easing:'linear',keys:poses.map(p=>({phase:p.phase,value:p.v[channel]}))}));
}
