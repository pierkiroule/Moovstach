import {wrap} from '../core/index.js';

// One engine, three artistic responses. No feedback state in the loop.
export const BINDER_MODES=Object.freeze({
  off:Object.freeze({style:0,memory:0,warp:0}),
  mosh:Object.freeze({style:0,memory:.82,warp:.95}),
  wake:Object.freeze({style:1,memory:1,warp:.55}),
  watercolor:Object.freeze({style:2,memory:.22,warp:.32}),
});
export const DEFAULT_BINDER=Object.freeze({mode:'mosh',intensity:.55});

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


// A small pyramid of premultiplied RGBA. The sum of pixel areas is
// bounded by one third of the original quarter-resolution capture.
export function binderPyramidScales(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<4||height<4)
    throw new RangeError('Dimensions du liant invalides.');
  const result=[];
  for(let scale=.125;scale>0;scale/=2){
    result.push(scale);
    if(Math.min(width,height)*scale<=2||result.length>=8)break;
  }
  return result;
}
