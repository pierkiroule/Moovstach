// DreamDirector is not a second engine: a frame is a rectangle in the universe,
// a style is a handful of numbers, and the camera is the inverse of a frame.
// Everything runs on the universal phase, so the dream closes like a loop.

export const STYLES = Object.freeze({
  contempler: {label: 'Contempler', weight: 2.4, ease: 'smooth', drift: .012, breaths: 1, envelope: .25, grade: 'dream', binder: 1},
  explorer: {label: 'Explorer', weight: 1, ease: 'smooth', drift: .004, breaths: 1, envelope: .5, grade: 'dream', binder: 1},
  plonger: {label: 'Plonger', weight: .8, ease: 'smooth', drift: 0, breaths: 0, envelope: .7, grade: 'dream', binder: 1.2},
  flotter: {label: 'Flotter', weight: 1.6, ease: 'smooth', drift: .028, breaths: 2, envelope: .4, grade: 'dream', binder: 1},
  rever: {label: 'Rêver', weight: 1.8, ease: 'smooth', drift: .018, breaths: 1, envelope: 1, grade: 'dream', binder: 1.4},
  souvenir: {label: 'Souvenir', weight: 1.7, ease: 'smooth', drift: .008, breaths: 1, envelope: .35, grade: 'silver', binder: 1},
  metamorphose: {label: 'Métamorphose', weight: .7, ease: 'smooth', drift: .006, breaths: 1, envelope: 1, grade: 'dream', binder: 1.6},
  eveil: {label: 'S’éveiller', weight: 1.2, ease: 'smooth', drift: 0, breaths: 0, envelope: .15, grade: 'neutral', binder: .6},
});

export const STYLE_IDS = Object.keys(STYLES);
export const MIN_DWELL = .06;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = t => t * t * (3 - 2 * t);
const negate = value => (value === 0 ? 0 : -value);
const easeOf = (style, t) => (style?.ease === 'linear' ? t : smooth(t));

// Breathing is zero at both ends of a dwell, so the camera never jumps.
export const drift = (style, progress) => 1 + (style?.drift ?? 0) * Math.sin(Math.PI * progress);

export function createDreamFrame({id, x = 0, y = 0, scale = 1, styleId = 'contempler'} = {}) {
  if (!id) throw new TypeError('Frame id required');
  if (!STYLE_IDS.includes(styleId)) throw new TypeError('Unknown style');
  if (![x, y, scale].every(Number.isFinite) || !(scale > 0)) throw new TypeError('Invalid frame transform');
  return {id, transform: {x, y, scale}, styleId};
}

// Cost of a move: distance and zoom change, both normalised, so a far jump
// lasts longer than a small step but never swallows the contemplation.
const travelCost = (a, b) => {
  const distance = Math.hypot(b.x - a.x, b.y - a.y) / 360;
  const zoom = Math.abs(Math.log(b.scale / a.scale));
  return Math.min(3, distance * .6 + zoom * 1.2);
};

export function planDream(frames, {minDwell = MIN_DWELL} = {}) {
  const list = Array.isArray(frames) ? frames.filter(frame => frame && frame.transform) : [];
  if (!list.length) return [];
  if (list.length === 1) return [{kind: 'dwell', index: 0, start: 0, end: 1}];


  const dwells = list.map(frame => Math.max(0, (STYLES[frame.styleId]?.weight ?? 1) * .12));
  const travels = list.map((frame, index) => travelCost(frame.transform, list[(index + 1) % list.length].transform));
  const dwellSum = dwells.reduce((a, b) => a + b, 0) || 1;
  const travelSum = travels.reduce((a, b) => a + b, 0) || 1;
  // Contemplation is protected before distances are paid for: a dwell below
  // the floor borrows from the longest dwells, never from the travel budget.
  const floor = Math.min(minDwell, 1 / list.length);
  let shares = dwells.map(value => value / (dwellSum + travelSum));
  for (let pass = 0; pass < 6; pass++) {
    const deficit = shares.reduce((sum, value) => sum + Math.max(0, floor - value), 0);
    if (deficit <= 1e-12) break;
    const slack = shares.reduce((sum, value) => sum + Math.max(0, value - floor), 0);
    // Every dwell is starving: give them the floor and let travel pay.
    if (slack <= 1e-12) { shares = shares.map(() => floor); break; }
    shares = shares.map(value => (value < floor ? floor : value - deficit * ((value - floor) / slack)));
  }
  const dwellShare = shares.reduce((a, b) => a + b, 0);
  const travelScale = Math.max(0, 1 - dwellShare) / travelSum;
  const segments = [];
  let cursor = 0;
  for (let index = 0; index < list.length; index++) {
    const dwell = shares[index];
    segments.push({kind: 'dwell', index, start: cursor, end: cursor + dwell});
    cursor += dwell;
    const travel = travels[index] * travelScale;
    segments.push({kind: 'travel', from: index, to: (index + 1) % list.length, start: cursor, end: cursor + travel});
    cursor += travel;
  }
  segments[segments.length - 1].end = 1;
  return segments;
}

