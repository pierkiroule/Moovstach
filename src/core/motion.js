import {wrap} from './math.js';

export const CHANNELS = Object.freeze(['x','y','rotation','scaleX','scaleY']);

// Keys are sorted normalized phases in [0,1). The last segment wraps to the first.
// Rotation interpolates over the shortest arc (radians); intermediate keys can
// describe a complete turn. Repetitions are integer subdivisions of the global loop.
export function sampleTrack(track, globalPhase) {
  const {keys, channel, cycles = 1, offset = 0, easing = 'linear'} = track;
  if (!keys.length) return undefined;
  if (keys.length === 1) return keys[0].value;
  const phase = wrap(globalPhase * cycles + offset);
  const next = keys.findIndex(k => k.phase > phase);
  const right = next < 0 ? 0 : next;
  const left = (right + keys.length - 1) % keys.length;
  const a = keys[left], b = keys[right];
  const span = wrap(b.phase - a.phase);
  const t = wrap(phase - a.phase) / span;
  const u = easing === 'smooth' ? t*t*(3-2*t) : t;
  const delta = channel === 'rotation'
    ? wrap(b.value-a.value+Math.PI, 2*Math.PI)-Math.PI
    : b.value-a.value;
  return a.value + delta*u;
}

export function sampleTransform(clip, phase) {
  const result = {...clip.transform};
  for (const track of clip.tracks) {
    const value = sampleTrack(track, phase);
    if (value !== undefined) result[track.channel] = value;
  }
  return result;
}
