import {wrap} from '../core/index.js';

// One engine, three artistic responses. No feedback state in the loop.
export const BINDER_MODES=Object.freeze({
  off:Object.freeze({style:0,reach:0,memory:0,warp:0}),
  mosh:Object.freeze({style:0,reach:112,memory:.82,warp:.95}),
  wake:Object.freeze({style:1,reach:82,memory:1,warp:.55}),
  watercolor:Object.freeze({style:2,reach:105,memory:.22,warp:.32}),
});
export const DEFAULT_BINDER=Object.freeze({mode:'mosh',intensity:.7});

export function binderParameters(settings){
  const mode=Object.hasOwn(BINDER_MODES,settings?.mode)?settings.mode:'off';
  const intensity=Number.isFinite(settings?.intensity)?Math.max(0,Math.min(1,settings.intensity)):0;
  return {...BINDER_MODES[mode],intensity,enabled:mode!=='off'};
}

// Oldest first, for source-over compositing. A short physical-time window
// is bounded by the scene period; evaluating phase + 1 gives the same poses.
export function binderHistory(phase,durationMs,memory){
  if(!(durationMs>0)||!(memory>0))return [];
  const span=Math.min(.24,620/durationMs)*memory;
  return [1,.62,.28].map((age,i)=>({
    phase:wrap(phase-span*age),
    opacity:[.22,.36,.62][i]*memory,
    originWeight:age,
  }));
}


// Jump Flooding, plus one final one-pixel relaxation. Coarse coordinates
// fit in two 8-bit channels; the screen-space material itself stays 180×320.
export function binderFloodSteps(width,height){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>256||height>256)
    throw new RangeError('Grille de liant invalide.');
  const result=[];
  for(let step=2**Math.max(0,Math.ceil(Math.log2(Math.max(width,height)))-1);step>=1;step/=2)result.push(step);
  return [...result,1];
}