export function cameraOf(frame) {
  const {x, y, scale} = frame.transform;
  return {x: negate(x * scale), y: negate(y * scale), scale};
}

// The camera is the frame seen from outside: same rectangle, inverted.
export function cameraAt(plan, frames, phase) {
  if (!plan.length || !frames.length) return null;
  const p = clamp(phase, 0, 1);
  const segment = plan.find(entry => p >= entry.start && p < entry.end) ?? plan[plan.length - 1];
  const span = Math.max(1e-9, segment.end - segment.start);
  const t = clamp((p - segment.start) / span, 0, 1);

  if (segment.kind === 'dwell') {
    const frame = frames[segment.index];
    const style = STYLES[frame.styleId];
    const camera = cameraOf(frame);
    return {...camera, scale: camera.scale * drift(style, t)};
  }

  const from = frames[segment.from], to = frames[segment.to];
  const style = STYLES[from.styleId] ?? STYLES.contempler;
  const eased = easeOf(style, t);
  const a = from.transform, b = to.transform;
  const centre = {x: a.x + (b.x - a.x) * eased, y: a.y + (b.y - a.y) * eased};
  const scale = Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * eased);
  return {x: negate(centre.x * scale), y: negate(centre.y * scale), scale};
}

// Simple, periodic envelope: the dream transforms in the middle of the move
// and settles on arrival.
export const transitionEnvelope = progress => {
  const wave = Math.sin(Math.PI * clamp(progress, 0, 1));
  return Math.abs(wave) < 1e-9 ? 0 : wave ** 2;
};

// Order is narrative: moving a frame reorders the journey, nothing else.
export function moveDreamFrame(frames, id, step) {
  const index = frames.findIndex(frame => frame.id === id);
  const next = index + step;
  if (index < 0 || next < 0 || next >= frames.length) return frames;
  const ordered = [...frames];
  const [frame] = ordered.splice(index, 1);
  ordered.splice(next, 0, frame);
  return ordered;
}

// How much the dream should transform *right now*: zero while contemplating,
// a bump in the middle of a move, scaled by the style that leaves the frame.
export function envelopeAt(plan, frames, phase) {
  if (!plan.length || !frames.length) return 0;
  const p = clamp(phase, 0, 1);
  const segment = plan.find(entry => p >= entry.start && p < entry.end);
  if (!segment || segment.kind !== 'travel') return 0;
  const span = Math.max(1e-9, segment.end - segment.start);
  const style = STYLES[frames[segment.from].styleId] ?? STYLES.contempler;
  return style.envelope * transitionEnvelope((p - segment.start) / span);
}

export function validateDream(dream) {
  if (dream === undefined || dream === null) return;
  if (typeof dream !== 'object' || Array.isArray(dream)) throw new TypeError('Invalid dream');
  const frames = dream.frames ?? [];
  if (!Array.isArray(frames)) throw new TypeError('Invalid dream frames');
  if (frames.length > 24) throw new RangeError('Trop de cadres (24 maximum).');
  const ids = new Set();
  for (const frame of frames) {
    if (!frame || typeof frame.id !== 'string' || !frame.id) throw new TypeError('Invalid frame id');
    if (ids.has(frame.id)) throw new TypeError('Duplicate frame id');
    ids.add(frame.id);
    if (!STYLE_IDS.includes(frame.styleId)) throw new TypeError('Unknown frame style');
    const {x, y, scale} = frame.transform ?? {};
    if (![x, y, scale].every(Number.isFinite) || !(scale > 0)) throw new TypeError('Invalid frame transform');
  }
}
