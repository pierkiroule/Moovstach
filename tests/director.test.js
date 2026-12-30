import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS} from '../src/mosh/presets.js';
import {
  STYLES, STYLE_IDS, createDreamFrame, planDream, cameraAt, cameraOf,
  validateDream, moveDreamFrame, styleMixAt, MIN_DWELL,
} from '../src/core/index.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const frame = (id, x, y, scale, styleId = 'contempler') => createDreamFrame({id, x, y, scale, styleId});

test('a single frame is a living picture: one dwell covering the loop', () => {
  const frames = [frame('a', 0, 0, 1)];
  const plan = planDream(frames);
  assert.equal(plan.length, 1);
  assert.deepEqual(plan[0], {kind: 'dwell', index: 0, start: 0, end: 1});
  const camera = cameraAt(plan, frames, 0);
  assert.deepEqual(camera, {x: 0, y: 0, scale: 1});
});

test('the plan is ordered, complete and respects a minimum contemplation', () => {
  const frames = [frame('a', 0, 0, 1), frame('b', 400, 0, 2), frame('c', 0, 300, .5)];
  const plan = planDream(frames);
  assert.equal(plan[0].kind, 'dwell');
  for (let i = 1; i < plan.length; i++) {
    near(plan[i].start, plan[i - 1].end);
    assert.ok(plan[i].end > plan[i].start);
  }
  near(plan.at(-1).end, 1);
  for (const segment of plan.filter(entry => entry.kind === 'dwell')) {
    assert.ok(segment.end - segment.start >= MIN_DWELL - 1e-9, 'dwell never collapses');
  }
  assert.deepEqual(plan.filter(entry => entry.kind === 'travel').map(entry => entry.to), [1, 2, 0]);
});

test('a distant jump lasts longer than a small step, and heavy styles dwell longer', () => {
  const nearFrames = [frame('a', 0, 0, 1), frame('b', 20, 0, 1)];
  const farFrames = [frame('a', 0, 0, 1), frame('b', 900, 0, 1)];
  const travel = plan => plan.find(entry => entry.kind === 'travel');
  assert.ok(travel(planDream(farFrames)).end - travel(planDream(farFrames)).start
    > travel(planDream(nearFrames)).end - travel(planDream(nearFrames)).start);
  const slow = [frame('a', 0, 0, 1, 'contempler'), frame('b', 100, 0, 1, 'plonger')];
  const fast = [frame('a', 0, 0, 1, 'plonger'), frame('b', 100, 0, 1, 'contempler')];
  assert.ok(planDream(slow)[0].end - planDream(slow)[0].start > planDream(fast)[0].end - planDream(fast)[0].start);
});

test('the camera closes the loop and moves continuously', () => {
  const frames = [frame('a', -200, 0, .6), frame('b', 300, 120, 1.8, 'plonger'), frame('c', 0, 0, 1, 'flotter')];
  const plan = planDream(frames);
  const start = cameraAt(plan, frames, 0);
  const end = cameraAt(plan, frames, 1);
  near(start.x, end.x, 1e-6); near(start.y, end.y, 1e-6); near(start.scale, end.scale, 1e-6);
  let previous = cameraAt(plan, frames, 0);
  for (let i = 1; i <= 400; i++) {
    const camera = cameraAt(plan, frames, i / 400);
    assert.ok(Math.hypot(camera.x - previous.x, camera.y - previous.y) < 40, 'no jump');
    assert.ok(camera.scale > 0);
    previous = camera;
  }
});

test('the camera is the inverse of the frame', () => {
  const f = frame('a', 40, -20, 2);
  const camera = cameraOf(f);
  assert.deepEqual(camera, {x: -80, y: 40, scale: 2});
  const plan = planDream([f]);
  const middle = cameraAt(plan, [f], .5);
  near(middle.scale, 2 * (1 + STYLES.contempler.drift * 1), 1e-6);
});

test('a dwell keeps one varnish, a travel blends two', () => {
  const frames = [frame('a', 0, 0, 1, 'souvenir'), frame('b', 300, 0, 2, 'eveil')];
  const plan = planDream(frames);
  const dwell = plan[0];
  const still = styleMixAt(plan, frames, (dwell.start + dwell.end) / 2);
  assert.equal(still.from.grade, STYLES.souvenir.grade);
  assert.equal(still.to.grade, STYLES.souvenir.grade);
  assert.equal(still.t, 0);
  const travel = plan.find(entry => entry.kind === 'travel');
  const middle = styleMixAt(plan, frames, travel.start + (travel.end - travel.start) * .2);
  assert.equal(middle.from.grade, STYLES.souvenir.grade);
  assert.equal(middle.to.grade, STYLES.eveil.grade);
  assert.ok(middle.t > 0 && middle.t < .5, 'smoothstep starts gently');
  const arrival = styleMixAt(plan, frames, travel.end - 1e-9);
  assert.ok(arrival.t > .99, 'the arriving style is reached');
  assert.equal(styleMixAt([], [], .5), null);
});

test('every style is a preset, not a shader, and validation is strict', () => {
  assert.equal(STYLE_IDS.length, 8);
  for (const id of STYLE_IDS) {
    const style = STYLES[id];
    assert.equal(typeof style.label, 'string');
    for (const key of ['weight', 'drift', 'binder']) assert.ok(Number.isFinite(style[key]), key);
    assert.ok(PRESETS[style.grade], `style ${id} names a real preset, not a silent fallback`);
  }
  validateDream({frames: [frame('a', 0, 0, 1)]});
  validateDream(null);
  assert.throws(() => validateDream({frames: [frame('a', 0, 0, 1), frame('a', 0, 0, 1)]}), /Duplicate/);
  assert.throws(() => validateDream({frames: [{id: 'b', transform: {x: 0, y: 0, scale: 1}, styleId: 'inconnu'}]}), /style/);
  assert.throws(() => validateDream({frames: [{id: 'c', transform: {x: 0, y: 0, scale: 0}, styleId: 'rever'}]}), /transform/);
  assert.throws(() => createDreamFrame({id: 'd', styleId: 'nope'}));
});

test('order is narrative: moving a frame reorders the plan', () => {
  const frames = [frame('a', 0, 0, 1), frame('b', 100, 0, 1), frame('c', 200, 0, 1)];
  const moved = moveDreamFrame(frames, 'c', -1);
  assert.deepEqual(moved.map(f => f.id), ['a', 'c', 'b']);
  assert.deepEqual(frames.map(f => f.id), ['a', 'b', 'c'], 'input untouched');
  assert.equal(moveDreamFrame(frames, 'a', -1), frames, 'no move past the edge');
  assert.equal(moveDreamFrame(frames, 'a', 5), frames);
  assert.equal(moveDreamFrame(frames, 'nope', 1), frames);
  const plan = planDream(moved);
  assert.deepEqual(plan.filter(entry => entry.kind === 'dwell').map(entry => moved[entry.index].id), ['a', 'c', 'b']);
});

test('the binder strength travels with the styles', () => {
  const frames = [frame('a', 0, 0, 1, 'metamorphose'), frame('b', 300, 0, 2, 'eveil')];
  const plan = planDream(frames);
  const travel = plan.find(entry => entry.kind === 'travel');
  const start = styleMixAt(plan, frames, travel.start);
  const end = styleMixAt(plan, frames, travel.end - 1e-9);
  near(start.from.binder, STYLES.metamorphose.binder);
  near(end.to.binder, STYLES.eveil.binder);
});
