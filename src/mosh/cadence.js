import {wrap} from '../core/index.js';
export const CADENCES=Object.freeze([4,8,12,30]);

// Quantize the display, not the recorded gestures nor the loop clock.
// A complete scene always contains an integer number of displayed poses.
export function stopMotionPhase(phase,durationMs,fps){
  if(!Number.isFinite(phase)||!Number.isFinite(durationMs)||durationMs<=0||!CADENCES.includes(fps))throw new RangeError('Cadence invalide.');
  const frames=Math.max(1,Math.round(durationMs*fps/1000));
  return Math.min(frames-1,Math.floor(wrap(phase)*frames+1e-9))/frames;
}
